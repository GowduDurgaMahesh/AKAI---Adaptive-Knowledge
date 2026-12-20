function comparison(repo,base,head){
  const branch=s=>s.length<=100&&s.split("/").every(part=>/^[A-Za-z0-9_][A-Za-z0-9._-]*$/.test(part)&&!part.includes("..")&&!part.endsWith(".")&&!part.endsWith(".lock"))
  if(!/^[a-zA-Z0-9-]{1,39}\/[a-zA-Z0-9_-][a-zA-Z0-9._-]{0,99}$/.test(repo)||!branch(base)||!branch(head)||base===head)return ""
  return "https://github.com/"+repo+"/compare/"+base+"..."+head+"?expand=1"
}
function screenSVG(d){
  const accent=({teal:"#00685e",blue:"#155398",indigo:"#5038ad",rust:"#933a20"})[d.accent]
  const escape=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")
  const text=(x,y,s,size=16,color="#132946")=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'">'+escape(s)+'</text>'
  const lines=(x,y,s,n,size)=>Array.from(s).reduce((a,c,i)=>{if(i%n===0)a.push("");a[a.length-1]+=c;return a},[]).map((line,i)=>text(x,y+i*(size+5),line,size)).join("")
  const box=(x,y,w,h,color)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="14" fill="'+color+'"/>'
  return '<svg xmlns="http://www.w3.org/2000/svg" font-family="Inter, sans-serif" width="'+(d.screens.length*460-20)+'" height="900">'+d.screens.map((s,i)=>
    '<g id="Screen-'+(i+1)+'" transform="translate('+460*i+' 0)">'+box(0,0,440,900,"#f2f6fa")+text(24,42,d.brand,15,accent)+
    lines(24,94,s.title,25,24)+lines(24,194,s.description,40,15)+s.items.map((item,j)=>box(20,334+j*104,400,94,"white")+lines(36,362+j*104,item,36,15)).join("")+
    box(20,776,400,64,accent)+text(36,814,s.action,15,"white")+text(24,876,"Next screen "+(s.next+1),14,accent)+'</g>').join("")+'</svg>'
}
function createIntegrations(el,api){
  let pending=false,bound="",epoch=0,timer
  const state=el("grantState"),link=el("compare"),note=el("handoffState")
  function hide(){if(timer)clearTimeout(timer);el("grantValue").value="";el("secretBox").hidden=true}
  function reset(){
    epoch++;hide();state.textContent=note.textContent="";link.hidden=true;link.href=""
    el("reviewRepo").value=el("reviewHead").value="";el("reviewBase").value="main"
  }
  function sync(){
    const m=api.memory.current,id=m?m.id+"/"+m.revision:""
    if(bound!==id){epoch++;hide();state.textContent="";bound=id}
    el("boundRevision").textContent=m?m.title+" · saved revision "+m.revision:"Save or open a private project to enable access."
    el("issueKey").disabled=el("revokeKey").disabled=!m||api.locked()||pending
  }
  async function rpc(path,args){
    const res=await fetch(api.origin+"/rest/v1/rpc/"+path,{method:"POST",headers:api.headers,body:JSON.stringify(args),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)})
    if(!res.ok)throw Error()
    return res.json()
  }
  el("verifyOAuth").onclick=async()=>{
    const target=el("oauthState")
    target.textContent="Checking AKAI session…"
    try{
      if((await rpc("akai_access",{cmd:"session",args:{}})).status!=="active")throw Error()
      target.textContent="Active AKAI session linked to GitHub. Repository permissions were not checked."
    }catch{target.textContent="Session unverified. Check your connection or sign in again."}
  }
  for(const id of ["reviewRepo","reviewBase","reviewHead"])el(id).oninput=()=>{link.hidden=true;link.href=""}
  el("reviewLink").onclick=()=>{
    const url=comparison(...["reviewRepo","reviewBase","reviewHead"].map(id=>el(id).value.trim()))
    link.hidden=!url;link.href=url
    note.textContent=url?"":"Enter owner/repository and two distinct branch names."
  }
  el("svgExport").onclick=()=>{
    const d=api.designer.value
    if(!api.designer.approved||!d||api.designer.validate(d)){note.textContent="Review and approve all screens first.";return}
    const a=document.createElement("a")
    a.href=URL.createObjectURL(new Blob([screenSVG(d)],{type:"image/svg+xml"}))
    a.download="AKAI-screens.svg";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
    note.textContent="SVG prepared locally. Import it in Figma to review the layout."
  }
  async function manage(cmd){
    const m=api.memory.current,version=epoch
    if(!m||pending||api.locked()||!confirm((cmd==="issue"?"Issue a status key and invalidate any previous key for ":"Revoke the status key for ")+m.title+" v"+m.revision+"?"))return
    hide();pending=true;sync();state.textContent="Updating access…"
    try{
      const r=await rpc("akai_grant",{cmd,mid:m.id,expected:m.revision})
      if(version!==epoch)return
      if(cmd==="issue"&&r.status==="issued"&&/^akai_r_[a-f0-9]{64}$/.test(r.key)){
        el("grantValue").value=r.key;el("secretBox").hidden=false;timer=setTimeout(hide,60000)
        state.textContent="Key issued. Select and copy the value now."
      }else if(cmd==="revoke"&&r.status==="revoked")state.textContent="Access revoked."
      else throw Error()
    }catch{if(version===epoch)state.textContent="Access change unconfirmed. Reopen the latest save and revoke or replace the key."}
    finally{pending=false;sync()}
  }
  el("issueKey").onclick=()=>manage("issue")
  el("revokeKey").onclick=()=>manage("revoke")
  el("hideKey").onclick=hide
  window.addEventListener("pagehide",hide)
  sync()
  return {sync,reset}
}
