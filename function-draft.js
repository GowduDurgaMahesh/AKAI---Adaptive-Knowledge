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
function createFunctionDraft(el,{ask,model,busy,passages}){
  const path=el("soloPath"),goal=el("soloGoal"),guide=el("soloGuide"),consent=el("soloConsent")
  const send=el("soloSend"),result=el("soloResult"),repair=el("soloRepair"),review=el("soloReview")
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
    for(const field of [path,goal,guide,consent,el("soloClear")])field.disabled=busy()
    guide.disabled=busy()||!available.length
    send.disabled=busy()||!consent.checked||!goal.value.trim()||text.length>1500||!["solution.js","solution.py"].includes(path.value)
    repair.disabled=busy()||!issues.length||path.value!==lastPath
    return token
  }
  function invalidate(){approved="";sync()}
  function reset(){
    generation++;issues=[];previous="";goal.value=guide.value=result.value="";path.value="solution.js"
    el("soloOutput").hidden=true;el("soloFindings").textContent="";invalidate()
  }
  consent.onchange=()=>{const checked=consent.checked,prior=review.textContent,recipient=el("soloRecipient").textContent;const token=sync();consent.checked=checked&&prior===review.textContent&&recipient===model();approved=consent.checked?token:"";sync()}
  goal.oninput=guide.onchange=invalidate
  path.onchange=invalidate
  el("soloClear").onclick=reset
  send.onclick=async()=>{
    sync()
    if(send.disabled)return
    const id=generation,body={action:"code",path:path.value,goal:review.textContent,publicConsent:true}
    approved="";consent.checked=false
    const response=await ask(body,true)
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
    goal.value=next;invalidate();goal.focus()
  }
  return {sync,reset,invalidate,get dirty(){return !!(goal.value||result.value)}}
}
