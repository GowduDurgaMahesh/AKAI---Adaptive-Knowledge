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
      if(project.localFlow){
        const app=document.getElementById("app"),screens=project.screens
        const all=selector=>Array.from(app.querySelectorAll(selector))
        const click=selector=>app.querySelector(selector).click()
        const on=i=>app.querySelector("h1")?.textContent===screens[i].title
        function verify(step,ok){
          pending=step
          if(!ok)throw Error()
          steps.push(step)
        }
        runLocalFlow(project)
        verify("startup",on(0)&&!app.querySelector(".back"))
        if(project.conditions?.length){
          // Rotate each list independently through its options and revisit the first.
          // Each form depends on just one earlier unconditional choice.
          const visited=new Set(),previous=new Set()
          for(let pass=0;pass<5;pass++){
            const expected=[],route=[],choices=[]
            pending="branch "+(pass+1)
            for(const [i,s] of screens.entries()){
              const rule=project.conditions.find(r=>r.step===i)
              if(rule&&choices[rule.source]!==rule.option)continue
              if(!on(i))throw Error()
              visited.add(i)
              if(s.layout==="success")break
              route.push(i)
              if(s.layout==="list"){
                const option=pass%s.items.length
                choices[i]=option
                expected.push(s.items[option])
                all(".item")[option].click()
              }else{
                const inputs=all("input")
                if(inputs.length!==s.items.length)throw Error()
                if(!previous.has(i)){
                  if(inputs.some(f=>f.value))throw Error()
                  click(".primary")
                  if(!on(i)||!app.querySelector('[aria-invalid="true"]'))throw Error()
                }
                inputs.forEach((f,j)=>{
                  const {label,type}=flowField(s.items[j])
                  if(f.type!==type||!f.required)throw Error()
                  f.value=type==="email"?"test"+pass+"@example.invalid":String(100*pass+10*i+j)
                  f.dispatchEvent(new Event("input"))
                  expected.push(label+" · "+f.value)
                })
                click(".primary")
              }
            }
            if(JSON.stringify(all(".answer").map(n=>n.textContent))!==JSON.stringify(expected))throw Error()
            previous.clear()
            if(pass<4)for(const i of route.reverse()){
              click(".back")
              if(!on(i))throw Error()
              previous.add(i)
            }
            steps.push(pending)
          }
          for(let i=0;i<screens.length;i++)verify("screen "+(i+1),visited.has(i))
          verify("coverage",on(screens.length-1))
          click(".primary")
          verify("fresh session",on(0)&&!app.querySelector('.back,[aria-pressed="true"]')&&all("input").every(f=>!f.value))
          finish("")
          return
        }
        const expected=[],saved=[]
        for(const [i,s] of screens.entries()){
          verify("screen "+(i+1),on(i))
          if(s.layout==="success")break
          if(s.layout==="list"){
            pending="choices "+(i+1)
            const choices=all(".item")
            verify(pending,choices.length===s.items.length&&choices.every((b,j)=>b.textContent===s.items[j]))
            choices.at(-1).click()
            expected.push(s.items.at(-1))
          }else{
            pending="required fields "+(i+1)
            click(".primary")
            const fields=all("input")
            verify(pending,on(i)&&!!app.querySelector('[aria-invalid="true"]')&&fields.length===s.items.length)
            saved[i]=fields.map((field,j)=>{
              const info=flowField(s.items[j])
              if(field.type!==info.type||!field.required)throw Error()
              const value=info.type==="email"?"demo"+j+"@example.invalid":info.type==="number"?String(10+i+j):"Value "+i+"-"+j
              field.value=value
              field.dispatchEvent(new Event("input"))
              expected.push(info.label+" · "+value)
              return value
            })
            click(".primary")
          }
        }
        const matches=()=>JSON.stringify(all(".answer").map(p=>p.textContent))===JSON.stringify(expected)
        verify("workflow summary",matches())
        for(let i=screens.length-2;i>=0;i--){
          pending="restore step "+(i+1)
          click(".back")
          verify(pending,on(i)&&(saved[i]?JSON.stringify(all("input").map(f=>f.value))===JSON.stringify(saved[i]):
            app.querySelector('[aria-pressed="true"]')?.textContent===screens[i].items.at(-1)))
        }
        for(const s of screens.slice(0,-1)){
          if(s.layout==="list")all(".item").at(-1).click()
          else click(".primary")
        }
        verify("coverage",matches())
        click(".primary")
        verify("fresh session",on(0)&&!app.querySelector('.back,[aria-pressed="true"]')&&all("input").every(f=>!f.value))
        finish("")
        return
      }
      if(project.cart){
        const app=document.getElementById("app")
        function verify(step,ok){pending=step;if(!ok)throw Error();steps.push(step)}
        const click=selector=>app.querySelector(selector).click()
        const total=price=>app.querySelector(".total").textContent==="Total ₹"+price
        const screen=i=>app.querySelector("h1").textContent===project.screens[i].title
        runCart(project)
        verify("startup",screen(0)&&app.querySelector(".primary").disabled&&total("0.00"))
        verify("screen 1",screen(0))
        click("#add0");click("#add1");click(".primary")
        verify("screen 2",screen(1))
        click("#increase0")
        verify("cart quantities",screen(1)&&total("32.75"))
        click("#decrease0");click("#decrease1")
        verify("remove item",total("10.50")&&!app.querySelector("#increase1"))
        click("#decrease0")
        verify("empty cart",app.querySelector(".primary").disabled&&total("0.00"))
        click(".back")
        verify("back to products",screen(0))
        pending="all catalogue items"
        for(let i=0;i<project.cart.length;i++)click("#add"+i)
        click(".primary")
        const sum=project.cart.reduce((n,item)=>n+item.price,0)
        verify(pending,app.querySelectorAll(".item").length===project.cart.length&&total((sum/100).toFixed(2))&&
          project.cart.every(({name,price},i)=>app.querySelectorAll(".item strong")[i].textContent===name+" × 1 · ₹"+(price/100).toFixed(2)))
        for(let i=0;i<project.cart.length;i++)click("#decrease"+i)
        click(".back")
        click("#add1");click(".primary");click(".back");click("#add0");click(".primary")
        verify("checkout total",screen(1)&&total("22.25"))
        click(".primary")
        verify("screen 3",screen(2))
        verify("coverage",screen(2)&&total("22.25")&&!app.querySelector(".increase")&&app.querySelectorAll(".item").length===2)
        click(".primary")
        verify("fresh session",screen(0)&&total("0.00")&&app.querySelector(".primary").disabled)
        finish("")
        return
      }
      if(project.race){
        const config=project.race
        if(!Number.isInteger(config.players)||config.players<2||config.players>4||
           !Number.isInteger(config.pieces)||config.pieces<1||config.pieces>4)throw Error()
        const engine=raceRules(config),root=document.getElementById("app")
        function verify(name,condition){
          pending=name
          if(!condition)throw Error()
          steps.push(name)
        }
        const s=engine.start(),fire=(action,n)=>engine.dispatch(s,action,n)
        verify("startup",s.winner===null&&s.positions.every(row=>row.every(n=>n===-1)))
        verify("entry",fire("roll",6)&&!fire("roll",6)&&!fire("move",-1)&&fire("move",0)&&s.positions[0][0]===0&&s.seat===0)
        verify("three sixes",fire("roll",6)&&fire("move",0)&&fire("roll",6)&&s.seat===1&&!s.roll)
        const offset=52-13*engine.seats[1]
        s.seat=0;s.positions[0][0]=4;s.positions[1][0]=offset+5
        verify("capture",fire("roll",1)&&fire("move",0)&&s.positions[1][0]===-1&&s.seat===0)
        s.positions[1][0]=offset+8
        verify("safe square",fire("roll",3)&&fire("move",0)&&s.positions[1][0]===offset+8&&s.seat===1)
        s.positions[1].fill(57);s.positions[1][0]=56
        verify("exact finish",fire("roll",2)&&s.positions[1][0]===56&&!s.roll&&s.winner===null)
        let pip=1
        const screen=i=>root.querySelector("h1")?.textContent===project.screens[i].title
        function click(selector){
          const button=root.querySelector(selector)
          if(!button||button.disabled)throw Error()
          button.click()
        }
        playRace(project,engine,()=>pip)
        verify("screen 1",screen(0))
        click(".primary")
        verify("screen 2",screen(1)&&root.querySelectorAll(".piece").length===config.pieces*config.players)
        // Red enters on six, advances 11 x 5 and finishes with 2. Rivals cannot enter.
        pending="complete match"
        for(let i=0;i<config.pieces;i++){
          for(const n of [6,...Array(11).fill(5),2]){
            pip=n
            click(".primary")
            if(!screen(1)||!root.querySelector(".move"))throw Error()
            click(".move")
            if(n===6||screen(2))continue
            for(let j=1;j<config.players;j++){
              pip=1;click(".primary")
              if(!screen(1)||root.querySelector(".move"))throw Error()
            }
          }
          verify("finish piece "+(i+1),i===config.pieces-1?screen(2):screen(1)&&root.querySelectorAll(".piece").length===config.players*config.pieces-i-1)
        }
        verify("screen 3",screen(2)&&root.textContent.includes("Red wins!"))
        verify("coverage",!root.querySelector(".move"))
        click(".primary")
        verify("restart",screen(0))
        click(".primary")
        verify("fresh session",screen(1)&&root.querySelectorAll(".yard .piece").length===config.players*config.pieces)
        finish("")
        return
      }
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
      if(project.library){
        let saved=[],writes=0
        const store=()=>({read:()=>saved.slice(),save:items=>{writes++;saved=items.slice()}})
        const copy=project.screens[0].items.length-1
        const label=project.screens[0].items[copy]
        const key=JSON.stringify([0,copy,label])
        runProject(store)
        move(0,"select for persistence",copy)
        move(1,"save checkout")
        pending="checkout write"
        check(writes===1&&saved.length===1&&saved[0]===key)
        runProject(store)
        pending="reload checkout"
        check(screen(0)&&root.querySelectorAll(".item")[copy]?.textContent===label+" · Checked out")
        move(0,"select saved loan",copy)
        pending="restore return action"
        check(root.querySelector(".primary")?.textContent==="Return copy")
        move(1,"save return")
        runProject(store)
        pending="reload return"
        check(screen(0)&&writes===2&&!saved.length&&root.querySelectorAll(".item")[copy]?.textContent===label+" · Available")
        runProject(()=>({read:()=>[],save(){throw Error()}}))
        move(0,"select before write failure")
        move(1,"checkout during write failure")
        pending="write fallback"
        check(root.querySelector("p")?.textContent==="Checked out"&&document.getElementById("status").textContent.includes("Storage unavailable"))
        move(2,"temporary catalogue")
        pending="temporary loan retained"
        check(root.querySelector(".item")?.textContent===project.screens[0].items[0]+" · Checked out")
      }else{
        // Replay the complete route with distinct field values and the final list option.
        runProject(null)
        const trail=[],answers=[]
        let at=0
        for(let n=0;n<project.screens.length;n++){
          const s=project.screens[at]
          pending="replay screen "+(at+1)
          const fields=Array.from(root.querySelectorAll("input"))
          if(!screen(at)||fields.length!==(s.layout==="form"?s.items.length:0))throw Error()
          const values=fields.map((field,j)=>{
            const value=("Δ <sample> & "+at+"-"+j).padEnd(200,"x")
            field.value=value
            field.dispatchEvent(new Event("input"))
            answers.push(s.items[j]+" · "+value)
            return value
          })
          trail.push({at,values})
          const button=s.layout==="list"?root.querySelectorAll(".item")[s.items.length-1]:root.querySelector(".primary")
          if(!button||button.disabled)throw Error()
          button.click()
          check(screen(s.next))
          at=s.next
          if(project.screens[at].layout==="success"){
            pending="summary after screen "+(trail.at(-1).at+1)
            const rows=Array.from(root.querySelectorAll("p")).slice(1)
            check(rows.length===answers.length&&rows.every((row,j)=>row.textContent===answers[j]))
          }
        }
        for(const {at,values} of trail.reverse()){
          pending="reverse to screen "+(at+1)
          root.querySelector(".back").click()
          const fields=Array.from(root.querySelectorAll("input"))
          check(screen(at)&&fields.length===values.length&&fields.every((field,j)=>field.value===values[j]))
        }
        pending="history exhausted"
        check(!root.querySelector(".back"))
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
