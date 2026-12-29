// All source is data. Only these operations run, in a disposable worker.
importScripts("./acorn.min.js?v=1")
const scalar=x=>x===null||typeof x==="boolean"||Number.isFinite(x)||typeof x==="string"&&x.length<=256
function requireForm(ok){if(!ok)throw Error("Unsupported syntax. Use a pure solve(data) with simple expressions, an array filter or a single counting loop.")}
function buildSolve(source,repository=false){
  requireForm(typeof source==="string"&&source.length<=12000)
  const body=acorn.parse(source,{ecmaVersion:2023}).body,fn=body[0],guards=[]
  requireForm(body.length===1&&fn.type==="FunctionDeclaration"&&fn.id&&!fn.async&&!fn.generator&&fn.params.length===1&&fn.params[0].type==="Identifier")
  const parameter=fn.params[0].name
  requireForm(repository?!["Number","Array","arguments","eval"].includes(parameter)&&!["Number","Array"].includes(fn.id.name):fn.id.name==="solve"&&parameter==="data")
  const names=new Set([parameter])
  const ops=new Map([["===", (a,b)=>a===b],["!==",(a,b)=>a!==b],["<",(a,b)=>a<b],["<=",(a,b)=>a<=b],[">",(a,b)=>a>b],[">=",(a,b)=>a>=b],["+",(a,b)=>a+b],["-",(a,b)=>a-b],["*",(a,b)=>a*b],["%",(a,b)=>a%b],["/",(a,b)=>a/b]])
  const id=(n,name)=>n?.type==="Identifier"&&n.name===name
  const member=(n,k)=>n?.type==="MemberExpression"&&!n.computed&&id(n.property,k)
  const declare=n=>{
    requireForm(n?.type==="Identifier"&&!names.has(n.name)&&!["Array","Number","solve","arguments"].includes(n.name))
    names.add(n.name)
    return n.name
  }
  function expr(n,depth=0){
    requireForm(n&&depth<24)
    const sub=x=>expr(x,depth+1)
    if(n.type==="Literal"&&scalar(n.value))return ()=>n.value
    if(n.type==="Identifier"&&names.has(n.name))return env=>env.get(n.name)
    if(n.type==="BinaryExpression"&&ops.has(n.operator)){
      if(n.operator==="==="&&n.left.operator==="typeof"&&n.left.argument?.type==="Identifier"&&n.right.value==="number")
        guards.push({start:n.start,end:n.end,key:n.left.argument.name})
      const left=sub(n.left),right=sub(n.right),op=ops.get(n.operator)
      return env=>op(left(env),right(env))
    }
    if(n.type==="LogicalExpression"&&["&&","||"].includes(n.operator)){
      const a=sub(n.left),b=sub(n.right)
      return env=>n.operator==="&&"?a(env)&&b(env):a(env)||b(env)
    }
    if(n.type==="ConditionalExpression"){
      const test=sub(n.test),a=sub(n.consequent),b=sub(n.alternate)
      return env=>test(env)?a(env):b(env)
    }
    if(n.type==="UnaryExpression"&&["!","-","typeof"].includes(n.operator)){
      const a=sub(n.argument)
      return env=>n.operator==="!"?!a(env):n.operator==="-"?-a(env):typeof a(env)
    }
    if(n.type==="CallExpression"&&n.arguments.length===1){
      const c=n.callee,arg=sub(n.arguments[0])
      if(member(c,"isArray")&&id(c.object,"Array"))return env=>Array.isArray(arg(env))
      if(id(c.object,"Number"))for(const k of ["isFinite","isInteger","isSafeInteger"])
        if(member(c,k))return env=>Number[k](arg(env))
    }
    if(member(n,"length")){
      if(id(n.object,parameter))return env=>env.get(parameter).length
      const call=n.object
      requireForm(depth<=2&&call.type==="CallExpression"&&member(call.callee,"filter")&&id(call.callee.object,parameter)&&call.arguments.length===1)
      const arrow=call.arguments[0]
      requireForm(arrow.type==="ArrowFunctionExpression"&&!arrow.async&&arrow.params.length===1)
      const key=declare(arrow.params[0]),predicate=sub(arrow.body)
      names.delete(key)
      return env=>env.get(parameter).filter(x=>predicate(env.set(key,x))).length
    }
    requireForm(false)
  }
  const stmts=fn.body.body.slice()
  const single=n=>n?.type==="BlockStatement"&&n.body.length===1?n.body[0]:n
  let early
  if(stmts[0]?.type==="IfStatement"){
    const s=stmts.shift(),ret=single(s.consequent)
    requireForm(!s.alternate&&ret?.type==="ReturnStatement")
    early={test:expr(s.test),value:expr(ret.argument)}
  }
  const ret=stmts.pop()
  requireForm(ret?.type==="ReturnStatement")
  let loop
  function variable(n){
    requireForm(n?.type==="VariableDeclaration"&&n.declarations.length===1)
    return n.declarations[0]
  }
  if(stmts.length){
    requireForm(stmts[0].kind!=="const")
    const count=variable(stmts.shift()),key=declare(count.id),s=stmts.shift()
    requireForm(!stmts.length&&count.init?.value===0&&s)
    const lines=s.body?.type==="BlockStatement"?s.body.body.slice():[s.body]
    let item
    if(s.type==="ForOfStatement"){
      requireForm(!s.await&&id(s.right,parameter)&&["let","const","var"].includes(s.left.kind))
      item=declare(variable(s.left).id)
    }else{
      requireForm(s.type==="ForStatement"&&s.init?.kind!=="const")
      const i=variable(s.init),index=declare(i.id)
      requireForm(i.init?.value===0&&s.test?.operator==="<"&&id(s.test.left,index)&&member(s.test.right,"length")&&id(s.test.right.object,parameter)&&s.update?.operator==="++"&&id(s.update.argument,index))
      const local=variable(lines.shift())
      requireForm(local.init?.type==="MemberExpression"&&local.init.computed&&id(local.init.object,parameter)&&id(local.init.property,index))
      item=declare(local.id)
      names.delete(index)
    }
    const branch=lines[0],inc=single(branch?.consequent)?.expression
    requireForm(lines.length===1&&branch.type==="IfStatement"&&!branch.alternate&&
      (inc?.operator==="++"&&id(inc.argument,key)||inc?.operator==="+="&&id(inc.left,key)&&inc.right.value===1))
    const test=expr(branch.test)
    names.delete(item)
    loop=env=>{
      const data=env.get(parameter)
      if(!Array.isArray(data))throw Error()
      env.set(key,0)
      for(const x of data)if(test(env.set(item,x)))env.set(key,env.get(key)+1)
    }
  }
  const output=expr(ret.argument)
  return {guards,run(data){
    const env=new Map([[parameter,data]])
    if(early?.test(env))return early.value(env)
    if(loop)loop(env)
    return output(env)
  }}
}
function compareSolve(source,cases,repository=false){
  if(!Array.isArray(cases)||!cases.length||cases.length>32||cases.some(c=>!c||!scalar(c.expected)||!(scalar(c.input)||Array.isArray(c.input)&&c.input.length<=128&&c.input.every(scalar))))
    throw Error("Use 1–32 cases. Inputs must be scalars or flat arrays of up to 128 scalars. Expected results must be scalars. Strings may contain up to 256 characters.")
  function test(program){
    return cases.map(({input,expected})=>{
      try{
        const actual=program.run(input)
        if(!scalar(actual))throw Error()
        return {actual,expected,ok:actual===expected}
      }catch{return {error:true,expected,ok:false}}
    })
  }
  const program=buildSolve(source,repository),rows=test(program)
  if(repository)return {rows}
  const result={rows}
  const fractional=rows.some((r,i)=>!r.ok&&Array.isArray(cases[i].input)&&cases[i].input.some(v=>Number.isFinite(v)&&!Number.isInteger(v)))
  if(fractional&&program.guards.length===1){
    const g=program.guards[0]
    const fixed=source.slice(0,g.start)+"Number.isInteger("+g.key+")"+source.slice(g.end)
    const after=test(buildSolve(fixed))
    if(after.every(r=>r.ok))Object.assign(result,{fixed,after})
  }
  return result
}
// Evaluate the two original drafts and any narrow correction against an independent browser oracle.
function auditFetchDrafts(inputs){
  if(!Array.isArray(inputs)||inputs.length!==2)throw Error("Expected two drafts.")
  const checks=Array.from({length:400},(_,i)=>({input:200+i,expected:new Response(null,{status:200+i}).ok}))
  const scores=[]
  function score(name,source,property=false){
    let program
    if(!property){
      try{program=buildSolve(source)}catch{return null}
    }
    let passed=0,firstFailure=null,sample=0
    for(const {input,expected} of checks){
      let actual
      try{actual=property?input.ok:program.run(input)}catch{return null}
      if(actual===expected){
        passed++
        if([200,201,204,206,226,250,299,300,301,304,400,401,404,429,500,503].includes(input))sample++
      }else if(firstFailure===null)firstFailure=input
    }
    const result={name,source,passed,firstFailure,sample}
    scores.push(result)
    return result
  }
  for(const [i,source] of inputs.entries()){
    if(typeof source!=="string"||!source||source.length>12000)continue
    const name=i?"With note":"Baseline"
    const property=/^\s*function\s+solve\s*\(\s*data\s*\)\s*\{\s*return[ \t]+data\s*\.\s*ok\s*;?\s*\}\s*;?\s*$/.test(source)
    score(name,source,property)
  }
  const failed=scores.filter(s=>s.passed!==checks.length)
  if(failed.length){
    const property=failed.some(s=>/data\s*\.\s*ok/.test(s.source))
    const name=property?"Local correction of data.ok":"Local replacement using the reviewed status range"
    score(name,"function solve(data){return data >= 200 && data <= 299}")
  }
  // Earlier drafts win ties. Only a fully passing candidate can be recommended.
  const winner=scores.find(s=>s.passed===checks.length)
  return {scores,winner:winner?.name||"",total:checks.length}
}
self.onmessage=({data})=>{
  try{
    if(data.mode==="repository"){
      const cases=JSON.parse(data.cases)
      const {rows}=compareSolve(data.source,cases,true)
      const before=data.source===data.original?null:compareSolve(data.original,cases,true).rows
      return self.postMessage({rows,before})
    }
    if(data.mode==="fetch-audit")return self.postMessage(auditFetchDrafts(data.sources))
    self.postMessage(compareSolve(data.source,JSON.parse(data.cases)))
  }
  catch(e){if(data.mode==="repository"&&e.message?.startsWith("Unsupported syntax"))return self.postMessage({error:"Unsupported function. Use simple expressions, array filters or a counting loop without outside dependencies."})
    self.postMessage({error:e instanceof SyntaxError?"Check JavaScript or JSON syntax.":e.message||"Unsupported function."})}
}
