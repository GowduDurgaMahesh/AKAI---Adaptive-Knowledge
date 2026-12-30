// Per-tab review state only. Never add drafts, source text or routing data to prompts.
function createCoordination(el,{docs,busy,refresh,open,quota,onReviewed}){
  const routes=el("routeSummary"),scope=el("quotaScope"),result=el("quotaResult")
  const names=["Planning","Design","Coding"]
  const ids=["planning","design","coding"]
  const preferred="nvidia/nemotron-3.5-lightning:free"
  const selected=new Map(),choice=el("modelChoice")
  const current=id=>selected.get(id)?.label||preferred
  const selection=action=>selected.get(action==="design"?"design":action==="code"?"coding":"planning")
  const route=action=>current(action==="design"?"design":action==="code"?"coding":"planning")
  let available=[]
  function hideChoices(){
    available=[];choice.replaceChildren();el("modelChoices").hidden=true
    el("modelRanking").textContent=""
  }
  choice.onchange=()=>{
    const target=available.find(r=>r.label===choice.value)
    if(busy()||!target)return
    selected.set(scope.value,target)
    for(const id of ["flowConsent","codeConsent","consent"])el(id).checked=false
    refresh()
    el("message").textContent="Model changed. Review the recipient and consent again."
  }
  let revision=0,reviewed=new Set(),routing=[]
  const blocked=()=>{
    const drafts=docs()
    return akaiCore.reviewBlocked(drafts.length,reviewed.size,drafts.some(d=>!d.trim()))
  }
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
    el("browseRoutes").disabled=busy()
    scope.disabled=busy()
    choice.disabled=busy()
    el("selectionStatus").textContent="Selected for this workspace · "+current(scope.value)
    el("codeRoute").textContent=current("coding")
    el("flowRoute").textContent="Planning and documents · "+current("planning")+" / Design · "+current("design")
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
    else if(!onReviewed?.()){el("message").textContent="Six drafts reviewed. Continue to Design or resume the workflow.";el("flowTitle").scrollIntoView?.({block:"center"})}
  }
  el("reviewNeeded").onclick=()=>{if(!busy()){open("documents");goNext()}}
  scope.onchange=()=>{hideChoices();result.textContent="";sync()}
  el("browseRoutes").onclick=()=>{
    if(busy())return
    hideChoices();result.textContent="Reading public endpoint prices…"
    return quota(scope.value,true)
  }
  el("checkQuota").onclick=()=>{if(!busy()&&!el("checkQuota").disabled){
    hideChoices();result.textContent="Checking free access…"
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
    selected.clear();hideChoices();revision=0;reviewed.clear();receipt("",[])
    result.textContent=""
  }
  return {session,sync,route,selection,blocked,reset,invalidate,receipt,
    catalogResult(data){
      hideChoices()
      if(data.scope!==scope.value||!Array.isArray(data.ranked)){
        result.textContent=data.message||"Public catalog unavailable."
        return
      }
      const lines=data.ranked.map(r=>r.id+" · "+(r.providers?.join(", ")||"provider unspecified")+" · "+r.why)
      result.textContent=["OpenRouter · public prices only · "+new Date(data.checked).toLocaleString(),
        lines.length+" of "+data.checkedCount+" checked models have verified zero prices for this workspace.",
        "Account access and quota unchecked. Check free quota before selecting a route.",...lines].join("\n")
    },
    quotaResult(data){
      if(data.scope!==scope.value||!Number.isSafeInteger(data.remaining)||!Array.isArray(data.candidates)){
        result.textContent=data.message||"Prices unknown. No prompt sent."
        return
      }
      hideChoices()
      const ranked=data.ranked||[]
      if(ranked.length){
        available=ranked.flatMap(r=>r.providers?.length?
          r.providers.map(provider=>({id:r.id,provider,label:r.id+" via "+provider})):
          [{id:r.id,label:r.id}])
        choice.add(new Option("Choose a verified model…",""))
        for(const r of available)choice.add(new Option(r.label,r.label))
        choice.value=available.some(r=>r.label===current(scope.value))?current(scope.value):""
        el("modelRanking").textContent="Checked "+data.checkedCount+" candidates for "+scope.value+". Ranked by fit, uptime and output limits.\n"+
          ranked.map((r,i)=>(i+1)+". "+r.id+" · "+r.why).join("\n")
        el("modelChoices").hidden=false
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
