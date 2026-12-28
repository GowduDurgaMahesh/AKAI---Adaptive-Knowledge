// Only explicit save actions send a document. No project text goes to the model.
function createMemory(el,api){
  const status=el("memoryStatus"),name=el("memoryName"),project=el("memoryLink"),list=el("memoryList")
  let current=null,serial=0,checking=false,listed=false
  const say=text=>{status.textContent=text;el("projectHint").textContent=text}
  let recent=[]
  function render(items){
    recent=items.map(({id,title,revision})=>({id,title,revision}))
    list.replaceChildren()
    for(const item of recent){
      const open=document.createElement("button")
      open.textContent=item.title
      open.title="Open revision "+item.revision
      open.setAttribute("aria-current",String(item.id===current?.id))
      open.onclick=()=>load(item);list.append(open)
    }
  }
  let restoreButton
  function saving(button){
    restoreButton?.()
    const label=button.textContent
    button.removeAttribute?.("data-wave")
    button.setAttribute("aria-busy","true")
    button.setAttribute("data-save-state","pending")
    button.textContent="Saving…"
    const restore=()=>{
      if(restoreButton!==restore)return
      button.textContent=label
      button.removeAttribute?.("aria-busy")
      button.removeAttribute?.("data-save-state")
      restoreButton=null
    }
    restoreButton=restore
    return confirmed=>{
      if(restoreButton!==restore)return
      if(!confirmed){restore();return}
      button.setAttribute("aria-busy","false")
      button.setAttribute("data-save-state","saved")
      button.textContent="✓ Saved"
      if(typeof setTimeout==="function")setTimeout(restore,1400)
      else restore()
    }
  }
  function reset(){
    restoreButton?.()
    serial++;current=null;listed=false
    el("memoryRefresh").textContent="Show saved projects"
    render([]);name.value="";project.replaceChildren(new Option("Standalone project",""))
    el("memoryLinkBox").hidden=true
    say("No project connected. Save explicitly to keep a cloud copy.")
    el("projectHint").textContent=""
    sync()
  }
  function sync(){
    api.onChange?.()
    const locked=api.busy()||api.closed()
    el("memoryRefresh").disabled=locked
    el("memoryControls").disabled=locked
    el("memoryActive").hidden=!current
    el("memoryCurrent").textContent=current?current.title+" · revision "+current.revision:""
    el("memoryNew").disabled=el("memoryUpdate").disabled=locked||!api.ready()
  }
  async function rpc(cmd,args){
    const res=await fetch(api.url,{method:"POST",headers:api.headers,redirect:"error",cache:"no-store",
      body:JSON.stringify({cmd,args}),signal:AbortSignal.timeout(20000)})
    if([401,403].includes(res.status))return {status:"denied"}
    if(!res.ok)throw Error()
    return res.json()
  }
  function revoke(){
    if(!current){reset();say("Private saves require an active account with project creation access.");return}
    api.clear()
    say("Private access ended. The project was cleared from this tab.")
    el("message").textContent=status.textContent
  }
  async function request(cmd,args,done){
    if(api.busy()||api.closed())return
    const token=++serial
    api.lock(true)
    say("Checking private project access…")
    try{
      const r=await rpc(cmd,args)
      if(token!==serial||api.closed())return
      if(r.status==="denied"||(r.status==="missing"&&current&&args.id===current.id)){revoke();return}
      if(r.status!=="ok"){
        const messages={
          conflict:"Another tab saved a newer revision. Your edits are still here. Download a copy or save under a new name before reopening.",
          duplicate:"That name or Studio project is already in use. Refresh the list or choose another.",
          missing:"Project unavailable. Refresh the list to check access.",
          limit:"Storage limit reached. Download your private project instead.",
          invalid:"Check the name and document size."
        }
        say(messages[r.status]||"Private memory is unavailable.")
        return
      }
      done(r)
    }catch{
      if(token===serial&&!api.closed())say("Could not confirm the result. Refresh the project list before retrying. Your local work remains here.")
    }finally{if(!api.closed())api.lock(false)}
  }
  function attach(r){
    current={id:r.id,title:r.title,revision:r.revision}
    name.value="";render([current,...recent.filter(item=>item.id!==current.id)]);project.value="";sync()
  }
  function load(item){
    return request("read",{id:item.id},r=>{
      const parsed=api.parse(r.document)
      if(api.dirty()&&!confirm("Replace this tab’s unsaved work and chat with "+r.title+" revision "+r.revision+"?")){say("Open cancelled.");return}
      const previous=recent
      api.restore(parsed)
      recent=previous;listed=true
      attach(r);say("Restored revision "+r.revision+". Review the design again before coding.")
    })
  }
  function showList(r){
    listed=true
    list.replaceChildren()
    project.replaceChildren(new Option("Standalone project",""))
    for(const p of r.projects)project.add(new Option(p.name,p.id))
    el("memoryLinkBox").hidden=!r.projects.length
    render(r.items)
    el("memoryRefresh").textContent="Refresh projects"
    say(r.items.length?r.items.length+" saved · Choose a project to open its latest revision.":"No saved projects yet.")
    if(r.items.length)el("projectHint").textContent=""
  }
  el("memoryRefresh").onclick=()=>request("list",{},showList)
  // The verified session may list titles. Opening any document still takes a click.
  async function recentProjects(){
    const token=serial
    if(api.closed())return
    try{
      const r=await rpc("list",{})
      if(token!==serial||api.closed())return
      if(r.status==="ok")showList(r)
    }catch{
      if(token===serial&&!api.closed())say("Could not load projects. Try refreshing.")
    }
  }
  function save(update){
    if(api.busy()||api.closed()||!api.ready()||(update&&!current))return
    const title=update?current.title:name.value.trim()
    if(!title||title.length>80){say("Enter a project name, up to 80 characters.");return}
    let doc
    try{doc=api.snapshot()}catch{say("Complete the documents or design. If you started coding, finish all four files and resolve any pending proposal before saving.");return}
    if(new Blob([doc]).size>1048576){say("This handover exceeds 1 MiB. Keep a local export.");return}
    if(/-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----|\bBearer\s+[\w.-]{8}|\b(?:sk-(?:or-v1-)?|gh[pousr]_|github_pat_|akai_r_|sb_secret_)[\w-]{12}|\b(?:api[_-]?key|password|client[_-]?secret|access[_-]?token)\b["']?\s*[:=]\s*["']?[^\s"']{5}/i.test((title+"\n"+doc).replaceAll('\\',''))){
      say("Possible credential found. Remove it before saving.");return
    }
    const action=update?"Replace the only saved copy of "+title+" (v"+current.revision+")":"Save "+title
    if(!confirm(action+" in AKAI Supabase? This includes the checklist, available documents, design and source. Do not save secrets. No chat, temporary research or AI request."))return
    const finish=saving(el(update?"memoryUpdate":"memoryNew"))
    let confirmed=false
    return request(update?"update":"create",update?{id:current.id,revision:current.revision,document:doc}:
      {title,project:project.value||null,document:doc},r=>{
        attach(r);confirmed=true;say("Saved revision "+r.revision+". Later edits need another save.")
      }).finally(()=>finish(confirmed))
  }
  el("memoryNew").onclick=()=>save(false)
  el("memoryUpdate").onclick=()=>save(true)
  el("memoryDelete").onclick=()=>{
    if(!current||api.busy()||api.closed()||!confirm("Delete the only cloud handover for "+current.title+" (v"+current.revision+")? This cannot be undone. The open tab and local downloads will remain."))return
    return request("delete",{id:current.id,revision:current.revision},()=>{
      reset();say("Saved handover deleted. The open tab is unchanged.")
    })
  }
  async function check(){
    if((!current&&!listed)||checking||api.busy()||api.closed()||document.hidden)return
    const token=serial
    checking=true
    try{
      const r=await rpc(current?"check":"list",current?{id:current.id}:{})
      if(token!==serial||api.closed()||api.busy())return
      if(r.status==="denied"||r.status==="missing")revoke()
      else if(current&&r.revision!==current.revision)say("Newer version available. Keep a local copy before reopening.")
      else if(listed&&r.items)render(r.items)
    }catch{if(token===serial)say("Access check unavailable. Save a local copy before leaving.")}
    finally{checking=false}
  }
  if(typeof window.addEventListener==="function"){
    window.addEventListener("focus",check)
    window.setInterval(check,60000)
  }
  reset()
  return {sync,reset,check,recentProjects,get current(){return current&&{...current}}}
}
