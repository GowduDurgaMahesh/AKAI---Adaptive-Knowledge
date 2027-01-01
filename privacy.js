// Template policy and privacy inventory. Only fixed descriptions and positions
// leave this function. Never insert markup, resolve URLs or execute source.
function privacyReview(files){
  const rows=[]
  let checked=0
  for(const file of projectFiles){
    const text=files[file]
    const hits=new Map()
    function record(kind,title,hint,line){
      const last=hits.get(title)
      if(last){
        last.line=Math.min(last.line,line)
        return
      }
      hits.set(title,{file,kind,title,hint,line})
    }
    const review=(name,hint,line)=>record("Review",name,hint,line)
    const fix=(name,hint,line)=>record("Action",name,hint,line)
    const gap=()=>record("Incomplete","File unavailable","Generate or shorten this file before reviewing it.",1)
    if(typeof text!=="string"||!text.trim()||text.length>100000)gap()
    else{
      checked++
      const check=(re,fn,title,hint)=>{
        const m=re.exec(text)
        if(m)fn(title,hint,text.slice(0,m.index).split(/\r\n?|\n/).length)
      }
      check(/(?:\b(?:api[_-]?key|access[_-]?token|client[_-]?secret|password|secret[_-]?key|authorization)["']?\s*[:=]\s*["'`][^"'\r\n`]{4}|\bBearer\s+[\w.-]{8}|-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----|\b(?:sk-(?:or-v1-)?|gh[pousr]_|github_pat_|akai_r_|sb_secret_)[\w-]{12})/i,
        fix,"Possible credential","Remove private values from client files. If a real secret was shared, revoke it with its provider.")
      check(/[\w.+-]{1,64}@[\w.-]{1,180}\.[a-z]{2,24}\b/i,review,"Possible email address","Replace real contact details with sample data before sharing.")
      check(/\b(?:https?:\/\/|wss?:\/\/)|(?:src|href|action)\s*=\s*["']?\/\//i,review,"External address","Check the destination and why it is needed. An address alone does not prove a request.")
      check(/\b(?:http|ws):\/\//i,review,"Unencrypted address","Check whether this address receives data. Use HTTPS or WSS for remote traffic. Namespace identifiers alone do not send data.")
      if(file==="index.html"){
        check(/<input\b[^>]*?\btype\s*=\s*["']?file\b/i,review,"File selection","Limit size, check allowed formats and validate file contents before use. Repeat checks on the server for uploads.")
        const clean=text.replace(/<!--[\s\S]*?-->/g,s=>s.replace(/[^\r\n]/g," "))
        const policy=/<meta\s+http-equiv="Content-Security-Policy"\s+content="default-src 'none'; script-src 'self'; style-src 'self'; form-action 'none'; base-uri 'none'">/i
        if(!policy.test(clean))review("Template policy changed","Compare the content security policy with the generated HTML. The exact default tag was not found.",1)
        check(/<form\b|<input\b|"layout"\s*:\s*"form"/i,review,"Form data","List the fields you need, explain their purpose and decide when to remove entries.")
        check(/<iframe\b|<embed\b|<object\b/i,review,"Embedded content","Check the provider, permissions and data the embedded content can receive.")
        check(/<script\b(?!\s+type=["']application\/json["']|\s+src=["'](?:\.\/)?(?:app|rules)\.js["'])|\son[a-z]+\s*=/i,review,"Additional scripting","Review any script or inline event handler outside the two expected project scripts.")
      }else if(file==="style.css"){
        check(/@import\b|url\s*\(/i,review,"Stylesheet resources","Check whether the font or image requires a third-party request.")
      }else{
        let tree
        try{tree=acorn.parse(text,{ecmaVersion:2023,locations:true,sourceType:"script"})}
        catch(error){
          checked--
          record("Incomplete","JavaScript analysis incomplete","Open Testing to check syntax and parser limits, then review again.",error.loc?.line||1)
        }
        const stack=tree?[tree]:[]
        while(stack.length){
          const node=stack.pop(),line=node.loc.start.line
          const key=n=>n?.type==="Identifier"?n.name:n?.type==="MemberExpression"?
            (n.computed?n.property.value:n.property.name):undefined
          const name=key(node)
          if(node.type==="DebuggerStatement")review("Debugger statement","Remove debugging breakpoints before release.",line)
          if(["localStorage","indexedDB","caches"].includes(name))review("Persistent device storage","Review what survives a reload, who uses this device and how saved data can be cleared.",line)
          if(name==="sessionStorage")review("Tab storage","Check whether the tab needs to keep these values across reloads.",line)
          if(name==="cookie")review("Cookie access","Check purpose, scope and expiry. Keep sensitive values out of browser scripts.",line)
          if(["geolocation","getUserMedia","getDisplayMedia","clipboard"].includes(name))review("Device access","Request access only when needed and explain the purpose before asking.",line)
          if(["innerHTML","outerHTML","insertAdjacentHTML"].includes(name))review("HTML rendering","Use textContent for plain text. Review any markup before rendering.",line)
          if(["CallExpression","NewExpression"].includes(node.type)){
            const call=key(node.callee)
            if(["fetch","XMLHttpRequest","sendBeacon","WebSocket","EventSource"].includes(call))review("Network API","Check what can leave the device, its destination and user consent.",line)
            if(["eval","Function"].includes(call))fix("Dynamic code","Replace dynamic code with explicit functions in this prototype.",line)
            if(["log","debug","info","warn","error"].includes(call)&&key(node.callee.object)==="console")review("Console output","Keep personal data, credentials and form input out of logs.",line)
          }
          for(const value of Object.values(node)){
            if(Array.isArray(value)){for(const item of value)if(item?.type)stack.push(item)}
            else if(value?.type)stack.push(value)
          }
        }
      }
    }
    rows.push(...hits.values())
  }
  const priority={Action:0,Incomplete:1,Review:2}
  rows.sort((a,b)=>priority[a.kind]-priority[b.kind])
  return {checked,rows}
}

function privacySummary(result){
  const count=kind=>result.rows.filter(row=>row.kind===kind).length
  return result.checked+" of 4 files checked · "+count("Action")+" flagged for action · "+count("Review")+" to review · "+count("Incomplete")+" incomplete"
}

function privacyReport(result){
  return ["AKAI · Security and privacy review",result.date,privacySummary(result),
    "Local pattern checks only. One entry per category and file, with the first matching line.",
    "No runtime or backend checks. No assurance that every issue was found.",
    "",...result.rows.map(r=>r.kind+" · "+r.file+" · line "+r.line+" · "+r.title+"\n"+r.hint),
    "","Before sharing, verify how data is collected, retained, sent and deleted."].join("\n")
}

function createPrivacy(el,designer,coder,busy,open){
  let result=null,previous=""
  function reason(){
    if(!designer.approved)return "Approve a design to review its source."
    if(coder.stale)return "Rebuild your files for this design in Code."
    if(coder.pending)return "Apply or discard the pending proposal in Code first."
    return ""
  }
  function sync(){
    const why=reason()
    if(!designer.approved||coder.stale){result=null;previous=""}
    if(result&&result.version!==coder.version){
      previous=privacySummary(result);result=null
    }
    if(!result){
      el("privacyRows").replaceChildren()
      el("privacyPrior").textContent=""
    }
    el("security").disabled=el("privacyGo").disabled=busy()
    el("privacyGo").textContent=designer.approved?"Open code editor":"Review design"
    el("privacyStart").disabled=busy()||!!why
    el("privacyStart").textContent=result||previous?"Review again":"Run local review"
    el("privacyResults").hidden=!!why||!result
    el("privacySave").disabled=busy()||!!why||!result
    el("privacyChange").disabled=busy()||!!why||!result
    el("privacyState").textContent=why||(result?privacySummary(result):previous?"Source changed. Review again for current results.":"Ready to review the four editor files.")
  }
  function render(){
    const mode=coder.storageMode()
    el("privacyPrior").textContent=previous?"Previous review · "+previous:""
    el("storageChoice").hidden=!mode
    el("privacyChange").textContent=mode==="device"?"Use memory only":"Enable device storage"
    if(mode&&behaviorPlan(designer.value).kind==="workflow"){
      if(/^Local workflow\. Save: responses\./i.test(designer.value.direction)){
        el("storageNote").textContent=mode==="device"?"Completed responses remain unencrypted in this browser. Delete them in the original form before changing its design. Switching to memory does not delete prior records.":"Responses reset on reload. Enabling storage may restore previously saved responses for this form version."
      }else el("storageNote").textContent=mode==="device"?"Save and pause stores unencrypted answers on this device until resumed or deleted. Switching to memory leaves existing drafts untouched.":"No new drafts can be saved. Enabling storage can make earlier drafts available."
    }else el("storageNote").textContent=mode==="device"?"Checkout IDs can persist on this device. Switch to memory to reset loans on reload. Existing saved data is untouched.":"Checkout IDs reset on reload. Enabling device storage can restore previously saved loans."
    const box=el("privacyRows")
    box.replaceChildren()
    if(!result.rows.length)box.textContent="No listed patterns found. Review the data flow manually before sharing."
    for(const row of result.rows){
      const card=document.createElement("div")
      card.className="finding"+(row.kind==="Review"?"":" failed")
      const title=document.createElement("strong"),hint=document.createElement("p"),go=document.createElement("button")
      title.textContent=row.kind+" · "+row.title
      hint.textContent=row.hint
      go.textContent="Open "+row.file+" · line "+row.line
      go.onclick=()=>{
        if(busy()||reason()||result?.version!==coder.version)return
        open("code");coder.jump(row.file,row.line)
      }
      card.append(title,hint,go);box.append(card)
    }
  }
  el("privacyGo").onclick=()=>open(designer.approved?"code":"design")
  function scan(){
    if(busy()||reason())return
    if(result)previous=privacySummary(result)
    result={...privacyReview(coder.snapshot()),version:coder.version,date:new Date().toISOString()}
    render();sync()
    return result
  }
  el("privacyStart").onclick=scan
  el("privacyChange").onclick=()=>{
    if(busy()||reason()||result?.version!==coder.version||!coder.storageMode())return
    coder.switchStorage()
    scan()
  }
  el("privacySave").onclick=()=>{
    if(el("privacySave").disabled||!result||result.version!==coder.version)return
    const url=URL.createObjectURL(new Blob([privacyReport(result)],{type:"text/plain"}))
    const a=document.createElement("a")
    a.href=url;a.download="AKAI-privacy-review.txt";a.click()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
  return {sync,run:scan,get summary(){return !reason()&&result?.version===coder.version?result.rows.length:null}}
}
