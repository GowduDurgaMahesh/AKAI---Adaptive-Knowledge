// Only bounded numeric clauses can enter the rule generator. The browser
// interprets the decision representation, never arbitrary JavaScript.
function readPolicy(text,kind){
  const tags=[...text.matchAll(/\[([^\[\]]*)\]/g)].map(m=>m[1].trim().toLowerCase())
  if((text.match(/[\[\]]/g)||[]).length!==2*tags.length||tags.some(t=>!/^(accept|retry|limit)\s/.test(t)))
    throw Error("Check bracket syntax. Use only accept, retry or limit clauses.")
  function values(name,min,max,optional=false){
    const clauses=tags.filter(t=>t.split(/\s/)[0]===name)
    if(!clauses.length&&optional)return []
    if(clauses.length!==1)throw Error("Provide exactly one ["+name+" …] clause.")
    const parts=clauses[0].slice(name.length).trim().split(/\s*,\s*/)
    if(parts.length>32||parts.some(n=>!(/^[1-9]\d{0,2}$/).test(n)||+n<min||+n>max)||new Set(parts).size!==parts.length)
      throw Error("Use distinct "+name+" values from "+min+" to "+max+" (up to 32).")
    return parts.map(Number)
  }
  if(kind==="isolation"){
    const limits=values("limit",1,99)
    if(limits.length!==1)throw Error("Choose one per-request limit.")
    return {limit:limits[0]}
  }
  if(kind!=="fetch")throw Error("Unsupported task.")
  const accept=values("accept",200,299),retry=values("retry",400,599,true)
  return {accept,retry}
}

function synthesizeRule(kind,text){
  const spec=readPolicy(text,kind),http=kind==="fetch"
  const cases=[]
  if(http){
    for(let status=100;status<=599;status++)
      cases.push({input:[status],expected:spec.accept.includes(status)?"accept":spec.retry.includes(status)?"retry":"reject"})
  }else{
    for(let stock=0;stock<=100;stock++)for(let qty=0;qty<=101;qty++)
      cases.push({input:[stock,qty],expected:qty>=1&&qty<=Math.min(stock,spec.limit)})
  }
  // General guide policy first. Counterexamples narrow the successful
  // intervals, add retry intervals or infer a missing quantity bound.
  let ranges=[[200,299,"accept"]],cap=null
  function predict([a,b]){
    if(http)return ranges.find(([lo,hi])=>a>=lo&&a<=hi)?.[2]||"reject"
    return b>0&&a>=b&&(cap===null||b<=cap)
  }
  function emit(){
    if(!http)return "function canReserve(stock, quantity) {\n  return Number.isSafeInteger(stock) && Number.isSafeInteger(quantity)\n    && quantity > 0 && quantity <= stock"+(cap===null?"":" && quantity <= "+cap)+"\n}"
    const lines=ranges.map(([lo,hi,result])=>"  if ("+(lo===hi?"status === "+lo:"status >= "+lo+" && status <= "+hi)+") return "+JSON.stringify(result))
    return ['function classifyStatus(status) {','  if (!Number.isInteger(status)) return "reject"',...lines,'  return "reject"','}'].join("\n")
  }
  const steps=[]
  for(let attempt=0;attempt<3;attempt++){
    const failed=cases.filter(c=>predict(c.input)!==c.expected)
    const step={passed:cases.length-failed.length,total:cases.length,source:emit()}
    steps.push(step)
    if(!failed.length)return {steps,spec,source:step.source,predict}
    const first=failed[0]
    step.reason=(http?"HTTP "+first.input[0]:"Stock "+first.input[0]+", quantity "+first.input[1])+" gave "+predict(first.input)+" instead of "+first.expected+"."
    if(!http){
      const rejected=failed.filter(c=>!c.expected)
      if(!rejected.length)break
      cap=rejected.reduce((min,c)=>Math.min(min,c.input[1]),Infinity)-1
      step.reason+=" Cap each request at "+cap+"."
    }else{
      const target=first.expected
      const fixes=new Set(failed.filter(c=>c.expected===target).map(c=>c.input[0]))
      const next=[]
      for(let n=100;n<=599;n++){
        const value=fixes.has(n)?target:predict([n])
        if(value==="reject")continue
        const last=next.at(-1)
        if(last&&last[1]===n-1&&last[2]===value)last[1]=n
        else next.push([n,n,value])
      }
      ranges=next
      step.reason+=" Reclassify "+fixes.size+" status code(s) as "+target+"."
    }
  }
  return {steps,spec,source:null}
}

function createSynthesis(el){
  const box=el("ruleLab"),list=el("ruleDrafts")
  function reset(){list.replaceChildren();box.hidden=true}
  function render(task,passages,route){
    reset()
    if(!task||!["Waiting","Ready"].includes(task.status)||!/^R\d+\.(data|test|build)$/.test(task.id))return
    const plans=executionPlans(passages,route)
    const kinds=[]
    if(/\bsqlite\b/i.test(task.text)&&/\b(stock|reserv\w*|check[ -]?out|booking\w*|inventory)\b/i.test(task.text))kinds.push("isolation")
    if(/\b(http|fetch)\b/i.test(task.text))kinds.push("fetch")
    function add(parent,tag,text){
      const node=document.createElement(tag);node.textContent=text;parent.append(node);return node
    }
    for(const kind of kinds){
      const http=kind==="fetch",plan=plans.find(p=>p.source.id===kind)
      const card=add(list,"article","");card.className="taskCard stack";box.hidden=false
      add(card,"h3",http?"HTTP status policy":"Reservation quantity policy")
      if(!plan){add(card,"p","Missing current routed evidence. Check the "+(http?"Fetch errors":"SQLite transaction isolation")+" guide in Knowledge.");continue}
      add(card,"small",plan.source.title+" · "+(http?"Retry is a label only. No network calls.":"Quantity check only. Recheck stock in a write transaction."))
      let result
      try{result=synthesizeRule(kind,task.text)}
      catch(error){
        add(card,"p",error.message+" Edit the brief and rebuild. Example "+(http?"[accept 200,201,204] [retry 429,503]":"[limit 3]"))
        continue
      }
      const {steps,spec,source}=result
      add(card,"p",http?"Accept "+spec.accept.join(", ")+" · Retry "+(spec.retry.join(", ")||"none")+" · Reject all others":"Maximum "+spec.limit+" per request · quantity must be positive and in stock")
      add(card,"strong",steps.map(s=>s.passed+"/"+s.total).join(" → ")+" checks passed")
      add(card,"small",http?"Tested integer statuses 100–599.":"Tested stock 0–100 and quantity 0–101.")
      for(const [i,s] of steps.entries())if(s.reason){
        const d=add(card,"details","")
        add(d,"summary","Correction "+(i+1)+" · "+s.reason)
        add(d,"pre",s.source).className="output"
      }
      if(!source){add(card,"p","Unresolved failures. Draft withheld.");continue}
      const code=add(card,"details","")
      add(code,"summary",http?"Review classifyStatus.js":"Review canReserve.js")
      add(code,"pre",source).className="output"
    }
  }
  return {render,reset}
}
