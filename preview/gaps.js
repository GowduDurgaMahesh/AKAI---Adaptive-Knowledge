// Local evidence only. A guide, manual record, or model claim cannot pass a check.
function assessTask(task,{facts=[],checks=[],flow=false}={}){
  const items=[],text=task.text,part=task.id.split(".")[1]||"release"
  const has=re=>re.test(text)
  function need(topic,question,proof,guide="",check=""){
    const match=facts.find(f=>guide&&f.ref.id===guide)
    const rows=checks.filter(r=>check&&r.name===check)
    const passed=check==="flow"?flow:rows.length>0&&rows.every(r=>r.state==="Pass")
    const state=passed?"Checked":rows.length?rows.some(r=>r.state==="Fail")?"Failed check":"Review needed":match?"Guide matched":guide?"Research":"Evidence needed"
    items.push({topic,question,proof,guide,check,state,reference:match?.ref.title||"",checked:match?.checked})
  }
  const python=has(/\bpython\b/i),node=has(/\bnode(?:\.js|js)?\b/i)
  const stock=has(/\b(stock|reserv\w*|check[ -]?out|booking\w*|inventory)\b/i)
  const screen=has(/\b(website|html|css|browser|screen\w*|form\w*|web|page\w*|dashboard|ui)\b/i)
  const api=has(/\b(api|webhooks?|oauth|mcp|http|fetch)\b/i)
  if(part==="spec"){
    need("Success criteria","Who uses this feature and what outcome must be observable?",task.check)
    if(stock)need("Reservation policy","Can a waiting list count as a confirmed reservation?","Document the maximum confirmations per available unit and the losing request’s response.")
  }
  if(part==="design"){
    need("Responsive layout","Which controls need to remain visible on the smallest supported screen?","Review the design at narrow and wide widths.","layout")
    need("Accessible interaction","How will keyboard and screen reader users complete this action?","Verify names, focus order and error recovery.","labels")
  }
  if(part==="data"){
    need("Data contract","Which fields, owners and constraints belong in the schema?","Review types, ownership rules and invalid input handling.")
    if(has(/\bsqlite\b/i)&&python)need("SQLite parameter binding","How should this Python version bind values safely?","Test a value containing quotes without changing the query.","sqlite")
  }
  if(part==="access"||part==="privacy"){
    need("Access boundaries","Who may read or change this record after access is revoked?","Show denied requests from another account and a revoked session.",has(/\b(supabase|postgres\w*|rls)\b/i)?"rls":"")
    if(screen)need("Safe text rendering","How is untrusted text displayed without interpreting markup?","Check that a markup fixture stays plain text.","text")
    if(part==="privacy")need("Data lifetime","What leaves the device, where is it retained and when is it removed?","Trace the data and verify cleanup.")
  }
  if(["build","test","data"].includes(part)){
    if(stock)need("Concurrent reservations","How will two simultaneous requests compete for one remaining unit?","Run both requests against the same record. Require one confirmed reservation, one rejection and zero units left. Repeat a request to check duplicate handling.")
    if(api)need("Service contract","Which API version, permissions, limits and error responses apply?","Test success, denial, timeout and safe retries.",has(/\b(fetch|browser|http|rest)\b/i)?"fetch":"")
    if(has(/\b(localstorage|browser storage)\b/i))need("Storage scope","What may persist after the tab closes?","Check reopening and clearing without retaining private fields.","storage")
    for(const name of ["Python","Node.js","Django","FastAPI","React","Vue","Flask","PostgreSQL","SQLite"]){
      const key=name==="Node.js"?"node(?:\\.js|js)?":name
      const matches=[...text.matchAll(new RegExp("\\b"+key+"\\b(?:\\s*(?:v|version\\s*)?(\\d+(?:\\.\\d+)*))?","gi"))]
      if(!matches.length)continue
      const versions=[...new Set(matches.map(m=>m[1]).filter(Boolean))]
      need(name+" compatibility",versions.length>1?"Which target is required for "+name+" ("+versions.join(", ")+")?":versions.length?"Which "+name+" "+versions[0]+" APIs and dependencies apply here?":"Which "+name+" version is installed and supported?","Confirm the environment and version-specific documentation. Run a minimal example in that environment.")
    }
    const library=text.match(/\b(?:using|with|via)\s+([A-Za-z][\w.-]{1,48})\s+(?:v(?:ersion\s*)?)?(\d+(?:\.\d+)*)/i)
    if(!library){
      const custom=text.match(/\b(?:using|via)\s+([A-Z][a-zA-Z0-9_-]{1,39})\b/)
      if(custom&&!items.some(i=>i.topic.startsWith(custom[1]))){
        need("Library contract","Which version of "+custom[1]+" is required and what are its inputs, outputs and failure modes?","Pin a version, review its API contract and test an invalid input.")
      }
    }
    if(library&&!items.some(i=>i.topic.toLowerCase()===library[1].toLowerCase()+" compatibility"))
      need("Library contract","What inputs, return values and exceptions does "+library[1]+" "+library[2]+" support?","Check versioned documentation and exercise a valid and invalid call.")
  }
  if(part==="build"){
    need("Implementation contract","What inputs, output and edge cases must the implementation handle?",task.check)
    if(screen&&!python&&!node){
      need("Browser file wiring","Does the current generated shell link the expected files?","Run the local page wiring check.","","Page wiring")
      need("Screen links","Can the generated navigation reach each configured screen?","Run the static navigation check.","","Screen navigation")
    }
  }
  if(part==="test"){
    need("Regression testing","Which positive, negative and boundary cases prove this requirement?","Record actual results on fresh inputs for the current revision.",python?"unittest":node?"node":"")
    if(screen&&!python&&!node)need("Template interaction","Did the supported browser template pass its isolated flow?","Run the isolated browser test. Its scope excludes backend behaviour.","","flow")
  }
  if(part==="release"){
    need("Deployment target","Which approved host supports this stack at zero cost?","Confirm current limits and the target’s runtime before publishing.")
    need("Recovery","How can the previous working revision be restored?",task.check)
  }
  return items
}

function createGapPanel(el,{open,evidence,selectGuides,busy,acquisition,updateDraft}){
  const picker=el("gapTask"),list=el("gapList"),summary=el("gapSummary"),match=el("gapGuides")
  let tasks=[],selected="",guides=[],working=""
  const views=["documents","design","code","testing","security","delivery"]
  const panel=el("taskMemory"),query=el("taskQuery"),hits=el("taskHits")
  const use=el("useTask"),release=el("releaseTask")
  const learning=createLearningPanel(el)
  const handoff=createHandoff(el,{acquisition,busy,open(mode,id){
    if(id){selected=id;picker.value=id}
    open(mode)
    if(id)picker.focus()
  }})
  function closeMemory(){
    learning.reset()
    working="";panel.hidden=true;query.value="";hits.replaceChildren()
    for(const id of ["memoryTaskTitle","memoryCheck","hitCount"])el(id).textContent=""
  }
  function renderMemory(searchOnly=false){
    const task=tasks.find(t=>t.id===working)
    const passages=task?acquisition.retrieve(working):[]
    if(!passages.length){closeMemory();return}
    if(searchOnly)learning.suggest(query.value)
    else learning.render(passages,query.value,task)
    const found=acquisition.retrieve(working,query.value)
    panel.hidden=false;hits.replaceChildren()
    el("memoryTaskTitle").textContent=task.id+" · "+task.title+" · "+task.status
    el("memoryCheck").textContent=[task.reason,task.check].filter(Boolean).join(" · ")
    el("hitCount").textContent=found.length?found.length+(found.length===1?" passage":" passages")+" · clears by "+new Date(found[0].expires).toLocaleTimeString():"No matches. Try another word or clear the search."
    for(const item of found){
      const card=document.createElement("article");card.className="taskCard stack"
      const link=document.createElement("a")
      link.href=item.url;link.target="_blank";link.rel="noopener noreferrer"
      link.textContent=item.title+" ↗"
      card.append(link)
      for(const [tag,text] of [["strong",item.topic],["p",item.question],["p","“"+item.excerpt+"”"],["small",item.fit+" · Checked "+new Date(item.checked).toLocaleString()]]){
        const n=document.createElement(tag);n.textContent=text;card.append(n)
      }
      hits.append(card)
    }
  }
  function workspace(id){
    const task=tasks.find(t=>t.id===id)
    if(!task||busy())return
    acquisition.expire()
    selected=id;picker.value=id
    open(views[task.owner])
    working=id;render();updateDraft()
    if(!panel.hidden)el("memoryTaskTitle").focus()
  }
  query.oninput=()=>{acquisition.expire();renderMemory(true)}
  el("memoryBack").onclick=()=>{if(!busy()){open("research");picker.focus()}}
  use.onclick=()=>workspace(selected)
  release.onclick=()=>{if(!busy())acquisition.forgetTask(selected)}
  function render(){
    use.hidden=release.hidden=true;list.replaceChildren();guides=[];match.hidden=true
    const task=tasks.find(t=>t.id===selected)
    if(!task){handoff.render([]);closeMemory();acquisition.plan([]);el("gapOverview").textContent="";summary.textContent="Build tasks in Roadmap to see questions for each workspace.";return}
    const info=evidence(),items=assessTask(task,info)
    const total=tasks.flatMap(t=>assessTask(t,info))
    const unverified=total.filter(i=>i.state!=="Checked")
    const queue=researchPlan(tasks,selected,info)
    acquisition.plan(queue)
    handoff.render(tasks)
    renderMemory()
    const count=acquisition.retrieve(task.id).length
    use.hidden=release.hidden=!count
    use.textContent="Open in "+el(views[task.owner]).textContent+" · "+count+(count===1?" passage":" passages")
    el("gapOverview").textContent=tasks.length+" tasks · "+new Set(unverified.map(i=>i.topic)).size+" topics with open questions · "+queue.length+" guides mapped"

    guides=[...new Set(items.filter(i=>i.state==="Research"&&resolveGuide(task,i,info.catalog)?.ref?.id===i.guide).map(i=>i.guide))].slice(0,3)
    match.hidden=!guides.length
    const passed=items.filter(i=>i.state==="Checked").length
    summary.textContent=task.id+" · "+task.status+" in plan · "+(items.length-passed)+" open questions · "+passed+" checks passed"
    function line(parent,tag,text,cls=""){
      const n=document.createElement(tag);n.textContent=text;n.className=cls;parent.append(n)
    }
    line(list,"strong",task.text)
    if(task.reason)line(list,"small",task.reason)
    if(task.evidence)line(list,"small","You recorded a result. It has not been independently verified.")
    for(const i of items){
      const card=document.createElement("article");card.className="taskCard stack"
      const route=resolveGuide(task,i,info.catalog)
      const ref=route?.ref
      const found=ref&&acquisition.evidence(ref.id,task.id)
      const label=found?.status==="matched"?"Passage found · verify":route?.error?"Version or source unresolved":i.state
      line(card,"small",label,"taskMeta")
      line(card,"h3",i.topic)
      line(card,"p",i.question)
      if(i.topic==="Concurrent reservations")line(card,"small","Earlier BookNest sample · Nemotron incorrectly confirmed two reservations. That answer is unreliable for this case.")
      line(card,"small",i.proof)
      if(i.check)line(card,"small","Limited to the current browser project"+(info.version!=null?" · revision "+info.version:"")+".")
      if(route?.error)line(card,"small",route.error)
      else if(ref){
        const link=document.createElement("a")
        link.href=ref.url;link.rel="noopener noreferrer";link.target="_blank";link.textContent=ref.title+" ↗";card.append(link)
        line(card,"small",route.fit)
        if(found?.status==="matched"){
          line(card,"p","“"+found.excerpt+"”")
          line(card,"small","Checked "+new Date(found.checked).toLocaleString()+" · excerpt only")
        }else if(found)line(card,"small",found.status==="unmatched"?"No usable passage found.":"Source unavailable. Try later.")
      }
      if(i.reference&&(!ref||ref.id===i.guide)&&!route?.error)line(card,"small",i.reference+" · phrase matched "+new Date(i.checked).toLocaleString()+". Review the source and target version.")
      else if(!route&&!i.check)line(card,"small","No direct guide in the current catalog.")
      list.append(card)
    }
  }
  function set(rows){
    tasks=rows;picker.replaceChildren()
    for(const row of rows)picker.add(new Option(row.id+" · "+row.title,row.id))
    if(!rows.some(t=>t.id===selected))selected=rows[0]?.id||""
    picker.value=selected;picker.disabled=!rows.length
    render()
  }
  picker.onchange=()=>{selected=picker.value;render()}
  el("gapBack").onclick=()=>{if(!busy())open("plan")}
  match.onclick=()=>{if(!busy()&&guides.length)selectGuides(guides)}
  return {currentPassages:()=>working?acquisition.retrieve(working):[],stopHandoff:handoff.reset,set,render,workspace,closeMemory,show(id){selected=id;picker.value=id;open("research");render();picker.focus()}}
}

// A local reading of the brief, independent of the task board and model context.
function inspectBrief(brief,message="",catalog=[],facts=[]){
  const raw=[brief.trim(),message.trim()].filter(Boolean).join("\n")
  if(!raw)return []
  const text=raw.replace(/\b(?:no|without|avoid|exclude|do not use|don't use)\s+(?:an?\s+|the\s+)?(?:external\s+|remote\s+)?(?:apis?|network|payments?|logins?|accounts?|storage|bookings?|reservations?|sqlite|supabase|oauth|python|react|database)\b/gi," ")
  const items=[]
  function add(kind,title,question,guide=""){
    const route=guide?resolveGuide({text},{guide,topic:title},catalog):null
    const ref=route?.ref
    const matched=!!ref&&facts.some(f=>f.ref.id===ref.id)
    items.push({kind,title,question,guide:ref?.title||"",matched,ref,routeError:route?.error||""})
  }
  const unclear=(title,question)=>add("Decide",title,question)
  const verify=(title,question,guide)=>add("Research",title,question,guide)
  if(!/\b(?:students?|users?|customers?|staff|admins?|teachers?|patients?|guests?|members?|parents?|owners?|personal use|for myself|for me|for (?:the )?(?:developers|designers|drivers|doctors|teams|clients|readers|employees|shoppers|children)\b)\b/i.test(text))
    unclear("Audience","Who will use this and what should they be able to do?")
  if(!/\b(?:web(?:site)?|browser|android|ios|mobile|desktop|windows|linux|terminal|cli|server|api|command line)\b/i.test(text))
    unclear("Platform","Where should this run first?")
  const stock=/\b(?:bookings?|book (?:a |the )?(?:seats?|rooms?|tickets?)|reserv\w*|inventory|stock|check[ -]?out books?)\b/i.test(text)
  const shared=/\b(?:shared|accounts?|sign[ -]?in|logins?|roles?|supabase|postgres\w*|multi[ -]?user|oauth)\b/i.test(text)
  const local=/\b(?:offline|localstorage|browser storage|local only|on.device)\b/i.test(text)
  const api=/\b(?:apis?|webhooks?|oauth|http|fetch|mcp)\b/i.test(text)
  if(stock&&!/\b(?:first (?:request|come|wins)|waiting list|waitlist|only one (?:winner|confirmation|reservation)|reject (?:the )?(?:other|second))\b/i.test(text))
    unclear("Competing requests","If two people request the last unit, who gets it and what does the other person see?")
  if(shared&&!/\b(?:only (?:the )?(?:owner|admins?|staff)|own (?:records?|data|profile|bookings?)|read.only|may (?:read|edit)|can (?:edit|delete))\b/i.test(text))
    unclear("Permissions","Who may read, change or delete each record?")
  if(local&&shared&&!/\b(?:sync\w*|merge|last write wins|never upload)\b/i.test(text))
    unclear("Offline changes","When devices reconnect, how should conflicting edits be resolved?")
  if((local||shared)&&!/\b(?:delete after|expire\w*|retain for|clear on|until sign.out|(?:keep|delete|store|retain|remove) [^.\n]{0,40}\d+ (?:hours?|days?|months?))\b/i.test(text))
    unclear("Retention","Which records should be kept and when should they be deleted?")
  if(api&&!/\b(?:https?:\/\/|endpoint|openapi|api v\d+)\b/i.test(text))
    unclear("API contract","Which service, endpoint and version should the app use?")
  if(/\b(?:payments?|refunds?|checkout|upi)\b/i.test(text)&&!/\b(?:mock|simulated|sandbox|real payments?|test mode)\b/i.test(text))
    unclear("Payment scope","Is checkout a simulation or a real transaction?")
  if(stock)verify("Concurrent updates","Check how the chosen store prevents duplicate confirmations. Test two requests for the last unit.",/\bsqlite\b/i.test(text)?"isolation":"")
  if(shared)verify("Access control","Check enforcement for a different account and a revoked session.",/\b(?:postgres\w*|supabase|rls)\b/i.test(text)?"rls":"")
  if(api)verify("Service failures","Check the service contract for timeouts, denied requests and safe retries.",/\b(?:browser|fetch|http|web|rest)\b/i.test(text)?"fetch":"")
  if(local&&/\b(?:browser|web|localstorage)\b/i.test(text))verify("Browser storage","Check what survives a reload and how stored data can be removed.","storage")
  if(/\b(?:responsive|mobile web|small screens?)\b/i.test(text))verify("Responsive layout","Check which layout rules keep controls usable at narrow widths.","layout")
  const topics=assessTask({id:"brief.data",text,check:""})
  for(const item of topics){
    if(item.topic==="SQLite parameter binding")verify(item.topic,item.question,item.guide)
    if(item.topic.endsWith(" compatibility")||item.topic==="Library contract"){
      if(/Which target|version is installed|version of/.test(item.question))unclear(item.topic,item.question)
      else verify(item.topic,item.question)
    }
  }
  if(!items.some(i=>i.kind==="Research"))
    add("Verify","Acceptance test","Define one successful example and one input the feature must reject. Check both before release.")
  return items.sort((a,b)=>a.kind.localeCompare(b.kind))
}

function createBriefReview(el,open,load,trialOptions){
  const retrieval=createBriefRetrieval(el,load,trialOptions)
  const panel=el("briefReview"),title=el("briefSummary"),list=el("briefItems")
  el("briefKnowledge").onclick=()=>{
    open("research")
    el("suggest").focus()
  }
  let signature=""
  function render(brief,message,catalog,facts,busy,visible=true){
    panel.hidden=!visible||!(brief.trim()||message.trim())
    retrieval.lock(busy||!visible)
    el("briefKnowledge").disabled=busy
    const key=JSON.stringify([brief,message,catalog.map(c=>c.id),facts.map(f=>f.ref.id)])
    if(signature===key)return
    signature=key
    const items=inspectBrief(brief,message,catalog,facts)
    list.replaceChildren()
    retrieval.plan(JSON.stringify([brief,message,catalog.map(c=>c.id)]),items)
    if(!items.length){panel.open=false;title.textContent="";signature="";return}
    const decisions=items.filter(i=>i.kind==="Decide").length
    title.textContent="Brief review · "+decisions+" to clarify · "+(items.length-decisions)+" to check"
    for(const item of items){
      const row=document.createElement("li"),heading=document.createElement("strong")
      heading.textContent=item.kind+" · "+item.title
      row.append(heading," — "+item.question)
      if(item.guide||item.routeError){
        const source=document.createElement("small")
        source.textContent=item.routeError||(item.matched?"Guide matched · ":"Suggested guide · ")+item.guide
        row.append(source)
      }
      list.append(row)
    }
  }
  render.clear=retrieval.clear
  render.expire=retrieval.expire
  return render
}

// Separate from project notes, chat context, and task-board research.
function createBriefRetrieval(el,load,trialOptions){
  const box=el("briefGuides"),preview=el("briefPlan"),run=el("briefFetch"),release=el("briefRelease")
  const output=el("briefPassages"),status=el("briefReceipt")
  let scope="",queue=[],active=null,locked=false,timer=null,until=0
  const records=new Map()
  const trial=trialOptions?createFetchTrial(el,trialOptions,expire):null
  function batch(){
    const remaining=queue.filter(q=>!records.has(q.ref.id))
    return (remaining.length?remaining:queue.filter(q=>!records.get(q.ref.id)?.excerpt)).slice(0,3)
  }
  function update(){
    trial?.lock(locked||!!active)
    const next=batch()
    box.hidden=!queue.length
    run.hidden=!next.length
    run.disabled=locked||!!active||!next.length
    run.textContent=active?"Looking up guides…":next.some(q=>records.has(q.ref.id))?"Retry unavailable guides":"Retrieve guides"
    preview.textContent=next.length?"Next lookup · "+next.map(q=>q.ref.title).join(" · "):""
    release.hidden=!active&&!records.size
    release.textContent=active?"Cancel and clear":"Clear passages"
  }
  function clear(message=""){
    active?.abort();active=null
    clearTimeout(timer);timer=null;until=0
    trial?.reset()
    records.clear();output.replaceChildren();status.textContent=message;update()
  }
  function expire(){
    if(until&&Date.now()>=until)clear("Temporary passages expired.")
  }
  function display(){
    output.replaceChildren()
    let count=0
    for(const {ref,topics} of queue){
      const entry=records.get(ref.id)
      if(!entry)continue
      const row=document.createElement("section"),link=document.createElement("a")
      link.href=ref.url;link.target="_blank";link.rel="noopener noreferrer";link.textContent=ref.title+" ↗"
      const note=document.createElement("p"),detail=document.createElement("small")
      if(entry.excerpt){
        count++;note.textContent=entry.excerpt
        detail.textContent=topics.join(", ")+" · Checked "+new Date(entry.checked).toLocaleTimeString()
      }else note.textContent=entry.status==="unmatched"?"Expected phrase missing. No passage kept.":"Guide unavailable. No passage kept."
      row.append(link,note,detail);output.append(row)
    }
    trial?.offer(records.get("fetch"))
    status.textContent=count+" of "+queue.length+" guides matched"+(records.size<queue.length?" · "+(queue.length-records.size)+" pending":"")+"."
  }
  release.onclick=()=>clear("Temporary passages cleared.")
  run.onclick=async()=>{
    expire()
    if(locked||active||!load)return
    const next=batch()
    if(!next.length)return
    const request=active=new AbortController()
    update();status.textContent="Checking approved documentation…"
    try{
      const results=await load(next.map(q=>q.ref.id),request.signal)
      expire()
      if(request!==active||request.signal.aborted)return
      if(!Array.isArray(results))throw Error()
      for(const {ref} of next){
        const matches=results.filter(r=>r?.id===ref.id),r=matches.length===1?matches[0]:null
        const valid=r?.status==="matched"&&typeof r.excerpt==="string"&&r.excerpt.trim()&&r.excerpt.length<=300&&Number.isFinite(Date.parse(r.checked))
        records.set(ref.id,valid?{excerpt:r.excerpt,checked:r.checked}:{status:r?.status==="unmatched"?"unmatched":"unavailable"})
      }
      if(!until){until=Date.now()+900000;timer=setTimeout(expire,900000)}
      display()
    }catch{if(active===request)status.textContent="Lookup interrupted. No new passages kept."}
    finally{if(active===request){active=null;update()}}
  }
  return {clear,expire,lock(value){locked=value;expire();update()},plan(key,items){
    if(scope===key)return
    scope=key
    const unique=new Map()
    for(const {ref,title,kind} of items){
      if(kind!=="Research"||!ref)continue
      if(!unique.has(ref.id))unique.set(ref.id,{ref,topics:[]})
      unique.get(ref.id).topics.push(title)
    }
    queue=[...unique.values()]
    clear()
  }}
}

// The excerpt enables a reviewed rule. It is never interpolated into a prompt.
function fetchTrialPrompt(withGuide){
  const task="For a fictional booking app, classify the integer HTTP status of a resolved Fetch response. The parameter data is the status number itself. Do not read object properties. Return a boolean indicating whether it was successful. Output only raw JavaScript beginning with function solve(data){return and ending with }. Use a single boolean expression with comparisons and logical operators. No calls, comments or Markdown."
  return task+(withGuide?"\nReviewed MDN Fetch note: Response.ok is true for HTTP status codes 200 through 299. HTTP errors can still resolve the promise. Apply this rule to the numeric status.":"")
}
function fetchTrialCases(){
  return [200,201,204,206,226,250,299,300,301,304,400,401,404,429,500,503].map(input=>({
    input,expected:new Response(null,{status:input}).ok
  }))
}
// Recognize only the exact property read. Do not evaluate arbitrary model code.
function numericFetchMismatch(source,cases){
  if(!/^\s*function\s+solve\s*\(\s*data\s*\)\s*\{\s*return[ \t]+data\s*\.\s*ok\s*;?\s*\}\s*;?\s*$/.test(source))return null
  if(!cases.every(c=>Number.isInteger(c.input)&&typeof c.expected==="boolean"))return null
  return cases.map(c=>({actual:c.input.ok,ok:c.input.ok===c.expected}))
}
function createFetchAudit(el,expire){
  const panel=el("auditFetchBox"),status=el("auditFetchStatus"),report=el("auditFetchRows")
  const label=el("auditFetchLabel"),source=el("auditFetchSource"),replay=el("auditFetchReplay")
  let worker=null,timeout
  function stop(){clearTimeout(timeout);worker?.terminate();worker=null}
  function clear(){
    stop();panel.hidden=label.hidden=report.hidden=true
    report.textContent=status.textContent=source.value=""
  }
  function run(sources,example=false){
    clear();panel.hidden=false
    const prefix=example?"Phase 53 replay · ":"Current drafts · "
    status.textContent=prefix+"Checking 400 integer statuses…"
    function failed(){stop();status.textContent=prefix+"Checks unavailable. No draft selected."}
    try{
      const current=worker=new Worker("./solve-worker.js?v=2")
      current.onerror=()=>{if(worker===current)failed()}
      timeout=setTimeout(failed,5000)
      current.onmessage=({data})=>{
        expire()
        if(worker!==current)return
        if(!Array.isArray(data?.scores)||data.total!==400)return failed()
        stop()
        const winner=data.scores.find(s=>s.name===data.winner&&s.passed===400)
        status.textContent=prefix+(winner?winner.name+" selected · 400/400":"No fully passing draft. Nothing selected.")
        report.textContent=data.scores.map(s=>s.name+" · "+s.sample+"/16 original checks · "+s.passed+"/400 total"+
          (s.firstFailure===null?"":" · First failure at "+s.firstFailure)+
          (s.name.startsWith("Local")?"\n"+s.source:"")).join("\n")
        if(data.scores.length<2||!data.scores.some(s=>s.name==="Baseline")||!data.scores.some(s=>s.name==="With note"))
          report.textContent+="\nOne or more drafts could not be scored."
        report.hidden=false
        if(winner){label.hidden=false;source.value=winner.source}
      }
      current.postMessage({mode:"fetch-audit",sources})
    }catch{failed()}
  }
  replay.onclick=()=>{
    expire()
    if(replay.disabled||replay.hidden)return
    run(["function solve(data){return data >= 200 && data < 300}","function solve(data){return data.ok}"],true)
  }
  return {run,clear,lock(blocked,started){replay.disabled=blocked;replay.hidden=started}}
}
function createFetchTrial(el,{model,request},expire){
  const audit=createFetchAudit(el,expire)
  const panel=el("fetchTrial"),prompt=el("trialPrompt"),consent=el("trialConsent"),send=el("trialSend")
  const status=el("trialStatus"),output=el("trialResults"),recipient=el("trialModel")
  const allowed="nvidia/nemotron-3.5-lightning:free"
  let epoch=0,available=false,locked=true,pending=false,worker,timer,approved="",results=[],cases=[]
  function update(){
    panel.hidden=!available
    audit.lock(locked||pending||!available,results.length>0)
    if(!available)return
    const done=results.length===2,guided=results.length===1,route=model()
    const text=done?"":fetchTrialPrompt(guided)
    const key=JSON.stringify([epoch,results.length,route,text])
    if(approved!==key){approved="";consent.checked=false}
    prompt.textContent=text;recipient.textContent=route===allowed?route:"Select free Nemotron in Code model settings"
    el("trialStage").textContent=done?"Comparison complete":guided?"2 of 2 · With reviewed note":"1 of 2 · Without guide"
    prompt.hidden=send.hidden=el("trialPermission").hidden=done
    send.textContent=guided?"Generate with guide · ₹0 only":"Generate baseline · ₹0 only"
    consent.disabled=done||locked||pending||route!==allowed
    send.disabled=consent.disabled||!consent.checked||approved!==key
    return key
  }
  function reset(){
    audit.clear();epoch++;clearTimeout(timer);worker?.terminate();worker=null
    available=pending=false;approved="";results=[];cases=[]
    prompt.textContent=status.textContent=output.textContent=recipient.textContent=el("trialStage").textContent=""
    consent.checked=false;consent.disabled=send.disabled=output.hidden=true
    panel.open=false;update()
  }
  function finish(id,source,rows,reason){
    if(id!==epoch)return
    clearTimeout(timer);worker?.terminate();worker=null;pending=false
    const score=rows?rows.filter(r=>r.ok).length:null
    results.push({source,rows,score,reason})
    const report=results.map((r,i)=>(i?"With note":"Baseline")+" · "+(r.rows?r.score+"/"+cases.length+(r.reason?" · "+r.reason:""):r.reason)+(r.source?"\n"+r.source:""))
    output.hidden=false
    status.textContent=report.at(-1).split("\n")[0]
    if(results.length===2){
      audit.run(results.map(r=>r.rows?r.source:null))
      const [a,b]=results
      if(a.rows&&b.rows){
        const delta=b.score-a.score
        status.textContent="Baseline "+a.score+"/"+cases.length+" → With note "+b.score+"/"+cases.length+" · "+(delta===0?"No change in score":Math.abs(delta)+(delta>0?" more passed":" fewer passed"))
        report.push("Status · Expected · Baseline · With note\n"+cases.map((c,i)=>[c.input,c.expected,JSON.stringify(a.rows[i].actual)??"undefined",JSON.stringify(b.rows[i].actual)??"undefined"].join(" · ")).join("\n"))
      }else status.textContent="Comparison incomplete. Both drafts must be scorable."
    }
    output.textContent=report.join("\n\n");update()
  }
  consent.onchange=()=>{
    expire()
    const checked=consent.checked,shown=prompt.textContent,route=recipient.textContent,key=update()
    if(available&&checked&&!consent.disabled&&shown===prompt.textContent&&route===allowed){
      approved=key;consent.checked=true
    }
    update()
  }
  send.onclick=async()=>{
    expire();update()
    if(!available||send.disabled)return
    audit.clear()
    const id=epoch,text=prompt.textContent
    try{if(!cases.length)cases=fetchTrialCases()}catch{status.textContent="Browser checks unavailable. Nothing sent.";return}
    approved="";pending=true;update();status.textContent="Waiting for one free draft…"
    try{
      const data=await request(text)
      expire();if(epoch!==id)return
      if(data?.path!=="solution.js"||typeof data.content!=="string"||!data.content.trim())
        return finish(id,"",null,"No draft. Check coordinator status.")
      const source=data.content
      const mismatch=numericFetchMismatch(source,cases)
      if(mismatch)return finish(id,source,mismatch,"Input mismatch. The status number has no .ok property. Checked locally without running model code.")
      const current=worker=new Worker("./solve-worker.js?v=1")
      function fail(){
        if(worker===current)finish(id,source,null,"Unscored · draft unsupported or interpreter unavailable")
      }
      current.onerror=fail;timer=setTimeout(fail,5000)
      current.onmessage=({data})=>{
        expire()
        if(worker!==current||epoch!==id)return
        if(!Array.isArray(data?.rows)||data.rows.length!==cases.length||data.rows.some(r=>r.error))return fail()
        finish(id,source,data.rows,"")
      }
      current.postMessage({source,cases:JSON.stringify(cases)})
    }catch{finish(id,"",null,"Request or interpreter unavailable")}
  }
  reset()
  return {reset,lock(value){locked=value;update()},offer(record){
    if(!record?.excerpt||!/\bresponse\.ok\b/i.test(record.excerpt))return reset()
    available=true;update()
  }}
}
