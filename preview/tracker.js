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

// Shared by the preview and the standalone file. No user-supplied script runs.
function mountTracker(root,spec){
  const rows=[],inputs=[]
  const make=(tag,text="")=>{const n=document.createElement(tag);n.textContent=text;return n}
  const button=(label,fn)=>{const b=make("button",label);b.type="button";b.onclick=fn;return b}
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
    if(type==="count"||type==="money"){input.min="0";input.max="999999999";input.step=type==="count"?"1":"0.01"}
    input.required=type!=="check"&&type!=="date"
    wrapper.append(make("span",label),input);form.append(wrapper);inputs.push(input)
  }
  const save=make("button","Add record"),cancel=button("Cancel edit",reset)
  save.type="submit";save.className="primary";cancel.hidden=true
  form.append(save,cancel)
  function reset(){
    editing=null;form.reset();save.textContent="Add record";cancel.hidden=true;error.textContent=""
  }
  const format=(v,t)=>t==="money"?"₹"+(v/100).toFixed(2):String(v)
  function draw(){
    list.replaceChildren()
    const query=search.value.trim().toLowerCase()
    const visible=rows.filter(row=>row.some((v,i)=>format(v,fields[i].type).toLowerCase().includes(query)))
    const totals=[visible.length+" of "+rows.length+" records"]
    fields.forEach(({type,label},i)=>{
      if(["check","count","money"].includes(type)){
        const total=visible.reduce((sum,row)=>sum+Number(row[i]),0)
        totals.push(label+" · "+format(total,type)+(type==="check"?" / "+visible.length:""))
      }
    })
    summary.textContent=totals.join("   ·   ")
    if(!visible.length)list.append(make("p",rows.length?"No matches.":"Add your first record above."))
    for(const row of visible){
      const item=make("article")
      item.append(make("strong",row[0]))
      fields.forEach(({label,type},i)=>{
        if(!i)return
        if(type==="check"){
          const box=make("input"),wrap=make("label",label)
          box.type="checkbox";box.checked=row[i];box.disabled=editing===row
          box.onchange=()=>{row[i]=box.checked;draw()}
          wrap.append(box);item.append(wrap)
        }else item.append(make("span",label+" · "+(format(row[i],type)||"—")))
      })
      const edit=button("Edit",()=>{
        editing=row;save.textContent="Save changes";cancel.hidden=false
        inputs.forEach((input,i)=>{
          if(input.type==="checkbox")input.checked=row[i]
          else input.value=fields[i].type==="money"?(row[i]/100).toFixed(2):row[i]
        })
        draw();inputs[0].focus()
      })
      edit.disabled=!!editing
      item.append(edit,button("Remove",()=>{
        if(!confirm("Remove this record?"))return
        if(editing===row)reset()
        rows.splice(rows.indexOf(row),1);draw()
      }))
      list.append(item)
    }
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
    reset();search.value="";draw();inputs[0].focus()
  }
  search.oninput=draw
  root.replaceChildren(make("h2",spec.name),form,error,search,summary,list,make("small","Temporary records · Reloading clears all entries."));draw()
  return ()=>rows.length>0||inputs.some(i=>i.type==="checkbox"?i.checked:i.value)
}
function trackerHTML(spec){
  const css=document.getElementById("trackerStyles").textContent
  return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; form-action \'none\'; base-uri \'none\'"><title>'+spec.name+'</title><style>body{margin:0;background:#100d10;color:#fff;font:16px/1.5 system-ui;color-scheme:dark}main{max-width:780px;margin:5vh auto}*{box-sizing:border-box}'+css+'</style><main class="tracker"></main><script>('+mountTracker.toString()+')(document.querySelector("main"),'+JSON.stringify(spec).replaceAll("<","\\u003c")+')</script></html>'
}
function createTracker(el){
  const brief=el("trackerBrief"),name=el("trackerName"),fields=el("trackerFields"),msg=el("trackerMessage")
  const output=el("trackerOutput"),root=el("trackerRoot"),source=el("trackerSource")
  let hasRecords=()=>false
  function erase(){
    root.replaceChildren();source.value="";output.hidden=true;hasRecords=()=>false
    el("trackerView").open=false
  }
  function reset(){
    erase();brief.value=name.value=fields.value=msg.textContent="";el("trackerConfig").hidden=true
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
      const code=trackerHTML(spec)
      erase();hasRecords=mountTracker(root,spec);source.value=code;output.hidden=false
      msg.textContent="Ready to try. The standalone source excludes your records."
    }catch(e){msg.textContent=e.message}
  }
  brief.oninput=()=>{el("trackerConfig").hidden=true;msg.textContent="Review fields again after changing the brief. Any existing app stays unchanged."}
  name.oninput=fields.oninput=()=>{msg.textContent="Generate again to apply changes. Any existing app stays unchanged."}
  el("trackerClear").onclick=()=>{if(!hasRecords()||confirm("Clear this tracker and its temporary records?"))reset()}
  return {reset,get dirty(){return !!brief.value||!!name.value||!!fields.value||!output.hidden}}
}
