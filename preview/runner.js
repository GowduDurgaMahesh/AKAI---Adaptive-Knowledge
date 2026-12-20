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
      function move(i,step,choice=0){
        pending=step
        const s=project.screens[i]
        for(const [j,input] of Array.from(root.querySelectorAll("input")).entries()){
          input.value="Sample "+i+"-"+j
          input.dispatchEvent(new Event("input"))
        }
        const button=s.layout==="list"?root.querySelectorAll(".item")[choice]:root.querySelector(".primary")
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
        const current=project.screens[i]
        if(current.layout==="list"){
          pending="list size "+(i+1)
          check(root.querySelectorAll(".item").length===current.items.length)
          for(let j=0;j<current.items.length;j++){
            const next=move(i,"list "+(i+1)+" item "+(j+1),j)
            if(project.screens[next].layout!=="list"){
              pending="selected item "+(j+1)
              check(root.querySelector(".selection")?.textContent===current.items[j])
            }
            pending="back from item "+(j+1)
            root.querySelector(".back").click()
            check(screen(i))
          }
        }
        if(current.layout==="form"){
          move(i,"submit form "+(i+1))
          pending="restore form "+(i+1)
          root.querySelector(".back").click()
          const inputs=Array.from(root.querySelectorAll("input"))
          check(screen(i)&&inputs.length===current.items.length&&inputs.every((field,j)=>
            field.value==="Sample "+i+"-"+j&&field.maxLength===200&&field.autocomplete==="off"))
        }
        i=move(i,"screen "+(i+1))
        if(project.library&&i===2){
          pending="checkout"
          check(root.querySelector("p").textContent==="Checked out")
        }
      }
      pending="coverage"
      check(visited.size===project.screens.length)
      if(project.library){
        const copies=project.screens[0].items
        const inventory=borrowed=>Array.from(root.querySelectorAll(".item")).every((item,j)=>
          item.textContent===copies[j]+" · "+(borrowed.includes(j)?"Checked out":"Available"))&&
          root.querySelectorAll(".item").length===copies.length
        pending="first loan isolated"
        check(inventory([0]))
        if(copies.length>1){
          move(0,"select second copy",1)
          move(1,"borrow second copy")
          move(2,"two loans")
          pending="independent loans"
          check(inventory([0,1]))
          move(0,"reopen second copy",1)
          move(1,"return second copy")
          move(2,"first loan retained")
          pending="return isolated"
          check(inventory([0]))
        }
        move(0,"reopen")
        pending="loan state"
        check(root.querySelector(".primary").textContent==="Return copy")
        move(1,"return")
        pending="availability"
        check(root.querySelector("p").textContent==="Available")
        move(2,"catalogue")
        pending="reset"
        check(inventory([]))
      }
      if(project.library){
        // Change the synthetic inventory after rendering, before the stale click.
        let records=[],writes=0
        const key=JSON.stringify([0,0,project.screens[0].items[0]])
        runProject(()=>({read:()=>records.slice(),save:()=>{writes++}}))
        move(0,"prepare stale checkout")
        records=[key]
        pending="stale checkout rejected"
        root.querySelector(".primary").click()
        check(screen(1)&&writes===0&&records[0]===key)
        runProject(()=>({read:()=>records.slice(),save:()=>{writes++}}))
        move(0,"prepare stale return")
        records=[]
        pending="stale return rejected"
        root.querySelector(".primary").click()
        check(screen(1)&&writes===0&&!records.length)
        denied=null
        runProject(()=>({read(){throw Error()},save(){writes++}}))
        move(0,"storage unavailable")
        move(1,"temporary checkout")
        pending="storage fallback"
        check(writes===0&&root.querySelector("p").textContent==="Checked out"&&
          document.getElementById("status").textContent.includes("Storage unavailable"))
      }
      pending="fresh session"
      runProject(null)
      check(screen(0)&&!root.querySelector(".back")&&!root.querySelector(".selection")&&
        Array.from(root.querySelectorAll("input")).every(field=>field.value==="")&&
        (!project.library||Array.from(root.querySelectorAll(".item")).every(item=>item.textContent.endsWith(" · Available"))))
      finish("")
    }catch{finish(pending)}
  },{once:true})
}
