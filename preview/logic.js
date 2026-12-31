// Convert only complete, recognized clauses. Any unrecognized sentence remains
// visible to the compiler and stops the build instead of being silently dropped.
function normalizeLogic(text){
  return text.trim().split(/\r?\n/).flatMap(line=>
    /^\s*test\s+"/i.test(line)?[line]:line.split(/;\s*|\.\s+(?=[A-Za-z])/)
  ).map((raw,i)=>{
    if(/^\s*test\s+"/i.test(raw))return raw.trim()
    const line=raw.trim().replace(/\.$/,"")
    if(!i)return line.replace(/^(?:build|make|create) (?:an? )?(?:offline )?(?:app|tool) (?:called|named) /i,"")
    let m
    if((m=line.match(/^(?:ask for|take|inputs?(?: are)?)\s+(.+)$/i)))
      return "Inputs: "+m[1].replace(/,?\s+and\s+/gi,", ")
    if((m=line.match(/^start (\w+) (?:at|with) (\S+)$/i)))return "Start "+m[1]+" = "+m[2]
    if((m=line.match(/^when (?:I press )?(\w+),? (increase|decrease) (\w+) by (.+)$/i)))
      return "On "+m[1]+": "+m[3]+" = "+m[3]+(m[2].toLowerCase()==="increase"?" + ":" - ")+m[4]
    if((m=line.match(/^(?:calculate|show) (\w+) (?:as|using) (.+)$/i)))
      return "Show "+m[1]+" = "+m[2].replace(/\b(plus|minus|times|multiplied by|divided by)\b/gi,s=>({"plus":"+","minus":"-","times":"*","multiplied by":"*","divided by":"/"})[s.toLowerCase()])
    if((m=line.match(/^infer (\w+) from examples$/i)))return "Show "+m[1]+" = ?"
    if((m=line.match(/^(?:for|test) (.+?)\s*,?\s+(?:expect|gives) (.+)$/i)))return "Test "+m[1]+" -> "+m[2]
    return line
  }).join("\n")
}
// A guide is local data. Headings delimit independent, exact-match sections.
// Prose is for inspection only. Only explicit definitions enter compilation.
function localGuideRows(text,section=""){
  if(text.length>20000||text.includes("\0"))throw Error("Use a plain text guide up to 20,000 characters.")
  let heading="",count=0
  const rows=[]
  for(const [i,raw] of text.split(/\r\n?|\n/).entries()){
    const line=raw.trim(),header=line.match(/^#{1,6}\s+(.+)$/)
    if(header){
      heading=header[1]
      if(heading===section)count++
    }else if(line&&(!section||heading===section))rows.push({line:i+1,text:line,heading})
  }
  if(section&&count!==1)throw Error((count?"Ambiguous":"Missing")+" guide heading “"+section+"”. Use one exact heading.")
  return rows
}
function searchLocalGuide(text,query,section=""){
  const words=s=>new Set(s.replace(/([a-z])([A-Z])/g,"$1 $2").toLowerCase().match(/[\p{L}\p{N}]+/gu)||[])
  const terms=[...words(query.slice(0,200))].filter(w=>!["what","how","why","when","is","of","the","and","in","a","to","do","does","for","are"].includes(w))
  if(!terms.length)return []
  const hits=[]
  for(const row of localGuideRows(text,section)){
    const body=words(row.text),title=words(row.heading)
    const matched=terms.filter(w=>body.has(w))
    if(!matched.length||!terms.every(w=>body.has(w)||title.has(w)))continue
    const score=matched.length+matched.length/body.size
    hits.push({...row,score})
  }
  return hits.sort((a,b)=>b.score-a.score||a.line-b.line).slice(0,5)
}
function localGuideSection(lines){
  const selectors=lines.filter(s=>/^use section\s+/i.test(s))
  if(selectors.length>1)throw Error("Choose exactly one guide section per build.")
  return selectors[0]?.replace(/^use section\s+/i,"")||""
}
// Text operations are explicit and separate from numeric expressions.
// Quoted examples preserve leading spaces and empty strings for exact tests.
function compileTextTool(title,lines,planning){
  const checks=[],seen=new Set()
  let input,output,ops
  const read=s=>{
    let value=s.trim()
    if(value.includes('"')){
      try{value=JSON.parse(value)}catch{throw Error("Quote text examples with double quotes.")}
    }
    if(typeof value!=="string"||value.length>512||/[\r\n\0]/.test(value))
      throw Error("Use a single line of text up to 512 characters.")
    return value
  }
  for(const line of lines){
    let m
    if((m=line.match(/^inputs?:\s*([a-z]\w{0,31})$/i))&&!input){
      input=m[1]
    }else if(!ops&&(m=line.match(/^(?:(trim surrounding spaces|collapse spaces) and )?show (?:the )?([a-z]\w{0,31}) in (uppercase|lowercase)$/i))){
      if(input!==m[2])throw Error("Use the same input name in the text rule.")
      output=input==="result"?"formatted":"result"
      ops=m[1]?[m[1].toLowerCase().startsWith("trim")?"trim":"collapse"]:[]
      ops.push(m[3].toLowerCase())
    }else if(!ops&&(m=line.match(/^text ([a-z]\w{0,31})\s*=\s*([a-z]\w{0,31})\s*\|\s*(.+)$/i))){
      if(input!==m[2]||input===m[1])throw Error("Use the named input and a distinct text output.")
      output=m[1]
      ops=m[3].toLowerCase().split("|").map(x=>x.trim())
      if(ops.length>4||ops.some(x=>!["trim","collapse","uppercase","lowercase"].includes(x)))
        throw Error("Use up to four operations from trim, collapse, uppercase and lowercase.")
    }else if((m=line.match(/^test\s+("(?:\\.|[^"\\])*"|[^"].*?)\s*->\s*(.+)$/i))){
      const value=read(m[1])
      if(seen.has(value))throw Error("Duplicate text input. Use a different example.")
      seen.add(value)
      checks.push({values:[value],sequence:[],expected:[read(m[2])]})
    }else throw Error("Use one text input, one text rule and examples.")
  }
  if(!input||!ops||checks.length>24||(!planning&&checks.length<2))throw Error("Supply a text rule and 2–24 distinct examples.")
  const expr=ops.reduce((arg,op)=>[op,arg],input)
  return {plan:{title,text:true,inputs:[input],initial:[],events:[],steps:[[output,expr]],outputs:[output],constants:[]},
    checks,sources:[],inferred:false}
}
// Local compiler. The brief becomes data and bounded instructions, never executable text.
function compileLogic(brief,guide="",planning=false){
  if(brief.length>4000||guide.length>20000)throw Error("Shorten the brief or reference.")
  const lines=normalizeLogic(brief).split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
  const title=lines.shift()?.replace(/^(?:app:|build)\s+/i,"")
  if(!title||!/^[\p{L}\p{N} _()-]{1,60}$/u.test(title))throw Error("Start with a short app name on its own line.")
  if(lines.some(line=>/^(?:text\s+\w+\s*=|(?:(?:trim surrounding spaces|collapse spaces) and )?show (?:the )?\w+ in (?:uppercase|lowercase)$)/i.test(line)))
    return compileTextTool(title,lines,planning)
  const inputs=[],initial=[],actions=[],checks=[],defs=new Map(),names=new Set(),facts=new Map(),used=new Map()
  const number=s=>{
    if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)||Math.abs(+s)>1e12)throw Error("Use ordinary numbers up to one trillion.")
    return +s
  }
  function name(s){
    if(!/^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(s)||Object.hasOwn(Object.prototype,s)||names.has(s))throw Error("Use unique short field names without spaces.")
    names.add(s)
    return s
  }
  const section=localGuideSection(lines)
  for(const row of localGuideRows(guide,section)){
    const text=row.text.replace(/^[-*]\s+/,"").replace(/^`([^`]+)`$/,"$1")
    const formula=text.match(/^Formula\s+([A-Za-z]\w{0,31})\s*=\s*(.*)$/i)
    const match=formula||text.match(/^([A-Za-z]\w{0,31})\s*(?:=|:| is )\s*([-+]?\d+(?:\.\d+)?)\s*\.?$/)
    if(!match)continue
    const [,key,value]=match
    if(!facts.has(key))facts.set(key,[])
    facts.get(key).push({line:row.line,heading:row.heading,value,formula:!!formula})
  }
  const raw=[]
  for(const line of lines){
    if(/^use section\s+/i.test(line))continue
    let m
    if(/^(?:require|requires|need|needs|support|add|enable|with|use|include|save|sync|store|persist|allow)\b/i.test(line)&&!/^[a-zA-Z]\w*\s*=/.test(line)){
      if(/\b(?:login|accounts?|sign[ -]?in|shared|multi[ -]?user|server|sync|database|cloud|api|online)\b/i.test(line))
        throw Error("This requires a connected app. The local generator cannot provide accounts, shared storage or online services.")
      if(/\b(?:save|history|persist|reload|storage|store|permanent)\b/i.test(line))
        throw Error("This requires persistent storage. Local rule apps lose state on reload.")
    }
    if((m=line.match(/^inputs?\s*:\s*(.+)$/i))){
      for(const item of m[1].split(","))inputs.push(name(item.trim()))
    }else if((m=line.match(/^start\s+(\w+)\s*=\s*(.+)$/i)))initial.push([name(m[1]),number(m[2])])
    else if((m=line.match(/^on\s+(\w+)(?:\s+if\s+([^:]+))?\s*:\s*(.+)$/i)))actions.push([name(m[1]),m[2],m[3]])
    else if((m=line.match(/^(?:show\s+)?(\w+)\s*=\s*(.+)$/i)))defs.set(name(m[1]),m[2])
    else if((m=line.match(/^test\s+(.+?)\s*->\s*(.+)$/i)))raw.push([m[1],m[2]])
    else throw Error("Unrecognized line "+(lines.indexOf(line)+2)+". Use Inputs, Start, On, Show or Test.")
  }
  if(inputs.length>8||initial.length>8||actions.length>12||!defs.size||defs.size>12||raw.length>24||(!planning&&raw.length<2))
    throw Error("Use 1–12 outputs, 2–24 tests, at most eight inputs, eight state fields and twelve actions.")
  if(!inputs.length&&!initial.length||!!actions.length!==!!initial.length)throw Error("Provide inputs or a starting state with actions.")
  if(actions.some(([k])=>/^(reset|calculate)$/i.test(k)))throw Error("Choose a different name. Calculate and Reset are built-in controls.")
  const keys=new Set(),tested=new Set()
  for(const [left,right] of raw){
    const [v,ops="",extra]=left.split("|").map(s=>s.trim())
    const values=v==="-"?[]:v.split(",").map(x=>number(x.trim()))
    let current=values
    const sequence=ops?ops.replace(/,\s*/g,",").split(/\s+/).map(token=>{
      const m=token.match(/^(!?)(\w+)(?:\(([^()]+)\))?$/)
      const event=m&&actions.find(a=>a[0]===m[2])
      if(!event||m[1]&&!event[1])throw Error("Check action names. Use ! only for an expected refusal of a conditional action.")
      if(m[3])current=m[3].split(",").map(number)
      if(current.length!==inputs.length)throw Error("Supply every input when changing values during a test.")
      return {action:m[2],values:current,blocked:!!m[1]}
    }):[]
    const expected=right.split(",").map(x=>number(x.trim()))
    if(extra!==undefined||values.length!==inputs.length||expected.length!==defs.size||sequence.length>40)throw Error("Check test input count, action names and output count.")
    const key=JSON.stringify([values,sequence.map(s=>[s.action,s.values])])
    if(keys.has(key))throw Error("Duplicate or contradictory test. Use different inputs or actions.")
    keys.add(key)
    sequence.forEach(s=>tested.add((s.blocked?"!":"")+s.action))
    checks.push({values,sequence,expected})
  }
  if(!planning)for(const [key,guard] of actions){
    if(!tested.has(key))throw Error("Exercise every action in at least one Test line.")
    if(guard&&!tested.has("!"+key))throw Error("Test the refused case too. Write !"+key+" when it should be blocked.")
  }
  const fields=new Set([...inputs,...initial.map(a=>a[0])])
  const visiting=new Set(),ordered=new Map()
  function output(k){
    if(ordered.has(k))return
    if(visiting.has(k))throw Error("Circular dependency at "+k+".")
    visiting.add(k)
    const source=defs.get(k)
    const expr=source==="?"?inferLogic(inputs,checks,[...defs.keys()].indexOf(k),actions.length):parse(source)
    ordered.set(k,expr)
    visiting.delete(k)
  }
  function resolveFact(k){
    if(used.has(k))return
    const matches=facts.get(k)
    if(!matches){
      const hints=searchLocalGuide(guide,k,section).slice(0,3)
      const note=hints.length?" Possible passages for review only. No value assumed.\n"+hints.map(r=>"Line "+r.line+" · "+r.text.slice(0,150)).join("\n"):""
      throw Error("Missing value for "+k+". Supply an input or a guide definition in the selected scope."+note)
    }
    if(matches.length!==1)throw Error("Ambiguous reference for "+k+" on lines "+matches.slice(0,6).map(f=>f.line).join(", ")+". Choose one section or keep one definition.")
    const fact=matches[0]
    if(!fact.formula){
      used.set(k,{...fact,value:number(fact.value)})
      return
    }
    if(visiting.has(k))throw Error("Circular guide dependency at "+k+" on line "+fact.line+".")
    if(++formulaCount>24)throw Error("Use at most 24 referenced formulas.")
    visiting.add(k)
    let expr
    try{expr=parse(fact.value)}
    catch(e){throw Error("Guide line "+fact.line+" ("+k+") · "+e.message)}
    visiting.delete(k)
    ordered.set(k,expr)
    used.set(k,fact)
  }
  let formulaCount=0
  function parse(source){
    if(source.length>240||!/^[a-zA-Z0-9_.,+*/%()?:<>=! -]+$/.test(source)||/\/[*\/]/.test(source))throw Error("Use only numbers, named values, arithmetic and comparisons.")
    let ast
    try{ast=acorn.parse("("+source+")",{ecmaVersion:2022}).body[0].expression}
    catch{throw Error("Check parentheses and operators.")}
    let nodes=0
    function read(x){
      if(++nodes>64)throw Error("Break long expressions into smaller outputs.")
      if(x.type==="Literal"&&typeof x.value==="number")return number(x.raw)
      if(x.type==="Identifier"){
        const k=x.name
        if(defs.has(k)){
          if(facts.has(k)&&[...visiting].some(n=>!defs.has(n)))throw Error("Conflicting output and guide definition for "+k+". Rename one.")
          output(k)
        }
        else if(!fields.has(k))resolveFact(k)
        else if(visiting.size&&facts.has(k)&&[...visiting].some(n=>!defs.has(n)))
          throw Error("Conflicting field and guide definition for "+k+". Rename one.")
        return k
      }
      if(x.type==="UnaryExpression"&&x.operator==="-")return ["-",0,read(x.argument)]
      if(x.type==="BinaryExpression"&&["+","-","*","/","%","<","<=",">",">=","===","!=="].includes(x.operator))
        return [x.operator,read(x.left),read(x.right)]
      if(x.type==="ConditionalExpression")return ["if",read(x.test),read(x.consequent),read(x.alternate)]
      if(x.type==="CallExpression"&&x.callee.type==="Identifier"){
        const op=x.callee.name
        if((["ceil","floor","round","abs"].includes(op)&&x.arguments.length===1)||
           (["min","max"].includes(op)&&x.arguments.length===2))return [op,...x.arguments.map(read)]
      }
      throw Error("Unsupported expression. Arbitrary scripts are never run.")
    }
    return read(ast)
  }
  for(const k of defs.keys())output(k)
  const events=actions.map(([k,guard,source])=>{
    const seen=new Set()
    const writes=source.split(/,(?=\s*\w+\s*=(?!=))/).map(part=>{
      const m=part.trim().match(/^(\w+)\s*=(?!=)\s*(.+)$/)
      if(!m||!initial.some(([n])=>n===m[1]))throw Error("Actions can update only a Start field.")
      if(seen.has(m[1]))throw Error("Update each field only once per action.")
      seen.add(m[1])
      return [m[1],parse(m[2])]
    })
    return [k,guard?parse(guard):null,writes]
  })
  const plan={title,inputs,initial,events,steps:[...ordered],outputs:[...defs.keys()],constants:[...used].filter(([,f])=>!f.formula).map(([k,f])=>[k,f.value])}
  return {plan,checks,sources:[...used],inferred:[...defs.values()].includes("?")}
}

// The same small instruction set runs in review, tests and the downloaded app.
function logicEngine(plan){
  if(plan.text){
    function transform(expr,value){
      if(typeof expr==="string")return value
      const text=transform(expr[1],value)
      switch(expr[0]){
        case "trim":return text.trim()
        case "collapse":return text.trim().replace(/\s+/gu," ")
        case "uppercase":return text.toUpperCase()
        case "lowercase":return text.toLowerCase()
        default:throw Error("Unsupported text operation.")
      }
    }
    return ([value])=>{
      if(typeof value!=="string"||value.length>512||/[\r\n\0]/.test(value))throw Error("Enter one line of up to 512 characters.")
      return [transform(plan.steps[0][1],value)]
    }
  }
  const valid=n=>{
    if(!Number.isFinite(n)||Math.abs(n)>Number.MAX_SAFE_INTEGER)throw Error("Result outside the supported range.")
    return n
  }
  function evaluate(expr,env){
    if(typeof expr==="string")return valid(env.get(expr))
    if(typeof expr==="number")return valid(expr)
    const [op,left,right,no]=expr,a=evaluate(left,env)
    if(op==="if")return evaluate(a?right:no,env)
    const b=right===undefined?0:evaluate(right,env)
    if((op==="/"||op==="%")&&b===0)throw Error("Cannot divide by zero.")
    switch(op){
      case "+":return valid(a+b)
      case "-":return valid(a-b)
      case "*":return valid(a*b)
      case "/":return valid(a/b)
      case "%":return valid(a%b)
      case "<":return Number(a<b)
      case ">":return Number(a>b)
      case "<=":return Number(a<=b)
      case ">=":return Number(a>=b)
      case "===":return Number(a===b)
      case "!==":return Number(a!==b)
      case "ceil":return Math.ceil(a)
      case "floor":return Math.floor(a)
      case "abs":return Math.abs(a)
      case "round":return Math.round(a)
      case "min":return Math.min(a,b)
      case "max":return Math.max(a,b)
      default:throw Error("Unsupported instruction.")
    }
  }
  let memory=new Map(plan.initial)
  return (values,action,onBlocked=()=>{})=>{
    const env=new Map([...plan.constants,...memory])
    plan.inputs.forEach((k,i)=>env.set(k,valid(values[i])))
    const calculate=()=>plan.steps.forEach(([k,expr])=>env.set(k,evaluate(expr,env)))
    calculate()
    if(action){
      const event=plan.events.find(row=>row[0]===action)
      if(!event)throw Error("Unknown action.")
      const [,guard,writes]=event
      if(guard!==null&&!evaluate(guard,env))onBlocked()
      else{
        // All writes read the same snapshot. Commit only after every output succeeds.
        const next=writes.map(([key,expr])=>[key,evaluate(expr,env)])
        for(const [key,value] of next)env.set(key,value)
        calculate()
        for(const [key,value] of next)memory.set(key,value)
      }
    }
    return plan.outputs.map(k=>env.get(k))
  }
}

function logicEqual(a,b){
  if(typeof a==="string"||typeof b==="string")return a===b
  return Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=Math.max(1e-10,8*Number.EPSILON*Math.max(Math.abs(a),Math.abs(b)))
}

// Fit from the task's examples. Never make up coefficients for a poor fit.
function inferLogic(inputs,checks,index,actions){
  if(actions||![1,2].includes(inputs.length)||checks.length<3)throw Error("Inference needs one or two inputs, no events and at least three examples.")
  if(inputs.length===2){
    const [x,y]=inputs
    const options=[...["+","*","min","max"].map(op=>[op,x,y]),...["-","/","%"].flatMap(op=>[[op,x,y],[op,y,x]])]
    const matches=options.filter(expr=>{
      const machine=logicEngine({inputs,initial:[],events:[],constants:[],steps:[["result",expr]],outputs:["result"]})
      try{return checks.every(c=>logicEqual(machine(c.values)[0],c.expected[index]))}catch{return false}
    })
    if(matches.length!==1)throw Error(matches.length?"Several operations fit. Add a distinguishing example.":"No supported two-input rule fits these examples.")
    return matches[0]
  }
  const points=checks.map(c=>[c.values[0],c.expected[index]])
  // Use separated points for the fit. Require a fourth distinct point to
  // check any quadratic, then validate all examples with the export engine.
  points.sort((a,b)=>a[0]-b[0])
  const [x,y]=points[0],[last,end]=points.at(-1),key=inputs[0]
  const fits=expr=>{
    const run=logicEngine({inputs,initial:[],events:[],constants:[],steps:[["result",expr]],outputs:["result"]})
    try{return points.every(([n,v])=>logicEqual(run([n])[0],v))}catch{return false}
  }
  const slope=(end-y)/(last-x)
  const linear=["+",["*",key,slope],y-slope*x]
  if(fits(linear))return linear
  if(points.length<4)throw Error("No linear fit. Give at least four distinct examples for a quadratic rule.")
  const [mid,value]=points.slice(1,-1).reduce((a,b)=>Math.abs(a[0]-(x+last)/2)<Math.abs(b[0]-(x+last)/2)?a:b)
  const first=(value-y)/(mid-x)
  const second=((end-value)/(last-mid)-first)/(last-x)
  const b=first-second*(x+mid),c=y-x*(b+second*x)
  const product=["*",key,second===1?key:["*",second,key]]
  const sum=b===0?product:["+",product,["*",b,key]]
  const simple=c===0?sum:["+",sum,c]
  if(fits(simple))return simple
  const centered=["+",y,["*",["-",key,x],["+",first,["*",second,["-",key,mid]]]]]
  if(fits(centered))return centered
  // A change in slope must be observed at a supplied input, with two
  // independent examples on either side. Do not guess a missing breakpoint.
  const tiers=[]
  for(const [pivot,at] of points.slice(2,-2)){
    const left=(at-y)/(pivot-x),right=(end-at)/(last-pivot)
    if(logicEqual(left,right))continue
    const rate=["if",["<=",key,pivot],left,right]
    const expr=["+",at,["*",["-",key,pivot],rate]]
    if(fits(expr))tiers.push(expr)
  }
  if(tiers.length===1)return tiers[0]
  if(tiers.length>1)throw Error("Several rate changes fit. Add distinguishing examples.")
  throw Error("No consistent linear or quadratic rule or verified rate change. Include the breakpoint and two examples on each side, or supply a formula.")
}
function logicTrials({plan,checks}){
  return checks.map(({values,sequence,expected})=>{
    const step=logicEngine(plan)
    try{
      let actual=step(values)
      for(const op of sequence){
        let blocked=false
        actual=step(op.values,op.action,()=>{blocked=true})
        if(blocked!==op.blocked)throw Error(op.action+(blocked?" was unexpectedly refused.":" should have been refused."))
      }
      return {actual,pass:expected.every((v,i)=>logicEqual(v,actual[i]))}
    }catch(e){return {pass:false,error:e.message}}
  })
}
function logicRepair(build){
  const results=logicTrials(build)
  if(results.every(t=>t.pass)||build.inferred||build.plan.text)return {results}
  // Keep tests, data sources and variable references immutable. Search one local operator edit.
  const groups=[["+","-","*","/","%"],["min","max"],["ceil","floor","round"],["<","<=",">",">=","===","!=="]]
  const plan=JSON.parse(JSON.stringify(build.plan)),hits=[]
  const work=build.checks.reduce((n,c)=>n+1+c.sequence.length*2,0)*JSON.stringify([plan.steps,plan.events]).length
  if(work>50000)return {results,reason:"Automatic repair would be too expensive. Split the task or correct the failing rule manually."}
  let tried=0
  const visit=(node,label)=>{
    if(!Array.isArray(node)||hits.length>1||tried>=160)return
    const old=node[0]
    for(const op of groups.find(g=>g.includes(old))||[]){
      if(op===old)continue
      if(++tried>160)break
      node[0]=op
      if(logicTrials({...build,plan}).every(t=>t.pass))hits.push({plan:JSON.parse(JSON.stringify(plan)),change:label+" · "+old+" → "+op})
      node[0]=old
      if(hits.length>1)break
    }
    for(const child of node.slice(1))visit(child,label)
  }
  const locked=new Set(build.sources.filter(([,f])=>f.formula).map(([n])=>n))
  for(const [k,expr] of plan.steps)if(!locked.has(k))visit(expr,k)
  for(const [k,,writes] of plan.events)for(const [field,expr] of writes)visit(expr,k+" → "+field)
  if(tried>=160)return {results,reason:"Repair search limit reached. Split the rules into smaller steps."}
  // A fixed base plus excess can overcharge below the breakpoint.
  // Keep the original excess term and offer proration only with direct evidence.
  if(!hits.length&&plan.inputs.length===1&&plan.steps.length===1&&!plan.events.length&&
     !build.sources.length&&build.checks.length>=5){
    const [name,expr]=plan.steps[0],key=plan.inputs[0]
    const excess=expr?.[2],cap=excess?.[1],diff=cap?.[2],pivot=diff?.[2]
    const xs=build.checks.map(c=>c.values[0])
    if(expr?.[0]==="+"&&Number.isFinite(expr[1])&&excess?.[0]==="*"&&Number.isFinite(excess[2])&&
       cap?.[0]==="max"&&cap[1]===0&&diff?.[0]==="-"&&diff[1]===key&&Number.isFinite(pivot)&&pivot>0&&
       xs.every(x=>x>=0)&&xs.includes(0)&&xs.includes(pivot)&&xs.some(x=>x>0&&x<pivot)&&xs.filter(x=>x>pivot).length>=2){
      const prorated=["*",["min",key,pivot],expr[1]/pivot]
      const candidate={...plan,steps:[[name,["+",prorated,excess]]]}
      if(logicTrials({...build,plan:candidate}).every(t=>t.pass))
        hits.push({plan:candidate,change:name+" · prorate the first "+pivot+" units instead of charging a flat base"})
    }
  }
  if(hits.length!==1)return {results,reason:hits.length?"Multiple fixes fit. Add a distinguishing example.":"No single operator correction passed every example."}
  return {results,proposal:hits[0]}
}
// Resolve each formula once in compiler order. Follow button writes backwards
// from visible outputs and refusals to account for effects across later clicks.
function logicArchitecture({plan,checks}){
  const {inputs,initial,steps,events}=plan
  const sources=new Map()
  function reads(expr,set=new Set()){
    if(Array.isArray(expr)){
      for(const part of expr.slice(1))reads(part,set)
    }else if(typeof expr==="string"){
      for(const key of sources.get(expr)||[expr])set.add(key)
    }
    return set
  }
  const live=new Set()
  for(const [key,expr] of steps){
    const deps=reads(expr)
    sources.set(key,deps)
    if(plan.outputs.includes(key))for(const field of deps)live.add(field)
  }
  const actions=events.map(([key,guard,writes])=>{
    const needs=reads(guard)
    for(const field of needs)live.add(field)
    const changes=writes.map(([target,expr])=>{
      const deps=reads(expr)
      for(const field of deps)needs.add(field)
      return {target,deps}
    })
    return {key,needs,changes,conditional:guard!==null}
  })
  let size
  do{
    size=live.size
    for(const {changes} of actions)for(const {target,deps} of changes)
      if(live.has(target))for(const field of deps)live.add(field)
  }while(size!==live.size)
  const list=items=>[...items].join(", ")||"none"
  const state=initial.map(([k])=>k)
  const lines=[plan.text?"Text tool · One line, up to 512 characters.":events.length?"Session app · Reset or reload clears changes.":"Calculator · Each run uses only current inputs.",
    "Remember between clicks · "+list(state),
    "Calculate in order · "+steps.map(([key])=>key).join(" → ")]
  const issues=[],tips=[]
  for(const key of [...inputs,...state])if(!live.has(key))
    issues.push(key+" never reaches an output or button condition. Connect it or remove it.")
  const exercised=new Set(),pairs=new Set()
  for(const {sequence} of checks){
    let last=""
    for(const {action,blocked} of sequence){
      exercised.add((blocked?"!":"")+action)
      if(last)pairs.add(last+" → "+action)
      if(!blocked)last=action
    }
  }
  const missing=[]
  for(const {key,needs,changes,conditional} of actions){
    const fields=changes.map(c=>c.target)
    const affected=[...sources].filter(([out,deps])=>plan.outputs.includes(out)&&fields.some(k=>deps.has(k))).map(([k])=>k)
    const linked=actions.filter(a=>fields.some(k=>a.needs.has(k)))
    lines.push(key+" reads "+list(needs)+" · updates "+list(fields)+" · affects outputs "+list(affected)+
      (linked.length?" · feeds "+list(linked.map(a=>a.key)):""))
    if(!exercised.has(key))tips.push("Test "+key+" succeeding.")
    if(conditional&&!exercised.has("!"+key))tips.push("Test !"+key+" being refused.")
    for(const next of linked){
      const pair=key+" → "+next.key
      if(!pairs.has(pair))missing.push(pair)
    }
  }
  if(missing.length)tips.push("Try linked clicks · "+missing.slice(0,6).join(", ")+(missing.length>6?" and "+(missing.length-6)+" more":""))
  if(checks.length<2)tips.push("Add "+(2-checks.length)+" more example"+(checks.length?"":"s")+" before building.")
  lines.push("Local only · No account, shared database or saved history.")
  return {issues,tips,text:[...lines,...issues.map(x=>"Fix · "+x),...tips].join("\n")}
}

function describeLogic(build){
  function fmt(e){
    if(!Array.isArray(e))return String(e)
    const [op,...children]=e,a=children.map(fmt)
    if(op==="if")return "("+a[0]+" ? "+a[1]+" : "+a[2]+")"
    return /^[a-z]+$/.test(op)?op+"("+a.join(", ")+")":"("+a.join(" "+op+" ")+")"
  }
  const p=build.plan
  return [p.title,"Inputs: "+(p.inputs.join(", ")||"none"),
    ...build.sources.map(([n,f])=>"Reference line "+f.line+(f.heading?" · "+f.heading:"")+" · "+n+" = "+f.value),
    ...p.initial.map(([n,v])=>"Start "+n+" = "+v),
    ...p.steps.map(([n,e])=>n+" = "+fmt(e)),
    ...p.events.map(([a,g,w])=>a+(g===null?"":" if "+fmt(g))+" → "+w.map(([n,e])=>n+" = "+fmt(e)).join(", ")) ,
    "Outputs: "+p.outputs.join(", ")].join("\n")
}

// Construct all user-facing strings as text nodes, even in the standalone file.
function mountLogic(root,plan,engine){
  root.replaceChildren()
  const add=(tag,text)=>{
    const node=document.createElement(tag)
    node.textContent=text
    root.append(node)
    return node
  }
  add("small","AKAI   /   LOCAL APP")
  add("h1",plan.title)
  const inputs=plan.inputs.map(key=>{
    const label=add("label",key)
    const field=document.createElement("input")
    if(plan.text){field.type="text";field.maxLength=512;field.spellcheck=false}
    else{field.type="number";field.step="any";field.required=true}
    field.autocomplete="off"
    label.append(field)
    return field
  })
  let step=engine(plan)
  function show(action){
    try{
      const values=inputs.map(input=>{
        if(plan.text)return input.value
        if(!input.value.trim()||!Number.isFinite(input.valueAsNumber)||Math.abs(input.valueAsNumber)>1e12)throw Error("Enter all inputs, up to one trillion.")
        return input.valueAsNumber
      })
      let blocked=false
      const result=step(values,action,()=>{blocked=true})
      outputs.forEach((node,i)=>node.value=String(result[i]))
      message.textContent=blocked?action+" refused. No state changed.":""
      root.dataset.step=blocked?"blocked":"ok"
    }catch(e){root.dataset.step="error";outputs.forEach(n=>n.value="");message.textContent=e.message}
  }
  if(inputs.length)add("button","Calculate").onclick=()=>show()
  for(const [key] of plan.events){
    const button=add("button",key)
    button.onclick=()=>show(key)
  }
  const message=add("p","")
  message.setAttribute("role","status")
  const outputs=plan.outputs.map(key=>{
    const label=add("label",key)
    const out=document.createElement("output");label.append(out);return out
  })
  for(const field of inputs){
    field.oninput=()=>{outputs.forEach(n=>n.value="");message.textContent=""}
    field.onkeydown=e=>{if(e.key==="Enter")show()}
  }
  const reset=()=>{
    step=engine(plan)
    inputs.forEach(n=>n.value="")
    outputs.forEach(n=>n.value="")
    message.textContent=""
    if(!inputs.length)show()
  }
  add("button","Reset").onclick=reset
  reset()
}
function logicHTML(plan){
  const model=JSON.stringify(plan).replaceAll("<","\\u003c")
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<title>Local app</title><style>
*{box-sizing:border-box}body{margin:0;padding:6vh 4vw;background:#f4f5ef;color:#151912;font:16px/1.5 system-ui}
main{max-width:580px;margin:auto;background:#fff;border:1px solid #d9dece;padding:clamp(16px,5vw,38px);border-radius:26px;box-shadow:0 14px 42px #17191910;overflow-wrap:anywhere}
h1{margin:8px 0 22px;line-height:1.16;letter-spacing:-.04em}small{font-weight:750;letter-spacing:.14em}
label{display:block;margin:14px 0;font-weight:600}input,output,button{font:inherit;padding:12px 16px;max-width:100%;border-radius:14px}
input,output{display:block;margin-top:5px;width:100%;border:1px solid #a9b29e;background:transparent;color:inherit}
output{white-space:pre-wrap;border:none;background:#eff5d8;color:#182010;font-size:22px;min-height:56px;font-variant-numeric:tabular-nums}
button{margin:6px 6px 0 0;border:0;background:#ceee19;color:#141709;font-weight:700;cursor:pointer}
button:last-child{background:#20241d;color:white}button:hover{filter:brightness(.92)}:focus-visible{outline:3px solid #62810d;outline-offset:2px}
@media(prefers-color-scheme:dark){body{background:#141414;color:#eee}main{background:#222;border-color:#555}button,output{background:#eee;color:#111}button:last-child{background:#444}}
</style><main></main><script type="application/json" id="model">${model}</script><script>
${logicEngine.toString()}
${mountLogic.toString()}
const plan=JSON.parse(document.getElementById("model").textContent)
document.title=plan.title
mountLogic(document.querySelector("main"),plan,logicEngine)
</script></html>`
}

// Exercise the rendered controls as well as the underlying formulas. This detached
// root contains only nodes created by mountLogic, never imported HTML or scripts.
function replayLogic(build){
  const root=document.createElement("div")
  mountLogic(root,build.plan,logicEngine)
  const inputs=[...root.querySelectorAll("input")],buttons=[...root.querySelectorAll("button")]
  const outputs=[...root.querySelectorAll("output")]
  if(outputs.length!==build.plan.outputs.length||inputs.length!==build.plan.inputs.length)return false
  for(const {values,sequence,expected} of build.checks){
    buttons.at(-1).click()
    inputs.forEach((field,i)=>{field.value=String(values[i]);field.dispatchEvent(new Event("input"))})
    if(values.length)buttons[0].click()
    if(root.dataset.step!=="ok")return false
    for(const op of sequence){
      const index=build.plan.events.findIndex(row=>row[0]===op.action)
      if(index<0)return false
      inputs.forEach((field,i)=>{field.value=String(op.values[i]);field.dispatchEvent(new Event("input"))})
      buttons[index+Number(values.length>0)].click()
      if(root.dataset.step!==(op.blocked?"blocked":"ok"))return false
    }
    if(!outputs.every((out,i)=>build.plan.text?out.value===expected[i]:out.value!==""&&logicEqual(Number(out.value),expected[i])))return false
  }
  return true
}

function createLogicPanel(el){
  const brief=el("logicBrief"),guide=el("logicGuide"),file=el("logicFile")
  const query=el("logicQuery"),hits=el("logicHits")
  const preview=el("logicPreview"),status=el("logicStatus"),accept=el("logicAccept")
  const apply=el("logicApply"),save=el("logicSave"),run=el("logicRun")
  let revision=0,timer,expires=0,ready=null,proposal=null
  function invalidate(){
    revision++
    ready=proposal=null
    hits.textContent=""
    preview.replaceChildren()
    el("logicArchitecture").textContent=status.textContent=el("logicPlan").textContent=el("logicTests").textContent=""
    el("logicReview").hidden=preview.hidden=apply.hidden=el("logicAcceptRow").hidden=true
    accept.checked=false;save.disabled=true;run.disabled=el("logicOutline").disabled=false
  }
  function reset(){
    clearTimeout(timer);expires=0
    query.value=brief.value=guide.value=file.value=""
    invalidate()
  }
  function expired(){
    if(expires&&Date.now()>=expires){reset();status.textContent="Temporary rules and reference cleared.";return true}
    return false
  }
  function touch(){
    clearTimeout(timer)
    expires=Date.now()+900000
    timer=setTimeout(expired,900001)
  }
  function edit(){invalidate();touch()}
  brief.oninput=guide.oninput=edit
  query.oninput=()=>{hits.textContent="";touch()}
  el("logicFind").onclick=()=>{
    if(expired()||run.disabled)return
    touch()
    try{
      const scope=localGuideSection(normalizeLogic(brief.value).split("\n").slice(1))
      const rows=searchLocalGuide(guide.value,query.value,scope)
      hits.textContent=rows.length?rows.map(r=>"Line "+r.line+(r.heading?" · "+r.heading:"")+"\n"+r.text.slice(0,400)+(r.text.length>400?"…":"")).join("\n\n"):
        "No matching passage. Check the section or try fewer terms."
    }catch(e){hits.textContent=e.message}
  }
  file.onchange=async()=>{
    const input=file.files?.[0]
    if(!input)return
    edit()
    const token=revision
    file.value=""
    guide.value=""
    if(input.size>20000||!/\.(txt|md)$/i.test(input.name)){status.textContent="Choose a .txt or .md file up to 20,000 bytes.";return}
    run.disabled=el("logicOutline").disabled=true
    try{
      const text=await input.text()
      if(token!==revision||expired())return
      if(text.includes("\0"))throw Error()
      guide.value=text
      status.textContent="Reference loaded locally. Check the values before building."
    }catch{if(token===revision)status.textContent="Could not read plain text."}
    finally{if(token===revision)run.disabled=el("logicOutline").disabled=false}
  }
  function outline(build){
    const analysis=logicArchitecture(build)
    el("logicReview").hidden=false
    el("logicArchitecture").textContent=analysis.text
    el("logicPlan").textContent=describeLogic(build)
    if(analysis.issues.length)status.textContent="Disconnected fields found. Fix the plan before exporting."
    return !analysis.issues.length
  }
  el("logicOutline").onclick=()=>{
    if(run.disabled||expired())return
    edit()
    try{
      if(outline(compileLogic(brief.value,guide.value,true)))
        status.textContent="Architecture only. Use Build and test to verify the examples."
    }catch(e){invalidate();status.textContent=e.message}
  }
  function review(build,corrected=""){
    if(!outline(build))return
    const {results,proposal:fix,reason}=logicRepair(build)
    const passed=results.filter(r=>r.pass).length
    el("logicReview").hidden=false
    el("logicPlan").textContent=describeLogic(build)+(build.inferred?"\nInferred from your examples. Other formulas could also fit.":"")
    el("logicTests").textContent=results.map((r,i)=>"Test "+(i+1)+" · "+(r.pass?"Passed":r.error||"expected "+build.checks[i].expected.join(", ")+", got "+r.actual.join(", "))).join("\n")
    status.textContent=(corrected?"Applied "+corrected+". ":"")+passed+" of "+results.length+" examples passed. "
    if(passed!==results.length){
      if(fix){
        proposal={build:{...build,plan:fix.plan},change:fix.change}
        status.textContent+="Proposed change: "+fix.change+". Only this draft will change."
        apply.hidden=false
        el("logicPlan").textContent+="\n\nProposed rules\n"+describeLogic(proposal.build)
      }else status.textContent+=reason||"Check the supplied examples."
      return
    }
    if(!replayLogic(build)){
      status.textContent="The controls did not reproduce the examples. Download blocked."
      return
    }
    mountLogic(preview,build.plan,logicEngine)
    preview.hidden=el("logicAcceptRow").hidden=false
    ready=build
    status.textContent+="Control replay passed. Try other values below."
  }
  run.onclick=()=>{
    if(run.disabled||expired())return
    edit()
    try{review(compileLogic(brief.value,guide.value))}
    catch(e){invalidate();status.textContent=e.message}
  }
  apply.onclick=()=>{
    if(!proposal||expired())return
    const {build,change}=proposal
    edit();review(build,change)
  }
  accept.onchange=()=>{save.disabled=expired()||!ready||!accept.checked}
  save.onclick=()=>{
    if(expired()||!ready||!accept.checked||!logicTrials(ready).every(t=>t.pass))return
    if(!replayLogic(ready)){
      invalidate();status.textContent="Control replay failed. Rebuild before export.";return
    }
    const url=URL.createObjectURL(new Blob([logicHTML(ready.plan)],{type:"text/html;charset=utf-8"}))
    const link=document.createElement("a")
    link.href=url;link.download="AKAI-local-app.html";link.click()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
  el("logicClear").onclick=reset
  for(const event of ["input","click"])preview.addEventListener(event,()=>{if(ready&&!expired())touch()})
  window.addEventListener("focus",expired)
  window.addEventListener("pagehide",reset)
  function fromChat(text){
    if(brief.value||guide.value||file.files?.length||run.disabled)return false
    brief.value=text
    edit()
    run.onclick()
    return true
  }
  return {fromChat,reset,get progress(){
    if(expired())return ""
    return ready?ready.checks.length+" examples passed · "+(accept.checked?"review accepted":"review pending"):proposal?"correction pending":brief.value?"draft · not verified":""
  },get dirty(){return !!(brief.value||guide.value||query.value)}}
}
