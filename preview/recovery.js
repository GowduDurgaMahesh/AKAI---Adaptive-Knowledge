// Read local files only. Compare the deterministic archive without extracting user input.
async function verifyReleasePair(backup,archive,parse){
  if(!backup||!archive||!(/\.txt$/i.test(backup.name)&&/\.zip$/i.test(archive.name))||
    !backup.size||!archive.size||backup.size>privateLimit||archive.size>2*1024*1024)throw Error("selection")
  const raw=new TextDecoder("utf-8",{fatal:true}).decode(await backup.arrayBuffer())
  const project=parse(raw)
  if(!project.files||!project.design)throw Error("backup")
  const expected=projectArchive(validateDeliveryFiles(project.files),true)
  if(expected.size!==archive.size)throw Error("mismatch")
  const original=new Uint8Array(await expected.arrayBuffer())
  const supplied=new Uint8Array(await archive.arrayBuffer())
  if(supplied.length!==original.length||original.some((byte,i)=>byte!==supplied[i]))throw Error("mismatch")
  return project
}

function createRecovery(el,api){
  const backup=el("pairBackup"),site=el("pairZip"),status=el("pairStatus")
  const verify=el("pairVerify"),restore=el("pairRestore"),plan=el("releasePlan")
  const tasks=["publicFiles","separateHost","rollbackCopy"].map(el)
  let generation=0,waiting=false,pair=null,eligible=false
  function reset(clear=true){
    generation++
    waiting=false;pair=null;eligible=false
    if(clear)backup.value=site.value=""
    for(const task of tasks)task.checked=false
    plan.hidden=true
    el("planStatus").textContent=""
    status.textContent="Choose the original site ZIP and its private project file."
    sync()
  }
  function matchesCurrent(){
    if(!pair||!api.packaged())return false
    try{
      const current=api.snapshot()
      return projectFiles.every(name=>current[name]===pair.files[name])&&
        api.handover()===pair.handover
    }catch{return false}
  }
  function sync(){
    const locked=api.busy()
    verify.disabled=locked||waiting||!backup.files?.length||!site.files?.length
    restore.disabled=locked||!pair
    if(eligible&&!matchesCurrent()){
      eligible=false
      for(const task of tasks)task.checked=false
      status.textContent="Release review expired. Check, test and package the current version again. The selected pair is still available for local recovery."
    }
    plan.hidden=!eligible
    const count=tasks.filter(t=>t.checked).length
    el("planStatus").textContent=!eligible?"":count===tasks.length?
      "Ready for manual deployment. No files were uploaded. Follow the publishing steps below.":count+" of 3 preparations confirmed."
  }
  backup.onchange=site.onchange=()=>reset(false)
  el("pairClear").onclick=()=>reset()
  verify.onclick=async()=>{
    sync()
    if(verify.disabled)return
    reset(false)
    const request=generation,selected=backup.files[0],zip=site.files[0]
    waiting=true;sync();status.textContent="Checking the handover and site ZIP locally…"
    try{
      let handover
      const project=await verifyReleasePair(selected,zip,raw=>{
        handover=unpackProject(raw).handover
        return api.parse(raw)
      })
      if(request!==generation)return
      pair={...project,handover}
      eligible=matchesCurrent()
      const changed=projectFiles.filter(name=>pair.files[name]!==api.snapshot()[name])
      status.textContent="ZIP matches the four source files and .nojekyll · "+project.design.brand+
        " · "+project.design.screens.length+" screens · "+project.docs.length+" documents. "+
        (eligible?"Matches the release prepared in this tab.":(changed.length?"Different from this tab: "+changed.join(", ")+". ":"")+
          "Recovery only. Check and package this version before deployment.")
    }catch(error){
      if(request!==generation)return
      status.textContent=error.message==="mismatch"?"ZIP mismatch. Use the original site ZIP from the same release. No changes made.":
        "Choose a valid private project TXT (up to 3 MiB) and site ZIP (up to 2 MiB). No changes made."
    }finally{if(request===generation){waiting=false;sync()}}
  }
  restore.onclick=()=>{
    sync()
    if(restore.disabled)return
    if(!confirm("Restore "+pair.design.brand+" from the matching backup? This replaces unsaved work and chat in this tab. Saved projects and deployed sites stay unchanged."))return
    const project=pair
    reset()
    api.restore(project)
  }
  for(const task of tasks)task.onchange=sync
  window.addEventListener("pagehide",()=>reset())
  reset()
  return {sync,reset}
}
