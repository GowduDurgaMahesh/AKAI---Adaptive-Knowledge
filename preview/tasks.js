// Phase 35. Local planning only. Task notes never authorize a workspace action.
function extractRequirements(brief){
  const chunks=[]
  for(const line of brief.split(/\r?\n/)){
    const clean=line.trim().replace(/^(?:[-*•]|\d+[.)])\s+/,"")
    for(const phrase of clean.split(/;|[.!?]\s+/)){
      const parts=phrase.split(/\s*,?\s+then\s+/i)
      for(const [j,part] of parts.entries()){
        if(part.trim())chunks.push({line:part.trim(),linked:j>0})
      }
    }
  }
  if(!chunks.length)throw Error("Enter a project brief first.")
  if(chunks.length>30)throw Error("Use up to 30 requirements in this plan.")
  const seen=new Set()
  let previous=""
  return chunks.map(({line,linked},i)=>{
    const tag=line.match(/^(R[1-9]\d{0,2})\s*:\s*/i)
    const id=tag?tag[1].toUpperCase():"R"+(i+1)
    if(seen.has(id))throw Error("Duplicate "+id+". Give each line a unique R number.")
    seen.add(id)
    const body=line.slice(tag?.[0].length||0)
    const dep=body.match(/\s*\[after\s+([^\]]*)\]\s*$/i)
    const text=body.slice(0,dep?.index??body.length).trim()
    if(!text||/\[after\b/i.test(text))throw Error("Check "+id+". Example: R2: Search [after R1]")
    const after=dep?[...new Set(dep[1].toUpperCase().split(",").map(s=>s.trim()))]:[]
    if(after.some(x=>!/^R[1-9]\d{0,2}$/.test(x)))throw Error("Use [after R1, R2] for dependencies.")
    if(linked&&previous&&!after.includes(previous))after.push(previous)
    previous=id
    return {id,text,after}
  })
}
function taskPlan(brief,previous=[]){
  const requirements=extractRequirements(brief)
  const old=new Map(previous.map(t=>[t.id,t])),tasks=[]
  for(const {id,text,after} of requirements){
    const add=(part,owner,title,check,needs)=>{
      tasks.push({id:id+"."+part,requirement:id,text,owner,title,check,needs:needs.map(n=>n.includes(".")?n:id+"."+n)})
    }
    const has=re=>re.test(text)
    const storage=has(/\b(database|persist\w*|save[ds]?|storage|records?|inventory|stock|reserv\w*|checkout|bookings?)\b/i)
    const auth=has(/\b(login|auth\w*|sign[ -]?in|accounts?|permissions?|roles?|invite\w*)\b/i)
    const api=has(/\b(api|webhooks?|integrat\w*|oauth|mcp)\b/i)
    const ui=has(/\b(screen\w*|app|website|page\w*|ui|form\w*|button\w*|dashboard|search|mobile|site|web|display|design|view)\b/i)
    const stock=has(/\b(stock|reserv\w*|check[ -]?out|booking\w*|inventory)\b/i)
    add("spec",0,"Define scope and acceptance","Trace this requirement through PRD, TRD, app flow, UI brief, schema and build plan. Explain any omissions.",[])
    const deps=["spec",...after.map(n=>n+".test")]
    if(ui){
      add("design",1,"Design the interaction","Review success, empty and error states on small and large screens. Obtain design approval.",["spec"])
      deps.push("design")
    }
    if(storage||auth||api){
      add("data",2,api?"Define the integration contract":"Define data and access rules","Document fields, access boundaries, failure cases and recovery before implementation.",["spec"])
      deps.push("data")
    }
    if(auth){
      add("access",2,"Implement identity checks","Test sign-in, logout, revoked access and a second account.",["data"])
      deps.push("access")
    }
    add("build",2,stock?"Implement protected inventory updates":api?"Connect the approved service":ui?"Implement the reviewed interaction":"Implement the requirement","Review the file changes against "+id+". Check affected paths and obtain approval before replacing work.",deps)
    add("test",3,"Test the requirement",stock?"Two simultaneous requests for one unit must produce exactly one success and zero remaining units.":api?"Check normal responses, timeout and failure without duplicate writes.":"Record a success case, a rejected input and a regression result.",["build"])
    add("privacy",4,"Review security and privacy",auth||storage?"Check cross-account isolation and least privilege. Record any exposed data.":"Check permissions, secrets and unintended data sharing.",["build"])
  }
  tasks.push({id:"release",requirement:"All",owner:5,title:"Prepare release and rollback",text:"All requirements",check:"Confirm test evidence, review the package and request separate publication approval.",needs:requirements.flatMap(r=>[r.id+".test",r.id+".privacy"])})
  const changed=new Set()
  for(const t of tasks){
    const prior=old.get(t.id)
    if(!prior||prior.text!==t.text||JSON.stringify(prior.needs)!==JSON.stringify(t.needs))changed.add(t.id)
  }
  invalidateTasks(tasks,changed)
  for(const t of tasks){
    const prior=old.get(t.id)
    t.evidence=changed.has(t.id)?"":prior.evidence
    t.stale=!!prior&&(changed.has(t.id)?!!prior.evidence||prior.stale:prior.stale)
  }
  return tasks
}
function invalidateTasks(tasks,ids){
  let more=true
  while(more){
    more=false
    for(const t of tasks)if(!ids.has(t.id)&&t.needs.some(d=>ids.has(d))){
      ids.add(t.id);more=true
    }
  }
  for(const t of tasks)if(ids.has(t.id)&&t.evidence){t.stale=true;t.evidence=""}
}
function taskStates(tasks){
  const map=new Map(tasks.map(t=>[t.id,t])),errors=new Map(),stack=[],visited=new Set()
  function visit(id){
    if(stack.includes(id)){
      const cycle=stack.slice(stack.indexOf(id))
      for(const key of cycle)errors.set(key,"Cycle · "+cycle.concat(id).join(" → "))
      return
    }
    if(visited.has(id))return
    stack.push(id)
    for(const dep of map.get(id).needs){
      if(!map.has(dep))errors.set(id,"Missing · "+dep)
      else visit(dep)
    }
    stack.pop();visited.add(id)
  }
  for(const t of tasks)visit(t.id)
  return tasks.map(t=>{
    const pending=t.needs.filter(d=>!map.get(d)?.evidence)
    const status=errors.has(t.id)?"Blocked":pending.length?"Waiting":t.evidence?"Recorded":"Ready"
    return {...t,status,reason:errors.get(t.id)||(pending.length?"Waiting for "+pending.join(", "):"")}
  })
}
function createTasks(el,goal,open,busy,gaps){
  const list=el("taskList"),summary=el("taskSummary"),filter=el("taskFilter")
  const views=["documents","design","code","testing","security","delivery"]
  const names=["Coordinator","Design","Coding","Testing","Security","Delivery"]
  let tasks=[],source="",revision=0
  const notes=new Map()
  function render(){
    list.replaceChildren()
    const rows=taskStates(tasks)
    gaps?.set(rows)
    const count=s=>rows.filter(t=>t.status===s).length
    summary.textContent="Revision "+revision+" · "+rows.length+" tasks · "+count("Ready")+" ready · "+count("Waiting")+" waiting · "+count("Blocked")+" blocked · "+count("Recorded")+" recorded"
    const visible=rows.filter(t=>!filter.value||filter.value===t.status)
    if(!visible.length)list.append("No tasks in this group.")
    for(const t of visible){
      const card=document.createElement("article")
      card.className="taskCard stack"
      const line=(tag,text,style="")=>{
        const item=document.createElement(tag);item.textContent=text;item.className=style;card.append(item)
      }
      line("small",t.id+" · W"+(t.owner+1)+" "+names[t.owner]+" · "+t.status+(t.stale?" · Recheck required":""),"taskMeta")
      line("h3",t.title)
      line("p",t.text)
      line("small",t.check)
      if(t.needs.length)line("small","Depends on "+t.needs.join(", "))
      if(t.reason)line("strong",t.reason)
      if(t.evidence)line("p","Your record · "+t.evidence)
      const actions=document.createElement("div");actions.className="row"
      const button=(text,run)=>{
        const b=document.createElement("button");b.textContent=text
        b.onclick=()=>{if(!busy()&&source===goal.value)run()}
        actions.append(b)
      }
      button("Open "+names[t.owner],()=>gaps?.workspace?gaps.workspace(t.id):open(views[t.owner]))
      const actual=tasks.find(x=>x.id===t.id)
      if(t.status==="Ready"){
        const input=document.createElement("textarea");input.rows=2;input.maxLength=300
        input.placeholder="What did you check? Add a result or reference."
        input.setAttribute("aria-label","Evidence for "+t.id)
        input.value=notes.get(t.id)||""
        input.oninput=()=>notes.set(t.id,input.value)
        card.append(input)
        button("Record result",()=>{
          if(!input.value.trim()){input.focus();summary.textContent="Add evidence for "+t.id+" first.";return}
          notes.delete(t.id);actual.evidence=input.value.trim();actual.stale=false;render()
        })
      }
      if(t.evidence)button("Reopen task",()=>{
        if(!confirm("Reopen "+t.id+" and clear its dependent completion records?"))return
        invalidateTasks(tasks,new Set([t.id]));render()
      })
      button("Knowledge gaps · "+t.id,()=>gaps?.show(t.id))
      card.append(actions);list.append(card)
    }
  }
  function reset(){
    notes.clear();tasks=[];source="";revision=0;list.replaceChildren();summary.textContent=""
    gaps?.set([]);filter.value="";filter.disabled=true
  }
  function changed(){
    if(!tasks.length)return
    if(source===goal.value){filter.disabled=false;render();return}
    gaps?.set([]);list.replaceChildren();filter.disabled=true
    summary.textContent="Brief changed. Rebuild to recheck dependencies and keep unaffected results."
  }
  filter.onchange=render
  el("buildTasks").onclick=()=>{
    if(busy())return
    try{
      const next=taskPlan(goal.value,tasks)
      if(tasks.some(t=>t.evidence&&!next.some(n=>n.id===t.id&&n.evidence))&&!confirm("This change invalidates recorded results. Clear affected records and rebuild?"))return
      if(source!==goal.value)notes.clear()
      tasks=next;source=goal.value;revision++;filter.disabled=false;filter.value="";render()
    }catch(e){summary.textContent=e.message}
  }
  return {reset,changed,state:()=>source===goal.value||!tasks.length?taskStates(tasks):null}
}
