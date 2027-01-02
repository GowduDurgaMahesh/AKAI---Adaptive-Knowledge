(async()=>{
 const el=id=>document.getElementById(id)
 const origin='https://gogrmssfeppezytujztb.supabase.co', callback=location.origin+location.pathname
 const userMessage=document.getElementById('message'),start=document.getElementById('start')
 const storage='akai-preview-verifier'
 const params=new URLSearchParams(location.search),code=params.get('code')
 history.replaceState(null,'',location.pathname)
 if(window.top!==window.self||!['http://localhost:5173/auth/callback','https://gowdudurgamahesh.github.io/AKAI---Adaptive-Knowledge/'].includes(callback)){
  userMessage.textContent='Open AKAI at the registered callback address.';return
 }
 if(typeof akaiCore==="undefined"||!akaiCore){
  start.disabled=true
  sessionStorage.removeItem(storage)
  userMessage.textContent="AKAI could not load its Rust engine. Enable WebAssembly in a supported browser and reload."
  return
 }
 el("coreStatus").textContent="Rust core ready · "
 const encode=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
 start.onclick=async()=>{
  start.disabled=true
  const verifier=encode(crypto.getRandomValues(new Uint8Array(48)))
  sessionStorage.setItem(storage,verifier)
  const challenge=encode(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)))
  const query=new URLSearchParams({provider:'github',scopes:'read:user user:email',redirect_to:callback,code_challenge:challenge,code_challenge_method:'s256'})
  location.assign(origin+'/auth/v1/authorize?'+query)
 }
 const verifier=sessionStorage.getItem(storage)
 sessionStorage.removeItem(storage)
 if(!code||!verifier){
  userMessage.textContent=code||params.has('error')?'Sign-in did not finish. Please restart in this tab.':'Sign in with your invited GitHub account.'
  start.hidden=false;return
 }
 const headers={apikey:'sb_publishable_TxCBzlOAswuxz-Bhr6qPTA_QSGGzkvq','Content-Type':'application/json'}
 try{
  const tokenResponse=await fetch(origin+'/auth/v1/token?grant_type=pkce',{method:'POST',headers,body:JSON.stringify({auth_code:code,code_verifier:verifier}),redirect:'error',cache:'no-store'})
  if(!tokenResponse.ok)throw Error()
  let {access_token,provider_token,user:account}=await tokenResponse.json()
  if(typeof provider_token!=="string")provider_token=""
  let invited=false
  async function ownedRepos(page,signal){
    if(!invited||closed||!provider_token||!Number.isSafeInteger(page)||page<1)throw Error()
    const url="https://api.github.com/user/repos?visibility=public&affiliation=owner&sort=updated&per_page=30&page="+page
    const response=await fetch(url,{signal,credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store",redirect:"error",
      headers:{Authorization:"Bearer "+provider_token}})
    if(response.status===401)provider_token=""
    return boundedGitJSON(response,1500000)
  }
  if(!access_token)throw Error()
  headers.Authorization='Bearer '+access_token

  const studio=el("studio"),exit=el("exit"),goal=el("goal"),consent=el("consent"),send=el("send")
  const turn=el("turn"),notes=el("notes"),historyBox=el("history"),answer=el("answer")
  const doc=el("doc"),draft=el("draft"),editor=el("editor")
  const titles=["Product Requirements Document","Technical Requirements Document","App Flow","UI/UX Design Brief","Backend Schema","Implementation Plan"]
  const stages=["Requirements and planning","Design","Coding","Testing","Security and privacy","Deployment"]
  const actions={design:"Generate design from public brief",chat:"Send to coordinator",plan:"Generate roadmap",documents:"Draft six documents"}
  let busy=false,closed=false,view="chat",messages=[],documents=[],source="",planSource=""
  let workflow,lockChats
  const tracker=createTracker(el)
  const logic=createLogicPanel(el)
  const lookupOptions={
    busy:()=>busy||closed,refresh:()=>{gaps.render();solo.sync()},
    async load(ids,signal){
      const res=await fetch(origin+"/functions/v1/coordinator",{
        method:"POST",headers,redirect:"error",cache:"no-store",
        body:JSON.stringify({action:"acquire",ids}),signal:AbortSignal.any([signal,AbortSignal.timeout(21000)])
      })
      if(signal.aborted)return []
      if(res.status===401||res.status===403){
        clear();studio.hidden=true;userMessage.textContent="Access unavailable. Sign in again."
      }
      if(!res.ok)throw Error()
      return (await res.json()).results
    }
  }
  const acquisition=createAcquisition(el,lookupOptions)
  const gaps=createGapPanel(el,{acquisition,updateDraft:()=>solo.sync(),
    open:switchView,busy:()=>busy||closed,
    evidence:()=>({catalog,facts:expiry>Date.now()?facts:[],checks:tester?.currentChecks||[],
      flow:runtime?.passed,version:designer.approved?coder.version:null}),
    selectGuides:ids=>{
      for(const {box,ref} of choices)box.checked=ids.includes(ref.id)
      updateLookup()
      status.textContent="Review the selected guides. Nothing has been sent."
      el("lookup").focus()
    }
  })
  const reviewBrief=createBriefReview(el,switchView,lookupOptions.load,{
    model:()=>coordination.route("code"),
    request:goal=>ask({action:"code",path:"solution.js",goal,publicConsent:true},true,false,true)
  })
  const taskBoard=createTasks(el,goal,switchView,()=>busy||closed,gaps)
  const compatibility=createCompatibility(el)
  const coordination=createCoordination(el,{docs:()=>documents,busy:()=>busy||closed,refresh:changed,open:switchView,onReviewed:()=>workflow?.onReviewed(),
    quota:(scope,publicOnly)=>ask({action:publicOnly?"catalog":"quota",scope})})
  const behaviour=createBehaviour(el)
  const adaptation=createAdaptation(el,{ask,model:()=>coordination.route("code"),busy:()=>busy||closed||workflow?.active})
  const solo=createFunctionDraft(el,{ask,model:()=>coordination.route("code"),busy:()=>busy||closed||workflow?.active,
    passages:()=>gaps.currentPassages()})
  const designer=createDesigner(el,text=>userMessage.textContent=text,changed,()=>el("download").onclick(),()=>busy,()=>{workflow?.onApproval();filePreviewButtons()},coordination.blocked)
  let tester,privacy,delivery,repair,runtime,memory,integrations,recovery
  const requirements=()=>({brief:goal.value.trim(),docs:documents})
  const coder=createCoder(el,designer,()=>busy||closed,ask,()=>switchView("design"),()=>{if(runtime)filePreviewButtons();runtime?.sync();tester?.sync();privacy?.sync();delivery?.sync();workflow?.sync();repair?.sync()},(...args)=>repair.applied(...args))
  runtime=createRuntime(el,designer,coder,()=>busy||closed,switchView,event=>{delivery?.sync();workflow?.onRuntime(event)})
  tester=createTester(el,designer,coder,()=>busy||closed,switchView)
  privacy=createPrivacy(el,designer,coder,()=>busy||closed,switchView)
  delivery=createDelivery(el,designer,coder,()=>busy||closed,switchView,makeHandover,requirements,runtime,()=>recovery?.sync())
  repair=createRepair(el,designer,coder,()=>busy||closed,requirements,switchView,()=>{tester.run();privacy.run();delivery.run()})
  workflow=createWorkflow(el,{
    designer,coder,tester,privacy,delivery,runtime,open:switchView,refresh:changed,
    state:()=>({busy:busy||closed,view,plan:!!answer.textContent,docs:documents.length===6,
      reviewPending:coordination.blocked(),emptyDraft:documents.some(d=>!d.trim()),outdated:source==="changed"||planSource==="changed"}),
    sendBrief:(action,text)=>ask({action,goal:text,publicConsent:true},true)
  })
  // A local snapshot is read on demand. Project text is never appended silently.
  const attachment=el("chatContext")
  const locked=()=>busy||closed||workflow.active||runtime.running||coder.pending
  const connections=createConnections(el,{designer,locked,preview:openFileView,ownedRepos,forgetGit:()=>{provider_token=""},canList:()=>invited&&!!provider_token&&!closed,changed:()=>{dropAttachment();changed()},open:openWorkspace})
  function openWorkspace(name){
    if(locked())return
    if(name==="documents"&&documents.length){
      doc.value="4";doc.onchange()
    }
    switchView(name)
    if(name==="documents"&&!documents.length)userMessage.textContent="Database planning lives in Backend Schema. Draft or import the six documents first."

  }
  function projectSnapshot(){
    const design=designer.value,files=coder.snapshot(),checks=tester.currentChecks
    const count=Object.values(files).filter(s=>s?.trim()).length
    const fails=checks.filter(r=>r.state==="Fail").length,reviews=checks.filter(r=>r.state==="Review").length
    const state=taskBoard.state(),security=privacy.summary
    const stage=documents.length?source==="changed"?"inputs changed":coordination.blocked()?"review due":"reviewed":"not drafted"
    const flow=runtime.running?"running":runtime.passed?"passed":runtime.issue?"needs review":"not verified"
    const work=[
      "Roadmap · "+(answer.textContent?(planSource==="changed"?"inputs changed":"available"):"not drafted"),
      "Planning · "+documents.filter(s=>s.trim()).length+"/6 documents · "+stage,
      "Database · "+(documents[4]?.trim()?"schema draft available":"no schema draft")+" · deployment unverified",
      "Design · "+(design?design.screens.length+" screens · "+(designer.approved?"approved":"review due"):"not started"),
      "Code · "+count+"/4 project files"+(coder.stale?" · outdated":"")+(coder.pending?" · proposal pending":""),
      "File checks · "+(checks.length?fails+" failed · "+reviews+" for review":"not verified"),
      "App interaction · "+flow,
      "Privacy · "+(security===null?"not checked":security+" findings"),
      "Delivery · "+(delivery.packaged?"package prepared":"not packaged"),
      ...(logic.progress?["Local rule app · "+logic.progress]:[]),
      "Tasks · "+(state===null?"rebuild after brief change":state.length?state.filter(t=>t.status==="Recorded").length+"/"+state.length+" recorded":"not planned")
    ]
    const next=workflow.active?["Resume workflow","workflow"]:
      coder.pending?["Review code proposal","code"]:
      !design&&logic.progress?["Review rule app","rules"]:
      design&&coordination.blocked()?["Review documents","documents"]:
      design&&!designer.approved?["Review screens","design"]:
      design&&(count<4||coder.stale)?["Continue coding","code"]:
      design&&fails?["Debug files","code"]:
      design&&!checks.length?["Check files","check"]:
      design&&!runtime.passed?["Test interactions","testing"]:
      design&&(security===null||security>0)?["Review privacy","security"]:
      design?["Review delivery","delivery"]:
      documents.length?[coordination.blocked()?"Review documents":"Plan screens",coordination.blocked()?"documents":"design"]:
      answer.textContent?["Draft documents","documents"]:goal.value.trim()?["Prepare research","research"]:["Describe project","brief"]
    const active=state?.filter(t=>t.status==="Ready").slice(0,3).map(t=>t.id+" · "+t.title).join("\n")
    const text=work.join("\n")+"\nNext · "+next[0]+(active?"\nReady tasks\n"+active:"")
    return {text,next,design,count,fails}
  }
  function excerpt(){
    const id=el("projectRead").value||"overview"
    if(id==="overview")return [goal.value,documents[0]?.slice(0,700),documents[5]?.slice(0,700),connections.summary].filter(Boolean).join("\n\n")
    return (id==="roadmap"?answer.textContent:documents[Number(id)])||""
  }
  function paintProject(){
    const {text,next,design}=projectSnapshot()
    el("projectName").textContent=memory?.current?.title||design?.brand||"Current project"
    el("projectReport").textContent=text
    el("projectExcerpt").textContent=excerpt()||"No material yet for this selection."
    el("projectNext").textContent=next[0]
    el("projectNext").disabled=busy||closed||runtime.running
    el("projectCheck").disabled=locked()||!designer.approved||coder.stale
    el("projectResearch").disabled=locked()||!goal.value.trim()
    el("projectData").disabled=el("prepareExcerpt").disabled=el("projectFunctions").disabled=locked()
    el("projectRun").disabled=el("projectCheck").disabled||!Object.values(coder.snapshot()).filter(v=>v?.trim()).length
  }
  function panels(id=""){
    for(const [toggle,box] of [["projectToggle","projectBox"],["linksToggle","linksBox"],["findToggle","findBox"]]){
      el(box).hidden=box!==id
      el(toggle).setAttribute("aria-expanded",String(box===id))
    }
    if(id==="projectBox")paintProject()
    if(id==="linksBox")connections.refresh()
    if(id!=="findBox"){el("historyQuery").value="";filterHistory()}
  }
  for(const [toggle,box] of [["projectToggle","projectBox"],["linksToggle","linksBox"],["findToggle","findBox"]])
    el(toggle).onclick=()=>panels(el(box).hidden?box:"")
  for(const id of ["projectBox","findBox","linksBox"]){
    const close=document.createElement("button")
    close.textContent="Close";close.onclick=()=>{panels();el("chatTools").focus()}
    el(id).prepend(close)
  }
  function filterHistory(){
    const q=el("historyQuery").value.trim().toLowerCase()
    let n=0
    for(const node of historyBox.children){
      node.hidden=!!q&&!node.textContent.toLowerCase().includes(q)
      if(!node.hidden)n++
    }
    el("matchCount").textContent=n+" visible messages"
  }
  el("historyQuery").oninput=filterHistory
  el("projectRead").onchange=paintProject
  function dropAttachment(){el("shareProgress").checked=false;attachment.value="";el("contextBox").hidden=true;consent.checked=false}
  el("shareProgress").onchange=changed
  attachment.oninput=changed
  el("removeContext").onclick=()=>{dropAttachment();changed()}
  el("prepareExcerpt").onclick=()=>{
    if(locked()||attachment.value&&!confirm("Replace your prepared chat context?"))return
    el("shareProgress").checked=false
    const state=projectSnapshot().text
    attachment.value=(state+"\n\n"+excerpt()).slice(0,3000)
    el("contextBox").hidden=false
    panels();changed();attachment.focus()
  }
  function goNext(where){
    if(busy||closed||runtime.running)return
    if(where==="workflow"){el("flowMenu").open=true;el("flowMenu").scrollIntoView?.();return}
    if(where==="brief"){panels();goal.focus();return}
    if(where==="rules"){switchView("code");el("logicPanel").open=true;el("logicPanel").scrollIntoView?.();return}
    if(where==="research"){
      if(!goal.value.trim()||locked())return
      el("buildTasks").click()
      if(!taskBoard.state()?.length){switchView("plan");return}
      switchView("research")
      el("collectPlan").scrollIntoView?.({block:"center"})
      return
    }
    if(where==="check"){
      if(locked()||!designer.approved||coder.stale)return
      tester.run();privacy.run();switchView("code");el("repairRun").click()
      el("repairSummary").scrollIntoView?.({block:"center"})
      return
    }
    switchView(where)
    if(where==="code"&&!coder.pending&&designer.approved&&!coder.stale)el("repairRun").click()
  }
  el("projectFlow").onclick=()=>goNext("workflow")
  el("projectCheck").onclick=()=>goNext("check")
  el("projectResearch").onclick=()=>goNext("research")
  el("projectData").onclick=()=>openWorkspace("documents")
  el("projectFunctions").onclick=()=>{
    if(locked())return
    switchView("code")
    const pane=el("probeSource").closest("details")
    pane.open=true;pane.scrollIntoView?.({block:"start"})
  }
  el("projectRun").onclick=()=>{
    if(locked()||el("projectRun").disabled)return
    switchView("testing");el("runtimeStart").click()
    el("runtimeStart").scrollIntoView?.({block:"center"})
  }
  el("projectNext").onclick=()=>goNext(projectSnapshot().next[1])
  el("askLocal").onclick=()=>{
    if(busy||closed)return
    const question=el("projectQuestion").value.trim(),state=projectSnapshot()
    const idx=/database|schema|tables?/i.test(question)?4:/implement|build plan/i.test(question)?5:/requirement|scope/i.test(question)?0:/design|layout/i.test(question)?3:/technical/i.test(question)?1:/app flow/i.test(question)?2:-1
    const info=idx>=0?documents[idx]:/roadmap/i.test(question)?answer.textContent:/connection|provider|github|workflow runs?|build status|continuous integration|\bci\b|figma|supabase|cloudflare|aws|repository|dependencies|architecture|imports/i.test(question)?connections.summary:/code|debug|bug|test|fail/i.test(question)?
      tester.currentChecks.filter(c=>c.state!=="Pass").map(c=>c.file+" line "+c.line+" · "+c.name+" · "+c.hint).join("\n"):documents[5]||documents[0]||""
    const detail=(info||"")+(idx===4&&connections.forProvider("Supabase")?"\n"+connections.forProvider("Supabase"):"")
    bubble("You",question||"Where are we in this project?")
    bubble("AKAI · Local",state.text+(detail?"\n\n"+detail.slice(0,1800):""))
    el("projectQuestion").value="";panels();changed()
    historyBox.scrollIntoView?.({block:"nearest"})
  }
  function showGuide(){
    el("guidance").hidden=documents.length!==6
    el("guide").textContent=documents.length===6?documents[2]+"\n\n"+documents[3]:""
  }
  const steps=stages.map((name,i)=>{
    const li=document.createElement("li"),label=document.createElement("label"),box=document.createElement("input")
    box.type="checkbox"
    label.append(box,name)
    const link=document.createElement("button")
    link.textContent=["Brief","Design","Open code","Open tests","Open security","Open delivery"][i]
    link.className="stageLink"
    link.onclick=()=>{
      if(busy)return
      switchView(["chat","design","code","testing","security","delivery"][i])
      if(i===0)goal.focus()
    }
    li.append(label,link)
    el("steps").append(li)
    doc.add(new Option("0"+(i+1)+" · "+titles[i],String(i)))
    return box
  })
  let catalog=[],choices=[],facts=[],expiry=0,timer=null
  const file=el("handover"),status=el("researchStatus")
  function parseHandover(raw){
    const {handover:text,files}=unpackProject(raw)
    if(!text.startsWith("AKAI · Project handover\n\n")||text.includes("\0"))throw Error()
    const pieces=text.split("\n\nAKAI screen design v1\n")
    if(pieces.length>2)throw Error()
    const design=pieces.length===2?JSON.parse(pieces[1]):null
    if(pieces.length===2&&designer.validate(design))throw Error()
    const blocks=pieces[0].split(/\n\n(?=0[1-6] · |Workspace checklist\n)/)
    if((blocks.length!==8&&!(design&&blocks.length===2))||blocks.shift()!=="AKAI · Project handover")throw Error()
    const [heading,...rows]=blocks.pop().split("\n")
    if(heading!=="Workspace checklist"||rows.length!==6)throw Error()
    const checks=rows.map((row,i)=>{
      if(row!=="[ ] "+stages[i]&&row!=="[x] "+stages[i])throw Error()
      return row.startsWith("[x]")
    })
    const docs=blocks.map((block,i)=>{
      const title="0"+(i+1)+" · "+titles[i]+"\n"
      if(!block.startsWith(title)||!block.slice(title.length).trim())throw Error()
      return block.slice(title.length)
    })
    if(files&&!design)throw Error()
    return {docs,checks,design,files}
  }
  function restoreHandover(imported){
      clear()
      documents=imported.docs
      if(documents.length)coordination.invalidate()
      steps.forEach((step,i)=>step.checked=imported.checks[i])
      doc.value="0";doc.onchange();editor.hidden=!documents.length
      if(imported.design)designer.mount(imported.design)
      if(imported.files)coder.restore(imported.files)
      switchView(imported.design?"design":"documents")
      userMessage.textContent=imported.files?"Private project restored locally. Approve the design again to view the source.":imported.design?"Design restored locally. Review again to approve.":"Restored six editable drafts and checklist locally. To continue with AI, write a public brief."
  }
  file.onchange=()=>{el("restore").disabled=busy||!file.files?.length}
  el("restore").onclick=async()=>{
    const selected=file.files?.[0]
    if(!selected||closed||busy)return
    if(selected.size>privateLimit||!selected.name.toLowerCase().endsWith(".txt")){
      userMessage.textContent="Choose a standard handover up to 512 KiB or a private AKAI .txt up to 3 MiB.";return
    }
    busy=true;changed()
    try{
      const imported=parseHandover(new TextDecoder("utf-8",{fatal:true}).decode(await selected.arrayBuffer()))
      if(closed)return
      if(dirty()&&!confirm("Replace this tab’s project, including unsaved drafts and conversation, with the selected handover?"))return
      restoreHandover(imported)
    }catch{if(!closed)userMessage.textContent="Invalid AKAI handover. Existing work is unchanged."}
    finally{busy=false;file.value="";changed()}
  }
  function updateLookup(){
    const n=choices.filter(c=>c.box.checked).length
    for(const {box} of choices)box.disabled=busy||(!box.checked&&n>=3)
    el("lookup").disabled=busy||n===0||n>3
    el("lookup").textContent=n?"Check selected sources ("+n+")":"Check sources"
  }
  function rank(auto){
    const query=(goal.value+" "+turn.value).toLowerCase()
    const score=ref=>ref.terms.split("|").reduce((n,t)=>n+(query.includes(t)?t.length:0),0)
    const sorted=catalog.filter(ref=>ref.terms).map(ref=>({ref,score:score(ref)})).sort((a,b)=>b.score-a.score)
    el("sources").replaceChildren()
    choices=sorted.map(({ref,score},i)=>{
      const row=document.createElement("label"),box=document.createElement("input")
      box.type="checkbox";box.checked=Boolean(auto&&score&&i<3);box.onchange=updateLookup
      row.append(box,ref.title+" · "+ref.url.split("/")[2]);el("sources").append(row)
      return {ref,box}
    })
    if(auto)status.textContent=sorted[0]?.score?"Suggested sources selected. Adjust them before checking.":"No matching topic. Select a guide manually."
    updateLookup()
  }
  function discard(text=""){
    if(timer!==null)clearTimeout(timer)
    timer=null;expiry=0;facts=[];el("facts").replaceChildren()
    for(const {box} of choices)box.checked=false
    status.textContent=text
    gaps.render();updateLookup()
  }
  function expire(){
    if(expiry&&Date.now()>=expiry){
      discard("Reference notes expired. Check sources again if needed.");changed()
      return true
    }
    return false
  }
  function showSources(results){
    discard()
    for(const result of results){
      const ref=catalog.find(c=>c.id===result.id)
      if(!ref)continue
      const item=document.createElement("section"),link=document.createElement("a"),info=document.createElement("small")
      link.href=ref.url;link.target="_blank";link.rel="noopener noreferrer";link.textContent=ref.title+" ↗"
      item.append(link,info)
      if(result.status==="matched"&&typeof result.note==="string"){
        const label=document.createElement("label"),box=document.createElement("input"),note=document.createElement("p")
        note.textContent=result.note;box.type="checkbox";box.onchange=changed
        info.textContent="Phrase matched · "+new Date(result.checked).toLocaleString()
        label.append(box,"Include in next manual chat, roadmap, document or design request");item.append(note,label)
        facts.push({box,ref,checked:result.checked,text:ref.title+" — "+result.note+" ("+ref.url+")"})
      }else info.textContent=result.status==="unmatched"?"Expected phrase missing. Note withheld.":"Source unavailable. Note withheld."
      el("facts").append(item)
    }
    expiry=Date.now()+900000;timer=setTimeout(expire,900000);gaps.render()
    status.textContent=facts.length+" of "+results.length+" matched. "+(facts.length?"Select notes for a manual request. Expires at "+new Date(expiry).toLocaleTimeString()+".":"No notes available.")
  }
  el("suggest").onclick=()=>rank(true)
  el("drop").onclick=()=>{reviewBrief.clear();acquisition.clear();coordination.receipt("",[]);discard("Sources cleared.");changed()}
  el("lookup").onclick=()=>{
    const ids=choices.filter(c=>c.box.checked).map(c=>c.ref.id)
    if(!busy&&!closed&&ids.length&&ids.length<=3)return ask({action:"research",ids})
  }

  function selectedNotes(){
    return facts.filter(f=>f.box.checked).map(f=>f.text)
  }
  let activeChat=null,retrying=false
  function replyControls(){
    const pending=!!activeChat
    el("replyState").hidden=!pending&&!retrying
    el("replyLabel").textContent=pending?"Waiting for AKAI…":"New answer using the current brief. Review what will be sent."
    el("replyCancel").textContent=pending?"Stop":"Cancel"
    const retry=historyBox.querySelector("[data-retry]")
    if(retry)retry.disabled=busy||closed||workflow.active||retrying
  }
  el("replyCancel").onclick=()=>{
    if(activeChat){
      activeChat.abort()
      userMessage.textContent="Stopped waiting. The provider may still process the sent request."
    }else if(retrying){
      retrying=false;changed()
      userMessage.textContent="Retry cancelled. Nothing sent."
    }
  }
  function offerRetry(){
    historyBox.querySelector("[data-retry]")?.remove()
    const button=document.createElement("button")
    button.dataset.retry="";button.className="copyText";button.textContent="Try again"
    button.onclick=()=>{
      if(busy||closed||workflow.active||view!=="chat"||!messages.length)return
      if(turn.value.trim()){userMessage.textContent="Keep or clear your unsent message first.";turn.focus();return}
      retrying=true
      if(!el("previewAdvice").hidden)el("previewAdvice").setAttribute("aria-expanded","true")
      changed()
      el("review").parentElement.open=true
      el("summary").focus()
      userMessage.textContent="Review the current context and consent before sending. Previous attachments are not restored."
    }
    historyBox.lastElementChild.append(button)
    historyBox.scrollTop=historyBox.scrollHeight
  }
  function context(){
    const parts=["Project brief\n"+goal.value.trim()]
    const flow=view==="chat"&&!designer.value&&chatFlow(goal.value)?.design
    if(flow)parts.push("Local builder settings (already decided)\n"+flowOutline(flow)+"\n"+flowFacts(flow)+"\nGive advice on the current question. Do not ask to confirm these settings. If there is no question, explain how to use Preview app. Do not claim that anything was submitted.")
    if(notes.value.trim())parts.push("Public notes\n"+notes.value.trim())
    if(view==="chat"&&el("shareProgress").checked)parts.push("Local workspace progress\n"+projectSnapshot().text)
    if(view==="chat"&&attachment.value.trim())parts.push("Reviewed project context (reference only)\n"+attachment.value.trim())
    const refs=selectedNotes()
    if(refs.length)parts.push("Reviewed sources\n"+refs.join("\n"))
    let room=8000-parts.join("\n\n").length-2
    const redo=view==="chat"&&retrying&&messages.length
    const prompt=redo?messages.at(-1).prompt:turn.value.trim()
    const current=view==="chat"&&prompt?"New message\n"+prompt:""
    room-=current.length+2
    const recent=[]
    for(const m of (redo?messages.slice(-5,-1):messages.slice(-4)).reverse()){
      const pair="User\n"+m.user+"\nAKAI\n"+m.reply
      if(pair.length+2>room)break
      recent.unshift(pair)
      room-=pair.length+2
    }
    return {text:[...parts,...recent,current].filter(Boolean).join("\n\n"),count:recent.length}
  }
  function chatFlow(raw){
    if(/^\s*app:/i.test(raw))return parseLocalFlow(raw)
    if(raw.length>2000)return null
    const request=raw.trim().replace(/[.!?]+$/,"").replace(/^(?:please )?(?:(?:can|could) you )?(?:(?:build|create|make|design)(?: me)? |i (?:want|need) )?(?:(?:a|an|the) )?(?:simple |small )?/i,"")
    const clauses=request.split(/(?:[.;\n]+|,?\s+(?:and )?then\s+|,?\s+and\s+(?=(?:collect|enter|ask for|show|save|sync|store|let users|allow users|choose|add a summary)\b))/i).map(x=>x.trim()).filter(Boolean)
    const first=clauses.shift()
    const multi=first?.match(/^(?:(multi|[0-9]+|two|three|four|five|six|seven|eight)[ -]?(?:screen|page) )?(?:app|application|website|form) (?:called|named) ([a-z0-9][a-z0-9 '-]{0,39})$/i)
    const wanted=multi?.[1]?.toLowerCase()
    const count=wanted&&wanted!=="multi"?(Number(wanted)||["","","two","three","four","five","six","seven","eight"].indexOf(wanted)):null
    const head=multi||first?.match(/^((?:(?:event|workshop|club|student|course|class|conference|volunteer) )?(?:registration|sign[ -]?up)|(?:appointment |ticket |room |table )?booking|(?:customer |student |course )?feedback|contact(?: us)?|survey|(?:student |job )?application|rsvp|form)(?: (?:app(?:lication)?|form|page))?(?: (?:called|named) ([a-z0-9][a-z0-9 '-]{0,39}?))?(?: (?:with|that collects|to collect|where users can) (.+))?$/i)
    if(!head)return null
    const issue=error=>({error,plain:true})
    const title=s=>s.replace(/\b[a-z]/g,c=>c.toUpperCase())
    if(count!==null&&(count<2||count>8))return issue("Choose between two and eight screens, including the summary.")
    const brand=head[2]||title(head[1])
    if(head[3])clauses.unshift(head[3])
    const event=/^event /i.test(head[1])
    if(!clauses.length&&event)return {...parseLocalFlow("App: "+brand+"\nChoose Event: Workshop, Seminar\nForm Details: Name, Email [email]"),sample:true}
    const lines=[],choices=[],fields=new Set(),names=new Set(["summary"])
    let device=false,records=false,cloud=false,forms=0,summary=false
    const unsupported=/\b(?:payments?|checkout|pay|upi|login|sign in|passwords?|authentication|oauth|cloud|database|supabase|backend|api|emails? notifications?|notifications?|send|sms|otp|upload|download|optional|reminders?|sync|dashboard|availability|calendar|stripe|refunds?|admin|accounts?)\b/i
    if(unsupported.test(brand)||/\b(?:with|and|using|that|where)\b/i.test(brand))return issue("This local preview supports choices and forms only. Keep account and service requirements in your brief for AI planning.")
    const split=(s,options)=>s.replace(/,\s*(?:and|or)\s+/gi,",").split(options?/\s*,\s*|\s+(?:and|or)\s+/i:/\s*,\s*|\s+and\s+/i).map(x=>x.trim())
    for(let clause of clauses){
      const options=clause.match(/^(.+?) options?$/i)
      if(options&&!/^(?:choose|pick|select) /i.test(clause))clause="Choose between "+options[1]
      if(/^(?:sync|save|store) (?:completed )?(?:responses|registrations|submissions|entries) (?:with|in|to|on) (?:supabase|the cloud)$/i.test(clause)){cloud=true;continue}
      if(/^(?:save|store|keep) (?:all |completed |multiple )?(?:responses|entries|submissions|registrations) (?:locally|on (?:this |the )?device|in (?:a )?local database)$/i.test(clause)){records=true;continue}
      if(/^(?:(?:save|store)(?: (?:a |the )?drafts?)? (?:locally|on (?:this |the )?device)|allow (?:local )?pause and resume)$/i.test(clause)){device=true;continue}
      if(/^(?:(?:show|add|include|finish with|end with)(?: a| an| the)? )?(?:(?:final|editable) )?summary(?: screen| page)?$/i.test(clause)){
        if(summary)return issue("Include the summary only once at the end.")
        summary=true;continue
      }
      if(summary)return issue("Place the summary after the last input screen.")
      if(unsupported.test(clause))return issue("This request includes a feature outside the local form builder. Online services, payments and accounts need separate implementation. No partial app was created.")
      // A named step must map to one screen. Keep ordering and conditions explicit.
      let screenName=""
      const named=clause.match(/^(?:on (?:the )?([a-z][a-z0-9 '-]{0,28}?)(?: screen| page)?,|(?:(?:screen|page) (\d+)\s*:\s*)?([a-z][a-z0-9 '-]{0,28}?)\s*(?::|[–—]| - ))\s*(.+)$/i)
      if(named&&!/^(?:choose|select|pick|fields?|allow|let|users)\b/i.test(clause)){
        if(named[2]&&Number(named[2])!==lines.length+1)return issue("Number screens in order. The next screen is "+(lines.length+1)+".")
        screenName=title((named[1]||named[3]).trim())
        if(names.has(screenName.toLowerCase()))return issue("Give each screen a different name. Summary is the final screen.")
        names.add(screenName.toLowerCase())
        clause=named[4]
      }
      const pick=clause.match(/^(?:(?:let|allow) (?:users|people|students|attendees|customers)(?: to)? |users (?:can )?)?(?:choose|select|pick)(?: (?:a |an |the )?([a-z][a-z -]{0,20}?))?(?:\s*:\s*| (?:between|from) )(.+)$/i)
      if(pick){
        if(screenName&&pick[1]&&screenName.toLowerCase()!==pick[1].toLowerCase())return issue("Use one name for this choice, for example “On Attendance, choose between Online and In person.”")
        const key=screenName||title(pick[1]||(!choices.length&&event?"Event":"Choice "+(choices.length+1)))
        const options=split(pick[2],true)
        if(options.length<2||options.length>4||options.some(s=>! /^[\p{L}\p{N}][\p{L}\p{N} '&-]{0,35}$/u.test(s)||/\b(?:with|must|include|ask|collect|enter|require|save|show|if|when|using|add|support|allow|enable|notify|process|submit|integrate|store|validate)\b/i.test(s)))
          return issue("Give each choice two to four short options, for example “Choose a slot: Morning or Afternoon.”")
        choices.push({key,options})
        lines.push("Choose "+key+": "+options.join(", "))
        continue
      }
      let text=clause,condition=""
      const suffix=screenName&&text.match(/^(.+?) (?:only )?(?:for|if) ([^,]+)$/i)
      if(suffix&&!/^(?:ask for|for |if |when )/i.test(text))text="For "+suffix[2]+", collect "+suffix[1].replace(/^(?:collect|enter|request) /i,"")
      const branch=text.match(/^(?:for|if|when) (?:users (?:choose|select) )?([^,]+),?\s+(?:ask for|collect|request) (.+)$/i)
      if(branch){
        const matches=choices.flatMap(c=>c.options.filter(x=>x.toLowerCase()===branch[1].toLowerCase()).map(option=>({key:c.key,option})))
        if(matches.length!==1)return issue("Use one distinct option from an earlier choice for “"+branch[1]+"”.")
        condition=" if "+matches[0].key+" = "+matches[0].option
        text=branch[2]
      }
      const labels=split(text.replace(/^(?:collect|ask for|request|include|enter|fields?\s*:?)\s+/i,"").replace(/^(?:their |the )/i,""),false)
      if(labels.length<2)return issue("List at least two fields together, for example “Collect name, email and phone.”")
      if(screenName&&labels.length>4)return issue("Use two to four fields per named screen. Split "+screenName+" into two screens.")
      const items=[]
      for(let name of labels){
        name=name.replace(/^(?:a |an |their )/i,"").replace(/\s+fields?$/i,"").trim()
        const numeric=/^(?:age|seats|tickets|quantity|rating|guests|attendees|amount|budget|price|number of (?:guests|attendees|seats|tickets|people))$/i.test(name)
        const email=/^(?:contact |parent |work )?e-?mail(?: address)?$/i.test(name)
        const plain=/^(?:(?:full |first |last |student |parent |company |college |contact |participant |customer |team )?name|(?:mobile|phone|contact)(?: number)?|address|city|state|country|zip code|pin code|postal code|department|branch|course|year|class|section|college|school|company|roll number|student id|role|subject|message|comments?|feedback|notes?|topic|material|size|preferences?|date|time|reason|description|event|location|team|dietary restrictions|experience)$/i.test(name)
        if(!numeric&&!email&&!plain)return issue("I could not map “"+name+"” to a field. Use a short field name or specify custom fields with the App: format.")
        const id=screenName+"/"+condition+"/"+name.toLowerCase()
        if(fields.has(id))return issue("List “"+name+"” only once per step.")
        fields.add(id)
        items.push(title(name)+(numeric?" [number]":email?" [email]":""))
      }
      while(items.length){
        const group=items.splice(0,items.length===5?3:4)
        forms++
        const stepName=screenName||(forms===1?"Details":"Details "+forms)
        if((stepName+condition).length>56)return issue("Shorten the name or condition for "+stepName+".")
        lines.push("Form "+stepName+condition+": "+group.join(", "))
      }
    }
    if(cloud&&(records||device))return issue("Choose Supabase or device storage. The cloud form does not upload local records.")
    if(records&&device)return issue("Choose one storage mode for this form. Keep completed responses or allow one paused draft.")
    if(count!==null&&lines.length+1!==count)return issue("You requested "+count+" screens. I found "+lines.length+" input screens plus one summary. Adjust the count or describe the missing steps.")
    if(!forms&&!(multi&&choices.length))return issue("What should the form collect? Try “Collect name, email and phone.”")
    if(lines.length>7)return issue("The local builder supports up to seven steps plus a summary.")
    const parsed=parseLocalFlow(["App: "+brand,...records?["Save: responses"]:device?["Save: device"]:[],...lines].join("\n"))
    if(cloud&&parsed.design)parsed.design.direction="Local workflow. Supabase export requested. Separate invitation-only account responses."
    if(parsed.design&&!multi){
      const purpose=/booking/i.test(head[1])?"booking":/feedback|survey/i.test(head[1])?"feedback":/event|conference|workshop|rsvp/i.test(head[1])?"event":""
      if(purpose)parsed.design.direction+=" Layout: "+purpose+"."
    }
    return {...parsed,plain:true}
  }
  function flowOutline(design){
    return design.screens.slice(0,-1).map((s,i)=>(i+1)+". "+s.title+" · "+s.items.map(x=>flowField(x).label).join(", ")).join("\n")
  }
  function flowFacts(design){
    const fields=design.screens.filter(s=>s.layout==="form").flatMap(s=>s.items.map(flowField))
    return [fields.length?"All fields are required.":"",
      fields.some(f=>f.type==="email")?"Email format is checked.":"",
      fields.some(f=>f.type==="number")?"Number fields are checked.":"",
      design.direction.includes("Supabase export requested.")?"Cloud setup required. After approval open Code → Cloud responses. Only the separate Supabase export syncs. This preview sends nothing.":design.direction.includes("Save: responses.")?"The export can store 100 unencrypted responses in this browser. Preview records are temporary.":design.direction.includes("Save: device.")?"The exported app keeps one unencrypted draft in this browser when you choose Save and pause. Preview data is temporary.":"Answers clear on reload.",
      "Nothing is submitted."].filter(Boolean).join(" ")
  }
  el("previewAdvice").onclick=()=>{
    const advice=el("previewAdvice")
    advice.setAttribute("aria-expanded",String(advice.getAttribute("aria-expanded")!=="true"))
    consent.checked=false
    sync()
  }
  function syncFlowChoice(){
    const button=el("localFlow"),info=el("flowInfo"),advice=el("previewAdvice")
    const parsed=view==="chat"&&!designer.value&&!workflow.active?chatFlow(goal.value):null
    const show=!!parsed
    el("flowExample").hidden=!parsed?.plain
    el("flowChoice").hidden=button.hidden=!show

    const ready=!!parsed?.design
    button.hidden=!show||(!ready&&!!parsed?.plain)
    if(!ready)advice.setAttribute("aria-expanded","false")
    const adviceOpen=advice.getAttribute("aria-expanded")==="true"
    advice.hidden=!ready
    advice.textContent=adviceOpen?"Hide AI options":"Ask AI instead"
    el("controls").classList.toggle("localOnly",ready&&!adviceOpen)
    el("compose").classList.toggle("previewOnly",ready&&!adviceOpen)
    send.classList.toggle("flowChat",ready)
    if(!show)return false
    const design=parsed.design
    button.textContent=ready?"Preview app":"Check my brief"
    el("previewBriefTitle").textContent=ready?design.brand+" · "+design.screens.length+" screens":"Finish your brief"
    const detail=ready?(parsed.sample?"Suggested example with Workshop, Seminar, Name and Email. Edit these in Design.\n":"")+(parsed.plain?flowOutline(design)+"\n"+design.screens.length+". Summary · Review and edit":design.screens.map(s=>s.title).join(" → "))+"\n"+flowFacts(design)+" No AI request needed.":parsed.error
    const hint=detail+(turn.value.trim()?" Preview uses only the original brief.":"")
    if(info.textContent!==hint)info.textContent=hint
    return ready
  }
  function filePreviewButtons(){
    const blocked=busy||closed||workflow?.active||runtime?.running||coder.stale||!designer.approved
    const ready=!!coder.snapshot()["index.html"]?.trim()
    el("formCloud").hidden=!designer.approved||behaviorPlan(designer.value).kind!=="workflow"
    el("formSQL").disabled=el("formHTML").disabled=blocked||coder.pending
    for(const id of ["designStyle","chatStyle"]){
      el(id).hidden=!designer.approved||behaviorPlan(designer.value).kind==="race"
      el(id).disabled=blocked||coder.pending
    }
    el("codeFiles").disabled=blocked||!ready||coder.pending
    el("previewProposal").hidden=!coder.pending||!["index.html","style.css"].includes(coder.selected)
    el("previewProposal").disabled=blocked||(!ready&&coder.selected!=="index.html")
  }
  el("designStyle").onclick=el("chatStyle").onclick=()=>{
    if(locked()||!designer.approved||coder.stale||!coder.draftStyle())return
    coder.fillMissing()
    switchView("code")
    el("codePrompt").focus()
    el("aiFile").scrollIntoView({block:"center"})
    userMessage.textContent="Design instruction ready. Missing template files were prepared locally. Nothing has been sent."
  }
  function previewFiles(proposed=false){
    if(busy||closed||workflow.active||runtime?.running||!designer.approved||coder.stale||!!coder.pending!==proposed)return
    const files=coder.snapshot()
    const original=files["style.css"]||""
    if(proposed){
      const {path,value}=coder.proposal()
      if(!["index.html","style.css"].includes(path)||!value)return
      files[path]=value
    }
    const html=files["index.html"],css=files["style.css"]||""
    const reviewed=proposed&&coder.selected==="style.css"?()=>coder.reviewedStyle?.(css):null
    const prefix=proposed?"Proposed change · Nothing applied. ":""
    if(!html?.trim()){userMessage.textContent="Generate index.html in Code to preview these files.";return}
    const d=designer.value,base=projectSource(d,true)
    if(html===base["index.html"]){
      const matched=files["rules.js"]===base["rules.js"]&&
        (files["app.js"]===base["app.js"]||files["app.js"]===projectSource(d)["app.js"])
      const design={brand:d.brand,direction:d.direction,accent:d.accent,
        screens:d.screens.map(({title,layout,description,items,action,next})=>({title,layout,description,items,action,next}))}
      const compare=reviewed&&original.length<=100000?{original}:{}
      openFileView({design,css,...compare},prefix+(matched?"Temporary app · Built-in behavior. Inputs reset on close.":"Design fallback · Missing or changed scripts are not running."),reviewed)
    }else openFileView({html,css},prefix+"HTML and CSS layout only. Scripts, external assets, links and submissions are disabled.",reviewed)
  }
  function selectStyle(side){
    const frame=el("viewBody").querySelector("iframe")
    if(!frame||el("compareStyles").hidden)return
    frame.contentWindow.postMessage({styleSide:side},"*")
    el("viewCurrent").setAttribute("aria-pressed",String(side==="current"))
    el("viewProposed").setAttribute("aria-pressed",String(side==="proposed"))
  }
  el("viewCurrent").onclick=()=>selectStyle("current")
  el("viewProposed").onclick=()=>selectStyle("proposed")
  function openFileView(payload,notice,reviewed=null){
    const dialog=el("fileView"),body=el("viewBody"),label=el("viewStatus")
    if(dialog.open||closed||busy||workflow.active)return
    el("fileViewTitle").textContent="File preview"
    dialog.showModal()
    body.classList.remove("phone");el("viewSize").setAttribute("aria-pressed","false")
    if((payload.html?.length||0)>100000||payload.css.length>100000){
      label.textContent="Preview supports up to 100,000 characters per file.";return
    }
    const checks=el("viewChecks"),probes=el("viewProbes")
    const measure=!!payload.design||typeof payload.html==="string"
    checks.hidden=!measure
    checks.textContent=measure?"Checking app screens at phone and desktop widths…":""
    const compare=typeof payload.original==="string"&&!!payload.design
    let scenario=null
    if(compare){
      el("fileViewTitle").textContent="Compare"
      try{scenario=parseBrowserSteps(sampleSteps(payload.design).join("\n"))}catch{}
    }
    let shown=false,passed=!measure
    if(measure){
      const reports=new Map()
      const widths=[320,1024]
      for(const width of widths){
        const test=previewFrame({...payload,measure:true,scenario},"Layout check",result=>{
          test.remove()
          const total=payload.design?.screens.length??1
          function describe(r){
            const valid=r?.width===width&&Number.isInteger(r.count)&&r.count<=total&&
              ["hidden","overflow","small","board","untappable","contrast"].every(key=>Array.isArray(r[key])&&r[key].every(n=>Number.isInteger(n)&&n>=1&&n<=total))
            if(!valid)return {ok:false,text:"Check unavailable"}
            const issues=[]
            if(r.count!==total)issues.push("Reached "+r.count+" of "+total+" screens")
            for(const [key,message] of [["hidden","Hidden controls or content"],["overflow","Content too wide"],["board","Board too small or distorted"],["untappable","Cannot tap controls"],["contrast","Low text contrast on solid colors"],["small","Tap targets under 44 px"]]){
              const steps=r[key]
              if(steps.length)issues.push(payload.design?message+" (screen"+(steps.length===1?"":"s")+" "+steps.sort((a,b)=>a-b).join(", ")+")":message)
            }
            let ok=r.count===total&&!r.hidden.length&&!r.overflow.length&&!r.board.length&&!r.untappable.length
            if(compare){
              if(!scenario)issues.push("No automatic steps")
              else if(r.interaction?.ok===true&&r.interaction.step===scenario.length)issues.push(scenario.length+" steps passed")
              else{
                issues.push("Failed step "+(r.interaction?.step||"?")+(r.interaction?.reason==="covered"?" · Control covered or clipped":""))
                ok=false
              }
            }
            return {ok,small:r.small.length>0,text:issues.join(" · ")||"Fits"}
          }
          const proposed=describe(result)
          if(compare&&proposed.ok){
            const baseline=result.baseline
            const regressions=[]
            if(!Array.isArray(baseline?.small)||!Array.isArray(baseline.contrast)){
              regressions.push("Current style check unavailable")
            }else{
              if(result.small.some(n=>!baseline.small.includes(n)))regressions.push("Keep controls at least 44 × 44 px")
              if(result.contrast.length)regressions.push("Increase text contrast to 4.5:1 or 3:1 for large text")
            }
            if(regressions.length){
              proposed.ok=false
              proposed.text+=" · "+regressions.join(" · ")
            }
          }
          reports.set(width,{...proposed,before:compare?describe(result?.baseline):null})
          if(reports.size!==widths.length)return
          passed=widths.every(w=>reports.get(w).ok)
          const heading=payload.design?"Layout check · "+total+" screens · Sample data":"Static HTML · One layout · Scripts disabled"
          const lines=side=>widths.map(w=>w+" px — "+(side==="before"?reports.get(w).before:reports.get(w)).text).join("\n")
          checks.textContent=compare?"Current\n"+lines("before")+"\nProposed\n"+lines("after"):heading+"\n"+lines("after")
          if(reviewed&&!passed)checks.textContent+="\nAI styling blocked. Review flagged screens or reopen if checks were unavailable."
          if(compare&&passed){
            const details=document.createElement("details"),summary=document.createElement("summary")
            summary.textContent=widths.some(w=>reports.get(w).small)?"Small tap targets · See checks":scenario?"Sample steps passed · See checks":"Layout fits · See checks"
            details.append(summary,document.createTextNode(checks.textContent))
            checks.replaceChildren(details)
          }
          if(shown&&passed)reviewed?.()
        })
        test.width=String(width)
        test.height=width===320?"640":"768"
        test.tabIndex=-1
        probes.append(test)
      }
    }
    label.textContent="Preparing preview…"
    body.append(previewFrame(payload,"Current file preview",ok=>{
      shown=ok
      if(compare&&ok){
        el("compareStyles").hidden=false
        el("viewCurrent").setAttribute("aria-pressed","false")
        el("viewProposed").setAttribute("aria-pressed","true")
      }
      if(ok&&passed)reviewed?.()
      label.textContent=ok?notice:"No supported layout to show. Check the markup or use the design preview."
    }))
  }
  el("codeFiles").onclick=el("chatFiles").onclick=()=>previewFiles()
  el("previewProposal").onclick=()=>previewFiles(true)
  el("viewSize").onclick=()=>el("viewSize").setAttribute("aria-pressed",String(el("viewBody").classList.toggle("phone")))
  let testPayload=null,runId=0
  const testInput=el("trySteps"),testResult=el("tryResult")
  function resetSteps(){
    runId++
    for(const frame of el("tryProbes").querySelectorAll("iframe")){frame.dispose();frame.remove()}
    testResult.textContent=""
    el("tryRun").disabled=false
  }
  testInput.oninput=resetSteps
  function sampleSteps(d){
    const plan=behaviorPlan(d),first=d.screens[0]
    if(plan.kind==="cart")return ["click Add "+plan.products[0].name+" · 0 in cart","click Review cart","click Confirm demo order","expect "+d.screens[2].title]
    if(plan.kind==="race")return ["click "+first.action,"expect "+d.screens[1].title]
    if(plan.kind==="loan")return ["click "+first.items[0]+" · Available","click Check out","expect "+d.screens[2].title]
    const steps=[]
    for(const [i,s] of d.screens.entries()){
      if(plan.kind==="workflow"){
        const rule=plan.conditions.find(r=>r.step===i)
        if(rule&&rule.option!==0)continue
      }
      if(steps.length&&(plan.kind!=="workflow"||s.layout==="success"||steps.length+s.items.length+2>16)){
        steps.push("expect "+s.title.replace(/\s+if\s+.+?\s*=.+$/i,""))
        break
      }
      if(s.layout==="list")steps.push("click "+s.items[0])
      else{
        if(s.layout==="form")for(const item of s.items){
          const field=plan.kind==="workflow"?flowField(item):{label:item}
          steps.push("fill "+field.label+" = "+(field.type==="email"?"example@example.invalid":field.type==="number"?"2":"Sample"))
        }
        steps.push("click "+s.action)
      }
      if(plan.kind!=="workflow"){steps.push("expect "+d.screens[s.next].title);break}
    }
    return steps
  }
  el("tryRun").onclick=()=>{
    if(!testPayload||!el("fileView").open||closed||busy)return
    resetSteps()
    let steps
    try{steps=parseBrowserSteps(testInput.value)}catch(error){testResult.textContent=error.message;return}
    const id=runId,results=[]
    el("tryRun").disabled=true
    testResult.textContent="Running on fresh previews…"
    for(const [i,width] of [360,1280].entries()){
      const frame=previewFrame({...testPayload,steps},"Interaction check",report=>{
        frame.remove()
        if(id!==runId)return
        const step=report?.step
        const valid=report?.width===width&&Number.isInteger(step)&&step>0&&step<=steps.length
        const reasons={missing:"not found or hidden",ambiguous:"more than one match",disabled:"control unavailable",covered:"control covered or clipped",invalid:"invalid entry"}
        results[i]=width+" px · "+(!valid?"Check unavailable":report.ok===true&&step===steps.length?"Passed "+step+" steps":"Step "+step+" failed · "+(reasons[report.reason]||"review the action"))
        if(results[0]&&results[1]){
          testResult.textContent=results.join("\n")
          el("tryRun").disabled=false
        }
      })
      frame.width=String(width);frame.height="800";frame.tabIndex=-1
      el("tryProbes").append(frame)
    }
  }
  el("chatTest").onclick=()=>{
    if(locked()||!designer.value||designer.validate(designer.value)||behaviorPlan(designer.value).reason)return
    const d=designer.value,base=projectSource(d,true)
    const current=designer.approved&&!coder.stale?coder.snapshot():{}
    const css=current["index.html"]===base["index.html"]&&current["style.css"]||base["style.css"]
    const design={brand:d.brand,accent:d.accent,direction:d.direction,screens:d.screens.map(({title,layout,description,items,action,next})=>({title,layout,description,items,action,next}))}
    openFileView({design,css},"Generated behavior only. Custom scripts are excluded.")
    if(!el("fileView").open||css.length>100000)return
    el("fileViewTitle").textContent="Test app"
    testPayload={design,css}
    el("tryPanel").hidden=false
    testInput.value=sampleSteps(design).join("\n")
    el("tryRun").click()
  }
  function closeFileView(){
    resetSteps();testPayload=null;testInput.value=""
    el("compareStyles").hidden=true
    el("tryPanel").hidden=true
    el("tryPanel").querySelector("details").open=false
    for(const frame of el("viewProbes").querySelectorAll("iframe"))frame.dispose()
    el("viewProbes").replaceChildren()
    el("viewChecks").hidden=true
    el("viewChecks").textContent=""
    el("viewBody").querySelector("iframe")?.dispose()
    el("viewBody").replaceChildren()
    el("fileView").close()
  }
  el("viewClose").onclick=closeFileView
  el("fileView").oncancel=e=>{e.preventDefault();closeFileView()}
  const previewMode=()=>document.body.classList.contains("dark")?"night":"day"
  new MutationObserver(()=>{
    for(const frame of document.querySelectorAll("#appFrame iframe,#viewBody iframe"))
      frame.contentWindow?.postMessage({akaiMode:previewMode()},"*")
  }).observe(document.body,{attributes:true,attributeFilter:["class"]})
  function previewFrame(payload,title,done){
    const frame=document.createElement("iframe"),channel=new MessageChannel()
    frame.title=title
    frame.setAttribute("sandbox","allow-scripts")
    frame.referrerPolicy="no-referrer"
    frame.src="./chat-preview.html?v=15"
    const timer=setTimeout(()=>finish(false),10000)
    frame.dispose=()=>{clearTimeout(timer);channel.port1.close();frame.onload=null}
    function finish(ok){
      frame.dispose()
      if(frame.isConnected)done(ok)
    }
    channel.port1.onmessage=e=>finish(payload.measure||payload.steps?e.data:e.data===true)
    frame.onload=()=>{
      frame.onload=null
      frame.contentWindow.postMessage({...payload,akaiMode:previewMode()},"*",[channel.port2])
    }
    return frame
  }
  let frameRevision=null,disposeFrame=null,frameCSS=null
  function clearFrame(){
    disposeFrame?.();disposeFrame=null
    frameRevision=null;frameCSS=null
    el("appFrame").replaceChildren()
  }
  function previewControls(){
    const show=view==="chat"&&!!designer.value&&!workflow.active
    el("inlineApp").hidden=!show
    if(!show){if(!designer.value)clearFrame();return}
    el("chatFiles").hidden=!designer.approved||coder.stale||!coder.snapshot()["index.html"]?.trim()
    el("chatFiles").disabled=locked()
    el("appHeading").textContent=designer.value.brand
    el("chatTest").disabled=el("reviewApp").disabled=el("toggleApp").disabled=el("restartApp").disabled=locked()
    if(frameRevision!==null&&frameRevision!==designer.revision)clearFrame()
    const expanded=frameRevision!==null
    el("toggleApp").textContent=expanded?"Hide":"Preview app"
    el("toggleApp").setAttribute("aria-expanded",String(expanded))
    el("appFrame").hidden=el("restartApp").hidden=!expanded
    if(expanded&&designer.approved&&!coder.stale&&frameCSS!==coder.snapshot()["style.css"]&&coder.snapshot()["style.css"])
      el("appNotice").textContent="The stylesheet changed. Restart preview to load it and clear temporary entries."
    if(!expanded)el("appNotice").textContent="Test the design here with sample data. Existing source files stay unchanged."
  }
  function showApp(){
    if(locked()||view!=="chat"||!designer.value)return
    clearFrame()
    const design=designer.value,problem=designer.validate(design)||behaviorPlan(design).reason
    if(problem){previewControls();el("appNotice").textContent=problem;return}
    const payload={brand:design.brand,direction:design.direction,accent:design.accent,
      screens:design.screens.map(({title,description,action,layout,next,items})=>({title,description,action,layout,next,items:[...items]}))}
    frameRevision=designer.revision
    const current=designer.approved&&!coder.stale?coder.snapshot():{}
    const css=current["style.css"]&&current["index.html"]===projectSource(design,true)["index.html"]?current["style.css"]:undefined
    frameCSS=css
    const frame=previewFrame({design:payload,css},design.brand+" preview",ok=>{
      el("appNotice").textContent=ok?"Temporary preview. Use sample data only. Hiding, editing or restarting clears preview inputs.":"Preview unavailable. Restart or open Review design."
    })
    disposeFrame=frame.dispose
    el("appFrame").append(frame)
    previewControls()
    el("appNotice").textContent="Loading preview…"
    el("inlineApp").scrollIntoView({block:"nearest"})
  }
  el("toggleApp").onclick=()=>{
    if(frameRevision===null)showApp()
    else{clearFrame();previewControls()}
  }
  el("restartApp").onclick=showApp
  el("reviewApp").onclick=()=>{
    if(locked()||!designer.value)return
    switchView("design")
    el("canvas").focus({preventScroll:true});el("canvas").scrollIntoView({block:"start"})
  }
  function previewInChat(){
    changed();showApp()
    userMessage.textContent="Try the app below. Review design when you’re ready to approve it."
  }
  let undoEdit=null
  function proposedEdit(){
    const current=designer.value
    if(!current||view!=="chat"||locked())return null
    const line=turn.value.trim().replace(/^please\s+/i,"").replace(/[.!]$/,"")
    const color=line.match(/^(?:change|set|make) (?:the )?(?:app |button )?(?:accent|colou?r|accent colou?r) (?:to )?(teal|blue|indigo|rust)$/i)
    const rename=line.match(/^rename (?:the )?app to (.{1,40})$/i)
    const label=line.match(/^rename (?:the )?button on screen ([1-8]) to (.{1,42})$/i)
    const field=line.match(/^add (?:a )?([a-z][a-z ]{0,24}) field to screen ([1-8])$/i)
    const next=structuredClone(current)
    let detail
    if(color){
      next.accent=color[1].toLowerCase()
      detail="Accent · "+current.accent+" → "+next.accent
    }else if(rename){
      next.brand=rename[1]
      detail=current.brand+" → "+next.brand
    }else if(label&&next.screens[label[1]-1]){
      const screen=next.screens[label[1]-1]
      detail=screen.title+" · "+screen.action+" → "+label[2]
      screen.action=label[2]
    }else if(field&&next.screens[field[2]-1]?.layout==="form"&&/^Local workflow\./.test(next.direction)){
      const screen=next.screens[field[2]-1],name=field[1].trim()
      if(screen.items.some(x=>flowField(x).label.toLowerCase()===name.toLowerCase()))return null
      screen.items.push(name+(/^email$/i.test(name)?" [email]":""))
      detail="Add required field "+name+" to "+screen.title
    }else return null
    if(JSON.stringify(next)===JSON.stringify(current)||designer.validate(current)||designer.validate(next))return null
    return {next,detail}
  }
  function editControls(){
    previewControls()
    const show=view==="chat"&&!!designer.value&&!workflow.active
    el("chatEdit").hidden=!show
    if(!show)return
    const proposal=proposedEdit()
    el("editHint").textContent=proposal?proposal.detail+". Review again before generating code.":"Edit this design locally. Try “Change button color to teal” or “Rename app to BookNest”."
    el("applyChatEdit").hidden=!proposal
    el("undoChatEdit").hidden=!undoEdit||undoEdit.revision!==designer.revision||locked()
    el("editPrompt").hidden=!!proposal
    el("editPrompt").disabled=locked()
  }
  el("editPrompt").onclick=()=>{
    el("follow").open=true;turn.focus()
  }
  function applyEdit(next,detail,undo){
    if(locked()||view!=="chat"||!designer.value||designer.validate(next))return
    if((designer.approved||coder.dirty)&&!confirm("This resets design approval. Existing source files stay unchanged and may need rebuilding. Continue?"))return
    const previous=structuredClone(designer.value)
    designer.mount(next)
    undoEdit=undo?null:{revision:designer.revision,previous}
    workflow.invalidate()
    bubble("You",undo?"Undo edit":turn.value.trim())
    bubble("AKAI · Local",detail+". Preview updated. Source files are unchanged.")
    if(!undo)turn.value=""
    retrying=false;changed();showApp()
  }
  el("applyChatEdit").onclick=()=>{
    const proposal=proposedEdit()
    if(proposal)applyEdit(proposal.next,proposal.detail,false)
  }
  el("undoChatEdit").onclick=()=>{
    if(undoEdit&&undoEdit.revision===designer.revision)applyEdit(undoEdit.previous,"Previous design restored",true)
  }
  function sync(){
    editControls()
    if(!el("projectBox").hidden)paintProject()
    el("shareRow").hidden=view!=="chat"||!(documents.length||designer.value||answer.textContent||taskBoard.state()?.length)
    el("shareProgress").disabled=attachment.disabled=busy||closed
    for(const [id,keys] of [["dbReference",["Supabase"]],["deployReference",["Cloudflare","AWS"]]]){
      const info=keys.map(key=>connections.forProvider(key)).filter(Boolean).join("\n")
      el(id).hidden=!info;el(id).textContent=info
    }
    const {text,count}=context()
    solo.sync();adaptation.sync()
    const analyzing=view==="chat"&&!studio.hidden&&!workflow.active
    reviewBrief(goal.value,turn.value,catalog,expiry>Date.now()?facts:[],busy||closed,analyzing)
    acquisition.controls()
    el("buildTasks").disabled=busy||closed
    updateLookup()
    el("activeRoute").textContent=coordination.route(view)
    designer.lock();coder.sync();memory?.sync();coordination.sync()
    el("controls").hidden=workflow.active||!Object.hasOwn(actions,view)
    const n=selectedNotes().length
    el("attachment").hidden=!n
    el("attachment").textContent=n+" temporary reference"+(n===1?"":"s")+" attached"
    el("restore").disabled=busy||!file.files?.length
    for(const {box} of facts)box.disabled=busy
    for(const item of steps)item.disabled=busy
    for(const field of [file,el("research"),el("suggest"),el("drop")])field.disabled=busy
    const localQuestion=(turn.value||goal.value).trim()
    el("localProgress").hidden=view!=="chat"||!(/\b(what.s next|what is next|progress|project status|what is left|implementation plan|database schema|test results|which files|where are we|what.s pending)\b/i.test(localQuestion))
    el("localProgress").disabled=busy||closed
    el("localRules").hidden=view!=="chat"||!(/\b(?:inputs?|ask for|start|infer|calculate)\b/i.test(goal.value)&&/\b(?:test|expect|gives)\b/i.test(goal.value))
    el("localRules").disabled=busy||closed||workflow.active
    el("localGame").hidden=view!=="chat"||!!designer.value||!(/\bludo\b/i.test(goal.value))
    el("previewGuide").hidden=view!=="design"||!designer.value?.direction?.startsWith("Local workflow.")||designer.approved
    replyControls()
    const flowReady=syncFlowChoice()
    el("localFlow").disabled=busy||closed||workflow.active
    el("localCart").hidden=view!=="chat"||!!designer.value||!/\bcart\b/i.test(goal.value)
    if(!el("localCart").hidden){
      const parsed=cartBrief(goal.value)
      el("localCart").textContent=(parsed.sample?"Try sample cart":parsed.error?"Check cart brief":"Build cart from brief")+" · No AI request"
    }
    el("localCart").disabled=busy||closed||workflow.active
    el("localGame").disabled=busy||closed||workflow.active
    el("newChat").disabled=busy||closed||workflow.active||runtime.running
    el("pending").hidden=view==="chat"||!turn.value.trim()
    el("review").textContent=text
    el("summary").textContent="Review outgoing text · "+count+" of "+messages.length+" prior exchanges"
    send.textContent=busy?"Working…":flowReady?"Ask AI for advice only":view==="documents"&&documents.length?"Regenerate six documents":actions[view]
    send.disabled=busy||closed||el("controls").classList.contains("localOnly")||(view==="design"&&coordination.blocked())||!consent.checked||!goal.value.trim()||text.length>8000
    for(const field of [goal,notes,turn,consent,draft,doc,el("forget"),el("clear"),...Object.keys(actions).map(el)])field.disabled=busy
    el("download").disabled=busy||documents.length!==6||documents.some(d=>!d.trim())
  }
  function changed(){consent.checked=false;sync()}
  window.addEventListener("focus",()=>{acquisition.expire();reviewBrief.expire()})
  window.addEventListener("pagehide",()=>{
    closeFileView();clearFrame();provider_token="";connections.reset();dropAttachment();panels();el("projectQuestion").value="";workflow.stopLocal();reviewBrief.clear();acquisition.clear();coordination.receipt("",[]);discard()
    tracker.reset();adaptation.reset();behaviour.reset();solo.reset();gaps.stopHandoff();gaps.closeMemory()
    gaps.render();changed()
  })
  function switchView(mode){
    acquisition.expire();gaps.closeMemory()
    solo.invalidate()
    if(mode!=="chat"){panels();dropAttachment()}
    if(mode!=="chat")retrying=false
    view=mode
    if(view==="design")showGuide()
    el("deliveryPane").hidden=mode!=="delivery"
    el("delivery").setAttribute("aria-pressed",String(mode==="delivery"))
    el("securityPane").hidden=mode!=="security"
    el("security").setAttribute("aria-pressed",String(mode==="security"))
    el("researchPane").hidden=mode!=="research"
    el("testingPane").hidden=mode!=="testing"
    el("testing").setAttribute("aria-pressed",String(mode==="testing"))
    el("codePane").hidden=mode!=="code"
    el("code").setAttribute("aria-pressed",String(mode==="code"))
    el("codeConsent").checked=false
    el("research").setAttribute("aria-pressed",String(mode==="research"))
    if(mode==="research"){acquisition.expire();expire();gaps.render()}
    if(mode==="research"&&!facts.length&&!choices.some(c=>c.box.checked))rank(false)
    for(const name of Object.keys(actions)){
      el(name+"Pane").hidden=name!==view
      el(name).setAttribute("aria-pressed",String(name===view))
    }
    changed()
    const previous=view==="documents"?source:view==="plan"?planSource:""
    userMessage.textContent=mode==="delivery"?"Local packaging only. Nothing is published.":mode==="security"?"Local review only. No source is sent.":mode==="testing"?"Testing stays in this tab. No model request.":previous==="changed"?"Inputs changed since this draft. Review before using it.":"Only reviewed public text is sent."
  }
  el("delivery").onclick=()=>switchView("delivery")
  el("security").onclick=()=>switchView("security")
  el("testing").onclick=()=>switchView("testing")
  el("code").onclick=()=>switchView("code")
  el("research").onclick=()=>switchView("research")
  for(const name of Object.keys(actions))el(name).onclick=()=>switchView(name)
  for(const field of [goal,turn,notes])field.oninput=()=>{
    if(field===goal||field===turn)retrying=false
    if(field===goal){
      dropAttachment();acquisition.clear();taskBoard.changed();solo.invalidate()
      if(documents.length)coordination.invalidate()
      designer.resetApproval();workflow.invalidate()
      if(facts.length)discard("Brief changed. Match sources again.")
      coordination.receipt("",[])
    }
    if(field!==turn){if(source)source="changed";if(planSource)planSource="changed"}
    changed()
    if(view==="documents"&&source||view==="plan"&&planSource)userMessage.textContent="Inputs changed. Existing drafts are unchanged."
  }
  consent.onchange=sync
  doc.onchange=()=>{draft.value=documents[Number(doc.value)]||"";coordination.sync()}
  draft.oninput=()=>{coordination.invalidate(Number(doc.value));documents[Number(doc.value)]=draft.value;designer.resetApproval();sync()}
  function makeHandover(cloud=false){
    let design=designer.value
    if(cloud&&design)design={...design,screens:design.screens.map(({note,...screen})=>screen)}

    const text=["AKAI · Project handover",...documents.map((d,i)=>"0"+(i+1)+" · "+titles[i]+"\n"+d),
      "Workspace checklist\n"+stages.map((s,i)=>(steps[i].checked?"[x] ":"[ ] ")+s).join("\n")].join("\n\n")+(designer.value?"\n\nAKAI screen design v1\n"+JSON.stringify(design,null,2):"")
    parseHandover(text)
    return text
  }
  el("download").onclick=()=>{
    if(busy||closed||(!documents.length&&!designer.value))return
    if(documents.some(d=>!d.trim())){userMessage.textContent="Complete all six drafts before downloading.";return}
    if(designer.value&&designer.validate(designer.value)){userMessage.textContent="Fix incomplete design fields before downloading.";return}
    let text
    try{
      text=makeHandover()
    }catch{userMessage.textContent="Shorten drafts to 512 KiB and remove duplicate section headings before exporting.";return}
    const url=URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}))
    const a=document.createElement("a")
    a.href=url;a.download="AKAI-project-handover.txt";a.click()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
  function forget(keepHistory=false){
    if(keepHistory)lockChats?.newChat();else lockChats?.()
    for(const name of ["formSlug","formKey","formRef"])el(name).value=""
    el("formExportStatus").textContent="";el("formCloud").open=false
    closeFileView();clearFrame();undoEdit=null;retrying=false;activeChat?.abort()
    dropAttachment();panels();el("projectQuestion").value="";connections.reset();el("projectRead").value="overview"
    logic.reset()
    reviewBrief.clear();acquisition.clear()
    coordination.receipt("",[]);discard();notes.value="";messages=[];historyBox.replaceChildren();source=source?"changed":"";planSource=planSource?"changed":""
    changed()
  }
  el("forget").onclick=()=>{
    if((messages.length||historyBox.children.length||attachment.value||connections.dirty||logic.dirty)&&!confirm("Clear notes, local references, rule drafts and conversation? Generated drafts may still contain information from them."))return
    forget()
    userMessage.textContent="Notes and conversation cleared. Check existing drafts for references."
  }
  const dirty=()=>hasWork(false)
  const hasWork=(ignoreSaved)=>Boolean(el("projectQuestion").value||connections.dirty||attachment.value||(!ignoreSaved&&historyBox.children.length)||logic.dirty||tracker.dirty||adaptation.dirty||behaviour.dirty||solo.dirty||coder.dirty||designer.value||facts.length||(!ignoreSaved&&goal.value)||notes.value||turn.value||(!ignoreSaved&&messages.length)||documents.length||answer.textContent||steps.some(s=>s.checked))
  function clear(){
    taskBoard.reset();compatibility.reset();recovery?.reset();integrations?.reset();coordination.reset();memory?.reset();workflow.reset();repair.reset()
    file.value="";goal.value="";turn.value="";draft.value="";answer.textContent="";answer.hidden=true
    tracker.reset();adaptation.reset();behaviour.reset();solo.reset();designer.clear();coder.clear();documents=[];editor.hidden=true;source="";planSource="";steps.forEach(s=>s.checked=false)
    forget();rank(false);switchView("chat")
  }
  el("auditSample").onclick=()=>{
    if(busy||closed||dirty()||workflow.active||memory?.current){
      userMessage.textContent="Open an empty AKAI tab for the demo. Existing work was kept."
      return
    }
    goal.value="Build BookNest, a three screen library to check out and return two sample books. No external services."
    documents=[
      "BookNest helps a reader track loans on one device. As a reader I can borrow either title and return it without changing the other. Success means both statuses stay correct. Shared accounts are out of scope.",
      "Use plain HTML, CSS and JavaScript. Deliver index.html, style.css, app.js and rules.js. No external services. Use localStorage for loan IDs when available.",
      "Catalog → Book details → Confirmation → Catalog. Pick an available title to check out. Reopen a borrowed title to return it. Show a warning if storage fails.",
      "Use teal actions on a light surface. Give each title a text status and a visible keyboard focus indicator. Provide a route back to the catalog.",
      "Two fixed titles. Store a list of checked-out item IDs in browser storage. Start empty and fall back to temporary state if storage fails. No reader identity or remote database.",
      "Review the screens, build four files, test both titles and return one. Review storage and keyboard access. Keep the release local until approved."
    ]
    coordination.invalidate();source="ready";doc.value="0";doc.onchange();editor.hidden=false
    designer.mount({brand:"BookNest",accent:"teal",direction:"A quiet reading room with clear loan status.",screens:[
      {title:"Catalog",description:"Choose a title to see its loan status.",layout:"list",items:["Sky Atlas","River Notes"],action:"View book",next:1},
      {title:"Book details",description:"Review your selection.",layout:"detail",items:["One device","No account"],action:"Check out",next:2},
      {title:"Confirmation",description:"Check the updated status in the catalog.",layout:"success",items:["Loan updated","Review other titles"],action:"Back to catalog",next:0}
    ]})
    switchView("documents")
    userMessage.textContent="BookNest loaded locally. Start the local workflow and review the six sample drafts."
  }
  // Only fixed UI copy and validated counts enter the design. Keep brief text out of exports.
  el("localProgress").onclick=()=>{
    if(busy||closed)return
    el("projectQuestion").value=(turn.value||goal.value).slice(0,240)
    turn.value=""
    el("askLocal").click()
  }
  el("localRules").onclick=()=>{
    if(busy||closed||workflow.active||!goal.value.trim())return
    const loaded=logic.fromChat(goal.value)
    switchView("code")
    el("logicPanel").open=true
    el("logicPanel").scrollIntoView?.({block:"start"})
    userMessage.textContent=loaded?"Local build only. Review checks in Code.":"Existing local draft kept. Clear it before using a different brief."
  }
  el("localFlow").onclick=()=>{
    if(busy||closed||designer.value||workflow.active)return
    const parsed=/^\s*app:/i.test(goal.value)?parseLocalFlow(goal.value):chatFlow(goal.value)
    if(!parsed)return
    if(parsed.error){userMessage.textContent=parsed.error;goal.focus();return}
    designer.mount(parsed.design)
    previewInChat()
  }
  el("localCart").onclick=()=>{
    if(busy||closed||designer.value||workflow.active||!/\bcart\b/i.test(goal.value))return
    const parsed=cartBrief(goal.value)
    if(parsed.error){userMessage.textContent=parsed.error;goal.focus();return}
    designer.mount(parsed.design)
    previewInChat()
  }
  el("localGame").onclick=()=>{
    if(busy||closed||designer.value||workflow.active||! /\bludo\b/i.test(goal.value))return
    const design={brand:"Ludo",accent:"indigo",direction:goal.value,screens:[
      {title:"Ludo",layout:"detail",description:"Take turns on one device.",items:["Local play","No account needed"],action:"Start game",next:1},
      {title:"Game board",layout:"detail",description:"Roll the die and choose a legal piece.",items:["Enter on a six","Stars protect pieces"],action:"Roll die",next:2},
      {title:"Winner",layout:"success",description:"Shown only when all pieces reach home.",items:["Exact finish","Return to start"],action:"Restart",next:0}]}
    const plan=behaviorPlan(design)
    if(plan.kind!=="race"){userMessage.textContent=plan.reason||"Unsupported game.";return}
    design.direction="Local Ludo. "+plan.players+" players, "+plan.pieces+" pieces each. No blockades. A six or capture grants another roll. Three sixes end a turn. Exact finish."
    design.screens[0].items=[plan.players+" players",plan.pieces+" pieces per player"]
    designer.mount(design)
    previewInChat()
  }
  el("newChat").onclick=()=>{
    if(busy||closed||workflow.active||runtime.running)return
    if((connections.dirty||attachment.value||historyBox.children.length||logic.dirty||messages.length||turn.value||goal.value||notes.value||facts.length)&&
      !confirm("Start a new chat? This clears the conversation, public brief, temporary notes, connection references, local rule drafts and sources. Project files and saved copies stay in place."))return
    turn.value="";goal.value=""
    forget(true)
    goal.oninput()
    switchView("chat")
    userMessage.textContent="New chat · Project files stay in this tab."
    el("newChat").dispatchEvent?.(new Event("akai-ready"))
  }
  el("clear").onclick=()=>{
    if(dirty()&&!confirm("Clear all drafts, notes and messages from this tab? Download your handover and source ZIP first if needed."))return
    clear();userMessage.textContent="Tab cleared. Saved projects are unchanged."
  }
  exit.hidden=false
  exit.onclick=async()=>{
    if(dirty()&&!confirm("Sign out and discard all drafts in this tab?"))return
    closed=true;provider_token="";clear();studio.hidden=true;exit.hidden=true;el("intro").hidden=false
    userMessage.textContent="Signing out…"
    const end=await fetch(origin+'/auth/v1/logout?scope=local',{method:'POST',headers,redirect:'error'}).catch(()=>null)
    delete headers.Authorization
    userMessage.textContent=end?.ok?"Signed out.":"Drafts cleared. Server sign-out could not be verified."
    start.hidden=false
  }
  function bubble(who,text){
    const item=document.createElement("div"),title=document.createElement("b")
    item.className=who==="You"?"bubble mine":"bubble"
    title.textContent=who;item.append(title)
    function prose(text){
      if(who!=="AKAI"){item.append(text);return}
      let offset=0
      for(const match of text.matchAll(/\*\*([^*\r\n]{1,120})\*\*/g)){
        const strong=document.createElement("strong")
        strong.textContent=match[1]
        item.append(text.slice(offset,match.index),strong)
        offset=match.index+match[0].length
      }
      item.append(text.slice(offset))
    }
    function copyButton(value,label){
      const copy=document.createElement("button")
      copy.textContent=label;copy.className="copyText"
      copy.onclick=async()=>{
        try{await navigator.clipboard.writeText(value);copy.textContent="Copied"}
        catch{copy.textContent="Select text to copy"}
      }
      return copy
    }
    let cursor=0
    const blocks=who==="AKAI"?Array.from(text.matchAll(/^`{3}([\w.+#-]*)[ \t]*\r?\n([\s\S]*?)^`{3}[ \t]*\r?$/gm)):[]
    const css=blocks.filter(m=>/^html?$/i.test(m[1])).length===1?blocks.filter(m=>/^css$/i.test(m[1])).map(m=>m[2]).join("\n"):""
    for(const part of blocks){
      prose(text.slice(cursor,part.index))
      const box=document.createElement("section"),bar=document.createElement("div"),pre=document.createElement("pre"),code=document.createElement("code")
      box.className="codeBlock"
      bar.append(part[1]||"Code")
      if(/^html?$/i.test(part[1])){
        const show=document.createElement("button")
        show.className="copyText";show.textContent="Preview"
        show.onclick=()=>openFileView({html:part[2],css},"HTML and CSS layout only. Scripts, external assets, links and submissions are disabled.")
        bar.append(show)
      }
      bar.append(copyButton(part[2],"Copy code"))
      code.textContent=part[2];pre.append(code);pre.tabIndex=0
      box.append(bar,pre);item.append(box)
      cursor=part.index+part[0].length
    }
    prose(text.slice(cursor))
    item.append(copyButton(text,"Copy"))
    if(who==="You"){
      const reuse=document.createElement("button")
      reuse.className="copyText";reuse.textContent="Use again"
      reuse.onclick=()=>{
        if(busy||closed||workflow.active)return
        if(text.length>turn.maxLength){userMessage.textContent="This message exceeds the follow-up limit. Copy it to edit the project brief.";return}
        if(turn.value&&turn.value!==text&&!confirm("Replace your unsent message?"))return
        if(!el("previewAdvice").hidden)el("previewAdvice").setAttribute("aria-expanded","true")
        el("follow").open=true;turn.value=text
        turn.dispatchEvent(new Event("input",{bubbles:true}));turn.focus()
      }
      item.append(reuse)
    }
    historyBox.append(item)
    if(!el("findBox").hidden)filterHistory()
    historyBox.scrollTop=historyBox.scrollHeight
  }
  async function ask(body,guided=false,reportFormat=false,guideTrial=false){
    if(/akai_r_[a-f0-9]{64}/i.test(JSON.stringify(body))){userMessage.textContent="Remove the private revision key before sending.";return false}
    if(body.publicConsent===true){
      if(!guideTrial)reviewBrief.clear()
      acquisition.clear();gaps.render()
      const selected=coordination.selection(body.action)
      if(selected?.provider)body={...body,approvedModel:selected.id,approvedProvider:selected.provider}
      else if(selected&&selected.id!=="nvidia/nemotron-3.5-lightning:free")body={...body,approvedModel:selected.id}
    }
    const used=guided||body.action==="code"?[]:facts.filter(f=>f.box.checked)
    const chat=body.action==="chat"&&!guided?new AbortController():null
    const redo=chat&&retrying
    const prompt=redo?messages.at(-1).prompt:turn.value.trim()
    if(chat)activeChat=chat
    busy=true;sync()
    if(chat)el("replyState").scrollIntoView({block:"nearest"})
    const timeout=chat?setTimeout(()=>chat.abort(new DOMException("Timeout","TimeoutError")),85000):null
    userMessage.textContent=body.action==="catalog"?"Reading public prices without a model key…":body.action==="quota"?"Checking model prices and free quota…":body.action==="research"?"Checking official sources…":body.action==="session"?"Verifying invitation…":"Checking free access and preparing a response…"
    try{
      const res=await fetch(origin+"/functions/v1/coordinator",{method:"POST",headers,redirect:"error",cache:"no-store",body:JSON.stringify(body),signal:chat?.signal??AbortSignal.timeout(85000)})
      const data=await res.json()
      if(closed||chat?.signal.aborted)return
      if(body.action==="catalog")coordination.catalogResult(data)
      if(body.action==="quota")coordination.quotaResult(data)
      if(!res.ok){
        if([401,403].includes(res.status)){clear();studio.hidden=true}
        userMessage.textContent=data.message||"Access unavailable. Sign out and try again."
        if(reportFormat&&body.action==="code"&&body.path==="solution.js"&&res.status===502&&
           data.message==="The proposed file failed basic format checks. Your source is unchanged.")
          return {failure:"format"}
        return
      }
      if(body.action==="catalog"){userMessage.textContent="Public catalog checked. No model request.";return}
      if(body.action==="quota"){userMessage.textContent=data.message;return}
      if(body.action==="code"){
        if(["solution.js","solution.py"].includes(body.path)){
          if(data.path!==body.path||typeof data.content!=="string"||!data.content.trim()||data.content.length>20001)throw Error()
          userMessage.textContent="Standalone draft ready. Review the local findings."
          return data
        }
        coordination.receipt("",[])
        notes.value="";discard("Temporary sources cleared after generation.")
        try{coder.receive(data)}catch(error){
          if(error.message!=="style")throw error
          userMessage.textContent="The stylesheet failed the local format, resource, focus or responsive checks. Your files are unchanged."
          return
        }
        if(body.path==="style.css")el("proposal").scrollIntoView({block:"center"})
        userMessage.textContent="Review the proposal before applying it. No code was run."
        return
      }
      if(body.action==="research"){
        if(!Array.isArray(data.results))throw Error()
        showSources(data.results)
        userMessage.textContent="Source check complete. No AI request was made."
        return
      }
      if(!["documents","design"].includes(body.action)&&typeof data.message!=="string")throw Error()
      if(body.action==="session"){
        coordination.session(data);catalog=data.catalog||[];rank(false);el("intro").hidden=true;studio.hidden=false;userMessage.textContent=data.message
      }else if(body.action==="design"){
        designer.mount(data.design)
        userMessage.textContent="Screen plan ready. Follow the buttons and review each screen."
      }else if(body.action==="documents"){
        designer.resetApproval()
        if(!Array.isArray(data.documents)||data.documents.length!==6||!data.documents.every(d=>typeof d==="string"&&d.trim()))throw Error()
        documents=data.documents;coordination.invalidate();source="ready";doc.value="0";doc.onchange();editor.hidden=false
        userMessage.textContent="Six drafts ready. Review each before exporting."
      }else if(body.action==="chat"){
        if(!data.message.trim())throw Error()
        const user=prompt||(body.goal.includes("Local builder settings (already decided)")?"Explain the local preview and the settings in my brief.":"Review the current project brief and ask what is missing.")
        if(!redo)bubble("You",prompt||goal.value.trim())
        bubble("AKAI",data.message)
        if(redo)historyBox.lastElementChild.querySelector("b").textContent="AKAI · New answer"
        if(source)source="changed";if(planSource)planSource="changed"
        if(redo)messages.pop()
        messages.push({user,prompt,shown:prompt||goal.value.trim(),reply:data.message})
        retrying=false;offerRetry();dropAttachment()
        turn.value=""
        if(!guided)await lockChats?.auto()
        userMessage.textContent="Reply ready. Add important decisions to your brief."
      }else{
        answer.textContent=data.message;answer.hidden=false;planSource="ready"
        userMessage.textContent="Roadmap ready. Review before using it."
      }
      if(body.action!=="session")coordination.receipt(body.action,used)
      if(body.action!=="session"){
        notes.value="";discard("Temporary sources cleared after generation.")
      }
      return true
    }catch{if(body.action==="catalog")coordination.catalogResult({});if(body.action==="quota")coordination.quotaResult({});if(!closed)userMessage.textContent="Response unconfirmed. No automatic retry."}
    finally{
      if(chat){
        clearTimeout(timeout);activeChat=null
        if(!closed&&!studio.hidden&&chat.signal.aborted)userMessage.textContent=chat.signal.reason?.name==="TimeoutError"?"Reply timed out. No automatic retry.":"Stopped waiting. The provider may still process the sent request."
      }
      busy=false;changed()
    }
  }
  send.onclick=()=>{
    if(workflow.active||expire()||!Object.hasOwn(actions,view)||send.disabled||busy||closed||!consent.checked||!goal.value.trim())return
    if(view==="design"&&designer.value&&!confirm("Replace your current design and reset approval if generation succeeds?"))return
    if(view==="documents"&&documents.length&&!confirm("Replace all six drafts, including edits, if generation succeeds?"))return
    if(view==="plan"&&planSource&&!confirm("Replace the existing roadmap if generation succeeds?"))return
    const outgoing=context().text
    if(outgoing!==el("review").textContent){changed();userMessage.textContent="Context changed. Review it before sending.";return}
    return ask({action:view,goal:outgoing,publicConsent:true})
  }
  memory=createMemory(el,{
    onChange:()=>integrations?.sync(),url:origin+"/rest/v1/rpc/akai_memory",headers,closed:()=>closed,busy:()=>busy,
    lock:value=>{busy=value;changed()},dirty,clear,parse:parseHandover,restore:parsed=>{
      restoreHandover(parsed)
      switchView("chat")
      el("projects").dispatchEvent?.(new Event("akai-open"))
    },
    ready:()=>Boolean(documents.length||designer.value),
    snapshot(){
      if(coder.pending||coder.stale)throw Error()
      const text=makeHandover(true),files=coder.snapshot()
      if(!Object.keys(files).length)return text
      if(!designer.value)throw Error()
      return privateProject(text,files)
    }
  })
  recovery=createRecovery(el,{parse:parseHandover,restore:restoreHandover,packaged:()=>delivery.packaged,
    busy:()=>busy||closed||runtime.running,snapshot:()=>coder.snapshot(),handover:makeHandover})
  for(const step of steps)step.onchange=recovery.sync
  integrations=createIntegrations(el,{origin,headers,memory,designer,locked:()=>busy||closed})
  setupCloudForm(el,designer,()=>locked()||!invited||coder.stale)
  lockChats=setupSavedChats(el,{
    owner:account?.id,
    allowed:()=>invited&&!locked()&&!studio.hidden&&view==="chat",
    snapshot:()=>({time:Date.now(),brief:goal.value.trim(),turns:messages.map(({user,prompt,shown,reply})=>({user,prompt,shown,reply}))}),
    restore(entry,status,matched){
      const safe=matched&&!historyBox.textContent.includes("AKAI · Local")
      if(hasWork(safe)||memory?.current){
        status.textContent="This tab has unfinished work. Open the saved chat in an empty AKAI tab."
        return false
      }
      panels();dropAttachment();historyBox.replaceChildren();retrying=false;goal.value=entry.brief
      messages=entry.turns.map(({user,prompt,shown,reply})=>({user,prompt,shown,reply}))
      for(const m of messages){bubble("You",m.shown);bubble("AKAI",m.reply)}
      if(messages.length)offerRetry()
      goal.dispatchEvent(new Event("input",{bubbles:true}))
      changed()
      el("newChat").dispatchEvent(new Event("akai-ready"))
      userMessage.textContent="Chat restored locally. Review outgoing text before continuing."
      return true
    }
  })
  if(await ask({action:"session"})&&!studio.hidden){invited=true;connections.refresh();void memory.recentProjects()}else provider_token=""
 }catch{userMessage.textContent='Sign-in could not be verified. Retry from this page.';start.hidden=false}
})()
