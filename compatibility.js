// One isolated, noninteractive frame at a time. Results never approve a release.
function createCompatibility(el){
  const run=el("sampleChecks"),stop=el("stopChecks"),state=el("sampleStatus"),list=el("sampleResults")
  let active=null,passed=0,total=0
  function dispose(){
    if(!active)return
    clearTimeout(active.timer)
    active.port.close()
    active.frame.remove()
    active=null
  }
  function reset(){
    dispose();passed=total=0;list.replaceChildren()
    run.disabled=false;stop.hidden=true
    state.textContent="Ready to check six fictional journeys."
  }
  function start(width){
    const frame=document.createElement("iframe")
    frame.setAttribute("sandbox","allow-scripts")
    frame.setAttribute("aria-hidden","true")
    frame.tabIndex=-1
    frame.width=String(width);frame.height="1000"
    frame.className="sampleViewport";frame.referrerPolicy="no-referrer"
    frame.title="Temporary sample layout checks"
    const {port1,port2}=new MessageChannel()
    function complete(data){
      if(active?.frame!==frame)return
      dispose()
      const valid=data?.width===width&&Array.isArray(data.results)&&data.results.length===3&&
        data.results.every(x=>typeof x==="string"&&x.length<=70)
      for(const [i,name] of ["Portfolio","Inventory form","Book return"].entries()){
        const result=valid?data.results[i]:"No complete result"
        const item=document.createElement("li")
        total++
        if(result==="pass")passed++
        item.textContent=name+" · "+width+" px · "+(result==="pass"?"Passed":"Check failed · "+result)
        list.append(item)
      }
      if(width===360)return start(1280)
      state.textContent=passed+" of "+total+" sample journeys passed. Temporary frames removed."
      run.disabled=false;stop.hidden=true
    }
    active={frame,port:port1,timer:setTimeout(()=>complete(null),12000)}
    port1.onmessage=e=>complete(e.data)
    frame.onload=()=>{if(active?.frame===frame)frame.contentWindow.postMessage(width,"*",[port2])}
    frame.src="./compatibility.html?v=1"
    state.textContent="Checking "+width+" px layouts…"
    el("samplePanel").append(frame)
  }
  run.onclick=()=>{
    if(active)return
    reset();run.disabled=true;stop.hidden=false
    start(360)
  }
  stop.onclick=()=>{reset();state.textContent="Stopped. Temporary frames removed."}
  window.addEventListener("pagehide",reset)
  reset()
  return {reset}
}
