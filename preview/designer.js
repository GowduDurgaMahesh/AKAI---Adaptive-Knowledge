// Model text is rendered with textContent. Navigation uses screen indices only.
function createDesigner(el, notify, dirty, save, busy, onApproval, reviewPending=()=>false) {
  const palettes={teal:"#00685e",blue:"#155398",indigo:"#5038ad",rust:"#933a20"}
  const layouts=["list","detail","form","success"]
  const fields={Brand:"brand",Direction:"direction",Accent:"accent",Title:"title",Layout:"layout",Description:"description",Action:"action",Items:"items",Next:"next",Note:"note"}
  const globalFields=["brand","direction","accent"]
  let design=null,index=0,revision=0,approved=false,trail=[],seen=new Set()
  const current=()=>design.screens[index]
  const node=(tag,text,cls="")=>{
    const item=document.createElement(tag)
    item.className=cls
    item.textContent=text
    return item
  }
  function validate(d){
    const valid=(s,n)=>typeof s==="string"&&s.trim()&&s.length<=n&&!/[<>\x00-\x1f]/.test(s)
    if(!d||!valid(d.brand,40)||!valid(d.direction,400)||typeof d.accent!=="string"||!Object.hasOwn(palettes,d.accent))
      return "Enter an app name, direction and accent. Use plain text."
    if(!Array.isArray(d.screens)||d.screens.length<2||d.screens.length>8)return "Use two to eight screens."
    const names=new Set()
    for(const [i,s] of d.screens.entries()){
      if(!s||!valid(s.title,56)||!valid(s.action,42)||!valid(s.description,220)||!layouts.includes(s.layout)||
        !Number.isInteger(s.next)||s.next<0||s.next>=d.screens.length||s.next===i||
        !Array.isArray(s.items)||s.items.length<2||s.items.length>(i===0?cartLimit:4)||s.items.some(x=>!valid(x,80))||
        (s.note!==undefined&&(typeof s.note!=="string"||s.note.length>400)))return "Check screen "+(i+1)+". Fill all fields, add 2–4 items (up to 24 for a cart catalogue) and choose another destination."
      if(names.has(s.title.trim().toLowerCase()))return "Use different screen titles."
      names.add(s.title.trim().toLowerCase())
    }
    if(!/^Local workflow\./i.test(d.direction)&&d.screens.some(s=>s.layout==="form"&&/\sif\s.*=/i.test(s.title)))
      return "Keep “Local workflow.” at the start of Direction to use conditional steps."
    if(/^Local workflow\./i.test(d.direction)){
      const plan=behaviorPlan(d)
      if(plan.reason)return plan.reason
    }
    if(d.screens[0].items.length>4){
      const plan=behaviorPlan(d)
      if(plan.kind!=="cart")return plan.reason||"Only shopping cart catalogues can have more than four items."
    }
    return ""
  }
  function routeError(){
    let i=0
    const reachable=new Set()
    while(!reachable.has(i)){reachable.add(i);i=design.screens[i].next}
    return reachable.size===design.screens.length?"":"Some screens are unreachable from the first screen. Adjust button destinations."
  }
  function buttons(){
    el("confirmDesign").hidden=true
    const error=validate(design)
    const issue=error||routeError()
    el("revision").textContent=(approved?"Approved":"Draft")+" · v"+revision
    el("reviewState").textContent=issue||(reviewPending()?"Review the six current documents before approval.":"")||(approved?"Approved for code preparation. Editing resets approval.":
      seen.size+" of "+design.screens.length+" screens reviewed. Visit each screen in Normal state before approving.")
    el("approveDesign").disabled=busy()||reviewPending()||approved||Boolean(issue)||seen.size!==design.screens.length
    el("saveDesign").disabled=busy()||Boolean(error)
    el("specPanel").hidden=!approved
    el("spec").value=approved?JSON.stringify({
      version:1,revision,brand:design.brand,direction:design.direction,
      tokens:{primary:palettes[design.accent],surface:"#ffffff",text:"#14293b",radius:12,font:"system-ui",minTarget:44},
      states:["normal","empty","loading","error"],
      screens:design.screens.map((s,i)=>({...s,id:"screen-"+(i+1),next:"screen-"+(s.next+1)}))
    },null,2):""
    el("addScreen").disabled=design.screens.length>=8
    el("removeScreen").disabled=design.screens.length<=2
  }
  function goto(i,remember=true){
    if(!design||busy()||!design.screens[i])return
    if(remember&&i!==index)trail=[...trail.slice(-30),index]
    index=i
    el("variant").value="normal"
    loadFields()
    render()
  }
  function loadFields(){
    const next=el("dNext")
    next.replaceChildren()
    design.screens.forEach((s,i)=>{if(i!==index)next.add(new Option((i+1)+" · "+s.title,String(i)))})
    for(const [id,key] of Object.entries(fields)){
      const value=(globalFields.includes(key)?design:current())[key]
      el("d"+id).value=key==="items"?value.join("\n"):String(value??"")
    }
  }
  function render(){
    if(!design)return
    const s=current(),state=el("variant").value||"normal",body=el("mockBody"),advance=el("advance")
    el("surface").className=el("device").value==="wide"?"wide":"phone"
    el("surface").setAttribute("data-accent",design.accent)
    el("mockBrand").textContent=design.brand
    el("counter").textContent=(index+1)+" / "+design.screens.length
    el("backScreen").disabled=!trail.length
    body.replaceChildren()
    if(s.layout==="success"&&state==="normal")body.append(node("div","✓","badge tick"))
    body.append(node("h3",s.title))
    advance.disabled=state==="loading"||s.next===index
    advance.textContent=state==="normal"?s.action:state==="loading"?"Loading…":"Return to preview"
    const race=typeof behaviorPlan==="function"&&behaviorPlan(design).kind==="race"
    if(race&&index===1&&state==="normal")advance.textContent="Preview winner screen"
    const follow=()=>goto(s.next)
    advance.onclick=state==="normal"?follow:()=>goto(index,false)
    if(state!=="normal"){
      body.append(node("p",({loading:"Loading sample data…",error:"The request failed. Check your connection and try again.",empty:"Nothing to show yet."})[state]))
    }else{
      seen.add(index)
      body.append(node("p",s.description))
      const cells=node("div","","cells")
      for(const [n,text] of s.items.entries()){
        if(s.layout==="form"){
          const label=node("label",text),input=node("input","")
          input.placeholder="Sample only";input.autocomplete="off";input.maxLength=80
          label.append(input);cells.append(label)
        }else{
          const cell=node(s.layout==="list"?"button":"div","","cell")
          cell.append(node("span",s.layout==="success"?"✓":String(n+1).padStart(2,"0"),"badge"),node("span",text))
          if(s.layout==="list")cell.onclick=follow
          cells.append(cell)
        }
      }
      body.append(cells)
    }
    el("mockBody").setAttribute("aria-label","Preview of "+s.title)
    el("route").textContent=s.title+" → "+(design.screens[s.next]?.title||"Choose destination")
    if(race&&index===1)el("route").textContent="Screen preview only. The built game requires every piece home to win."
    el("direction").textContent=design.direction
    el("strip").replaceChildren()
    design.screens.forEach((page,i)=>{
      const b=node("button",(i+1)+" · "+page.title)
      b.setAttribute("aria-pressed",String(index===i))
      b.onclick=()=>goto(i)
      el("strip").append(b)
    })
    buttons()
  }
  function resetApproval(){
    if(!design)return
    approved=false;seen.clear();revision++;dirty();buttons()
  }
  function mount(d){
    if(validate(d))throw Error("Invalid design")
    const {brand,accent,direction,screens}=d
    design={brand,accent,direction,screens:screens.map(({title,layout,description,items,action,next,note=""})=>({title,layout,description,items:[...items],action,next,note}))}
    approved=false;revision++;trail=[];seen.clear()
    el("canvas").hidden=false;el("sample").hidden=true
    el("variant").value="normal";index=0;loadFields();render()
  }
  for(const [id,key] of Object.entries(fields)){
    const field=el("d"+id)
    field.oninput=()=>{
      if(!design||busy())return
      const value=field.value
      const obj=globalFields.includes(key)?design:current()
      obj[key]=key==="items"?value.split("\n"):key==="next"?Number(value):value
      resetApproval();render()
    }
  }
  el("variant").onchange=render
  el("device").onchange=render
  el("backScreen").onclick=()=>{if(trail.length&&!busy())goto(trail.pop(),false)}
  el("addScreen").onclick=()=>{
    if(busy()||!design||design.screens.length>=8)return
    const next=current().next,n=design.screens.length
    current().next=n
    design.screens.push({title:"Screen "+(n+1),description:"Describe this step.",layout:"detail",items:["First item","Second item"],action:"Continue",next,note:""})
    resetApproval();goto(n)
  }
  el("removeScreen").onclick=()=>{
    if(busy()||!design||design.screens.length<=2||!confirm("Remove this screen and reconnect its incoming links?"))return
    const target=current().next
    design.screens.splice(index,1)
    design.screens.forEach((s,i)=>{
      const to=s.next===index?target:s.next
      s.next=to>index?to-1:to
      if(s.next===i)s.next=(i+1)%design.screens.length
    })
    trail=[];resetApproval();goto(0,false)
  }
  el("approveDesign").onclick=()=>{
    if(!design||busy()||reviewPending()||validate(design)||routeError()||seen.size!==design.screens.length)return
    el("confirmDesign").hidden=false
  }
  el("confirmDesign").onclick=()=>{
    if(el("confirmDesign").hidden||busy()||el("approveDesign").disabled)return
    approved=true;buttons();el("specPanel").open=true
    notify("Design approved locally. Review the implementation specification below.")
    onApproval?.()
  }
  el("sample").onclick=()=>{
    if(busy()||design)return
    mount({brand:"Field Notes",accent:"indigo",direction:"Simple, spacious reading layout. Use clear labels, visible keyboard focus and generous tap targets.",screens:[
      {title:"Notebook",description:"Pick a note to review.",layout:"list",items:["Weekly ideas","Reading list","Project sketch"],action:"Open a note",next:1},
      {title:"Note details",description:"Review the sample before editing.",layout:"detail",items:["Category · Ideas","Status · Draft"],action:"Edit note",next:2},
      {title:"Edit note",description:"Try the fields. Sample changes are not saved.",layout:"form",items:["Title","Description"],action:"Preview confirmation",next:3},
      {title:"Confirmation",description:"This is a sample completion screen.",layout:"success",items:["Title checked","Description checked"],action:"Back to notebook",next:0}
    ]})
    dirty();notify("Local example ready. Open the editor to customize the screens.")
  }
  el("saveDesign").onclick=save
  return {
    mount,validate,resetApproval,
    get approved(){return approved},get revision(){return revision},
    get value(){return design},
    lock(){el("editFields").disabled=busy();el("sample").disabled=busy();if(design)buttons()},
    clear(){
      design=null;approved=false;revision=0;index=0;seen.clear();trail=[]
      for(const id of Object.keys(fields))el("d"+id).value=""
      for(const id of ["strip","mockBody","dNext"])el(id).replaceChildren()
      for(const id of ["direction","mockBrand","route","advance","counter","reviewState","guide"])el(id).textContent=""
      el("advance").onclick=null;el("spec").value="";el("canvas").hidden=true;el("sample").hidden=false
      el("revision").textContent="No design";el("specPanel").hidden=true;el("guidance").hidden=true
    }
  }
}
