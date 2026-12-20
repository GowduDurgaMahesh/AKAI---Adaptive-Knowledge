// Per-tab review state only. Never add drafts, source text or routing data to prompts.
function createCoordination(el,{docs,busy,refresh,open,quota}){
  const routes=el("routeSummary"),scope=el("quotaScope"),result=el("quotaResult")
  const names=["Planning","Design","Coding"]
  const ids=["planning","design","coding"]
  let revision=0,reviewed=new Set(),routing=[]
  const blocked=()=>docs().length>0&&(reviewed.size!==6||docs().some(d=>!d.trim()))
  function invalidate(from=0){
    revision++
    for(const i of reviewed)if(i>=from)reviewed.delete(i)
    el("flowConsent").checked=false
    el("consent").checked=false
  }
  function sync(){
    const i=Number(el("doc").value||0)
    el("reviewCount").textContent="Tab revision "+revision+" · "+reviewed.size+"/6 reviewed"
    el("reviewDoc").disabled=busy()||!docs()[i]?.trim()||(reviewed.has(i)&&!blocked())
    el("reviewDoc").textContent=reviewed.has(i)?(blocked()?"Go to next unreviewed draft":"Reviewed"):reviewed.size===5?"Mark final draft reviewed":"Mark reviewed and continue"
    el("reviewNeeded").hidden=!blocked()
    el("reviewNeeded").disabled=busy()
    el("checkQuota").disabled=busy()||!routing.find(r=>r.scope===scope.value)?.configured
    scope.disabled=busy()
  }
  function goNext(){
    const i=docs().findIndex((_,j)=>!reviewed.has(j))
    if(i<0)return
    el("doc").value=String(i)
    el("doc").onchange()
    el("draft").focus()
  }
  el("reviewDoc").onclick=()=>{
    const i=Number(el("doc").value)
    if(busy()||!docs()[i]?.trim())return
    if(reviewed.has(i))return goNext()
    reviewed.add(i)
    refresh()
    if(blocked())goNext()
    else{el("message").textContent="Six drafts reviewed. Continue to Design or resume the workflow.";el("flowTitle").scrollIntoView?.({block:"center"})}
  }
  el("reviewNeeded").onclick=()=>{if(!busy()){open("documents");goNext()}}
  scope.onchange=()=>{result.textContent="";sync()}
  el("checkQuota").onclick=()=>{if(!busy()&&!el("checkQuota").disabled){
    result.textContent="Checking free access…"
    return quota(scope.value)
  }}
  function session(data){
    routing=Array.isArray(data.routing)?data.routing:[]
    routes.replaceChildren()
    for(const [i,label] of names.entries()){
      const r=routing.find(x=>x.scope===ids[i])
      const row=document.createElement("div")
      row.textContent="0"+(i+1)+" · "+label+" · "+(!r?.configured?"Unavailable":r.source==="dedicated"?"Dedicated key":"Shared key")
      routes.append(row)
    }
  }
  function receipt(action,used){
    const list=el("sourceReceipt")
    list.replaceChildren()
    el("sourceHistory").hidden=!used.length
    for(const {ref,checked} of used){
      const link=document.createElement("a")
      link.href=ref.url;link.target="_blank";link.rel="noopener noreferrer"
      link.textContent=ref.title+" ↗"
      const row=document.createElement("li")
      row.append(link," · "+action+" · checked "+new Date(checked).toLocaleString())
      list.append(row)
    }
  }
  function reset(){
    revision=0;reviewed.clear();receipt("",[])
    result.textContent=""
  }
  return {session,sync,blocked,reset,invalidate,receipt,
    quotaResult(data){
      if(data.scope!==scope.value||!Number.isSafeInteger(data.remaining)||!Array.isArray(data.candidates)){
        result.textContent=data.message||"Prices unknown. No prompt sent."
        return
      }
      result.textContent=[
        "OpenRouter · "+new Date(data.checked).toLocaleString(),
        data.remaining+" free requests reported by provider. Rechecked before each send.",
        data.model+" — "+(data.blocked||"₹0 input, output and request"),
        data.candidates.length+" text models listed at zero price. No automatic switch.",
        ...data.candidates
      ].join("\n")
    }}
}
