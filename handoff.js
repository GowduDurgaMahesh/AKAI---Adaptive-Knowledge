// Read only the small expression language emitted by synthesis.js.
// Compile to local decisions without running source or resolving user properties.
function inspectRule(kind,source){
  const http=kind==="fetch",args=http?["status"]:["stock","quantity"]
  function check(ok){if(!ok)throw Error("Unsupported rule structure. Review in Code.")}
  check(["fetch","isolation"].includes(kind)&&typeof source==="string"&&source.length<=8000)
  const tree=acorn.parse(source,{ecmaVersion:2023}),fn=tree.body[0]
  check(tree.body.length===1&&fn?.type==="FunctionDeclaration"&&!fn.async&&!fn.generator&&
    fn.id.name===(http?"classifyStatus":"canReserve")&&fn.params.length===args.length&&
    fn.params.every((p,i)=>p.type==="Identifier"&&p.name===args[i]))
  const ops=new Map([["===", (a,b)=>a===b],[">=",(a,b)=>a>=b],["<=",(a,b)=>a<=b],[">",(a,b)=>a>b]])
  function read(n){
    if(n.type==="Identifier"&&args.includes(n.name)){
      const i=args.indexOf(n.name)
      return input=>input[i]
    }
    if(n.type==="Literal"&&(Number.isSafeInteger(n.value)||["accept","reject","retry"].includes(n.value)))return ()=>n.value
    if(n.type==="BinaryExpression"&&ops.has(n.operator)){
      const op=ops.get(n.operator),a=read(n.left),b=read(n.right)
      return x=>op(a(x),b(x))
    }
    if(n.type==="LogicalExpression"&&n.operator==="&&"){
      const a=read(n.left),b=read(n.right)
      return x=>a(x)&&b(x)
    }
    if(n.type==="UnaryExpression"&&n.operator==="!"){
      const v=read(n.argument)
      return x=>!v(x)
    }
    if(n.type==="CallExpression"){
      const c=n.callee
      check(c.type==="MemberExpression"&&!c.computed&&c.object.type==="Identifier"&&c.object.name==="Number"&&
        c.property.name===(http?"isInteger":"isSafeInteger")&&n.arguments.length===1)
      const v=read(n.arguments[0])
      return x=>http?Number.isInteger(v(x)):Number.isSafeInteger(v(x))
    }
    check(false)
  }
  const rules=fn.body.body.map((s,i,all)=>{
    const last=i===all.length-1
    check(last?s.type==="ReturnStatement":http&&s.type==="IfStatement"&&!s.alternate&&s.consequent.type==="ReturnStatement")
    return {when:last?()=>true:read(s.test),value:read(last?s.argument:s.consequent.argument)}
  })
  check(rules.length>0)
  return input=>rules.find(r=>r.when(input)).value(input)
}

function verifyHandoff(kind,text,source){
  const run=inspectRule(kind,source),spec=readPolicy(text,kind)
  let count=0
  function expect(input,want){
    if(run(input)!==want)throw Error("Testing stopped at "+input.join(", ")+". Return the draft to Code.")
    count++
  }
  const bad=[null,undefined,NaN,Infinity,1.25,"1",true]
  if(kind==="fetch"){
    for(let n=99;n<=600;n++)expect([n],spec.accept.includes(n)?"accept":spec.retry.includes(n)?"retry":"reject")
    for(const value of [...bad,"200",200.5])expect([value],"reject")
  }else{
    for(let stock=0;stock<=101;stock++)for(let qty=0;qty<=102;qty++)
      expect([stock,qty],qty>=1&&qty<=stock&&qty<=spec.limit)
    for(const value of [...bad,-1,Number.MAX_SAFE_INTEGER+1]){
      expect([value,1],false);expect([100,value],false)
    }
    expect([Number.MAX_SAFE_INTEGER,spec.limit],true)
  }
  return count
}

function coordinateRules(rows,retrieve){
  const reports=[]
  for(const task of rows.filter(r=>r.id.endsWith(".build")&&r.status!=="Recorded")){
    const report={id:task.id,items:[]}
    reports.push(report)
    if(task.status!=="Ready"){report.pause=task.reason||"Waiting for prerequisites.";continue}
    const kinds=[]
    if(/\[limit\b/i.test(task.text))kinds.push("isolation")
    if(/\[(accept|retry)\b/i.test(task.text))kinds.push("fetch")
    if(!kinds.length){report.pause="Manual task. No supported bracketed policy.";continue}
    try{
      for(const k of kinds)readPolicy(task.text,k)
      const passages=retrieve(task.id),model=trainGuideRouter(passages)
      const available=model?executionPlans(passages,model.route):[]
      const missing=kinds.filter(k=>!available.some(p=>p.source.id===k))
      if(missing.length){
        report.pause="Need "+missing.map(k=>k==="fetch"?"HTTP fetch errors":"SQLite reservation isolation").join(" and ")+". Check the brief and research this build task."
        report.research=true;continue
      }
      const drafts=kinds.map(kind=>({kind,source:synthesizeRule(kind,task.text).source}))
      if(drafts.some(d=>!d.source))throw Error("Code could not resolve all checks.")
      const tested=drafts.map(d=>({...d,count:verifyHandoff(d.kind,task.text,d.source)}))
      // Only hand off the complete set. No file writes or task records.
      report.items=tested.map(d=>({...d,name:d.kind==="fetch"?"classifyStatus.js":"canReserve.js",
        review:d.kind==="fetch"?"Confirm retry limits and idempotency before connecting a service.":"Verify access and atomic updates in the database before integration."}))
    }catch(error){report.pause=error.message||"Rule checks incomplete."}
  }
  return reports
}

function createHandoff(el,{acquisition,busy,open}){
  const toggle=el("handoffToggle"),summary=el("handoffStatus"),queue=el("handoffQueue")
  const panes=["code","testing","security"].map(id=>el(id+"Handoff"))
  let active=false,rows=[]
  function add(parent,tag,text){
    const child=document.createElement(tag);child.textContent=text;parent.append(child);return child
  }
  function render(tasks){
    rows=tasks
    if(!rows.length)active=false
    toggle.disabled=!rows.length
    toggle.textContent=active?"Stop and clear handoffs":"Coordinate ready rules"
    queue.replaceChildren()
    el("handoffLinks").hidden=true
    for(const p of panes){p.hidden=true;p.replaceChildren()}
    summary.textContent=rows.length?"Start to check ready build tasks.":"Build a roadmap first."
    if(!active)return
    const reports=coordinateRules(rows,acquisition.retrieve)
    const ready=reports.filter(r=>r.items.length)
    summary.textContent=ready.length+" of "+reports.length+" open builds passed rule checks · "+(reports.length-ready.length)+" paused · No files changed"
    for(const r of reports){
      const card=add(queue,"article","");card.className="taskCard stack"
      add(card,"strong",r.id+" · "+(r.pause||"Awaiting human review"))
      if(r.research)add(card,"button","Review guides for "+r.id).onclick=()=>{if(!busy())open("research",r.id)}
      if(!r.items.length)continue
      const total=r.items.reduce((n,d)=>n+d.count,0)
      add(card,"small","Code · "+r.items.length+" drafts → Testing · "+total+" cases passed → Security · restricted syntax only")
      for(const [i,pane] of panes.entries()){
        pane.hidden=false
        if(!pane.children.length){
          add(pane,"h3","Local rule handoffs")
          add(pane,"button","Return to task planner").onclick=()=>{if(!busy())open("plan")}
        }
        for(const d of r.items){
          const detail=add(pane,"details","")
          add(detail,"summary",r.id+" · "+d.name+" · "+["Draft",d.count+" cases passed","Syntax checked"][i])
          add(detail,"p",["Review only. This draft is separate from the project files.","Checked the parsed draft against the policy, including invalid inputs.","Only allowed comparisons, numeric guards and decisions. "+d.review][i])
          add(detail,"pre",d.source).className="output"
        }
      }
    }
    el("handoffLinks").hidden=!ready.length
  }
  function reset(){active=false;el("handoffLinks").hidden=true;render(rows)}
  toggle.onclick=()=>{if(!busy()){acquisition.expire();if(active)reset();else{active=true;render(rows)}}}
  for(const [i,id] of ["code","testing","security"].entries())el(id+"ReviewLink").onclick=()=>{
    if(busy())return
    acquisition.expire()
    if(active&&!panes[i].hidden){open(id);panes[i].focus()}
  }
  return {render,reset}
}
