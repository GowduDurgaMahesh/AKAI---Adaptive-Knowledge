// Match generated files exactly. Never forward file text, labels or user data.
function runtimePlan(files,design){
  const baseline=projectSource(design,true)
  for(const name of projectFiles)if(!files[name]?.trim()||files[name].length>100000)
    throw Error("Complete the four project files in Code first.")
  if(files["index.html"]!==baseline["index.html"]||
    (files["app.js"]!==baseline["app.js"]&&files["app.js"]!==projectSource(design)["app.js"]))
    throw Error("Custom HTML or app.js detected. Only the unchanged AKAI template can run here.")
  const template=JSON.parse(baseline["index.html"].split('id="design-data">')[1].split("</script>")[0])
  const screens=template.screens.map(({layout,next,items},i)=>({
    title:"Screen "+i,layout,next,items:items.map((_,j)=>"Sample "+j),action:"Next",description:"Sample"
  }))
  if(screens.length<2||screens.length>8||screens.some((s,i)=>!Number.isInteger(s.next)||s.next<0||s.next>=screens.length||s.next===i))
    throw Error("Review screen links in Design.")
  let table
  try{
    const tree=acorn.parse(files["rules.js"],{ecmaVersion:2023,locations:true})
    const fn=tree.body[0]
    if(fn.type==="FunctionDeclaration"&&fn.id.name==="decide"&&!fn.async&&!fn.generator&&fn.params.length===1)
      table=readDecisionTable(tree,fn)
  }catch{}
  if(!table)throw Error("Unsupported rules.js. Use simple action and active checks with literal results.")
  return {project:{brand:"Demo",library:template.library,screens},decisions:table.map(row=>row.allowed)}
}

function createRuntime(el,designer,coder,busy,open){
  const start=el("runtimeStart"),stop=el("runtimeStop"),status=el("runtimeState"),results=el("runtimeResults")
  let active=null,version=null
  function dispose(){
    if(!active)return
    clearTimeout(active.timer)
    active.port.close()
    active.frame.remove()
    active=null
  }
  function sync(){
    const locked=busy()||!designer.approved||coder.stale||coder.pending
    if(version!==null&&(version!==coder.version||!designer.approved||coder.stale||coder.pending)){
      dispose();version=null;results.replaceChildren()
      status.textContent="Project changed. Run a new test after approval."
    }
    if(version===null)status.textContent=locked?"Approve a design and resolve pending changes first.":"Ready for a local test. Prepare all four files in Code."
    start.disabled=locked||!!active
    stop.hidden=!active
    el("runtimeReview").disabled=locked||!!active
  }
  function finish(text){
    dispose();status.textContent=text;sync()
  }
  stop.onclick=()=>finish("Stopped. Temporary data cleared.")
  el("runtimeReview").onclick=()=>{if(!busy()){open("code");el("repairRun").click()}}
  start.onclick=()=>{
    sync()
    if(start.disabled)return
    results.replaceChildren()
    version=coder.version
    let plan
    try{plan=runtimePlan(coder.snapshot(),designer.value)}
    catch(error){finish("Skipped. "+error.message);return}
    status.textContent="Testing screen interactions locally…"
    try{
      const frame=document.createElement("iframe")
      frame.hidden=true
      frame.setAttribute("sandbox","allow-scripts")
      frame.referrerPolicy="no-referrer"
      frame.title="Temporary AKAI test"
      const {port1,port2}=new MessageChannel()
      active={frame,port:port1,timer:setTimeout(()=>finish("Timed out. Retry or check browser restrictions."),8000)}
      sync()
      port1.onmessage=({data})=>{
        sync()
        if(active?.frame!==frame)return
        for(const step of data.steps){
          const item=document.createElement("li")
          item.textContent="Passed · "+step
          results.append(item)
        }
        if(data.failure){
          const hint=data.failure==="coverage"?"Check that all screens are reachable.":"Check screen links, list items and the matching action in rules.js."
          finish("Failed at "+data.failure+". "+hint)
        }else finish(data.steps.length+" interactions and checks passed · temporary data cleared.")
      }
      frame.onload=()=>{
        if(active?.frame===frame)frame.contentWindow.postMessage(plan,"*",[port2])
      }
      frame.src="./runtime.html?v=1"
      el("runtimeBox").append(frame)
    }catch{finish("Test unavailable in this browser. Use static checks.")}
  }
  sync()
  return {sync}
}
