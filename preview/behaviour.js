function createBehaviour(el){
  const source=el("probeSource"),cases=el("probeCases"),run=el("probeRun"),stop=el("probeStop")
  const status=el("probeStatus"),list=el("probeList"),fix=el("probeFix")
  let worker=null,timer
  function dispose(){
    clearTimeout(timer);worker?.terminate();worker=null
    stop.hidden=true;run.disabled=!source.value.trim()||!cases.value.trim()
  }
  function change(){
    dispose();status.textContent="";list.replaceChildren()
    fix.hidden=true;el("probeCode").textContent=""
  }
  function reset(){source.value=cases.value="";change()}
  source.oninput=cases.oninput=change
  el("probeClear").onclick=reset
  stop.onclick=()=>{change();status.textContent="Stopped. Worker removed."}
  el("probeSample").onclick=()=>{
    if((source.value||cases.value)&&!confirm("Replace your local test input and cases with the BookNest sample?"))return
    source.value=`function solve(data) {
  if (!Array.isArray(data)) return 0
  var count = 0
  for (var i = 0; i < data.length; i++) {
    var code = data[i]
    if (typeof code === 'number' && code >= 200 && code < 300) count++
  }
  return count
}`
    cases.value=JSON.stringify([[[200,201,404],2],[[200.5],0],[[199,200,299,300],2],[["200",null,true],0],[[],0],[null,0],[[204,299.9,503],1]].map(([input,expected])=>({input,expected})),null,1)
    change()
  }
  el("probeLoad").onclick=()=>{
    const text=el("soloResult").value
    if(!text.trim().startsWith("function")){status.textContent="Draft a JavaScript function first, or paste one below.";return}
    if(source.value&&source.value!==text&&!confirm("Replace the local test input with your latest JavaScript draft?"))return
    source.value=text;change()
  }
  run.onclick=()=>{
    if(worker||run.disabled)return
    change()
    try{
      const current=worker=new Worker("./solve-worker.js?v=1")
      run.disabled=true;stop.hidden=false;status.textContent="Checking the draft locally…"
      function fail(message){if(current===worker){change();status.textContent=message}}
      timer=setTimeout(()=>fail("Timed out. Reduce the function or test cases."),5000)
      current.onerror=()=>fail("Worker unavailable. No result verified.")
      current.onmessage=({data})=>{
        if(worker!==current)return
        if(data.error)return fail(data.error)
        dispose()
        const passed=data.rows.filter(r=>r.ok).length
        status.textContent="Original · "+passed+"/"+data.rows.length+" passed"+(data.after?" · Proposed fix · "+data.after.length+"/"+data.after.length+" passed":"")
        data.rows.forEach((r,i)=>{
          const item=document.createElement("li")
          item.textContent=(r.ok?"Pass":"Fail")+" · Expected "+JSON.stringify(r.expected)+" · Actual "+(r.error?"unsupported result":JSON.stringify(r.actual))+(data.after?" · Retest "+JSON.stringify(data.after[i].actual):"")
          list.append(item)
        })
        if(data.fixed){fix.hidden=false;el("probeCode").textContent=data.fixed}
      }
      current.postMessage({source:source.value,cases:cases.value})
    }catch{change();status.textContent="Unable to start local tests."}
  }
  reset()
  return {reset,get dirty(){return !!(source.value||cases.value)}}
}
