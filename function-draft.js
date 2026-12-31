// The fixed prompt is the only task text sent. Examples stay in the browser.
// First draft only. Ignore the worker's optional repair and retest results.
const evaluationTasks=[
  {title:"Batch count",task:"Count integers from 3 through 9 inclusive in an array, including duplicates. Ignore other values. Return 0 for non-arrays. Use Array.isArray, filter, Number.isInteger and length.",
   tests:[[[3,9],2],[[2,10],0],[[3,3,3],3],[[4.5,9.1,3.01],0],[["4",true,null,5],1],[[],0],[null,0],[7,0],[[0,3,6,9,12],3],[[6,7,8,9],4]]},
  {title:"Parcel band",task:"For a positive integer mass in grams, return 'small' up to and including 250, 'medium' through 900, otherwise 'large'. Return 'invalid' for everything else. Use Number.isInteger and conditional expressions.",
   tests:[[1,"small"],[250,"small"],[251,"medium"],[900,"medium"],[901,"large"],[0,"invalid"],[-1,"invalid"],[20.5,"invalid"],["100","invalid"],[null,"invalid"]]},
  {title:"Studio invoice",task:"For nonnegative integer hours, return the charge as a number. The first two hours cost 7 each, then each additional hour costs 4. Return -1 for invalid inputs. Use Number.isInteger and conditional expressions.",
   tests:[[0,0],[1,7],[2,14],[3,18],[8,38],[24,102],[-1,-1],[0.5,-1],[false,-1],["2",-1]]}
]
function evaluationPrompt(task){
  return "Output raw JavaScript starting exactly with function solve(data) { and ending with }. No explanation, comments or Markdown. "+task.task+" Use one return expression. No imports or helper functions."
}
function draftEvaluation(el){
  const choice=el("evalTask"),load=el("evalLoad"),status=el("evalStatus")
  const first=new Map()
  let recipient
  function resetScores(){
    first.clear();recipient=undefined;el("evalSummary").textContent=""
  }
  function record(task,route,passed=null,complete=false){
    if(recipient!==route){resetScores();recipient=route}
    if(!first.has(task)||(complete&&first.get(task)==="checking"))first.set(task,passed)
    const scores=[...first.values()].filter(Number.isInteger)
    const total=scores.reduce((a,b)=>a+b,0)
    el("evalSummary").textContent=[
      "First attempts · "+route+" · "+first.size+"/"+evaluationTasks.length+" tasks attempted",
      ...evaluationTasks.map(t=>t.title+" · "+(!first.has(t)?"pending":first.get(t)==="checking"?"checking":first.get(t)===null?"unscored":first.get(t)+"/"+t.tests.length)),
      scores.length===evaluationTasks.length?"Complete · "+total+"/30 cases passed":"Incomplete · no overall score",
      "Repeats do not replace first attempts. Clear the draft to reset."
    ].join("\n")
  }
  let active=null,timer,settle
  function clear(){
    clearTimeout(timer)
    if(active)for(const [task,value] of first)if(value==="checking")record(task,recipient,null,true)
    active?.terminate()
    active=null
    settle?.();settle=null
    status.textContent=""
  }
  function identify(path,message){
    return path==="solution.js"?evaluationTasks.find(t=>evaluationPrompt(t)===message):null
  }
  function score(task,source,route,done){
    clear();settle=done
    if(!task)return
    record(task,route,"checking")
    const finish=(text,passed)=>{record(task,route,passed,true);clear();status.textContent=task.title+" · "+route+" · "+text}
    try{
      const worker=active=new Worker("./solve-worker.js?v=3")
      status.textContent="Checking the original draft locally…"
      timer=setTimeout(()=>{if(active===worker)finish("Timed out. No score.")},5000)
      worker.onerror=()=>{if(active===worker)finish("Checker unavailable. No score.")}
      worker.onmessage=({data})=>{
        if(active!==worker)return
        if(data.error||!Array.isArray(data.rows)||data.rows.length!==task.tests.length)
          return finish("Unsupported draft. No score.")
        const missed=[]
        task.tests.forEach(([input,expected],i)=>{
          const row=data.rows[i]
          if(!row||row.error||row.actual!==expected)missed.push(
            JSON.stringify(input)+" expected "+JSON.stringify(expected)+", got "+(!row||row.error?"an error":JSON.stringify(row.actual)))
        })
        finish("Original draft · "+(task.tests.length-missed.length)+"/"+task.tests.length+" passed."+
          (missed.length?" Missed "+missed.join(" · "):""),task.tests.length-missed.length)
      }
      worker.postMessage({source,cases:JSON.stringify(task.tests.map(([input,expected])=>({input,expected})))})
    }catch{finish("Checker unavailable. No score.")}
  }
  return {choice,load,clear,score,identify,record,resetScores}
}

// Reviewed summaries keyed to an unexpired guide. Never send fetched text.
const draftNotes=new Map(Object.entries({
  isolation:"For competing reservations, check availability and update stock in one serialized transaction. A pure decision cannot lock a database.",
  sqlite:"Bind SQLite query values using placeholders. Never interpolate user text into SQL.",
  unittest:"Keep test cases independent. Cover success, invalid input and boundary values.",
  node:"Keep Node test cases independent and include rejected inputs.",
  fetch:"Check response.ok before treating a resolved response as successful. HTTP errors can still resolve.",
  storage:"Browser storage persists across sessions. Keep sensitive data out of it.",
  text:"Treat user-provided text as plain data. Avoid interpreting it as markup.",
  rls:"Do not rely on client decisions for access control. Enforce row permissions at the database."
}))
function checkStandalone(path,source,instruction=""){
  const issues=[]
  if(path==="solution.js"){
    try{
      const tree=acorn.parse(source,{ecmaVersion:2023}),fn=tree.body[0]
      if(tree.body.length!==1||fn.type!=="FunctionDeclaration"||fn.id.name!=="solve"||fn.async||fn.generator||fn.params.length!==1||fn.params[0].name!=="data")
        issues.push("Return only function solve(data).")
      if(/\bintegers?\b/i.test(instruction)){
        const stack=[tree]
        let guard=false
        while(stack.length){
          const node=stack.pop(),c=node.callee
          if(node.type==="CallExpression"&&c?.type==="MemberExpression"&&c.object.name==="Number"&&["isInteger","isSafeInteger"].includes(c.property.name))guard=true
          for(const part of Object.values(node)){
            if(Array.isArray(part)){for(const item of part)if(item?.type)stack.push(item)}
            else if(part?.type)stack.push(part)
          }
        }
        if(!guard)issues.push("Review integer validation. No Number.isInteger or Number.isSafeInteger call found. Check fractional inputs explicitly.")
      }
      const findings=privacyReview({"app.js":source}).rows.filter(r=>r.file==="app.js")
      if(findings.length)issues.push("Remove unsupported operations and external or stored data.")
      if(!/\breturn\b/.test(source))issues.push("Return a result explicitly.")
    }catch{issues.push("Fix JavaScript syntax or reduce complexity.")}
  }else{
    if(!/^def solve\(data\):[ \t]*\r?\n/.test(source)||!/^ +return\b/m.test(source))
      issues.push("Use def solve(data) and an indented return.")
    if(source.trim().split("\n").slice(1).some(line=>line.trim()&&!/^ +/.test(line)))
      issues.push("Keep all logic inside solve with space indentation.")
    if(/\b(import|open|exec|compile|input|print|globals|locals|__\w+__)\b/.test(source))issues.push("Remove imports, I/O and dynamic operations.")
  }
  if(/\b(?:TODO|FIXME|NotImplementedError)\b/.test(source))issues.push("Complete all unfinished logic.")
  return issues
}
function draftFailure(response){
  return response?.failure==="format"
    ?"AKAI rejected the model output during file format checks. No code ran. No score."
    :"No usable draft received. See the coordinator message for details. No score."
}
function createFunctionDraft(el,{ask,model,busy,passages}){
  const path=el("soloPath"),goal=el("soloGoal"),guide=el("soloGuide"),consent=el("soloConsent")
  const send=el("soloSend"),result=el("soloResult"),repair=el("soloRepair"),review=el("soloReview")
  const evaluation=draftEvaluation(el)
  const run=el("evalBatch"),stop=el("evalStop"),output=el("evalBatchResult")
  const freeRoute="nvidia/nemotron-3.5-lightning:free"
  el("evalPreview").textContent=evaluationTasks.map(evaluationPrompt).join("\n\n")
  let running=false,attempted=false,batchId=0
  function stopBatch(){
    batchId++
    if(running)output.textContent+="\nStopped. No more prompts will be sent."
    running=false;stop.hidden=true
  }
  stop.onclick=()=>{stopBatch();sync()}
  run.onclick=async()=>{
    if(busy()||running||attempted||model()!==freeRoute)return
    if(!confirm("Send the three displayed fictional prompts to Nemotron via OpenRouter? Providers may log prompts. ₹0 only. No project data or retries. This run replaces the evaluation scores."))return
    const id=++batchId
    attempted=running=true;stop.hidden=false
    evaluation.clear();evaluation.resetScores();invalidate()
    output.textContent=""
    try{
      for(const task of evaluationTasks){
        if(id!==batchId||busy()||model()!==freeRoute)break
        output.textContent+=task.title+" · requesting once…\n"
        const response=await ask({action:"code",path:"solution.js",goal:evaluationPrompt(task),publicConsent:true,approvedModel:freeRoute},true,true)
        if(id!==batchId)return
        if(!response?.content||response.path!=="solution.js"){
          evaluation.record(task,freeRoute)
          output.textContent+="Stopped. "+draftFailure(response)
          break
        }
        await new Promise(resolve=>evaluation.score(task,response.content,freeRoute,resolve))
        if(id!==batchId)return
        output.textContent+=el("evalStatus").textContent+"\n"
      }
    }finally{
      if(id===batchId){running=false;stop.hidden=true;sync()}
    }
  }

  let lastPath="",signature="",approved="",issues=[],previous="",generation=0
  function sync(){
    const available=passages().filter(p=>p.expires>Date.now()&&draftNotes.has(p.id.split("-")[0]))
    const stamp=JSON.stringify(available.map(p=>[p.id,p.checked,p.expires]))
    if(signature!==stamp){
      signature=stamp;guide.replaceChildren();guide.add(new Option("No summary",""))
      for(const p of available)guide.add(new Option(p.title,p.id))
      guide.value="";approved=""
    }
    const hit=available.find(p=>p.id===guide.value)
    const note=hit?"\n\nPublic reference · "+hit.title+"\n"+draftNotes.get(hit.id.split("-")[0]):""
    const text=goal.value.trim()+note
    const token=JSON.stringify([path.value,text,model(),signature])
    if(token!==approved)consent.checked=false
    review.textContent=text
    el("soloRecipient").textContent=model()
    el("soloCount").textContent=text.length+" / 1500 characters · "+available.length+" eligible guides"
    run.disabled=busy()||running||attempted||model()!==freeRoute
    for(const field of [evaluation.load,evaluation.choice,path,goal,guide,consent,el("soloClear")])field.disabled=busy()||running
    guide.disabled=busy()||running||!available.length
    send.disabled=busy()||running||!consent.checked||!goal.value.trim()||text.length>1500||!["solution.js","solution.py"].includes(path.value)
    repair.disabled=busy()||running||!issues.length||path.value!==lastPath
    return token
  }
  function invalidate(){approved="";sync()}
  function reset(keepScores=false){
    if(keepScores!==true){stopBatch();output.textContent="";evaluation.resetScores()}
    evaluation.clear();generation++;issues=[];previous="";goal.value=guide.value=result.value="";path.value="solution.js"
    el("soloOutput").hidden=true;el("soloFindings").textContent="";invalidate()
  }
  consent.onchange=()=>{const checked=consent.checked,prior=review.textContent,recipient=el("soloRecipient").textContent;const token=sync();consent.checked=checked&&prior===review.textContent&&recipient===model();approved=consent.checked?token:"";sync()}
  evaluation.choice.onchange=()=>{evaluation.clear();invalidate()}
  evaluation.load.onclick=()=>{
    if(busy())return
    const task=evaluationTasks[Number(evaluation.choice.value)]
    if(!task||((goal.value||result.value)&&!confirm("Replace this function draft and its results with the selected public task?")))return
    reset(true)
    goal.value=evaluationPrompt(task)
    invalidate()
    el("evalStatus").textContent="Prompt ready. Review it below. Loading a task sends nothing."
  }
  goal.oninput=guide.onchange=()=>{evaluation.clear();invalidate()}
  path.onchange=goal.oninput
  el("soloClear").onclick=reset
  send.onclick=async()=>{
    sync()
    if(send.disabled)return
    const id=generation,body={action:"code",path:path.value,goal:review.textContent,publicConsent:true}
    approved="";consent.checked=false
    const task=evaluation.identify(body.path,body.goal),route=model()
    evaluation.clear()
    if(task)el("evalStatus").textContent="Waiting for a draft. No score yet."
    const response=await ask(body,true,!!task)
    if(id===generation&&task){
      if(response?.path===body.path&&typeof response.content==="string")
        evaluation.score(task,response.content,route)
      else {evaluation.record(task,route);el("evalStatus").textContent=draftFailure(response)}
    }
    if(id!==generation||!response||response.path!==body.path||typeof response.content!=="string")return
    lastPath=body.path;previous=goal.value.trim()
    result.value=response.content
    issues=checkStandalone(body.path,response.content,previous)
    el("soloFindings").textContent=lastPath+" · "+(issues.length?issues.join(" "):body.path==="solution.js"?"JavaScript parsed. Basic checks passed.":"Python format checks passed. Syntax was not compiled.")+" Behaviour is unverified. Review before use."
    el("soloOutput").hidden=false
    sync()
  }
  repair.onclick=()=>{
    if(repair.disabled)return
    const next=previous+"\nRevision request · "+issues.join(" ")
    if(next.length>1500){el("soloFindings").textContent="Shorten the instruction and describe the fix manually.";return}
    if(goal.value.trim()!==previous&&!confirm("Replace your edited instruction with the correction request?"))return
    goal.value=next;evaluation.clear();invalidate();goal.focus()
  }
  return {sync,reset,invalidate,get dirty(){return !!(goal.value||result.value)}}
}
