// Match generated files exactly. Never forward file text, labels or user data.
function planIssue(kind,message){return Object.assign(new Error(message),{kind})}
function runtimePlan(files,design){
  if(!Array.isArray(design?.screens)||design.screens.length<2||design.screens.length>8||
    design.screens.some(s=>!Array.isArray(s?.items)||s.items.length<1||s.items.length>4||
      !["form","list","detail","success"].includes(s.layout)))throw planIssue("design","Unsupported screen or item count.")
  const behavior=behaviorPlan(design)
  if(behavior.reason)throw planIssue("unsupported",behavior.reason)
  const baseline=projectSource(design,true)
  for(const name of projectFiles)if(!files[name]?.trim()||files[name].length>100000)
    throw planIssue("files","Complete the four project files in Code first.")
  if(files["index.html"]!==baseline["index.html"]||
    (files["app.js"]!==baseline["app.js"]&&files["app.js"]!==projectSource(design)["app.js"]))
    throw planIssue("custom","Custom HTML or app.js detected. Only the unchanged AKAI template can run here.")
  const template=JSON.parse(baseline["index.html"].split('id="design-data">')[1].split("</script>")[0])
  const screens=template.screens.map(({layout,next,items},i)=>({
    title:"Screen "+i,layout,next,items:items.map((_,j)=>"Sample "+j),action:"Next",description:"Sample"
  }))
  if(screens.length<2||screens.length>8||screens.some((s,i)=>!Number.isInteger(s.next)||s.next<0||s.next>=screens.length||s.next===i))
    throw planIssue("design","Review screen links in Design.")
  if(behavior.kind==="race"){
    if(projectFiles.some(name=>files[name]!==baseline[name]))throw planIssue("custom","Game files differ from the verified source. Regenerate or test independently.")
    return {project:{brand:"Demo",screens,race:behavior},decisions:[]}
  }
  let table
  try{
    const tree=acorn.parse(files["rules.js"],{ecmaVersion:2023,locations:true})
    const fn=tree.body[0]
    if(fn.type==="FunctionDeclaration"&&fn.id.name==="decide"&&!fn.async&&!fn.generator&&fn.params.length===1)
      table=readDecisionTable(tree,fn)
  }catch{}
  if(!table)throw planIssue("rules","Unsupported rules.js. Use simple action and active checks with literal results.")
  return {project:{brand:"Demo",library:template.library,screens},decisions:table.map(row=>row.allowed)}
}

// Compare against the approved generator output, without mounting the page.
// A candidate must clear the failing checks and still support isolated testing.
function suggestPageRepair(files,design,tests){
  const failed=tests.filter(row=>row.state==="Fail")
  if(!failed.length)return null
  const path=failed[0].file
  if(!["index.html","style.css"].includes(path)||failed.some(row=>row.file!==path))return null
  try{
    const expected=projectSource(design)[path]
    const current=files[path]
    if(!current?.trim()||current.length>100000||expected.length>100000)return null
    const lines=current.split("\n"),reference=expected.split("\n")
    if(lines.length!==reference.length)return null
    let reason,kind
    if(path==="index.html"){
      const changes=reference.flatMap((line,i)=>lines[i]===line?[]:[i])
      if(changes.length!==1)return null
      const i=changes[0],line=reference[i],actual=lines[i]
      const link=line.match(/(?:href|src)="(style\.css|rules\.js|app\.js)"/)
      const next=line.match(/^\s*"next": (\d+),?$/)
      if(link&&actual.replace(/(href|src)="[\w.-]{1,100}"/,'$1="'+link[1]+'"')===line){
        kind="link"
        reason="Restore the local "+link[1]+" reference"
      }else if(next&&actual.replace(/("next": )-?\d+/,(_,key)=>key+next[1])===line){
        kind="navigation"
        reason="Restore the approved destination, screen "+(Number(next[1])+1)+","
      }else return null
      lines[i]=line
      reason+=" on line "+(i+1)+" of index.html."
    }else{
      if(!failed.some(row=>row.name==="CSS delimiters"))return null
      const changes=[]
      for(const [i,line] of reference.entries()){
        if(line.length!==lines[i].length+1)continue
        for(let j=0;j<line.length;j++){
          if("(){}".includes(line[j])&&line.slice(0,j)+line.slice(j+1)===lines[i]){
            changes.push(i);break
          }
        }
      }
      if(changes.length!==1)return null
      const i=changes[0]
      lines[i]=reference[i]
      kind="CSS"
      reason="Restore one missing brace or parenthesis on line "+(i+1)+" of style.css. The interaction test does not check appearance."
    }
    const value=lines.join("\n"),updated={...files,[path]:value}
    if(value.length>100000||inspectProject(updated,design).some(row=>row.state==="Fail"))return null
    runtimePlan(updated,design)
    return {path,value,kind,reason:reason+" All other lines stay unchanged."}
  }catch{return null}
}

// Static failures can prevent the sandbox from running at all. Only offer
// a single literal edit when the six supported decisions prove its scope.
function suggestLoanRepair(files,design){
  try{
    const before=runtimePlan(files,design)
    if(!before.project.library)return null
    const target=[true,false,false,true,...before.decisions.slice(4)]
    const wrong=target.flatMap((expected,i)=>expected===before.decisions[i]?[]:[i])
    if(wrong.length!==1)return null
    const i=wrong[0],source=files["rules.js"]
    const labels=["checkout of an available copy","checkout of a borrowed copy","return of an available copy","return of a borrowed copy"]
    const tree=acorn.parse(source,{ecmaVersion:2023,locations:true})
    const fn=tree.body[0],line=readDecisionTable(tree,fn)[i].line
    const matches=fn.body.body.filter(s=>s.loc.start.line<=line&&s.loc.end.line>=line)
    if(matches.length!==1)return null
    const statement=matches[0]
    let ret=statement.consequent||statement
    if(ret.type==="BlockStatement")ret=ret.body[0]
    if(ret.loc.start.line!==line)return null
    const token=ret.argument.properties.find(p=>(p.key.name??p.key.value)==="allowed").value
    if(token.value!==before.decisions[i])return null
    const value=source.slice(0,token.start)+String(target[i])+source.slice(token.end)
    if(value.length>100000)return null
    const after=runtimePlan({...files,"rules.js":value},design)
    if(after.decisions.every((decision,j)=>decision===target[j])){
      const change=target[i]?"Allow":"Block"
      return {path:"rules.js",kind:"loan",value,reason:change+" "+labels[i]+". Change allowed from "+token.value+" to "+target[i]+" on line "+token.loc.start.line+" of rules.js. The other five tested decisions stay unchanged. Review the message and keep any intentional restrictions."}
    }
  }catch{}
  return null
}

// Only propose an exception for a denial observed by the trusted frame.
// A shared reject branch may serve several states. Never change its return globally.
function suggestFlowFix(files,design,denied){
  if(![0,3,4,5].includes(denied))return null
  const before=runtimePlan(files,design)
  if(before.decisions[denied]!==false||(!before.project.library&&denied!==4))return null
  const source=files["rules.js"]
  const fn=acorn.parse(source,{ecmaVersion:2023}).body[0]
  const name=source.slice(fn.params[0].start,fn.params[0].end)
  const states=["checkout of an available copy","","","return of a borrowed copy","Continue with no active loan","Continue with an active loan"]
  const actions=["checkout","checkout","return","return","continue","continue"]
  // Both valid loan transitions must be enabled to clear the static library checks.
  const indexes=[denied]
  if(before.project.library)for(const i of [0,3])if(!before.decisions[i]&&!indexes.includes(i))indexes.push(i)
  const guards=indexes.map(i=>'  if ('+name+'.action === "'+actions[i]+'" && '+(i%2?'':'!')+name+'.active) return {allowed:true, message:""}')
  const at=fn.body.start+1
  const value=source.slice(0,at)+"\n"+guards.join("\n")+"\n"+source.slice(at)
  if(value.length>100000)return null
  const after=runtimePlan({...files,"rules.js":value},design)
  if(after.decisions.some((ok,i)=>ok!==(indexes.includes(i)||before.decisions[i])))return null
  return {value,reason:"rules.js blocked "+states[denied]+". Allow "+indexes.map(i=>states[i]).join(" and ")+". All other decisions stay unchanged."}
}

function createRuntime(el,designer,coder,busy,open,notify=()=>{}){
  const start=el("runtimeStart"),stop=el("runtimeStop"),status=el("runtimeState"),results=el("runtimeResults")
  const fix=el("flowFix"),preview=el("previewFlowFix"),note=el("flowProposal")
  let issue="",active=null,version=null,suggestion=null,passed=false
  function resetFix(){
    suggestion=null;fix.hidden=true;el("flowCause").textContent=""
  }
  function dispose(){
    if(!active)return
    clearTimeout(active.timer)
    active.port.close()
    active.frame.remove()
    active=null
  }
  function sync(){
    if(!coder.pending){note.hidden=true;note.textContent=""}
    const locked=busy()||!designer.approved||coder.stale||coder.pending
    if(version!==null&&(version!==coder.version||!designer.approved||coder.stale||coder.pending)){
      dispose();resetFix();issue="";passed=false;version=null;results.replaceChildren()
      status.textContent="Project changed. Run a new test after approval."
    }
    if(version===null)status.textContent=locked?"Approve a design and resolve pending changes first.":"Ready for a local test. Prepare all four files in Code."
    preview.disabled=locked||!!active||!suggestion
    start.disabled=locked||!!active
    stop.hidden=!active
    el("runtimeReview").disabled=locked||!!active
  }
  function finish(text,kind=""){
    issue=kind
    dispose();status.textContent=text;sync();notify()
  }
  stop.onclick=()=>finish("Stopped. Temporary data cleared.","stopped")
  el("runtimeReview").onclick=()=>{if(!busy()){open("code");el("repairRun").click()}}
  preview.onclick=()=>{
    sync()
    if(preview.disabled)return
    const {value,reason,failure}=suggestion
    const from=version
    open("code")
    coder.preview("rules.js",value,()=>{
      if(coder.version!==from+1||!designer.approved||coder.stale)return
      open("testing")
      run("Previously blocked at "+failure+" · Retest · ")
      el("runtimeBox").scrollIntoView?.({block:"center"})
    })
    if(coder.pending){
      note.textContent=reason+" Applying this proposal reruns the sandbox once. You can undo it in Code."
      note.hidden=false
    }
  }
  start.onclick=()=>run()
  function run(prefix=""){
    sync()
    if(start.disabled)return
    issue="";passed=false;notify("start");resetFix();results.replaceChildren()
    version=coder.version
    let plan
    try{plan=runtimePlan(coder.snapshot(),designer.value)}
    catch(error){finish("Skipped. "+error.message,error.kind||"unsupported");return}
    status.textContent=prefix+"Testing screen interactions locally…"
    try{
      const frame=document.createElement("iframe")
      frame.hidden=true
      frame.setAttribute("sandbox","allow-scripts")
      frame.referrerPolicy="no-referrer"
      frame.title="Temporary AKAI test"
      const {port1,port2}=new MessageChannel()
      active={frame,port:port1,timer:setTimeout(()=>finish("Timed out. Retry or check browser restrictions.","timeout"),8000)}
      sync();notify()
      port1.onmessage=({data})=>{
        sync()
        if(active?.frame!==frame)return
        if(!Array.isArray(data?.steps)||data.steps.length>160||data.steps.some(s=>typeof s!=="string"||s.length>80)||
          typeof data.failure!=="string"||(!data.failure&&(data.denied!==null||
          data.steps[0]!=="startup"||!data.steps.includes("coverage")||data.steps.at(-1)!=="fresh session"||
          !plan.project.screens.every((_,i)=>data.steps.includes("screen "+(i+1)))))){
          finish("Incomplete test result. Run the flow test again.","incomplete")
          return
        }
        if(!data.failure&&plan.project.race){
          const required=["entry","three sixes","capture","safe square","exact finish","restart",
            ...Array.from({length:plan.project.race.pieces},(_,i)=>"finish piece "+(i+1))]
          if(!required.every(name=>data.steps.includes(name))){
            finish("Incomplete game results. Rerun the match.","incomplete")
            return
          }
        }
        for(const step of data.steps){
          const item=document.createElement("li")
          item.textContent="Passed · "+step
          results.append(item)
        }
        if(data.failure){
          const hint=plan.project.race?"Game behavior failed. Check the reported step before release.":data.failure==="coverage"?"Check that all screens are reachable.":"Check screen links, list items and the matching action in rules.js."
          try{
            const change=suggestFlowFix(coder.snapshot(),designer.value,data.denied)
            if(change){
              suggestion={...change,failure:data.failure}
              el("flowCause").textContent=change.reason
              fix.hidden=false
            }
          }catch{resetFix()}
          finish(prefix+"Failed at "+data.failure+". "+(suggestion?"A rule change is available for review.":hint),suggestion?"proposal":data.failure==="coverage"?"coverage":"interaction")
        }else{
          passed=true
          finish(prefix+data.steps.length+" interactions and checks passed · temporary data cleared.")
        }
      }
      frame.onload=()=>{
        if(active?.frame===frame)frame.contentWindow.postMessage(plan,"*",[port2])
      }
      frame.src="./runtime.html?v=5"
      el("runtimeBox").append(frame)
    }catch{finish("Test unavailable in this browser. Use static checks.","unavailable")}
  }
  sync()
  return {sync,get issue(){return issue},run:()=>run(),get running(){return !!active},
    get passed(){return passed&&!active&&version===coder.version&&designer.approved&&!coder.pending&&!coder.stale}}
}
