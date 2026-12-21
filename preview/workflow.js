// A workflow has no network capability of its own. Each model step uses the
// existing coordinator with one explicit, single-use consent for the visible brief.
function createWorkflow(el,{state,designer,coder,tester,privacy,delivery,runtime,open,sendBrief,refresh}){
  const consent=el("flowConsent"),next=el("flowNext"),pause=el("flowPause")
  const auto=el("flowAuto")
  let automatic=false,watching=null,starting=false
  // Only fixed milestones are recorded, never user inputs or error details.
  const events=[]
  function record(label){
    events.unshift(new Date().toTimeString().slice(0,8)+"  "+label)
    events.length=Math.min(events.length,12)
    el("flowEvents").textContent=events.join("\n")
    el("flowHistory").hidden=false
  }
  function clearHistory(){
    events.length=0
    el("flowEvents").textContent=""
    el("flowHistory").open=false
    el("flowHistory").hidden=true
  }
  el("flowClear").onclick=()=>{
    clearHistory()
    el(active?"flowPause":"flowStart").focus()
  }
  function stopLocal(){
    if(!watching)return
    watching=null
    record("Local test stopped")
    if(runtime.running)el("runtimeStop").click()
  }
  function onReviewed(){
    if(active&&!state().reviewPending&&!state().emptyDraft)record("Document review complete")
    if(!active||!automatic||state().busy||step()!=="approve")return false
    open("design")
    el("message").textContent="All six drafts reviewed. Check every screen before approving the design."
    el("designPane").scrollIntoView?.({block:"start"})
    return true
  }
  function onRuntime(){
    if(starting)return
    if(!watching||runtime.running){sync();return}
    const snapshot=watching
    watching=null
    if(!active||snapshot!==last||step()!=="results"||state().busy){sync();return}
    snapshot.ran=true
    record(runtime.passed?"Local test passed · Review delivery":"Local test did not pass · Review Testing")
    if(runtime.passed&&state().view==="testing"){
      open("delivery")
      el("deliveryStatus").scrollIntoView?.({block:"center"})
    }
    sync()
  }
  function testLocally(){
    if(!active||!automatic||!last||last.blocks||runtime.running||step()!=="results")return
    if(runtime.passed){last.ran=true;open("delivery");return}
    open("testing")
    record("Local test requested")
    watching=last;starting=true
    try{runtime.run()}finally{starting=false}
    onRuntime()
  }
  const requests={
    plan:["Roadmap","Generate roadmap · ₹0"],
    documents:["Six documents","Draft six documents · ₹0"],
    design:["Screen design","Generate screens · ₹0"]
  }
  let active=false,started=false,inflight="",failure="",last=null,accepted="",localError=false
  const brief=()=>el("goal").value.trim()
  function step(){
    if(inflight)return inflight
    const s=state()
    if(s.emptyDraft)return "incomplete"
    if(s.reviewPending)return "review"
    if(designer.value){
      if(!designer.approved)return "approve"
      if(coder.stale||coder.pending)return "resolve"
      if(last&&last.version===coder.version&&last.revision===designer.revision)return "results"
      return "local"
    }
    if(!brief())return "brief"
    if(s.outdated&&accepted!==brief())return "changed"
    if(s.docs)return "design"
    return s.plan?"documents":"plan"
  }
  function sync(){
    const s=state(),stage=step(),ai=Object.hasOwn(requests,stage)
    const locked=s.busy||!!inflight
    if(last&&(!designer.approved||coder.pending||coder.stale||last.version!==coder.version||last.revision!==designer.revision||s.reviewPending||s.emptyDraft)){
      last=null;stopLocal();record("Project changed · Run checks again")
    }
    const current=last&&stage==="results"
    const testing=current&&runtime.running
    const passed=current&&runtime.passed
    const failed=current&&last.ran&&!passed&&!testing
    auto.disabled=active||locked||runtime.running
    const progress=[
      s.emptyDraft?"Incomplete":s.reviewPending?"Review drafts":s.docs?"6 reviewed":s.plan?"Planned":designer.value?"Local":"Brief",
      designer.approved?"Approved":designer.value?"Review":"Waiting",
      coder.stale?"Outdated":coder.pending?"Proposal":current?"4 files":"Waiting",
      testing?"Running":failed?"Review flow":current?last.testing:"Waiting",
      current?last.privacy:"Waiting",
      current?(last.blocks?"Blocked":passed?"Review":testing?"Testing":"Needs test"):"Waiting"
    ]
    progress.forEach((label,i)=>{el("flowStage"+i).textContent=label})
    const title=el("flowTitle"),status=el("flowStatus")
    el("flowStart").hidden=active
    el("flowStart").disabled=locked||runtime.running
    el("flowStart").textContent=started?"Resume workflow":designer.value?"Start local workflow":"Start workflow"
    el("flowBody").hidden=!active
    el("flowIntro").hidden=active
    el("flowIntro").textContent=designer.value?"Use the current design locally. Fill missing files and run checks without AI.":"One public brief, separate AI approvals and local checks. Existing drafts are preserved."
    pause.hidden=!active;pause.disabled=locked
    el("flowRequest").hidden=!active||!ai
    el("flowPayload").textContent=active&&ai?brief():""
    el("flowFallback").hidden=!failure||!ai||locked
    el("flowError").hidden=!failure||!ai
    el("flowError").textContent=failure
    el("flowReport").hidden=!current
    el("flowReport").textContent=current?last.summary+(passed?" · Flow passed":testing?" · Testing interactions":failed?" · Flow needs attention":""):""
    if(!active||!ai||locked)consent.checked=false
    consent.disabled=locked
    next.disabled=locked||!active||(ai&&!consent.checked)
    title.textContent=ai?requests[stage][0]:({
      review:"Document review",approve:"Design review",resolve:"Source needs attention",results:"Release review",
      brief:"Project brief",incomplete:"Incomplete draft",changed:"Brief changed",local:"Local build"
    })[stage]
    if(ai){
      next.textContent=locked?"Working…":requests[stage][1]
      status.textContent=inflight?"Waiting for the free model. No automatic retry.":stage==="plan"?
        "Start with a six-part plan. Each AI step needs your permission.":stage==="documents"?
        "Review the roadmap below. The next request drafts all six documents from the same brief.":
        "Review your documents. Only the public brief will guide the screen design. Compare the result with your drafts before approval."
    }else{
      const info={
        review:["Review the six current drafts before continuing. No draft text goes to the model.","Open documents"],
        brief:["Enter a public description, or open Design for a local sample.","Edit brief"],
        incomplete:["Complete the empty project document before continuing.","Open documents"],
        changed:["Review prior drafts against your revised brief. Continue to keep them, or pause to regenerate them manually.","Keep earlier drafts"],
        approve:["Visit every screen and confirm approval. This will fill missing files and run local checks. No source will be uploaded or executed.","Review screens"],
        resolve:[coder.pending?"Apply or discard the pending proposal before continuing.":"The design changed. Review your edits and rebuild in Code before continuing.","Review source"],
        local:[localError?"Local checks stopped. Review the files before retrying.":"Fill only missing files, then run testing, privacy and release checks locally.","Build and check locally"],
        results:[last?.blocks?"Fix the blocking findings in Delivery, then rerun the workflow.":last?.warnings?"Review the findings and run the flow test in Delivery. Nothing was published.":"Static checks complete. Run the flow test in Delivery before packaging. Nothing was published.","Open delivery"]
      }[stage]
      status.textContent=info[0];next.textContent=info[1]
      if(stage==="results"&&s.view==="delivery")next.disabled=true
      if(stage==="results"&&testing){
        title.textContent="Testing interactions";status.textContent="Running the approved template locally. Pause to stop."
        next.disabled=true;next.textContent="Testing…"
      }else if(stage==="results"&&failed){
        title.textContent="Flow needs attention";status.textContent=el("runtimeState").textContent
        next.textContent="Review test results";next.disabled=locked||!active||s.view==="testing"
      }else if(stage==="results"&&passed){
        status.textContent="Flow passed. Review the findings and approve packaging in Delivery. Nothing was downloaded or published."
      }
      if(stage==="approve"&&automatic)status.textContent="Review every screen. Approval starts local checks and an isolated interaction test for supported templates."
    }
  }
  function local(){
    if(!active||state().busy||step()!=="local")return
    localError=false;last=null
    try{
      record("Preparing files and checking code, privacy and delivery")
      coder.fillMissing()
      const tests=tester.run(),privacyResult=privacy.run(),release=delivery.run()
      if(!tests||!privacyResult||!release)throw Error()
      last={version:coder.version,revision:designer.revision,blocks:release.blocks,
        warnings:release.issues.length-release.blocks,
        testing:tests.some(r=>r.state==="Fail")?"Fix":tests.some(r=>r.state==="Review")?"Review":"Passed",
        privacy:privacyResult.rows.some(r=>r.kind!=="Review")?"Fix":privacyResult.rows.length?"Review":"Checked",
        summary:"4 files · "+release.passed+"/"+release.total+" static checks passed · "+privacyResult.checked+"/4 files reviewed · "+release.blocks+" blocking findings"}
      record(last.blocks?"Delivery blocked · Review findings":last.warnings?"Checks complete · Review warnings":"Checks complete · No blockers")
      if(automatic&&!last.blocks)testLocally()
      else{
        open("delivery")
        el("deliveryStatus").scrollIntoView?.({block:"center"})
      }
    }catch{stopLocal();record("Local checks stopped · Review Code");localError=true;last=null;open("code")}
    sync()
  }
  function reset(){
    active=started=localError=automatic=auto.checked=false;stopLocal()
    clearHistory()
    last=null;inflight=failure=accepted=""
    consent.checked=false
  }
  function onApproval(){
    if(active&&designer.approved)record("Design approved")
    sync()
    if(active&&step()==="local")local()
  }
  function invalidate(){
    consent.checked=false
    stopLocal();accepted=failure=""
    last=null
    sync()
  }
  el("flowStart").onclick=()=>{
    if(state().busy||active||runtime.running)return
    automatic=!!auto.checked
    record(started?"Workflow resumed":automatic?"Workflow started · Automatic local steps":"Workflow started · Manual steps")
    active=started=true
    consent.checked=false
    const stage=step()
    if(stage==="approve")open("design")
    else if(stage==="resolve")open("code")
    else if(stage==="results"&&automatic&&!last.blocks&&!runtime.passed)testLocally()
    else if(stage==="results")open("delivery")
    else if(stage==="local")local()
    else if(stage==="documents")open("plan")
    else if(stage==="design"||stage==="review"||stage==="incomplete")open("documents")
    else refresh()
    if(stage==="brief")el("goal").focus()
  }
  pause.onclick=()=>{
    if(state().busy||inflight)return
    active=false;stopLocal();record("Workflow paused");consent.checked=false;refresh()
  }
  el("flowFallback").onclick=()=>{
    if(!active||state().busy||!failure||designer.value)return
    consent.checked=false
    open("design")
    el("sample").focus()
  }
  consent.onchange=sync
  next.onclick=async()=>{
    if(!active||state().busy||inflight||next.disabled)return
    const stage=step()
    if(stage==="local")return local()
    if(stage==="results"&&last.ran&&!runtime.passed)return open("testing")
    if(stage==="brief")return el("goal").focus()
    if(stage==="changed"){accepted=brief();consent.checked=false;sync();return}
    if(!Object.hasOwn(requests,stage))return open(({review:"documents",approve:"design",results:"delivery",resolve:"code",incomplete:"documents"})[stage])
    const text=brief()
    if(!consent.checked||!text||text!==el("flowPayload").textContent)return
    inflight=stage;consent.checked=false;failure="";sync()
    try{
      const ok=await sendBrief(stage,text)
      if(!active)return
      if(ok)open(stage)
      else failure=el("message").textContent||"Request failed. Review before retrying."
    }finally{inflight="";sync()}
  }
  return {sync,reset,onApproval,onReviewed,onRuntime,stopLocal,invalidate,get active(){return active}}
}
