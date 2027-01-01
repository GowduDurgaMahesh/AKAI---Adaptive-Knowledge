// Separate export only. No project configuration is stored here or sent by AKAI.
function formAccessSQL(slug){
  if(typeof slug!=="string"||!/^[a-z][a-z0-9_]{1,25}$/.test(slug))throw Error("Use 2–26 lowercase letters, digits or underscores. Start with a letter.")
  return trackerCloudSQL("form_"+slug).replace("jsonb_array_length(records)<=500","jsonb_array_length(records)<=100")
}
function runCloudForm(project,base,table,key){
  const el=id=>document.getElementById(id),login=el("login"),root=el("app"),notice=el("status")
  const route="/rest/v1/"+table
  let token="",epoch=0,timer,version,records=[]
  function lock(message){
    const old=token
    token="";epoch++;clearTimeout(timer);records=[];version=null
    root.replaceChildren();login.reset();login.hidden=false;el("enter").disabled=false
    el("exit").hidden=true;notice.textContent=message
    if(old)void request("/auth/v1/logout?scope=local","POST",undefined,old).catch(()=>{})
  }
  async function request(path,method,body,access=token){
    const headers={apikey:key,"Content-Type":"application/json"}
    if(access)headers.Authorization="Bearer "+access
    if(method==="PATCH")headers.Prefer="return=representation"
    const result=await fetch(base+path,{method,headers,body:JSON.stringify(body),redirect:"error",
      credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store",signal:AbortSignal.timeout(15000)})
    if(!result.ok){
      if(access&&access===token&&[401,403].includes(result.status))lock("Access expired. Sign in again.")
      throw Error()
    }
    return result.status===204?null:result.json()
  }
  async function read(id){
    const data=await request(route+"?select=version,records","GET")
    if(epoch!==id)throw Error()
    if(!Array.isArray(data)||data.length!==1){lock("No active invitation. Sign in again.");throw Error()}
    const row=data[0]
    if(!Number.isSafeInteger(row.version)||row.version<0||!Array.isArray(row.records)||row.records.length>100||
      !row.records.every(r=>r&&typeof r.id==="string"&&r.id.length===36&&Number.isSafeInteger(r.time)&&
        Array.isArray(r.fields)&&r.fields.length<=35&&r.fields.every(f=>typeof f==="string"&&f.length<=300))||
      new Set(row.records.map(r=>r.id)).size!==row.records.length)throw Error()
    version=row.version;records=row.records
  }
  function panel({root,live,summary,add,button,reset}){
    const id=epoch,area=add(root,"section","","responses")
    const fields=Array.from(root.querySelectorAll(".rows > strong,.answer"),x=>x.textContent)
    const submission=summary?crypto.randomUUID():null
    let pending=false
    add(area,"p","Only your account can view your responses in this app. Project administrators can access stored data.")
    const list=add(area,"div","","rows")
    function display(){
      list.replaceChildren()
      add(list,"strong",records.length+" of 100 responses")
      for(const entry of [...records].reverse()){
        const card=add(list,"details","","item")
        add(card,"summary",new Date(entry.time).toLocaleString())
        for(const text of entry.fields)add(card,"p",text)
        button(card,"Delete response","removeResponse",()=>{
          if(confirm("Delete this response from your account?"))change("delete",entry.id)
        })
      }
    }
    async function change(action,target){
      if(id!==epoch||pending||!root.contains(area)||!token)return
      pending=true
      const controls=Array.from(root.querySelectorAll("input,button")).filter(b=>!b.disabled)
      controls.forEach(b=>b.disabled=true)
      live.textContent="Checking your account…"
      try{
        if(action==="list"){await read(id);display();live.textContent="Responses refreshed.";return}
        if(action==="add"&&records.some(r=>r.id===submission)){reset();live.textContent="Already saved.";return}
        if(action==="add"&&records.length>=100){live.textContent="Delete a response to make room.";return}
        const next=action==="add"?[...records,{id:submission,time:Date.now(),fields}]:records.filter(r=>r.id!==target)
        const data=await request(route+"?version=eq."+version+"&select=version","PATCH",{records:next})
        if(epoch!==id)return
        if(!Array.isArray(data)||data.length!==1||data[0].version!==version+1)throw Error()
        version++;records=next
        if(action==="add")reset();else display()
        live.textContent=action==="add"?"Saved to your account.":"Response deleted."
      }catch{
        if(id===epoch)live.textContent="Update unconfirmed. Refresh responses to check for changes before trying again."
      }finally{pending=false;controls.forEach(b=>b.disabled=false)}
    }
    if(summary)button(area,"Submit to my account","submitResponse",()=>{
      if(confirm("Send these completed answers to "+base+"?"))change("add")
    })
    button(area,"Refresh responses","viewResponses",()=>change("list"))
  }
  login.onsubmit=async event=>{
    event.preventDefault()
    if(token||el("enter").disabled)return
    const id=++epoch,email=el("email").value.trim(),password=el("password").value
    el("password").value="";el("enter").disabled=true;notice.textContent="Checking your invitation…"
    try{
      const result=await request("/auth/v1/token?grant_type=password","POST",{email,password})
      if(id!==epoch)return
      if(typeof result?.access_token!=="string"||!result.access_token||!Number.isFinite(result.expires_in)||result.expires_in<30)throw Error()
      token=result.access_token
      timer=setTimeout(()=>lock("Session expired. Sign in again."),Math.min(result.expires_in-10,3600)*1000)
      await read(id)
      if(id!==epoch)return
      login.hidden=true;el("exit").hidden=false
      runLocalFlow(project,null,panel)
    }catch{if(id===epoch)lock("Check your sign-in, invitation and connection.")}
  }
  el("exit").onclick=()=>{if(confirm("Sign out and clear unfinished answers?"))lock("Signed out.")}
  window.addEventListener("pagehide",()=>lock("Sign in again."))
}
function cloudFormHTML(design,slug,ref,key){
  formAccessSQL(slug)
  const plan=behaviorPlan(design)
  if(plan.kind!=="workflow")throw Error("Use an approved form workflow.")
  if(!/^[a-z0-9]{20}$/.test(ref)||ref==="gogrmssfeppezytujztb"||!/^sb_publishable_[A-Za-z0-9_-]{15,150}$/.test(key))
    throw Error("Use a separate 20-character project reference and a Supabase publishable key only.")
  const base="https://"+ref+".supabase.co"
  const project={brand:design.brand,conditions:plan.conditions,screens:design.screens.map(({title,layout,items,action,next,description})=>({title,layout,items,action,next,description}))}
  const args=JSON.stringify([project,base,"akai_form_"+slug,key]).replaceAll("<","\\u003c")
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src ${base}; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer"><title>Private form</title>
<style>${projectSource(design,true)["style.css"]}
[hidden]{display:none!important}.responses button{margin:6px}summary{cursor:pointer}#login{display:grid;gap:14px}#app:empty{display:none}</style></head><body>
<main><form id="login"><strong>Invited users only · ${ref}.supabase.co</strong>
<label>Email<input id="email" type="email" required autocomplete="username"></label>
<label>Password<input id="password" type="password" autocomplete="current-password" required></label>
<button id="enter" class="primary">Sign in</button></form>
<button id="exit" hidden>Sign out</button><div id="app"></div><p role="status" id="status"></p></main>
<script>${flowField.toString()}\n${runLocalFlow.toString()}\n${runCloudForm.toString()}\nrunCloudForm(...${args})</script></body></html>`
}
function setupCloudForm(el,designer,locked){
  const message=el("formExportStatus")
  function download(sql){
    if(locked()||!designer.approved||!designer.value||designer.validate(designer.value)||behaviorPlan(designer.value).kind!=="workflow")return
    try{
      const slug=el("formSlug").value.trim()
      const content=sql?formAccessSQL(slug):cloudFormHTML(designer.value,slug,el("formRef").value.trim(),el("formKey").value.trim())
      const link=document.createElement("a")
      link.download=slug+(sql?".sql":".html")
      link.href=URL.createObjectURL(new Blob([content],{type:sql?"text/plain":"text/html"}))
      link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000)
      message.textContent="Export ready. No accounts, data or database settings changed."
    }catch(error){message.textContent=error.message}
  }
  el("formSQL").onclick=()=>download(true)
  el("formHTML").onclick=()=>download(false)
}
