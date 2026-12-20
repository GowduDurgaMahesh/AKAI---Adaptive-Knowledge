// These functions are serialized into the downloaded project, never run by AKAI.
function decide(input) {
  if (input.action === "checkout" && input.active) {
    return {allowed:false, message:"This copy is already checked out."}
  }
  if (input.action === "return" && !input.active) {
    return {allowed:false, message:"This copy is already available."}
  }
  return {allowed:true, message:""}
}

function loanStorage(brand) {
  const key = "akai-demo:" + brand + ":v1"
  return {
    read:()=>JSON.parse(localStorage.getItem(key) || "[]"),
    save:loans=>localStorage.setItem(key,JSON.stringify(loans))
  }
}

function runProject(storageFactory) {
  "use strict"
  const project = JSON.parse(document.getElementById("design-data").textContent)
  const root = document.getElementById("app")
  const live = document.getElementById("status")
  const store = project.library && storageFactory ? storageFactory(project.brand) : null
  const screens = project.screens
  let index = 0, selected = "", selectedId = "", trail = [], loans = [], memoryOnly = false
  const fields = new Map()
  function node(tag, value, kind = "") {
    const e = document.createElement(tag)
    e.textContent = value
    e.className = kind
    return e
  }
  function button(label, click, kind = "") {
    const b = node("button",label,kind)
    b.type = "button"
    b.onclick = click
    return b
  }
  function loadLoans() {
    if (!store || memoryOnly) return
    try {
      const stored = store.read()
      if (!Array.isArray(stored) || stored.some(id => typeof id !== "string")) throw Error()
      loans = stored
    } catch { memoryOnly = true }
  }
  function openScreen(next, message = "") {
    trail = [...trail.slice(-24),index]
    index = next
    render(message)
  }
  function apply(action, next) {
    if (project.library) loadLoans()
    const active = loans.includes(selectedId)
    const s = screens[index]
    const result = decide({action, active, item:selected, screen:s.title, fields:fields.get(index) || []})
    if (!result || result.allowed !== true) {
      live.textContent = result?.message || "Please review your selection."
      return
    }
    if (action === "checkout" || action === "return") {
      if (!selectedId || (action === "checkout") === active) {
        render("Status changed. Review this copy again.")
        return
      }
      loans = active ? loans.filter(id => id !== selectedId) : [...loans,selectedId]
      if (store && !memoryOnly) {
        try {store.save(loans)}
        catch {memoryOnly=true}
      }
    }
    openScreen(next,result.message || "")
  }
  function render(message = "") {
    if (project.library) loadLoans()
    const s = screens[index]
    root.replaceChildren()
    const head = node("div","","bar")
    head.append(node("strong",project.brand),node("span",(index+1)+" / "+screens.length))
    const title = node("h1",s.title)
    title.tabIndex = -1
    root.append(head,title)
    const detail = project.library && s.layout==="detail" && selectedId
    const success = project.library && s.layout==="success" && selectedId
    const active = loans.includes(selectedId)
    const status = active ? "Checked out" : "Available"
    if (selected && s.layout!=="list") root.append(node("strong",selected,"selection"))
    if (detail || success) root.append(node("p",status))
    else if (project.library && s.layout==="list") root.append(node("p","Choose a copy to check out or return."))
    else root.append(node("p",s.description))
    const body = node("div","","rows")
    root.append(body)
    if (!detail && !success) s.items.forEach((item,i)=>{
      if (s.layout === "list") {
        const id = JSON.stringify([index,i,item])
        const label = project.library ? item+" · "+(loans.includes(id)?"Checked out":"Available") : item
        body.append(button(label,()=>{
          selected=item
          selectedId=id
          openScreen(s.next)
        },"item"))
      } else if (s.layout === "form") {
        const input = document.createElement("input")
        const row = node("label",item)
        const values = fields.get(index) || s.items.map(()=>"")
        fields.set(index,values)
        input.value=values[i]
        input.maxLength=200
        input.autocomplete="off"
        input.oninput=()=>{values[i]=input.value}
        row.append(input)
        body.append(row)
      } else body.append(node("div",item,"item"))
    })
    if (s.layout==="success" && !project.library) {
      for (const [k,values] of fields) values.forEach((value,i)=>{
        if (value) body.append(node("p",screens[k].items[i]+" · "+value))
      })
    }
    const actions=node("div","","actions")
    if (trail.length) actions.append(button("Back",()=>{index=trail.pop();render()},"back"))
    if (s.layout!=="list") {
      const action = detail ? (active ? "return" : "checkout") : "continue"
      const label = detail ? (active ? "Return copy" : "Check out") : s.action
      actions.append(button(label,()=>apply(action,s.next),"primary"))
    }
    root.append(actions)
    live.textContent = [message, memoryOnly?"Storage unavailable. Changes reset on reload.":project.library&&!store?"Changes reset on reload.":""].filter(Boolean).join(" ")
    title.focus()
  }
  render()
}

const projectFiles = ["index.html","style.css","app.js","rules.js"]
function projectSource(design, temporary=false) {
  const {brand,screens,accent}=design
  const colors={teal:"#00685e",blue:"#155398",indigo:"#5038ad",rust:"#933a20"}
  const library=screens.length===3 && screens[0].layout==="list" && screens[0].next===1 &&
    screens[1].layout==="detail" && screens[1].next===2 && screens[2].layout==="success" &&
    screens[2].next===0 && /check[ -]?out|borrow/i.test(screens[1].action)
  const persist=library&&!temporary
  const data={brand,library,screens:screens.map(({title,layout,description,items,action,next})=>({title,layout,description,items,action,next}))}
  const json=JSON.stringify(data,null,2).replaceAll("<","\\u003c")
  const name=brand.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")
  return {
    "index.html":`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; form-action 'none'; base-uri 'none'">
  <title>${name}</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <main id="app"></main>
  <p id="status" role="status"></p>
  <script type="application/json" id="design-data">${json}</script>
  <script src="rules.js" defer></script>
  <script src="app.js" defer></script>
</body>
</html>
`,
    "style.css":`* { box-sizing:border-box }
body { margin:0; background:#f2f6fa; color:#14293b; font:16px/1.55 system-ui,sans-serif; --accent:${colors[accent]} }
main, #status { width:min(94%,640px); margin:6vh auto 0; overflow-wrap:anywhere }
main { background:#fff; border:1px solid #d4dfe9; border-radius:20px; padding:clamp(16px,4vw,32px); box-shadow:0 16px 40px #14293b0b }
#status { margin-top:14px; color:var(--accent); font-weight:600 }
h1 { font-size:clamp(1.6rem,5vw,2.3rem); line-height:1.15; letter-spacing:-.035em }
h1:focus { outline:none }
.bar,.actions { display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap }
.bar { color:var(--accent); border-bottom:1px solid #d4dfe9; padding-bottom:16px }
.rows { display:grid; gap:10px }
button, input, .item { padding:13px 16px; border-radius:12px; border:1px solid #c6d6e3; background:white; color:inherit; font:inherit; min-height:44px; min-width:0 }
button { cursor:pointer; font-weight:600; overflow-wrap:anywhere }
input { width:100%; margin-top:6px }
.item { text-align:left; background:#f5f9fc }
button:hover { border-color:var(--accent) }
button:focus-visible,input:focus-visible { outline:3px solid var(--accent); outline-offset:3px }
.primary { background:var(--accent); color:white; flex:1 }
.selection { color:var(--accent) }
.actions:not(:empty) { margin-top:20px }
@media(max-width:420px) { main { margin-top:12px } .actions button { width:100% } }
`,
    "app.js":(persist?loanStorage.toString()+"\n":"")+runProject.toString()+"\nrunProject("+(persist?"loanStorage":"null")+")\n",
    "rules.js":decide.toString()+"\n"
  }
}

// Store fixed UTF-8 project files in a ZIP without compression or remote libraries.
function projectArchive(files,site=false) {
  const names=site?[...projectFiles,".nojekyll"]:projectFiles
  const enc=new TextEncoder(),records=[],directory=[]
  let offset=0
  function header(size){
    const data=new Uint8Array(size),view=new DataView(data.buffer)
    return {data,u16:(i,n)=>view.setUint16(i,n,true),u32:(i,n)=>view.setUint32(i,n,true)}
  }
  for(const name of names){
    const path=enc.encode(name),bytes=enc.encode(name===".nojekyll"?"":files[name])
    let crc=0xffffffff
    for(const b of bytes){
      crc^=b
      for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)
    }
    const local=header(30),central=header(46)
    local.u32(0,0x04034b50);central.u32(0,0x02014b50);central.u16(4,20)
    for(const [h,k] of [[local,0],[central,2]]){
      h.u16(k+4,20);h.u16(k+6,0x800);h.u16(k+12,33)
      h.u32(k+14,~crc);h.u32(k+18,bytes.length);h.u32(k+22,bytes.length);h.u16(k+26,path.length)
    }
    central.u32(42,offset);offset+=30+path.length+bytes.length
    records.push(local.data,path,bytes);directory.push(central.data,path)
  }
  const end=header(22)
  end.u32(0,0x06054b50);end.u16(8,names.length);end.u16(10,names.length)
  end.u32(12,directory.reduce((n,b)=>n+b.length,0));end.u32(16,offset)
  return new Blob([...records,...directory,end.data],{type:"application/zip"})
}

function createCoder(el, designer, busy, ask, review, onSync, onApplied) {
  const source=el("fileSource"), prompt=el("codePrompt"), consent=el("codeConsent")
  const candidate=el("candidate"), mode=el("buildMode")
  let temporary=false,version=0,files={}, revision=null, path=projectFiles[0]
  let afterApply=null
  const stale=()=>revision!==null&&revision!==designer.revision
  const tabs=projectFiles.map(name=>{
    const b=document.createElement("button")
    b.onclick=()=>{
      if(busy()||candidate.value)return
      consent.checked=false
      path=name
      show()
    }
    el("fileTabs").append(b)
    return b
  })
  function sync(){
    const locked=busy()||!designer.approved
    if(!candidate.value)afterApply=null
    const count=projectFiles.filter(name=>files[name]?.trim()).length
    el("code").disabled=busy()
    el("toDesign").disabled=busy()
    el("codeLock").hidden=designer.approved
    el("workbench").hidden=!designer.approved
    if(!designer.approved){
      candidate.value=""
      consent.checked=false
    }
    el("fileStatus").textContent=stale()?"Design changed. Save any old edits as text before rebuilding.":(designer.value?.brand||"Project")+" · v"+designer.revision+" · "+count+" of 4 files ready"
    tabs.forEach((b,i)=>{
      const name=projectFiles[i]
      b.textContent=name+(files[name]?.trim()?" ✓":"")
      b.setAttribute("aria-pressed",String(path===name))
      b.disabled=locked||!!candidate.value
    })
    mode.disabled=locked||!!candidate.value
    const auto=mode.value==="auto"
    el("generate").textContent=stale()?"Rebuild all files":auto?"Generate missing files":files[path]?"Regenerate file":"Generate file"
    el("generate").disabled=locked||!!candidate.value||(!stale()&&auto&&count===4)
    el("zip").disabled=locked||stale()||count!==4||!!candidate.value
    el("saveFile").disabled=locked||!files[path]
    source.readOnly=locked||stale()||!!candidate.value
    el("fileLabel").textContent=path
    el("aiFile").hidden=path==="index.html"||stale()
    el("targetFile").textContent="Request a replacement for "+path
    el("proposal").hidden=!candidate.value
    prompt.disabled=consent.disabled=locked||!!candidate.value
    el("askCode").disabled=locked||!!candidate.value||stale()||path==="index.html"||!consent.checked||!prompt.value.trim()
    el("acceptFile").disabled=el("rejectFile").disabled=locked||!candidate.value||stale()
    onSync()
  }
  function show(){source.value=files[path]||"";sync()}
  function write(value){
    files[path]=value
    version++;revision=designer.revision
    candidate.value=""
    consent.checked=false
    show()
  }
  function download(blob,name){
    const url=URL.createObjectURL(blob), link=document.createElement("a")
    link.href=url;link.download=name;link.click()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
  el("toDesign").onclick=review
  mode.onchange=sync
  source.oninput=()=>{
    if(source.readOnly)return
    files[path]=source.value
    version++;revision=designer.revision
    sync()
  }
  el("generate").onclick=()=>{
    if(el("generate").disabled)return
    const defaults=projectSource(designer.value,temporary)
    if(stale()){
      if(!confirm("Replace all four files and any local edits with the new design?"))return
      files=defaults
    }else if(mode.value==="auto"){
      for(const name of projectFiles)if(!files[name]?.trim())files[name]=defaults[name]
    }else{
      if(files[path]&&!confirm("Replace "+path+" and discard its edits?"))return
      files[path]=defaults[path]
    }
    version++;revision=designer.revision
    show()
  }
  el("saveFile").onclick=()=>{
    if(!el("saveFile").disabled)download(new Blob([files[path]],{type:"text/plain"}),path+".txt")
  }
  el("zip").onclick=()=>{
    if(!el("zip").disabled)download(projectArchive(files),"AKAI-source.zip")
  }
  prompt.oninput=()=>{consent.checked=false;sync()}
  consent.onchange=sync
  el("askCode").onclick=()=>{
    if(el("askCode").disabled)return
    consent.checked=false
    return ask({action:"code",path,goal:prompt.value.trim(),publicConsent:true})
  }
  el("acceptFile").onclick=()=>{
    if(el("acceptFile").disabled||files[path]&&!confirm("Replace your current "+path+" with this proposal?"))return
    const previous=files[path]||"",memory=temporary
    if(path==="app.js"){
      if(candidate.value===projectSource(designer.value,true)[path])temporary=true
      else if(candidate.value===projectSource(designer.value,false)[path])temporary=false
    }
    const retest=afterApply
    write(candidate.value)
    onApplied?.(path,previous,memory)
    retest?.()
  }
  el("rejectFile").onclick=()=>{candidate.value="";sync()}
  return {sync,
    snapshot:()=>({...files}),
    get selected(){return path},
    get memoryOnly(){return temporary},
    proposal:()=>({path,value:candidate.value}),
    preview(name,value,onAccept=null){
      if(busy()||!designer.approved||stale()||candidate.value||!projectFiles.includes(name))return
      afterApply=onAccept
      path=name;consent.checked=false;candidate.value=value;show()
      el("proposal").scrollIntoView?.({block:"center"})
    },
    replace(name,value,memory){
      if(busy()||!designer.approved||stale()||candidate.value||!projectFiles.includes(name))return
      path=name;temporary=memory;write(value)
    },
    fillMissing(){
      if(busy()||!designer.approved||stale()||candidate.value)throw Error()
      const missing=projectFiles.filter(name=>!files[name]?.trim())
      if(!missing.length)return
      const defaults=projectSource(designer.value,temporary)
      for(const name of missing)files[name]=defaults[name]
      version++;show()
    },
    restore(source){
      files={...source}
      revision=designer.revision
      temporary=files["app.js"]===projectSource(designer.value,true)["app.js"]&&files["app.js"]!==projectSource(designer.value)["app.js"]
      version++;show()
    },
    storageMode(){
      if(!designer.approved||stale()||candidate.value||!files["app.js"])return null
      const normal=projectSource(designer.value)["app.js"]
      const ephemeral=projectSource(designer.value,true)["app.js"]
      if(normal===ephemeral)return null
      if(files["app.js"]===normal)return "device"
      if(files["app.js"]===ephemeral)return "memory"
      return null
    },
    switchStorage(){
      const mode=this.storageMode()
      if(busy()||!mode)return
      temporary=mode==="device"
      files["app.js"]=projectSource(designer.value,temporary)["app.js"]
      version++;show()
    },
    get version(){return version},
    get stale(){return stale()},
    get pending(){return !!candidate.value},
    jump(name,line){
      if(busy()||candidate.value||!projectFiles.includes(name))return
      path=name;consent.checked=false;show()
      const lines=source.value.split("\n")
      const start=line===1?0:lines.slice(0,line-1).join("\n").length+1
      source.focus()
      source.setSelectionRange(start,start+(lines[line-1]?.length||0))
      source.scrollTop=Math.max(0,(line-3)*parseFloat(getComputedStyle(source).lineHeight))
    },
    receive(data){
      if(data.path!==path||typeof data.content!=="string"||!data.content.trim()||stale()||!designer.approved)throw Error()
      candidate.value=data.content
      consent.checked=false
      prompt.value=""
    },
    get dirty(){return !!(revision!==null||candidate.value||prompt.value)},
    clear(){
      temporary=false;revision=null;files={};path=projectFiles[0];mode.value="manual"
      candidate.value=prompt.value="";consent.checked=false;show()
    }
  }
}
