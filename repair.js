// Keep project text local. Findings carry only fixed messages and file positions.
function requirementIssues(files,design,requirements,privacy){
  const {brief="",docs=[]}=requirements
  const rows=[]
  const memory=/\b(?:memory[ -]only|in[ -]memory|in memory until reload|(?:no|without|avoid|do not use) (?:localstorage|persistent storage)|(?:reset|clear)s? (?:on|after) (?:reload|refresh))\b/i
  const offline=/\b(?:no (?:network (?:calls|access|requests)|external (?:services|requests|apis?))|offline[ -]only|without (?:network access|external services))\b/i
  const privacyRules=privacy.rows
  const add=(file,title,hint,line=1,block=false)=>rows.push({file,title,hint,line,block,requirement:true})
  const selected=behaviorPlan(design)
  if(selected.kind==="navigation")
    add("app.js","Screen prototype only","Only navigation and basic form interactions can be verified. Check other requested features independently.")
  if(/\b(ludo|chess|checkers|sudoku|tic[ -]tac[ -]toe|platformer|playable game|roll (?:a |the )?(die|dice))\b/i.test(brief)){
    const requested=behaviorPlan({...design,direction:brief})
    // Defaults in the brief must not override explicit design choices.
    const mismatch=/\b[\w]+[ -]players?\b/i.test(brief)&&requested.players!==selected.players||
      /\b[\w]+[ -](?:pieces?|tokens?|pawns?)\b/i.test(brief)&&requested.pieces!==selected.pieces
    if(requested.kind!=="race"||selected.kind!=="race"||mismatch)
      add("app.js","Missing game behavior",requested.reason||"The approved design does not implement the requested game or player and piece counts.",1,true)
  }
  const memoryRequired=memory.test(brief)||(docs.some(d=>memory.test(d)))
  const offlineRequired=offline.test(brief)||(docs.some(d=>offline.test(d)))
  for(const hit of privacyRules){
    if(memoryRequired&&["Persistent device storage","Tab storage","Cookie access"].includes(hit.title))
      add(hit.file,"Memory-only requirement","The project asks for temporary state. Remove browser storage or verify the requirement in the brief.",hit.line,true)
    if(offlineRequired&&["Network API","External address","Stylesheet resources"].includes(hit.title))
      add(hit.file,"Offline requirement","Check this dependency against the offline requirement. Keep assets and data on the device.",hit.line,hit.title==="Network API")
  }
  const count=brief.match(/\b(two|three|four|five|six|seven|eight|[2-8])\s+(?:linked |distinct )?screens?\b/i)?.[1]?.toLowerCase()
  if(count&&(({two:2,three:3,four:4,five:5,six:6,seven:7,eight:8})[count]||Number(count))!==design.screens.length)
    add("index.html","Screen count differs","Compare the number of approved screens with the brief. Change the design if necessary.")
  if(/\b(?:borrow|check[ -]?out)\b/i.test(brief)&&/\b(?:books?|librar\w*)\b/i.test(brief)&&!projectSource(design)["index.html"].includes('"library": true'))
    add("app.js","Library flow needs review","The default checkout flow expects list, detail and success screens in order, with Check out on the detail screen. Check your custom behavior.")
  if(memoryRequired&&docs.some(d=>/\b(?:use|uses|using|save in|stored in|database:|storage:)\s+(?:browser )?localstorage\b/i.test(d)))
    add("app.js","Storage description differs","Review the technical requirements and schema. They mention localStorage despite a memory-only requirement.")
  if(docs.some(d=>/\b(?:styles\.css|script\.js)\b/i.test(d)))
    add("index.html","Document filenames differ","Compare your documents with style.css and app.js in the editor.")
  return rows
}

// Never concatenate a draft, source excerpt, diagnostic, or imported design into a prompt.
function repairInstruction(path,brief,issues=[]){
  const tasks={
    "rules.js":"Implement the complete decision function. Reject checkout when active and return when inactive. Allow other actions. Use short project-specific rejection messages and an empty message on success. Use simple if guards with literal return objects.",
    "app.js":"Implement this prototype from the approved screen data. Respect the storage requirements. Keep navigation and per-item decisions consistent. Use no external dependencies.",
    "style.css":"Implement a complete mobile-first stylesheet for this project. Include keyboard focus and responsive controls. Use system fonts and local styles only."
  }
  if(!Object.hasOwn(tasks,path))return ""
  const guidance={
    "JavaScript syntax":"Check delimiters, declarations and complete JavaScript syntax.",
    "Design and rules references":"Read design-data and call decide before changing any state.",
    "CSS delimiters":"Balance every CSS bracket and quote.",
    "Keyboard focus style":"Show a visible focus ring on keyboard navigation.",
    "Responsive layout hints":"Support narrow viewports using a wrapping layout.",
    "Decision table format":"Avoid helper functions or complex conditions. Use direct action and active guards.",
    "Memory-only requirement":"Do not use cookies, browser storage or a database. Reset state on reload.",
    "Offline requirement":"Remove network requests. Keep all resources local.",
    "Rules entry point":"Use one synchronous function named decide with one input argument."
  }
  const advice=new Set()
  for(const issue of issues){
    if(issue.file!==path)continue
    if(Object.hasOwn(guidance,issue.title))advice.add(guidance[issue.title])
    if(/^checkout · |^return · /.test(issue.title))advice.add("An active copy cannot be checked out again. Only active copies can be returned.")
  }
  const instruction=[tasks[path],...advice].join(" ")
  return brief&&brief.length+instruction.length+2<=1500?brief+"\n\n"+instruction:instruction
}
function compareRepair(files,design,requirements,path,value){
  const before=deliveryChecks(files,design,requirements)
  const after=deliveryChecks({...files,[path]:value},design,requirements)
  const key=r=>[r.file,r.title,r.block].join("|")
  const names=new Set(before.issues.map(key))
  const remaining=new Set(after.issues.map(key))
  const added=after.issues.filter(r=>!names.has(key(r)))
  const removed=before.issues.filter(r=>!remaining.has(key(r)))
  const blocked=after.issues.filter(r=>r.block&&(r.file===path||!names.has(key(r))))
  const old=(files[path]||"").split("\n"),fresh=value.split("\n")
  let start=0,end=0
  while(start<Math.min(old.length,fresh.length)&&old[start]===fresh[start])start++
  while(end<Math.min(old.length,fresh.length)-start&&old[old.length-end-1]===fresh[fresh.length-end-1])end++
  const same=files[path]===value
  const lines=[same?"Identical to the current file.":"Changed section starts at line "+(start+1)+" · "+(old.length-end-start)+" old lines → "+(fresh.length-end-start)+" proposed lines",
    "Static checks · "+before.passed+"/"+before.total+" → "+after.passed+"/"+after.total,
    "Blocking findings · "+before.blocks+" → "+after.blocks,
    "Findings removed · "+removed.length+"   New · "+added.length]
  for(const row of blocked)lines.push("Blocked · "+row.file+" · "+row.title+" · line "+row.line)
  for(const row of added.filter(r=>!r.block))lines.push("Review · "+row.title)
  for(const row of removed)lines.push("No longer flagged · "+row.title)
  if(!blocked.length&&!same)lines.push("Review the complete file before applying. Behavior has not been tested.")
  return {allowed:!blocked.length&&!same,text:lines.join("\n")}
}

function createRepair(el,designer,coder,busy,requirements,open,recheck){
  let reviewVersion=-1,proposal=null,undo=null
  const summary=el("repairSummary"),box=el("repairFindings")
  function locked(){return busy()||!designer.approved||coder.stale||coder.pending}
  function reset(){
    undo=proposal=null;reviewVersion=-1
    summary.textContent="";box.replaceChildren()
    el("comparison").textContent=""
    el("repairUndo").hidden=true
  }
  function sync(){
    if(!designer.approved||coder.stale)reset()
    if(reviewVersion!==coder.version&&reviewVersion!==-1){
      reviewVersion=-1;box.replaceChildren()
      summary.textContent="Files changed. Run the review again."
    }
    if(undo&&undo.version!==coder.version)undo=null
    el("repairRun").disabled=el("prepareAI").disabled=el("repairUndo").disabled=locked()
    el("repairUndo").hidden=!undo
    el("repairDefault").disabled=locked()
    el("repairDelivery").disabled=busy()
    if(!coder.pending){
      proposal=null;el("comparison").textContent=""
      return
    }
    const {path,value}=coder.proposal()
    if(!proposal||proposal.path!==path||proposal.value!==value){
      let result={allowed:false,text:"Checks could not finish. Discard this proposal and inspect the current files."}
      try{result=compareRepair(coder.snapshot(),designer.value,requirements(),path,value)}catch{}
      proposal={path,value,...result}
    }
    el("comparison").textContent=proposal.text
    if(!proposal.allowed)el("acceptFile").disabled=true
  }
  function review(note=""){
    if(locked())return
    const files=coder.snapshot()
    const result=deliveryChecks(files,designer.value,requirements())
    reviewVersion=coder.version
    box.replaceChildren()
    summary.textContent=note+result.passed+"/"+result.total+" static checks passed · "+result.blocks+" blocking · "+(result.issues.length-result.blocks)+" to review"
    const links=projectLinks(files,designer.value)
    const version=coder.version,offered=new Set()
    for(const row of result.issues){
      const card=document.createElement("div"),title=document.createElement("strong"),hint=document.createElement("p")
      card.className="finding"+(row.block?" failed":"")
      title.textContent=(row.block?"Fix":"Review")+" · "+row.title
      hint.textContent=row.hint
      const go=document.createElement("button")
      go.textContent="Inspect "+row.file+" · line "+row.line
      go.onclick=()=>{if(!locked()&&reviewVersion===coder.version)coder.jump(row.file,row.line)}
      card.append(title,hint,go)
      if(links.patches.has(row.file)&&!offered.has(row.file)&&links.findings.some(f=>f.file===row.file&&f.name===row.title)){
        offered.add(row.file)
        const fix=document.createElement("button")
        fix.textContent="Preview link fixes in "+row.file
        fix.onclick=()=>{
          if(!locked()&&version===coder.version&&reviewVersion===version)
            coder.preview(row.file,links.patches.get(row.file))
        }
        card.append(fix)
      }
      if(row.title==="Memory-only requirement"&&row.file==="app.js"&&coder.storageMode()==="device"){
        const fix=document.createElement("button")
        fix.textContent="Preview memory-only fix"
        fix.onclick=()=>{
          if(!locked()&&reviewVersion===coder.version&&coder.storageMode()==="device")
            coder.preview("app.js",projectSource(designer.value,true)["app.js"])
        }
        card.append(fix)
      }
      box.append(card)
    }
  }
  el("repairRun").onclick=()=>review()
  el("repairDelivery").onclick=()=>{if(!busy()){open("code");review()}}
  el("repairDefault").onclick=()=>{
    if(locked())return
    const path=coder.selected
    const defaults=projectSource(designer.value,coder.memoryOnly)
    coder.preview(path,defaults[path])
  }
  el("prepareAI").onclick=()=>{
    if(locked())return
    const prompt=el("codePrompt")
    if(prompt.value.trim()&&!confirm("Replace your unsent instruction with a draft?"))return
    const brief=requirements().brief.trim()
    const issues=deliveryChecks(coder.snapshot(),designer.value,{brief,docs:[]}).issues
    prompt.value=repairInstruction(coder.selected,brief,issues)
    prompt.oninput()
    summary.textContent=brief&&!prompt.value.startsWith(brief)?"The brief was too long. Add a short public description before sending.":"Draft prepared from public information. Each request requires your consent."
    prompt.focus()
  }
  function checked(note){
    try{recheck();review(note)}catch{summary.textContent="File updated. Checks did not finish. Rerun the review."}
    summary.scrollIntoView?.({block:"center"})
  }
  el("repairUndo").onclick=()=>{
    if(locked()||undo?.version!==coder.version||!confirm("Restore the previous file and rerun checks?"))return
    const saved=undo;undo=null
    coder.replace(saved.path,saved.value,saved.memory)
    el("message").textContent="Previous file restored locally."
    checked("Previous file restored. ")
  }
  return {sync,reset,applied(path,value,memory){
    undo={path,value,memory,version:coder.version}
    el("message").textContent="Proposal applied locally. No code was run."
    sync();checked("Proposal applied. ")
  }}
}
