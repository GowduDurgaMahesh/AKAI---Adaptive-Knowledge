// Public source routing. The task and version analysis never leave the tab.
function resolveGuide(task,item,catalog){
  let id=item.guide
  if(item.topic==="Concurrent reservations"&&/\bsqlite\b/i.test(task.text))id="isolation"
  if(!id)return null
  let fit="General guidance · verify local applicability"
  if(id==="sqlite"||id==="unittest"){
    const versions=[...new Set([...task.text.matchAll(/\bpython\s*(?:v(?:ersion)?\s*)?(\d+(?:\.\d+)*)/gi)].map(m=>m[1].split(".").slice(0,2).join(".")))]
    if(versions.length>1)return {error:"Conflicting Python targets · "+versions.join(", ")+". Resolve the target in the brief."}
    if(versions.length){
      id+="-"+versions[0]
      fit="Python "+versions[0]+" documentation · minor version matched"
      if(!catalog.some(r=>r.id===id))return {error:"No approved guide for Python "+versions[0]+". No version substituted."}
    }else fit="Python 3 reference · target minor version unspecified"
  }
  const ref=catalog.find(r=>r.id===id)
  return ref?{ref,fit}:{error:"Guide unavailable in the current catalog."}
}

function researchPlan(tasks,selected,info){
  const queue=new Map()
  for(const task of [...tasks.filter(t=>t.id===selected),...tasks.filter(t=>t.id!==selected)]){
    if(task.status==="Blocked")continue
    for(const item of assessTask(task,info)){
      if(item.state==="Checked")continue
      const ref=resolveGuide(task,item,info.catalog)?.ref
      if(!ref)continue
      if(!queue.has(ref.id))queue.set(ref.id,{ref,uses:new Set()})
      queue.get(ref.id).uses.add(task.id)
    }
  }
  return [...queue.values()]
}

function createAcquisition(el,{load,busy,refresh}){
  const run=el("collectPlan"),stop=el("stopPlan"),remove=el("clearPlanSources")
  const status=el("collectStatus"),preview=el("collectPreview")
  let queue=[],records=new Map(),expires=0,timer=null,active=null
  function pending(){return queue.filter(q=>records.get(q.ref.id)?.status!=="matched")}
  function controls(){
    const remaining=pending()
    run.disabled=!!active||busy()||!remaining.length
    stop.hidden=!active;remove.hidden=!records.size
    run.textContent=remaining.length?"Research plan · "+Math.min(9,remaining.length)+" guides":"Research plan"
    preview.textContent=queue.length?queue.map(q=>q.ref.title+" · "+q.uses.size+" task(s)").join("\n"):"No matching sources in the current plan."
  }
  function cancel(){
    if(active){active.abort();active=null}
  }
  function clear(message=""){
    cancel();clearTimeout(timer);timer=null;records.clear();expires=0
    status.textContent=message;controls()
  }
  function expire(){
    if(expires&&Date.now()>=expires){clear("Research expired. Run again to refresh.");refresh()}
  }
  function receipt(){
    const hits=[...records.values()].filter(r=>r.status==="matched").length
    return hits+" passages · "+(records.size-hits)+" without usable evidence · "+(queue.length-records.size)+" unchecked"+(expires?" · clears by "+new Date(expires).toLocaleTimeString():"")
  }
  stop.onclick=()=>{cancel();status.textContent="Stopped. "+receipt();controls()}
  remove.onclick=()=>{clear("Plan evidence cleared.");refresh()}
  run.onclick=async()=>{
    if(active||busy())return
    expire()
    // New sources first, so a failed lookup cannot starve later work.
    const ids=pending().map(q=>q.ref.id).sort((a,b)=>Number(records.has(a))-Number(records.has(b))).slice(0,9)
    if(!ids.length)return
    const controller=new AbortController()
    active=controller;controls()
    try{
      for(let i=0;i<ids.length;i+=3){
        const batch=ids.slice(i,i+3)
        status.textContent="Checking guides "+(i+1)+"–"+(i+batch.length)+" of "+ids.length+"…"
        const results=await load(batch,controller.signal)
        if(active!==controller)return
        if(!Array.isArray(results))throw Error()
        if(!expires){expires=Date.now()+900000;timer=setTimeout(expire,900000)}
        if(Date.now()>=expires){expire();return}
        for(const id of batch){
          const matches=results.filter(r=>r?.id===id),r=matches[0]
          const valid=matches.length===1&&r.status==="matched"&&typeof r.excerpt==="string"&&r.excerpt.trim()&&r.excerpt.length<=300&&Number.isFinite(Date.parse(r.checked))
          records.set(id,valid?{status:"matched",excerpt:r.excerpt,checked:r.checked}:{status:r?.status==="unmatched"?"unmatched":"unavailable"})
        }
        refresh()
      }
      status.textContent=receipt()
    }catch{if(active===controller)status.textContent="Lookup interrupted. "+receipt()}
    finally{if(active===controller){active=null;controls()}}
  }
  return {
    clear,controls,expire,
    plan(next){queue=next;controls()},
    evidence(id){return Date.now()<expires?records.get(id):undefined}
  }
}
