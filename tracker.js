// Delegate to cover dynamically created controls and retain native keyboard activation.
function buttonFeedback(){
  if(!document.body)return
  function wave(event){
    const button=event.target.closest('button:enabled:not(#send)')
    if(!button||button.closest('#surface')||button.hasAttribute('data-save-state')||
       matchMedia('(prefers-reduced-motion: reduce)').matches)return
    const box=button.getBoundingClientRect()
    const pointer=event.type==='pointerdown'
    button.style.setProperty('--wave-x',(pointer?event.clientX-box.left:box.width/2)+'px')
    button.style.setProperty('--wave-y',(pointer?event.clientY-box.top:box.height/2)+'px')
    button.style.setProperty('--diameter',2*Math.hypot(box.width,box.height)+'px')
    button.removeAttribute('data-wave')
    void button.offsetWidth
    button.setAttribute('data-wave','')
  }
  document.addEventListener('pointerdown',e=>{if(e.button===0&&e.isPrimary)wave(e)})
  document.addEventListener('click',e=>{if(e.detail===0)wave(e)})
  document.addEventListener('animationend',e=>{
    if(e.animationName==='akai-wave')e.target.removeAttribute('data-wave')
  })
}
if(typeof window!=="undefined")buttonFeedback()
// The brief selects defaults. Only reviewed field definitions enter the output.
function trackerDraft(text){
  const patterns=[
    [/\b(tasks?|to[- ]?dos?|checklists?)\b/i,"Task list","Task:text, Due:date, Done:check"],
    [/\b(expenses?|spending|budget)\b/i,"Expenses","Expense:text, Amount:money, Category:text"],
    [/\b(inventory|stock|supplies)\b/i,"Inventory","Item:text, Quantity:count"]
  ]
  const matches=patterns.filter(([pattern])=>pattern.test(text))
  const custom=text.match(/\bfields\s*:\s*([^\n]+)/i)?.[1]
  if(!custom&&matches.length!==1)throw Error("Choose one tracker type or specify fields, for example fields: Book:text, Read:check")
  const name=text.match(/\b(?:called|named)\s+["“]?([\p{L}\p{N} _-]{1,40}?)(?=["”.,\n]|\s+(?:with|fields|for)\b|$)/iu)?.[1]?.trim()
  return {name:name||(matches.length===1?matches[0][1]:"My tracker"),fields:custom?.replace(/\.$/,"")||matches[0][2]}
}
function trackerSpec(name,raw){
  const valid=s=>s.length<=40&&/^[\p{L}\p{N}][\p{L}\p{N}\p{M} _()-]*$/u.test(s)
  name=name.trim()
  if(!valid(name))throw Error("Use a name of up to 40 letters, digits, spaces, hyphens or underscores.")
  const fields=raw.split(/[,\n]/).map(entry=>{
    const [label,type,...extra]=entry.split(":").map(s=>s.trim())
    if(extra.length||!valid(label)||!["text","date","count","money","check"].includes(type))throw Error("Use Label:type for every field. Supported types are text, date, count, money and check.")
    return {label,type}
  })
  if(fields.length>6||fields[0].type!=="text")throw Error("Start with a text field and use up to six fields.")
  if(new Set(fields.map(f=>f.label.toLowerCase())).size!==fields.length)throw Error("Give each field a different name.")
  return {name,fields}
}

function trackerValidate(fields,rows){
  const valid=(v,i)=>{
    switch(fields[i].type){
      case "text":return typeof v==="string"&&v.length<=120&&!!v.trim()
      case "date":return v===""||typeof v==="string"&&/^\d{4}-\d\d-\d\d$/.test(v)&&v>="0001-01-01"&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v
      case "check":return typeof v==="boolean"
      case "money":return Number.isSafeInteger(v)&&v>=0&&v<=99999999900
      case "count":return Number.isSafeInteger(v)&&v>=0&&v<=999999999
    }
  }
  if(!Array.isArray(rows)||rows.length>500||!rows.every(row=>Array.isArray(row)&&row.length===fields.length&&row.every(valid)))throw Error("Invalid record values, dates or field count.")
}

function trackerTransfer(spec){
  const {fields}=spec
  const risky=/^[\s\uFEFF]*[=+@\-＝＋＠－']|^[\t\r\n]/
  const quote=v=>'"'+String(v).replaceAll('"','""')+'"'
  function encode(rows,type){
    if(type==="json")return JSON.stringify({version:1,spec,rows})
    const lines=[fields.map(f=>quote(f.label)).join(",")]
    for(const row of rows)lines.push(row.map((v,i)=>{
      if(fields[i].type==="money")return (v/100).toFixed(2)
      if(fields[i].type==="text")return quote(risky.test(v)?"'"+v:v)
      return String(v)
    }).join(","))
    return lines.join("\r\n")
  }
  function csv(text){
    const table=[]
    let row=[],cell="",quoted=false,closed=false
    function end(){
      if(row.length>=fields.length||cell.length>121)throw Error("Extra column or field too long.")
      row.push(cell);cell="";closed=false
    }
    for(let i=0;i<text.length;i++){
      const c=text[i]
      if(quoted){
        if(c!=='"')cell+=c
        else if(text[i+1]==='"'){cell+='"';i++}
        else{quoted=false;closed=true}
      }else if(c===",")end()
      else if(c==="\n"||c==="\r"){
        if(c==="\r"&&text[i+1]==="\n")i++
        end();table.push(row);row=[]
        if(table.length>501)throw Error("Maximum 500 records.")
      }else if(closed)throw Error("Unexpected text after a closing quote.")
      else if(c==='"'){
        if(cell)throw Error("Invalid CSV quote.")
        quoted=true
      }else cell+=c
      if(cell.length>121)throw Error("Field too long.")
    }
    if(quoted)throw Error("Unclosed CSV quote.")
    if(row.length||cell||closed){end();table.push(row)}
    if(JSON.stringify(table.shift())!==JSON.stringify(fields.map(f=>f.label)))throw Error("CSV headers must match the current fields in order.")
    return table.map((r,n)=>r.map((v,i)=>{
      switch(fields[i].type){
        case "text":return v.startsWith("'")&&risky.test(v.slice(1))?v.slice(1):v
        case "date":return v
        case "check":if(/^(true|false)$/i.test(v))return v.toLowerCase()==="true";break
        case "money":if(/^\d{1,9}(?:\.\d{1,2})?$/.test(v))return Math.round(Number(v)*100);break
        case "count":if(/^\d{1,9}$/.test(v))return Number(v)
      }
      throw Error("Invalid "+fields[i].label+" in record "+(n+1)+".")
    }))
  }
  function decode(raw){
    if(raw.length>2500000||new TextEncoder().encode(raw).length>2500000)throw Error("File too large.")
    if(raw.includes("\0"))throw Error("Binary data cannot be imported.")
    const text=raw.replace(/^\uFEFF/,"")
    const json=text.trimStart().startsWith("{")
    let rows
    if(json){
      let obj
      try{obj=JSON.parse(text)}catch{throw Error("Invalid JSON backup.")}
      if(obj.version!==1||JSON.stringify(obj.spec?.fields)!==JSON.stringify(fields))throw Error("The backup fields or version do not match.")
      rows=obj.rows
    }else rows=csv(text)
    if(!Array.isArray(rows)||!rows.length||rows.length>500)throw Error("Import between 1 and 500 records.")
    trackerValidate(fields,rows)
    return rows
  }
  return {encode,decode}
}

// One named snapshot per browser origin and app context. Never enumerate other keys.
function trackerDevice(name,context){
  const key="akai.tracker.v1."+context+"."+name
  let prior=null
  function read(){
    try{return localStorage.getItem(key)}
    catch{throw Error("Browser storage unavailable. No changes saved.")}
  }
  function load(expected){
    const raw=read()
    if(raw===null)throw Error("No saved tracker with this name in this browser.")
    try{
      if(raw.length>2500000)throw Error()
      const data=JSON.parse(raw)
      const fields=data.spec.fields
      if(!Array.isArray(fields)||fields.length>6)throw Error()
      const spec=trackerSpec(name,fields.map(f=>f.label+":"+f.type).join(","))
      if(data.version!==1||JSON.stringify(spec)!==JSON.stringify(data.spec)||
        (expected&&JSON.stringify(spec)!==JSON.stringify(expected)))throw Error()
      trackerValidate(fields,data.rows)
      prior=raw
      return {spec,rows:data.rows}
    }catch{throw Error("Saved data is damaged or has different fields. The device copy was left unchanged.")}
  }
  function check(){
    if(read()!==prior)throw Error("Device copy differs. Open the saved tracker or use another name. Nothing was overwritten.")
  }
  function save(spec,rows){
    check()
    const raw=JSON.stringify({version:1,spec,rows})
    if(raw.length>2500000)throw Error("Tracker exceeds the local size limit.")
    try{localStorage.setItem(key,raw)}
    catch{throw Error("Storage full or unavailable. Changes are temporary.")}
    prior=raw
  }
  function remove(){
    check()
    if(prior===null)return
    try{localStorage.removeItem(key)}
    catch{throw Error("The browser could not delete the device copy.")}
    prior=null
  }
  return {load,save,remove,get known(){return prior!==null}}
}

// Shared by the preview and the standalone file. No user-supplied script runs.
function mountTracker(root,spec,store,initial=[],cloud=false,api=null,sessionSignal=null,changed=()=>{}){
  const rows=initial,inputs=[]
  const make=(tag,text="")=>{const n=document.createElement(tag);n.textContent=text;return n}
  const button=(label,fn)=>{const b=make("button",label);b.type="button";b.onclick=fn;return b}
  const device=store||trackerDevice(spec.name,"standalone")
  const storage=make("section"),state=make("p"),actions=make("div")
  state.setAttribute("role","status");actions.className="recordActions"
  let saving=false
  function status(message){
    state.textContent=message
    enable.hidden=saving;pause.hidden=!saving;forget.hidden=!device.known
    enable.textContent=device.known?"Resume device saving":"Enable device saving"
  }
  function persist(){
    if(cloud)changed()
    if(exportType)clearTransfer()
    if(pending){invalidate();info.textContent="Records changed. Preview the import again."}
    if(!saving)return
    try{
      device.save(spec,rows)
      status("Saved on this device · "+rows.length+(rows.length===1?" record. ":" records. ")+"Unfinished forms stay temporary.")
    }catch(e){saving=false;status("Saving paused. "+e.message)}
  }
  const enable=button("Enable device saving",()=>{
    if(!confirm("Save the app name, fields and current records in this browser and automatically save future record changes? Anyone with access to this browser profile or site storage may read them."))return
    saving=true;persist()
  })
  const pause=button("Pause saving",()=>{
    saving=false;status("Saving paused. New changes are temporary. The device copy remains.")
  })
  const restore=button("Open device copy",()=>{
    if((draft()||rows.length||data.value)&&!confirm("Replace this view with the saved records? Unsaved changes will be lost."))return
    try{
      const saved=device.load(spec)
      clearTransfer()
      rows.splice(0,rows.length,...saved.rows)
      reset();selected=null;search.value="";saving=false;show(overview)
      status("Device copy opened. Resume device saving to keep new changes.")
    }catch(e){saving=false;status(e.message)}
  })
  const forget=button("Delete device copy",()=>{
    if(!device.known||!confirm("Delete only the saved copy of "+spec.name+" from this browser? The records on screen will stay temporary."))return
    saving=false
    try{device.remove();status("Device copy deleted. Records in this tab are temporary.")}
    catch(e){status("Saving paused. "+e.message)}
  })
  actions.append(enable,pause,restore,forget)
  storage.className="deviceStore"
  storage.append(state,make("small","Local to this browser and site, unencrypted and separate from cloud memory. Avoid sensitive data. Clearing site data removes saved copies."),actions)
  status(device.known?"Device copy opened. Resume device saving to keep new changes.":"Temporary · Reloading clears unsaved records.")
  const form=make("form"),search=make("input"),summary=make("p"),list=make("div"),error=make("p")
  const {fields}=spec
  let editing=null
  search.type="search";search.placeholder="Search records";search.setAttribute("aria-label","Search records")
  summary.setAttribute("role","status");error.setAttribute("role","alert")
  form.autocomplete="off";search.autocomplete="off"
  for(const {label,type} of fields){
    const input=make("input"),wrapper=make("label")
    input.type=({text:"text",date:"date",count:"number",money:"number",check:"checkbox"})[type]
    if(type==="text")input.maxLength=120
    if(type==="date"){input.min="0001-01-01";input.max="9999-12-31"}
    if(type==="count"||type==="money"){input.min="0";input.max="999999999";input.step=type==="count"?"1":"0.01"}
    input.required=type!=="check"&&type!=="date"
    wrapper.append(make("span",label),input);form.append(wrapper);inputs.push(input)
  }
  const save=make("button","Add record"),cancel=button("Cancel",()=>{
    if(draft()&&!confirm("Discard this unfinished form?"))return
    const row=editing
    reset()
    if(row)inspect(row,editOrigin)
    else show(records)
  })
  save.type="submit";save.className="primary"
  form.append(save,cancel)
  function reset(){
    editing=null;form.reset();save.textContent="Add record";cancel.textContent="Cancel";error.textContent=""
  }
  const format=(v,t)=>t==="money"?"₹"+(v/100).toFixed(2):String(v)
  const overview=make("section"),records=make("section"),detail=make("section"),editor=make("section")
  const nav=make("nav"),heading=make("h3"),metrics=make("div"),recent=make("div")
  const pages=[overview,records,detail,editor]
  let selected=null,origin=records,editOrigin=records
  const draft=()=>!!editing||inputs.some(i=>i.type==="checkbox"?i.checked:i.value||i.validity?.badInput)
  const home=button("Overview",()=>show(overview)),browse=button("Records",()=>show(records))
  const write=button("New record",()=>show(editor))
  nav.setAttribute("aria-label","Tracker screens")
  nav.append(home,browse,write)
  heading.tabIndex=-1
  metrics.className="metrics"
  overview.append(metrics,make("h4","Recently added"),recent)
  records.append(search,summary,list)
  editor.append(form,error)
  function show(page,focus=true){
    for(const panel of pages)panel.hidden=panel!==page
    for(const [b,active] of [[home,page===overview],[browse,page===records||page===detail],[write,page===editor]]){
      b.setAttribute("aria-pressed",String(active))
    }
    heading.textContent=page===overview?"Overview":page===records?"Records":page===detail?"Record details":editing?"Edit record":"New record"
    draw()
    if(focus)(page===editor?inputs[0]:heading).focus()
  }
  function inspect(row,from){
    selected=row;origin=from;show(detail)
  }
  function renderDetail(){
    detail.replaceChildren()
    if(!selected)return
    const row=selected
    detail.append(make("h4",row[0]))
    fields.forEach(({label,type},i)=>{
      const value=type==="check"?(row[i]?"Yes":"No"):format(row[i],type)||"—"
      const line=make("article")
      line.append(make("strong",label),make("span",value));detail.append(line)
    })
    const edit=button("Edit",()=>{
      if(editing===row)return show(editor)
      if(draft()&&!confirm("Discard the unfinished form and edit this record?"))return
      reset();editing=row;editOrigin=origin;save.textContent="Save changes";cancel.textContent="Cancel edit"
      inputs.forEach((input,i)=>{
        if(input.type==="checkbox")input.checked=row[i]
        else input.value=fields[i].type==="money"?(row[i]/100).toFixed(2):row[i]
      })
      show(editor)
    })
    edit.className="primary"
    const actions=make("div");actions.className="recordActions"
    actions.append(button(origin===overview?"Back to overview":"Back to records",()=>show(origin)),edit,button("Remove",()=>{
      if(!confirm("Remove this record?"))return
      if(editing===row)reset()
      rows.splice(rows.indexOf(row),1);persist();selected=null;show(origin)
    }))
    detail.append(actions)
  }
  function totalsFor(group){
    const totals=[]
    fields.forEach(({label,type},i)=>{
      if(["check","count","money"].includes(type)){
        const sum=group.reduce((n,row)=>n+Number(row[i]),0)
        totals.push([label,format(sum,type)+(type==="check"?" / "+group.length:"")])
      }
    })
    return totals
  }
  function draw(){
    write.textContent=editing?"Resume edit":draft()?"Resume draft":"New record"
    metrics.replaceChildren()
    for(const [label,value] of [["All records",String(rows.length)],...totalsFor(rows)]){
      const tile=make("div")
      tile.append(make("span",label),make("strong",value));metrics.append(tile)
    }
    recent.replaceChildren()
    if(!rows.length)recent.append(make("p","Choose New record to add your first entry."))
    for(const row of rows.slice(-3).reverse())recent.append(card(row,overview))
    renderDetail()
    filter()
  }
  function card(row,from){
    const item=make("article")
    item.append(make("strong",row[0]))
    fields.forEach(({label,type},i)=>{
      if(!i)return
      if(type==="check"){
        const box=make("input"),wrap=make("label",label)
        box.type="checkbox";box.checked=row[i];box.disabled=editing===row
        box.onchange=()=>{row[i]=box.checked;persist();draw()}
        wrap.append(box);item.append(wrap)
      }else item.append(make("span",label+" · "+(format(row[i],type)||"—")))
    })
    const view=button("Details",()=>inspect(row,from))
    view.setAttribute("aria-label","Details for "+row[0]);item.append(view)
    return item
  }
  function filter(){
    const query=search.value.trim().toLowerCase()
    const visible=rows.filter(row=>row.some((v,i)=>format(v,fields[i].type).toLowerCase().includes(query)))
    summary.textContent=[visible.length+" of "+rows.length+" records",...totalsFor(visible).map(pair=>pair.join(" · "))].join("   ·   ")
    list.replaceChildren()
    if(!visible.length)list.append(make("p",rows.length?"No matches.":"Choose New record to add your first entry."))
    for(const row of visible)list.append(card(row,records))
  }
  form.onsubmit=event=>{
    event.preventDefault()
    const values=inputs.map((input,i)=>{
      const type=fields[i].type,v=input.value.trim()
      if(type==="check")return input.checked
      if(type==="money"||type==="count"){
        if(!/^\d{1,9}(?:\.\d{1,2})?$/.test(v)||Number(v)>999999999||(type==="count"&&!Number.isInteger(Number(v))))return null
        return type==="money"?Math.round(Number(v)*100):Number(v)
      }
      return !v&&type==="text"?null:v
    })
    if(values.includes(null)){error.textContent="Check required text, whole quantities and amounts with up to two decimals.";return}
    if(editing)rows[rows.indexOf(editing)]=values
    else if(rows.length<500)rows.push(values)
    else{error.textContent="This session supports up to 500 records.";return}
    const from=editing?editOrigin:records
    if(!editing)search.value=""
    persist();reset();inspect(values,from)
  }
  const transfer=trackerTransfer(spec),panel=make("details"),tools=make("div"),buttons=make("div")
  const picker=make("input"),data=make("textarea"),info=make("p"),sample=make("pre")
  const apply=button("Replace records",()=>replace()),append=button("Append records",()=>replace(true))
  const download=button("Download file",()=>{
    if(!exportType)return
    const url=URL.createObjectURL(new Blob([data.value],{type:exportType==="csv"?"text/csv;charset=utf-8":"application/json"}))
    const a=make("a")
    a.href=url;a.download="tracker."+exportType;a.click()
    setTimeout(()=>URL.revokeObjectURL(url),10000)
  })
  let pending=null,exportType="",reading=0
  function invalidate(){
    reading++;pending=null;exportType=""
    sample.textContent=info.textContent=""
    apply.hidden=append.hidden=download.hidden=true
  }
  function clearTransfer(){invalidate();data.value=picker.value=""}
  function offer(type){
    if(data.value&&!exportType&&!confirm("Discard the current import text and prepare an export?"))return
    clearTransfer()
    if(!rows.length){info.textContent="Add a record before exporting.";return}
    data.value=transfer.encode(rows,type)
    exportType=type;download.hidden=false
    info.textContent=type.toUpperCase()+" ready · All "+rows.length+" records included, regardless of search. Keep this file private."
  }
  function preview(){
    invalidate()
    try{
      const incoming=transfer.decode(data.value)
      pending={incoming,original:JSON.stringify(rows),raw:data.value}
      const combined=rows.length+incoming.length
      info.textContent="Incoming "+incoming.length+" · Current "+rows.length+" · "+(combined>500?"Append exceeds 500.":"After append "+combined+". Duplicates are kept.")+" Review up to three rows below."
      sample.textContent=incoming.slice(0,3).map(r=>r.map((v,i)=>fields[i].label+" · "+format(v,fields[i].type)).join("  |  ")).join("\n")
      apply.hidden=false;append.hidden=combined>500
    }catch(e){info.textContent=e.message+" Records unchanged."}
  }
  function replace(add=false){
    if(!pending||pending.original!==JSON.stringify(rows)||pending.raw!==data.value){
      invalidate();info.textContent="Data changed. Preview the import again.";return
    }
    if(draft()){info.textContent="Save or cancel your unfinished form first.";return}
    const incoming=pending.incoming
    if(add&&incoming.length+rows.length>500)return
    if(!confirm((add?"Append "+incoming.length+" records?":"Replace "+rows.length+" records with "+incoming.length+" imported records?")+(cloud?" Your cloud copy stays unchanged until you save.":" Device saving will pause. The saved copy stays unchanged.")))return
    saving=false
    rows.splice(add?rows.length:0,add?0:rows.length,...incoming)
    clearTransfer();selected=null;search.value="";reset();show(overview)
    if(cloud){changed();info.textContent="Imported locally. Save to your account to keep these changes."}
    else status("Import complete · "+rows.length+" total. Changes are temporary until you enable device saving.")
  }
  data.rows=5;data.autocomplete="off";data.spellcheck=false
  data.setAttribute("aria-label","CSV or JSON data");data.placeholder="Paste CSV or JSON here, or choose a local file"
  data.oninput=()=>{invalidate();picker.value=""}
  picker.type="file";picker.accept=".csv,.json";picker.setAttribute("aria-label","Local CSV or JSON file")
  picker.onchange=async()=>{
    const file=picker.files?.[0]
    invalidate();data.value=""
    const token=reading
    if(!file)return
    if(!/\.(csv|json)$/i.test(file.name)){info.textContent="Choose a .csv or .json file.";return}
    if(file.size>2500000){info.textContent="File exceeds 2.5 MB.";return}
    try{
      const raw=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer())
      if(reading!==token)return
      if(raw.includes("\0")||/\.json$/i.test(file.name)!==raw.trimStart().startsWith("{")){
        info.textContent="File contents do not match the selected format.";return
      }
      data.value=raw;preview()
    }catch{if(reading===token)info.textContent="Cannot read this file. Choose UTF-8 CSV or JSON."}
  }
  info.setAttribute("role","status")
  tools.className=buttons.className="recordActions"
  tools.append(button("Export CSV",()=>offer("csv")),button("Export JSON",()=>offer("json")),download)
  buttons.append(button("Preview import",preview),append,apply,button("Clear transfer",clearTransfer))
  panel.className="transfer"
  panel.append(make("summary","Import and export"),make("small",(api?"Local files and public JSON":"Local files only")+" · 500 records · 2.5 MB. JSON keeps exact values. CSV uses rupees, YYYY-MM-DD and true/false. Formula-like text is prefixed with an apostrophe."),make("p","CSV columns · "+fields.map(f=>f.label).join(", ")),tools,picker,data,info,sample,buttons)
  if(api){
    const load=button("Fetch and preview",async()=>{
      if(load.disabled||data.value&&!exportType&&!confirm("Discard the current import text and fetch fresh records?"))return
      clearTransfer()
      const ticket=reading
      const controller=new AbortController()
      const timer=setTimeout(()=>controller.abort(),15000)
      load.disabled=true;info.textContent="Loading public JSON…"
      try{
        const signal=sessionSignal?AbortSignal.any([controller.signal,sessionSignal]):controller.signal
        const incoming=await trackerReadAPI(api,fields,signal)
        if(ticket!==reading||sessionSignal?.aborted)return
        const encoded=transfer.encode(incoming,"json")
        if(new TextEncoder().encode(encoded).length>2500000)throw Error("Mapped records exceed 2.5 MB.")
        data.value=encoded;preview()
      }catch(e){
        if(ticket!==reading||sessionSignal?.aborted)return
        const reason=controller.signal.aborted?"Request timed out.":e instanceof TypeError?"Check connectivity, browser access (CORS) and UTF-8 encoding.":e.message
        info.textContent=reason+" Records unchanged."
      }finally{clearTimeout(timer);load.disabled=false}
    })
    panel.append(make("strong","Public JSON import"),make("small","Fetch once from "+api.url+" · Only use a trusted free endpoint. The provider sees your network address. Review before importing."),load)
  }
  clearTransfer()
  search.oninput=filter
  root.replaceChildren(make("h2",spec.name),nav,heading,...pages,panel,...(cloud?[]:[storage]));show(overview,false)
  return ()=>(!cloud&&rows.length>0)||draft()||!!data.value
}
// Self-contained downloads have no connection to the studio or its session.
function trackerClock(){
  if(!document.body)return
  let wake
  function update(){
    clearTimeout(wake)
    const now=new Date(),hour=now.getHours()
    document.body.classList.toggle("dark",hour<6||hour>=18)
    wake=setTimeout(update,60010-now.getSeconds()*1000-now.getMilliseconds())
  }
  document.addEventListener("visibilitychange",update)
  window.addEventListener("pageshow",update)
  update()
}
// Exported only on request. Never send tracker rows, credentials or the current URL.
function trackerEndpoint(raw,collection,keys){
  const value=raw.trim()
  if(value.length>512||!/^https:\/\/[a-z0-9.-]+(?:\/[a-z0-9_./~-]*)?$/i.test(value))
    throw Error("Use an HTTPS URL without parameters, credentials, ports or fragments.")
  const url=new URL(value)
  const host=url.hostname
  if(!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)||
     /\.(?:localhost|internal|local|lan|home|arpa)$/.test(host)||url.href!==value&&url.href!==value+"/")
    throw Error("Use the canonical URL of a public API on a named domain.")
  collection=collection.trim()
  const valid=k=>/^[A-Za-z_][A-Za-z0-9_-]{0,63}$/.test(k)&&!["constructor","prototype","__proto__"].includes(k)
  if(collection&&!valid(collection)||!keys.every(valid)||new Set(keys).size!==keys.length)
    throw Error("Use distinct JSON property names. Start with a letter or underscore and use letters, digits, underscores or hyphens.")
  return {url:url.href,collection,keys}
}
async function trackerReadAPI(config,fields,signal,headers={}){
  const response=await fetch(config.url,{method:"GET",headers,mode:"cors",credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",cache:"no-store",signal})
  if(!response.ok)throw Error("HTTP "+response.status)
  if(!/^application\/(?:[\w.+-]+\+)?json(?:\s*;|$)/i.test(response.headers.get("content-type")||"")||!response.body)
    throw Error("Expected a JSON response.")
  const reader=response.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true})
  let bytes=0,text=""
  try{
    while(true){
      const {value,done}=await reader.read()
      if(done)break
      bytes+=value.byteLength
      if(bytes>2500000)throw Error("Response exceeds 2.5 MB.")
      text+=decoder.decode(value,{stream:true})
    }
    text+=decoder.decode()
  }finally{await reader.cancel().catch(()=>{})}
  let payload
  try{payload=JSON.parse(text)}catch{throw Error("Invalid JSON.")}
  const list=config.collection?(payload&&Object.hasOwn(payload,config.collection)?payload[config.collection]:null):payload
  if(!Array.isArray(list)||!list.length||list.length>500)throw Error("Expected an array of 1–500 records.")
  return list.map((obj,n)=>{
    const row=fields.map(({type,label},i)=>{
      const k=config.keys[i]
      const v=obj&&typeof obj==="object"&&!Array.isArray(obj)&&Object.hasOwn(obj,k)?obj[k]:undefined
      if(type==="money"){
        if(typeof v!=="number"||!/^\d{1,9}(?:\.\d{1,2})?$/.test(String(v)))throw Error("Invalid rupee amount at row "+(n+1)+".")
        return Math.round(v*100)
      }
      if(v===undefined||typeof v==="string"&&(v.includes("\0")||!v.isWellFormed()))throw Error("Check "+label+" at row "+(n+1)+".")
      return v
    })
    try{trackerValidate(fields,[row])}catch{throw Error("Invalid field type or value at row "+(n+1)+".")}
    return row
  })
}

// The generated Node tool is separate from browser exports. Credentials are
// read at runtime only, after the caller confirms the exact HTTPS host.
function trackerImportSource(spec,config,mode){
  if(!["bearer","api-key"].includes(mode))throw Error("Select an authentication method.")
  return [
    'import {writeFileSync,existsSync} from "node:fs"',
    trackerValidate.toString(),trackerReadAPI.toString(),trackerImport.toString(),
    'try { await trackerImport(...'+JSON.stringify([spec,config,mode])+') }',
    'catch(error){console.error(error.message);process.exitCode=1}'
  ].join("\n")
}
async function trackerImport(spec,config,mode){
  const [host,file,...extra]=process.argv.slice(2)
  const url=new URL(config.url)
  if(host!==url.hostname||extra.length||!file||!/^[-a-zA-Z0-9_]{1,80}\.json$/.test(file))
    throw Error("Check the endpoint "+url.href+" before running node tracker-import.mjs "+url.hostname+" new-file.json")
  if(existsSync(file))throw Error("Choose a new filename. No request sent.")
  const token=process.env.AKAI_IMPORT_TOKEN
  delete process.env.AKAI_IMPORT_TOKEN
  if(!token||!/^[!-~]{1,4096}$/.test(token))throw Error("Set AKAI_IMPORT_TOKEN to a read-only credential in this process environment.")
  const auth=mode==="bearer"?{Authorization:"Bearer "+token}:{"X-API-Key":token}
  let rows
  try{
    rows=await trackerReadAPI(config,spec.fields,AbortSignal.timeout(15000),auth)
  }catch(error){
    const status=/^HTTP [1-5][0-9]{2}$/.test(error.message)?error.message:"Request or field validation failed"
    throw Error(status+". No records saved. Check the endpoint, access and field mapping.")
  }
  const json=JSON.stringify({version:1,spec,rows})
  if(rows.some(row=>row.some(v=>String(v).includes(token)))||Buffer.byteLength(json)>2500000)
    throw Error("The response contains the credential or exceeds the import limit. No records saved.")
  try{writeFileSync(file,json,{flag:"wx",mode:0o600})}
  catch{throw Error("Cannot create the import file. Choose a new filename in a writable folder.")}
  console.log("Prepared "+rows.length+" records. Review the JSON in Import and export before applying.")
}

function trackerHTML(spec,api=null){
  const connect=api?"connect-src "+new URL(api.url).origin+"; ":""
  const helper=api?trackerReadAPI.toString():""
  const args=api?",undefined,[],false,"+JSON.stringify(api).replaceAll("<","\\u003c"):""

  const css=document.getElementById("trackerStyles").textContent
  return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; '+connect+'script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; form-action \'none\'; base-uri \'none\'"><title>'+spec.name+'</title><style>body{margin:0;--ink:#101411;--panel:white;--bg:#fcfcfb;--line:#d2d6cc;--edge:#c4c9be;--muted:#494f3e;--soft:#f1f3ef;--ring:#536905;--accent:#3d5204;--highlight:#cfed00;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui}body.dark{--ink:#f3f3f3;--bg:#131313;--panel:#1d1d1d;--line:#424242;--edge:#555;--muted:#c2c2c2;--soft:#222;--ring:#eee;--accent:#ddd;--highlight:#303030;color-scheme:dark}main{max-width:780px;margin:5vh auto}*{box-sizing:border-box}'+css+'</style><main class="tracker"></main><script>('+buttonFeedback.toString()+')();('+trackerClock.toString()+')();'+trackerSpec.toString()+'\n'+trackerValidate.toString()+'\n'+trackerTransfer.toString()+'\n'+trackerDevice.toString()+'\n'+helper+'\n;('+mountTracker.toString()+')(document.querySelector("main"),'+JSON.stringify(spec).replaceAll("<","\\u003c")+args+')</script></html>'
}
// Only the reviewed schema enters the download. No studio state or records.
function trackerDatabaseSource(spec){
  return [
    'import {DatabaseSync} from "node:sqlite"',
    'import {readFileSync,writeFileSync,lstatSync} from "node:fs"',
    'import {fileURLToPath} from "node:url"',
    trackerValidate.toString(),
    trackerDatabase.toString(),
    'try { trackerDatabase('+JSON.stringify(spec)+',import.meta.url) } catch(error){ console.error(error.message); process.exitCode=1 }'
  ].join("\n")
}
function trackerDatabase(spec,moduleURL){
  const [command,arg,out,...extra]=process.argv.slice(2)
  const file=fileURLToPath(new URL("./tracker.sqlite",moduleURL))
  const saving=command==="save",restoring=command==="restore"
  if(extra.length||!(saving&&arg&&!out||restoring&&/^[1-9]\d{0,8}$/.test(arg)&&/\.json$/i.test(out||"")||
    (command==="init"||command==="list")&&arg===undefined))
    throw Error("Use init, save tracker.json, list, or restore VERSION new-file.json")
  const schema=JSON.stringify(spec)
  const cols=spec.fields.map((field,i)=>"f"+(i+1))
  const defs=spec.fields.map(({type},i)=>cols[i]+(["text","date"].includes(type)?" TEXT":" INTEGER")+" NOT NULL")
  function validate(rows){
    trackerValidate(spec.fields,rows)
    if(!rows.length||rows.some(row=>row.some(v=>typeof v==="string"&&(!v.isWellFormed()||v.includes("\0")))))
      throw Error("Expected nonempty records with valid text.")
  }
  let rows
  if(saving){
    const info=lstatSync(arg)
    if(!info.isFile()||info.size>2500000||!/\.json$/i.test(arg))throw Error("Choose a regular tracker JSON file up to 2.5 MB.")
    let data
    try{data=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(readFileSync(arg)))}
    catch{throw Error("Expected a readable UTF-8 JSON export.")}
    if(data?.version!==1||JSON.stringify(data.spec)!==schema)throw Error("Tracker name, fields or version differ.")
    rows=data.rows
    if(Buffer.byteLength(JSON.stringify({version:1,spec,rows}))>2500000)throw Error("Version exceeds the tracker import limit.")
    validate(rows)
  }
  if(command==="init")writeFileSync(file,"",{flag:"wx",mode:0o600})
  if(!lstatSync(file).isFile())throw Error("Expected a regular local database.")
  const db=new DatabaseSync(file,{readOnly:!saving&&command!=="init"})
  try{
    db.exec("PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON")
    db.exec(saving||command==="init"?"BEGIN IMMEDIATE":"BEGIN")
    if(command==="init"){
      db.exec("CREATE TABLE definition(schema_json TEXT NOT NULL) STRICT;"+
        "CREATE TABLE versions(id INTEGER PRIMARY KEY, saved TEXT DEFAULT CURRENT_TIMESTAMP, total INTEGER NOT NULL CHECK(total BETWEEN 1 AND 500)) STRICT;"+
        "CREATE TABLE records(version INTEGER REFERENCES versions(id), position INTEGER,"+defs.join(",")+",PRIMARY KEY(version,position)) STRICT")
      db.prepare("INSERT INTO definition VALUES(?)").run(schema)
    }
    if(db.prepare("SELECT schema_json FROM definition").get()?.schema_json!==schema)throw Error("Wrong tracker database. Use a separate folder per tracker.")
    function read(id){
      const version=db.prepare("SELECT total FROM versions WHERE id=?").get(id)
      if(!version)throw Error("Version not found.")
      const records=db.prepare("SELECT * FROM records WHERE version=? ORDER BY position LIMIT 501").all(id)
      if(records.length!==version.total)throw Error("Incomplete version.")
      const values=records.map((record,i)=>{
        if(record.position!==i)throw Error("Invalid record order.")
        return cols.map((col,j)=>{
          const value=record[col]
          if(spec.fields[j].type!=="check")return value
          if(value!==0&&value!==1)throw Error("Invalid checkbox.")
          return value===1
        })
      })
      validate(values)
      return values
    }
    let message="Database ready."
    if(saving){
      const last=db.prepare("SELECT max(id) AS id FROM versions").get().id
      const same=last&&JSON.stringify(read(last))===JSON.stringify(rows)
      if(same)message="Unchanged. Latest version "+last
      else{
        const id=db.prepare("INSERT INTO versions(total) VALUES(?)").run(rows.length).lastInsertRowid
        const insert=db.prepare("INSERT INTO records VALUES(?,?,"+cols.map(()=>"?").join(",")+")")
        rows.forEach((row,i)=>insert.run(id,i,...row.map(v=>typeof v==="boolean"?Number(v):v)))
        if(JSON.stringify(read(id))!==JSON.stringify(rows))throw Error("Read-back mismatch.")
        message="Saved version "+id+" with "+rows.length+" records."
      }
    }else if(restoring){
      const json=JSON.stringify({version:1,spec,rows:read(Number(arg))})
      if(Buffer.byteLength(json)>2500000)throw Error("Version exceeds the tracker import limit.")
      writeFileSync(out,json,{flag:"wx",mode:0o600})
      message="Restored version "+arg+" to a new JSON file."
    }else if(command==="list")message=JSON.stringify(db.prepare("SELECT id,saved AS utc,total FROM versions ORDER BY id DESC").all())
    db.exec("COMMIT")
    console.log(message)
  }catch(error){
    if(db.isTransaction)db.exec("ROLLBACK")
    throw error
  }finally{db.close()}
}

// Generated app only. The studio never receives a user's sign-in credentials.
function trackerCloudSQL(slug){
  if(!/^[a-z][a-z0-9_]{1,31}$/.test(slug))throw Error("Use a lowercase identifier of 2–32 letters, digits or underscores.")
  const table="public.akai_"+slug
  return `-- Run once in a dedicated Supabase project after review. No users are added.
begin;
create table ${table} (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default true,
  version bigint not null default 0,
  records jsonb not null default '[]'::jsonb
    check (jsonb_typeof(records)='array' and jsonb_array_length(records)<=500 and octet_length(records::text)<=3000000)
);
alter table ${table} enable row level security;
revoke all on ${table} from public, anon, authenticated;
grant select on ${table} to authenticated;
grant update(records) on ${table} to authenticated;
create policy read_own on ${table} for select to authenticated
  using (enabled and owner_id=(select auth.uid()));
create policy write_own on ${table} for update to authenticated
  using (enabled and owner_id=(select auth.uid()))
  with check (enabled and owner_id=(select auth.uid()));
create function ${table}_bump() returns trigger language plpgsql set search_path='' as $$
begin new.version := old.version+1; return new; end;
$$;
revoke execute on function ${table}_bump() from public, anon, authenticated;
create trigger bump_version before update on ${table} for each row execute function ${table}_bump();
commit;
-- After creating an email/password user, replace USER_UUID with their Auth user ID.
-- Run the following separately for the owner and each invited user.
-- insert into ${table}(owner_id) values ('USER_UUID');
-- To suspend future reads and writes, run separately after replacing USER_UUID.
-- update ${table} set enabled=false where owner_id='USER_UUID';
`
}
function runCloudTracker(spec,base,key,table,api){
  let lifetime
  const el=id=>document.getElementById(id)
  const login=el("login"),password=el("password"),root=el("records"),notice=el("notice")
  const save=el("save"),exit=el("exit"),enter=el("enter")
  let token="",version=0,timeout,session=0,rows=[],original="",dirty=()=>false
  function lock(message){
    lifetime?.abort();lifetime=null
    const old=token
    session++;clearTimeout(timeout);token="";rows=[];original="";dirty=()=>false
    root.replaceChildren();root.hidden=save.hidden=exit.hidden=true
    login.reset();login.hidden=false;enter.disabled=false;notice.textContent=message
    if(old)void request("/auth/v1/logout?scope=local","POST",undefined,old).catch(()=>{})
  }
  async function request(path,method,body,access){
    const headers={apikey:key,"Content-Type":"application/json"}
    if(access)headers.Authorization="Bearer "+access
    if(method==="PATCH")headers.Prefer="return=representation"
    const r=await fetch(base+path,{method,headers,body:JSON.stringify(body),cache:"no-store",credentials:"omit",
      redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(15000)})
    if(!r.ok)throw Error()
    return r.status===204?null:r.json()
  }
  const route="/rest/v1/"+table
  login.onsubmit=async event=>{
    event.preventDefault()
    if(enter.disabled||token)return
    const id=++session,email=el("email").value.trim(),secret=password.value
    password.value="";enter.disabled=true;notice.textContent="Checking sign-in and access…"
    try{
      const auth=await request("/auth/v1/token?grant_type=password","POST",{email,password:secret})
      if(id!==session)return
      if(!auth?.access_token||!Number.isFinite(auth.expires_in)||auth.expires_in<30)throw Error()
      token=auth.access_token
      timeout=setTimeout(()=>lock("Session expired. Sign in again. Unsaved changes were cleared."),Math.min(auth.expires_in-10,3600)*1000)
      const data=await request(route+"?select=version,records","GET",undefined,token)
      if(id!==session)return
      if(!Array.isArray(data)||data.length!==1||!Number.isSafeInteger(data[0].version))throw Error()
      version=data[0].version;rows=data[0].records
      trackerValidate(spec.fields,rows)
      original=JSON.stringify(rows)
      lifetime=new AbortController()
      dirty=mountTracker(root,spec,{known:false},rows,true,api,lifetime.signal,()=>{
        if(id===session&&save.disabled===false)notice.textContent=original===JSON.stringify(rows)?
          "Records match the loaded copy.":"Changes are local. Choose Save to my account to keep them."
      })
      login.hidden=true;save.disabled=false;root.hidden=save.hidden=exit.hidden=false
      notice.textContent="Signed in as "+email+". Save completed records before signing out or leaving. Sessions expire within one hour."
    }catch{if(id===session)lock("Could not open this tracker. Check your credentials, invitation and connection.")}
  }
  save.onclick=async()=>{
    if(!token||save.disabled)return
    const snapshot=JSON.stringify(rows),id=session
    if(snapshot===original){notice.textContent="No record changes to save.";return}
    if(!confirm("Replace your cloud copy with "+rows.length+" completed records? Unfinished forms are excluded."))return
    save.disabled=true;notice.textContent="Saving…"
    try{
      const data=await request(route+"?version=eq."+version+"&select=version","PATCH",{records:rows},token)
      if(id!==session)return
      if(!Array.isArray(data)||data.length!==1||data[0].version!==version+1)throw Error()
      version++;original=snapshot
      notice.textContent=snapshot===JSON.stringify(rows)?"Saved to your account.":"Saved earlier changes. New edits still need saving."
    }catch{
      if(id===session)notice.textContent="Save unconfirmed. Another tab may have saved or access changed. Export your records before signing in again."
    }finally{if(id===session)save.disabled=false}
  }
  exit.onclick=()=>{
    if((original!==JSON.stringify(rows)||dirty())&&!confirm("Sign out and discard unsaved records or unfinished input?"))return
    lock("Signed out on this page.")
  }
  window.addEventListener("pagehide",()=>lock("Sign in again."))
}
function trackerCloudHTML(spec,slug,ref,key,api=null){
  trackerCloudSQL(slug)
  if(!/^[a-z0-9]{20}$/.test(ref)||!/^sb_publishable_[A-Za-z0-9_-]{15,150}$/.test(key))
    throw Error("Use a 20-character project reference and a Supabase publishable key only.")
  const base="https://"+ref+".supabase.co"
  const external=api?" "+new URL(api.url).origin:""
  const shell=trackerHTML(spec).split('<main class="tracker">')[0].replace("default-src 'none';","default-src 'none'; connect-src "+base+external+";")
  const args=JSON.stringify([spec,base,key,"akai_"+slug,api]).replaceAll("<","\\u003c")
  return shell+`<style>[hidden]{display:none!important}</style><main><section class="tracker"><h1>${spec.name}</h1>
<p>Invitation only · Sign in to ${ref}.supabase.co</p>
<form id="login"><label>Email<input type="email" autocomplete="username" id="email" required></label>
<label>Password<input type="password" autocomplete="current-password" id="password" required></label>
<button class="primary" id="enter">Sign in</button></form>
<p role="status" id="notice"></p><div class="recordActions"><button hidden id="save">Save to my account</button>
<button hidden id="exit">Sign out</button></div></section>
<div id="records" class="tracker" hidden></div></main>
<script>${[trackerValidate,trackerTransfer,mountTracker,trackerClock,buttonFeedback,...(api?[trackerReadAPI]:[]),runCloudTracker].join("\n")}
trackerClock();buttonFeedback();runCloudTracker(...${args})</script></html>`
}

function createTracker(el){
  const brief=el("trackerBrief"),name=el("trackerName"),fields=el("trackerFields"),msg=el("trackerMessage")
  const output=el("trackerOutput"),root=el("trackerRoot"),source=el("trackerSource")
  let hasRecords=()=>false
  function erase(){
    el("trackerAPI").open=false
    el("trackerEndpoint").value=el("trackerCollection").value=el("trackerAPIStatus").textContent=""
    el("trackerMappings").replaceChildren()
    el("trackerAPIExport").onclick=el("trackerPrivateExport").onclick=null
    el("trackerAuthMode").value="bearer"
    el("trackerCloud").open=false
    el("trackerCloudAPI").checked=false
    for(const id of ["trackerSlug","trackerRef","trackerKey"])el(id).value=""
    el("trackerSQL").onclick=el("trackerAuth").onclick=null
    el("trackerDatabase").onclick=null
    root.replaceChildren();source.value="";output.hidden=true;hasRecords=()=>false
    el("trackerView").open=false
  }
  function reset(){
    erase();el("trackerLookup").value="";brief.value=name.value=fields.value=msg.textContent="";el("trackerConfig").hidden=true
  }
  function display(spec,store,initial){
    const code=trackerHTML(spec)
    erase()
    hasRecords=mountTracker(root,spec,store,initial)
    source.value=code;output.hidden=false
    const mappings=el("trackerMappings")
    mappings.replaceChildren()
    const keys=spec.fields.map(({label,type})=>{
      const wrapper=document.createElement("label"),input=document.createElement("input")
      wrapper.textContent=label+" ("+type+")"
      input.value=label.toLowerCase().replaceAll(" ","_")
      input.maxLength=64;input.autocomplete="off"
      wrapper.append(input);mappings.append(wrapper)
      return input
    })
    el("trackerAPIExport").onclick=()=>downloadImport(false)
    el("trackerPrivateExport").onclick=()=>downloadImport(true)
    const mappedEndpoint=()=>trackerEndpoint(el("trackerEndpoint").value,el("trackerCollection").value,keys.map(i=>i.value.trim()))
    function downloadImport(authenticated){
      const result=el("trackerAPIStatus")
      try{
        const api=mappedEndpoint()
        const text=authenticated?trackerImportSource(spec,api,el("trackerAuthMode").value):trackerHTML(spec,api)
        const url=URL.createObjectURL(new Blob([text],{type:authenticated?"text/javascript":"text/html;charset=utf-8"}))
        const link=document.createElement("a")
        link.href=url;link.download=authenticated?"tracker-import.mjs":"tracker-api.html";link.click()
        setTimeout(()=>URL.revokeObjectURL(url),10000)
        result.textContent=authenticated?"Verify "+api.url+" before running this in a private folder with Node.js 24.\nnode tracker-import.mjs "+new URL(api.url).hostname+" new-file.json":"Download prepared. Open Import and export in the downloaded app to fetch records."
      }catch(e){result.textContent=e.message}
    }
    function cloudDownload(sql){
      try{
        const slug=el("trackerSlug").value.trim()
        const api=!sql&&el("trackerCloudAPI").checked?mappedEndpoint():null
        const text=sql?trackerCloudSQL(slug):trackerCloudHTML(spec,slug,el("trackerRef").value.trim(),el("trackerKey").value.trim(),api)
        const link=document.createElement("a")
        const url=URL.createObjectURL(new Blob([text],{type:"application/octet-stream"}))
        link.href=url;link.download=slug+(sql?".sql":".html");link.click()
        setTimeout(()=>URL.revokeObjectURL(url),10000)
        msg.textContent="Prepared "+link.download+". No records included or server changes made."
      }catch(e){msg.textContent=e.message}
    }
    el("trackerSQL").onclick=()=>cloudDownload(true)
    el("trackerAuth").onclick=()=>cloudDownload(false)
    el("trackerDatabase").onclick=()=>{
      const url=URL.createObjectURL(new Blob([trackerDatabaseSource(spec)],{type:"text/javascript"}))
      const link=document.createElement("a")
      link.download="tracker-db.mjs";link.href=url;link.click()
      setTimeout(()=>URL.revokeObjectURL(url),10000)
    }
    msg.textContent="Ready to try. The standalone source excludes your records."
  }
  el("trackerOpen").onclick=()=>{
    try{
      const key=el("trackerLookup").value.trim()
      if(!key)throw Error("Enter the exact saved app name.")
      if((hasRecords()||brief.value||name.value||fields.value)&&!confirm("Replace this preview and its form with the saved tracker? Unsaved changes will be lost."))return
      const store=trackerDevice(key,"preview")
      const {spec,rows}=store.load()
      display(spec,store,rows)
      brief.value=""
      name.value=spec.name;fields.value=spec.fields.map(f=>f.label+":"+f.type).join(", ")
      el("trackerConfig").hidden=false
    }catch(e){msg.textContent=e.message}
  }
  el("trackerPlan").onclick=()=>{
    try{
      const draft=trackerDraft(brief.value.trim())
      name.value=draft.name;fields.value=draft.fields
      el("trackerConfig").hidden=false
      msg.textContent="Review the proposed fields. Only the name and fields below define the app."
    }catch(e){msg.textContent=e.message}
  }
  el("trackerBuild").onclick=()=>{
    try{
      const spec=trackerSpec(name.value,fields.value)
      if(hasRecords()&&!confirm("Replace this app and clear its temporary records?"))return
      display(spec,trackerDevice(spec.name,"preview"))
    }catch(e){msg.textContent=e.message}
  }
  brief.oninput=()=>{el("trackerConfig").hidden=true;msg.textContent="Review fields again after changing the brief. Any existing app stays unchanged."}
  name.oninput=fields.oninput=()=>{msg.textContent="Generate again to apply changes. Any existing app stays unchanged."}
  el("trackerClear").onclick=()=>{if(!hasRecords()||confirm("Clear this preview and its temporary records? Saved device copies stay on this browser."))reset()}
  return {reset,get dirty(){return !!brief.value||!!name.value||!!fields.value||!output.hidden}}
}
