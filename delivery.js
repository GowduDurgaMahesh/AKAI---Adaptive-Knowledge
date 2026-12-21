// Source is kept separate from the site archive's fixed public file list.
const privateHeader="AKAI · Private project v2\n"
const sourceBoundary="\n\nAKAI · Local source files\n"
const privateLimit=3*1024*1024

function validateDeliveryFiles(files){
  if(!files||typeof files!=="object"||Array.isArray(files)||Object.keys(files).length!==projectFiles.length)throw Error()
  for(const name of projectFiles){
    const value=files[name]
    if(!Object.hasOwn(files,name)||typeof value!=="string"||value.length>100000||!value.trim()||value.includes("\0"))throw Error()
  }
  return files
}
function privateProject(handover,files){
  validateDeliveryFiles(files)
  if(handover.includes(sourceBoundary)||new Blob([handover]).size>524288)throw Error()
  const text=privateHeader+handover+sourceBoundary+JSON.stringify(files,null,2)
  if(new Blob([text]).size>privateLimit)throw Error()
  return text
}
function unpackProject(raw){
  const text=raw.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").trimEnd()
  if(new Blob([text]).size>privateLimit)throw Error()
  const combined=text.startsWith(privateHeader)
  const parts=combined?text.slice(privateHeader.length).split(sourceBoundary):[text]
  if(parts.length!==(combined?2:1)||new Blob([parts[0]]).size>524288)throw Error()
  return {handover:parts[0],files:combined?validateDeliveryFiles(JSON.parse(parts[1])):null}
}

function deliveryChecks(files,design,requirements){
  const tests=inspectProject(files,design)
  const privacy=privacyReview(files)
  const passed=tests.filter(r=>r.state==="Pass").length
  const issues=[
    ...(requirements?requirementIssues(files,design,requirements,privacy):[]),
    ...tests.filter(r=>r.state!=="Pass").map(r=>({file:r.file,line:r.line,title:r.name,hint:r.hint,block:r.state==="Fail"})),
    ...privacy.rows.map(r=>({file:r.file,line:r.line,title:r.title,hint:r.hint,block:r.kind!=="Review"}))
  ].sort((a,b)=>Number(b.block)-Number(a.block))
  const blocks=issues.filter(r=>r.block).length
  return {passed,total:tests.length,privacy:privacySummary(privacy),issues,blocks}
}

function createDelivery(el,designer,coder,busy,open,makeHandover,requirements,runtime,onChange=()=>{}){
  const review=el("deliveryConsent"),status=el("deliveryStatus"),panel=el("deliveryResults")
  let checked=null,changed=false,packaged=false
  function reason(){
    return ["","Review and approve your design first.","The design changed. Rebuild your files in Code first.",
      "Apply or discard the proposed file in Code first."][akaiCore.releaseReason(designer.approved,coder.stale,coder.pending)]
  }
  function sync(){
    const why=reason()
    if(why||checked&&(checked.version!==coder.version||checked.inputs!==JSON.stringify(requirements?.()))){
      changed=!why
      checked=null
      review.checked=false
      el("deliveryIssues").replaceChildren()
      el("deliveryTotals").textContent=""
    }
    const locked=busy()||!!why
    el("delivery").disabled=el("deliveryGo").disabled=busy()
    el("deliveryGo").textContent=designer.approved?"Open editor":"Review design"
    el("deliveryCheck").disabled=locked
    el("deliveryCheck").textContent=checked||changed?"Check again":"Check release"
    panel.hidden=!checked
    const ready=runtime.passed
    el("releaseFlow").textContent=ready?"Flow test passed for the current files.":runtime.running?"Flow test running…":"Pass the isolated flow test before packaging. Custom HTML and app scripts are unsupported."
    const actions=akaiCore.releaseActions(locked,checked,checked?.blocks,runtime.running,ready,review.checked)
    el("releaseRun").disabled=!(actions&1)
    if(!ready||!checked||checked.blocks||runtime.running){review.checked=false;packaged=false}
    review.disabled=!(actions&2)
    el("deliveryZip").disabled=!(actions&4)
    el("deliveryBackup").disabled=!(actions&8)
    status.textContent=why||(checked?
      checked.blocks?checked.blocks===1?"One blocking finding. Fix it and check again.":checked.blocks+" blocking findings. Fix them and check again.":
      checked.issues.length?checked.issues.length===1?"One item needs manual review before packaging.":checked.issues.length+" items need manual review before packaging.":
      "No blocking findings. Review the site contents before packaging.":
      changed?"Files changed. Check the new version before packaging.":"Check the current source and privacy settings together.")
    onChange()
  }
  function download(blob,name){
    const url=URL.createObjectURL(blob),a=document.createElement("a")
    a.href=url;a.download=name;a.click()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
  el("deliveryGo").onclick=()=>open(designer.approved?"code":"design")
  el("releaseRun").onclick=()=>{
    sync()
    if(el("releaseRun").disabled)return
    open("testing")
    runtime.run()
    el("runtimeBox").scrollIntoView?.({block:"center"})
  }
  el("deliveryTests").onclick=()=>open("testing")
  el("deliveryPrivacy").onclick=()=>open("security")
  el("deliveryCheck").onclick=()=>{
    if(busy()||reason())return
    review.checked=false
    const files=coder.snapshot(),box=el("deliveryIssues")
    box.replaceChildren()
    checked=null
    sync()
    try{
      const result=deliveryChecks(files,designer.value,requirements?.())
      checked={...result,version:coder.version,inputs:JSON.stringify(requirements?.())}
      el("deliveryTotals").textContent="Static checks · "+result.passed+" of "+result.total+" passed\nPrivacy · "+result.privacy
      for(const row of result.issues){
        const card=document.createElement("div"),title=document.createElement("strong")
        const hint=document.createElement("p"),go=document.createElement("button")
        card.className="finding"+(row.block?" failed":"")
        title.textContent=(row.block?"Fix":"Review")+" · "+row.title
        hint.textContent=row.hint
        go.textContent="Open "+row.file+" · line "+row.line
        go.onclick=()=>{
          if(busy()||reason()||checked?.version!==coder.version)return
          open("code");coder.jump(row.file,row.line)
        }
        card.append(title,hint,go);box.append(card)
      }
      sync()
      return result
    }catch{
      checked=null;sync();status.textContent="Release checks could not finish. Inspect your source in Testing."
    }
  }
  review.onchange=sync
  el("deliveryZip").onclick=()=>{
    sync()
    if(el("deliveryZip").disabled)return
    const files=validateDeliveryFiles(coder.snapshot())
    download(projectArchive(files,true),"AKAI-site.zip")
    packaged=true;review.checked=false;sync()
    status.textContent="Site ZIP prepared locally. Nothing has been published."
  }
  el("deliveryBackup").onclick=()=>{
    sync()
    if(el("deliveryBackup").disabled)return
    try{
      const text=privateProject(makeHandover(),coder.snapshot())
      download(new Blob([text],{type:"text/plain;charset=utf-8"}),"AKAI-private-project.txt")
      status.textContent="Private handover prepared. Keep it out of public repositories."
    }catch{status.textContent="Check for empty documents, oversized drafts or duplicate section headings. Your files are unchanged."}
  }
  return {sync,run:el("deliveryCheck").onclick,get packaged(){return packaged&&runtime.passed&&checked?.version===coder.version&&!checked.blocks}}
}
