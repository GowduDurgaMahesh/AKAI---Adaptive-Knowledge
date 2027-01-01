// Render only the bundled templates in a unique-origin sandbox. Never evaluate project files.
if(parent!==window&&self.origin==="null"){
  function start(event){
    if(event.source!==parent||event.origin!==location.origin||!event.ports[0])return
    window.removeEventListener("message",start)
    const port=event.ports[0]
    try{
      const design=event.data
      const plan=behaviorPlan(design)
      if(!["teal","rust","indigo","blue"].includes(design.accent))throw Error()
      const project={brand:design.brand,screens:design.screens,conditions:plan.conditions,cart:plan.products,library:plan.kind==="loan"}
      document.getElementById("appearance").textContent=projectSource(design,true)["style.css"]+
        " body{margin:0;padding:8px}main{margin:0 auto;padding:14px;max-width:100%;box-sizing:border-box}h1{font-size:1.35rem;margin:8px 0}input{min-width:0}#status{margin:8px;overflow-wrap:anywhere} @media(max-width:420px){main p{margin:6px 0 12px}.actions:not(:empty){margin-top:12px;gap:6px}.actions button{width:auto;padding:8px 10px}.rows input{padding:8px 10px;margin-top:2px}}"
      if(plan.kind==="workflow")runLocalFlow(project)
      else if(plan.kind==="cart")runCart(project)
      else if(plan.kind==="race")playRace(project,raceRules(plan))
      else if(["loan","navigation"].includes(plan.kind)){
        document.getElementById("design-data").textContent=JSON.stringify(project)
        runProject(null)
      }else throw Error()
      port.postMessage(true)
    }catch{port.postMessage(false)}
    finally{port.close()}
  }
  window.addEventListener("message",start)
}
