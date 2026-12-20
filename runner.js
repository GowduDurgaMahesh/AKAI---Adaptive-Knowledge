// Only the fixed generator runs here. The parent sends synthetic data and six booleans.
if(window.parent!==window && self.origin==="null"){
  window.addEventListener("message",event=>{
    if(event.source!==parent||event.origin!==location.origin||!event.ports[0])return
    const port=event.ports[0], {project,decisions}=event.data
    const steps=[]
    let pending="startup",denied=null
    function finish(failure){
      port.postMessage({steps,failure,denied})
      port.close()
    }
    try{
      document.getElementById("design-data").textContent=JSON.stringify(project)
      decide=({action,active})=>{
        const index=["checkout","return","continue"].indexOf(action)*2+Number(active)
        if(decisions[index]===false)denied=index
        return {allowed:decisions[index]===true,message:""}
      }
      runProject(null)
      const root=document.getElementById("app")
      function check(ok){
        if(!ok)throw Error()
        steps.push(pending)
      }
      const screen=i=>root.querySelector("h1")?.textContent===project.screens[i].title
      check(screen(0))
      function move(i,step){
        pending=step
        const s=project.screens[i]
        for(const input of root.querySelectorAll("input")){
          input.value="Sample"
          input.dispatchEvent(new Event("input"))
        }
        const button=root.querySelector(s.layout==="list"?".item":".primary")
        if(!button||button.disabled)throw Error()
        button.click()
        check(screen(s.next))
        return s.next
      }
      move(0,"forward")
      pending="back"
      root.querySelector(".back").click()
      check(screen(0))
      let i=0
      const visited=new Set()
      while(!visited.has(i)){
        visited.add(i)
        i=move(i,"screen "+(i+1))
        if(project.library&&i===2){
          pending="checkout"
          check(root.querySelector("p").textContent==="Checked out")
        }
      }
      pending="coverage"
      check(visited.size===project.screens.length)
      if(project.library){
        move(0,"reopen")
        pending="loan state"
        check(root.querySelector(".primary").textContent==="Return copy")
        move(1,"return")
        pending="availability"
        check(root.querySelector("p").textContent==="Available")
        move(2,"catalogue")
        pending="reset"
        check(root.querySelector(".item").textContent.endsWith(" · Available"))
      }
      finish("")
    }catch{finish(pending)}
  },{once:true})
}
