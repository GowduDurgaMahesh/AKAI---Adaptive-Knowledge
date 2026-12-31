// All source is data. Only these operations run, in a disposable worker.
importScripts("./acorn.min.js?v=1")
const scalar=x=>x===null||typeof x==="boolean"||Number.isFinite(x)||typeof x==="string"&&x.length<=256
function requireForm(ok){if(!ok)throw Error("Unsupported syntax. Use a pure solve(data) with simple expressions, an array filter or a single counting loop.")}
function buildSolve(source,repository=false,link=null,observe=null){
  requireForm(typeof source==="string"&&source.length<=12000)
  const body=acorn.parse(source,{ecmaVersion:2023}).body,fn=body[0],guards=[]
  requireForm(body.length===1&&fn.type==="FunctionDeclaration"&&fn.id&&!fn.async&&!fn.generator&&fn.params.length===1&&fn.params[0].type==="Identifier")
  const parameter=fn.params[0].name
  requireForm(repository?!["Number","Array","Math","arguments","eval"].includes(parameter)&&!["Number","Array","Math"].includes(fn.id.name):fn.id.name==="solve"&&parameter==="data")
  const names=new Set([parameter])
  const ops=new Map([["===", (a,b)=>a===b],["!==",(a,b)=>a!==b],["<",(a,b)=>a<b],["<=",(a,b)=>a<=b],[">",(a,b)=>a>b],[">=",(a,b)=>a>=b],["+",(a,b)=>a+b],["-",(a,b)=>a-b],["*",(a,b)=>a*b],["%",(a,b)=>a%b],["/",(a,b)=>a/b]])
  const id=(n,name)=>n?.type==="Identifier"&&n.name===name
  const member=(n,k)=>n?.type==="MemberExpression"&&!n.computed&&id(n.property,k)
  const declare=n=>{
    requireForm(n?.type==="Identifier"&&!names.has(n.name)&&!["Array","Number","Math","solve","arguments"].includes(n.name))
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
    // Only direct two-operand min/max in drafts and linked modules. Never resolve a caller-supplied method.
    if((!repository||link)&&n.type==="CallExpression"&&n.arguments.length===2&&id(n.callee.object,"Math")){
      const c=n.callee
      requireForm(!names.has("Math")&&(member(c,"min")||member(c,"max")))
      const operation=member(c,"min")?Math.min:Math.max
      const left=sub(n.arguments[0]),right=sub(n.arguments[1])
      return env=>{
        const a=left(env),b=right(env)
        if(observe&&Number.isFinite(a)&&Number.isFinite(b))observe(c.property.start)
        return operation(a,b)
      }
    }
    if(n.type==="CallExpression"&&n.arguments.length===1){
      const c=n.callee,arg=sub(n.arguments[0])
      if(link&&c.type==="Identifier"&&!names.has(c.name)){
        const invoke=link(c.name)
        return env=>invoke(arg(env))
      }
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
function scoreCases(program,cases){
  if(!Array.isArray(cases)||!cases.length||cases.length>32||cases.some(c=>!c||!scalar(c.expected)||!(scalar(c.input)||Array.isArray(c.input)&&c.input.length<=128&&c.input.every(scalar))))
    throw Error("Use 1–32 cases. Inputs must be scalars or flat arrays of up to 128 scalars. Expected results must be scalars. Strings may contain up to 256 characters.")
  return cases.map(({input,expected})=>{
      try{
        const actual=program.run(input)
        if(!scalar(actual))throw Error()
        return {actual,expected,ok:actual===expected}
      }catch{return {error:true,expected,ok:false}}
    })
}
function compareSolve(source,cases,repository=false){
  const program=buildSolve(source,repository),rows=scoreCases(program,cases)
  if(repository)return {rows}
  const result={rows}
  const fractional=rows.some((r,i)=>!r.ok&&Array.isArray(cases[i].input)&&cases[i].input.some(v=>Number.isFinite(v)&&!Number.isInteger(v)))
  if(fractional&&program.guards.length===1){
    const g=program.guards[0]
    const fixed=source.slice(0,g.start)+"Number.isInteger("+g.key+")"+source.slice(g.end)
    const after=scoreCases(buildSolve(fixed),cases)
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
// Parse selected ES modules as data. No native imports, filesystem or network.
function checkModules(files,entry,cases){
  if(!Array.isArray(files)||files.length>16)throw Error("Select at most 16 files.")
  const sources=new Map(),modules=new Map(),loading=new Set(),compiled=new Map(),building=new Set()
  for(const {path,text} of files){
    if(typeof text!=="string"||text.length>250000||sources.has(path))throw Error("Invalid file selection.")
    sources.set(path,text)
  }
  function resolve(path,spec){
    if(!/^\.{1,2}\//.test(spec)||/[\\?#%]/.test(spec))throw Error(path+" · Only relative JavaScript imports are supported.")
    const parts=path.split("/").slice(0,-1)
    for(const part of spec.split("/")){
      if(part===".."){
        if(!parts.length)throw Error("Import leaves the repository.")
        parts.pop()
      }else if(part&&part!==".")parts.push(part)
    }
    const base=parts.join("/")
    const matches=["",".js",".mjs","/index.js","/index.mjs"].map(s=>base+s).filter(p=>sources.has(p))
    if(!matches.length)throw Error(path+" · Select the dependency "+spec+" and analyze again.")
    if(matches.length!==1)throw Error(path+" · Ambiguous import "+spec+". Select only its intended target.")
    return matches[0]
  }
  function load(path){
    if(loading.has(path))throw Error(path+" · Circular import. Check modules separately.")
    if(modules.has(path))return modules.get(path)
    if(!sources.has(path)||!(/\.m?js$/.test(path)))throw Error("Select JavaScript ES modules (.js or .mjs).")
    loading.add(path)
    const source=sources.get(path),defs=new Map(),imports=new Map(),exports=new Map()
    const mod={path,defs,imports,exports}
    let body
    try{body=acorn.parse(source,{sourceType:"module",ecmaVersion:2023,allowHashBang:true}).body}
    catch{throw Error(path+" · Cannot parse module. Check syntax.")}
    for(const stmt of body){
      if(stmt.type==="EmptyStatement"||stmt.directive)continue
      if(stmt.type==="ImportDeclaration"){
        if(!stmt.specifiers.length)throw Error(path+" · Side-effect imports are unsupported.")
        const target=load(resolve(path,stmt.source.value))
        for(const binding of stmt.specifiers){
          const key=binding.type==="ImportDefaultSpecifier"?"default":binding.imported?.name
          if(!key||!target.exports.has(key))throw Error(target.path+" · Missing or unsupported export "+(key||"namespace")+".")
          imports.set(binding.local.name,{mod:target,name:target.exports.get(key)})
        }
        continue
      }
      if(stmt.type==="ExportNamedDeclaration"&&!stmt.source&&!stmt.declaration){
        for(const item of stmt.specifiers)exports.set(item.exported.name,item.local.name)
        continue
      }
      const fn=stmt.type.startsWith("Export")?stmt.declaration:stmt
      if(fn?.type!=="FunctionDeclaration"||!fn.id)throw Error(path+" · Use only imports and named function declarations. Top-level logic is unsupported.")
      const name=fn.id.name
      defs.set(name,source.slice(fn.start,fn.end))
      if(stmt!==fn)exports.set(stmt.type==="ExportDefaultDeclaration"?"default":name,name)
    }
    for(const key of ["Array","Number","Math"])if(imports.has(key)||defs.has(key))throw Error(path+" · Shadowed built-in is unsupported.")
    loading.delete(path);modules.set(path,mod)
    return mod
  }
  let budget=0
  const trace=[],calls=[]
  function compile(mod,name){
    const key=JSON.stringify([mod.path,name])
    if(compiled.has(key))return compiled.get(key)
    if(building.has(key)||building.size>=24)throw Error(mod.path+" · Recursive or deep calls are unsupported.")
    building.add(key)
    const ref=mod.imports.get(name)
    let invoke
    if(ref)invoke=compile(ref.mod,ref.name)
    else{
      if(!mod.defs.has(name))throw Error(mod.path+" · Unresolved function "+name+".")
      trace.push(mod.path+" · "+name)
      let program
      try{program=buildSolve(mod.defs.get(name),true,other=>compile(mod,other),offset=>calls.at(-1).add(JSON.stringify([mod.path,name,offset])))}
      catch(e){
        if(e.message.startsWith("Unsupported syntax"))throw Error(mod.path+" · Unsupported function "+name+".")
        throw e
      }
      invoke=value=>{
        calls.at(-1).add(key)
        if(--budget<0)throw Error("Call limit")
        const result=program.run(value)
        if(!scalar(result))throw Error("Expected scalar")
        return result
      }
    }
    building.delete(key);compiled.set(key,invoke)
    return invoke
  }
  const run=compile(load(entry.path),entry.name)
  const rows=scoreCases({run(input){budget=1024;calls.push(new Set());return run(input)}},cases)
  return {rows,trace,modules:modules.size,calls:calls.map(set=>[...set])}
}

// Try numeric edits only in functions reached by a failed case.
// Reinterpret each candidate against the entire original input set.
function diagnoseModules(data,cases,result){
  const failures=result.rows.flatMap((row,i)=>row.ok?[]:[i])
  const reached=new Set(failures.flatMap(i=>result.calls[i]))
  const controls=new Set(result.rows.flatMap((row,i)=>row.ok?result.calls[i]:[]))
  const changed=[]
  let missingControl=false
  if(failures.length){
    for(const file of data.files){
      if(!/\.m?js$/.test(file.path))continue
      if(![...reached].some(key=>JSON.parse(key)[0]===file.path))continue
      const body=acorn.parse(file.text,{ecmaVersion:2023,sourceType:"module",locations:true,allowHashBang:true}).body
      for(const stmt of body){
        const fn=stmt.declaration||stmt
        if(fn.type!=="FunctionDeclaration"||!reached.has(JSON.stringify([file.path,fn.id.name])))continue
        const queue=[fn.body]
        while(queue.length){
          const n=queue.pop()
          const c=n.callee
          if(n.type==="CallExpression"&&n.arguments.length===2&&c.type==="MemberExpression"&&!c.computed&&
             c.object.type==="Identifier"&&c.object.name==="Math"&&["min","max"].includes(c.property.name)){
            const p=c.property,key=JSON.stringify([file.path,fn.id.name,p.start-fn.start])
            if(reached.has(key)&&file.text.slice(p.start,p.end)===p.name){
              if(!controls.has(key))missingControl=true
              else changed.push({path:file.path,start:p.start,end:p.end,line:p.loc.start.line,
                before:p.name,after:p.name==="min"?"max":"min",why:"Check whether this formula needs a lower or upper limit."})
            }
          }
          if(n.type==="BinaryExpression"&&["<","<=",">",">=","+","-"].includes(n.operator)&&
             (Number.isFinite(n.left.value)||Number.isFinite(n.right.value))){
            const mid=file.text.slice(n.left.end,n.right.start)
            if(/^\s*(?:[<>]=?|[+-])\s*$/.test(mid)){
              const swap={"+":"-","-":"+"}[n.operator]
              const start=n.left.end+mid.indexOf(n.operator)
              changed.push({path:file.path,start,end:start+n.operator.length,line:n.left.loc.end.line+(mid.slice(0,mid.indexOf(n.operator)).match(/\n/g)||[]).length,
                before:n.operator,after:swap||(n.operator.length===1?n.operator+"=":n.operator[0]),why:swap?"Check the sign of this adjustment.":"Check whether this numeric boundary should include equality."})
            }
          }
          for(const child of Object.values(n)){
            if(Array.isArray(child)){for(const item of child)if(item?.type)queue.push(item)}
            else if(child?.type)queue.push(child)
          }
        }
      }
    }
  }
  const tests=[]
  const candidates=[...data.edits,...changed]
  for(const [i,edit] of candidates.slice(0,20).entries()){
    const file=data.files.find(f=>f.path===edit.path)
    if(!file||file.text.slice(edit.start,edit.end)!==edit.before)continue
    const next=data.files.map(f=>f!==file?f:{...f,text:f.text.slice(0,edit.start)+edit.after+f.text.slice(edit.end)})
    let rows
    try{rows=checkModules(next,data.entry,cases).rows}catch{continue}
    const fixed=failures.filter(k=>rows[k].ok).map(k=>k+1)
    const lost=rows.flatMap((r,k)=>!r.ok&&result.rows[k].ok?[k+1]:[])
    const enough=new Set(cases.map(c=>JSON.stringify(c.input))).size>=2&&result.rows.some(r=>r.ok)
    const ok=enough&&fixed.length>0&&rows.every(r=>r.ok)
    const text="Linked cases · "+result.rows.filter(r=>r.ok).length+"/"+cases.length+" → "+rows.filter(r=>r.ok).length+"/"+cases.length+
      (fixed.length?" · fixed "+fixed.join(", "):"")+(lost.length?" · Regression in "+lost.join(", "):"")+
      (!enough?" · Include two distinct inputs with a passing control.":"")
    if(i<data.edits.length||fixed.length)tests.push({index:i,edit,ok,text})
  }
  // Prefer the smallest complete repair. Never approve a partial search.
  let limited=candidates.length>20
  for(const size of [2,3]){
    if(limited||tests.some(t=>t.ok)||failures.length<size||!result.rows.some(r=>r.ok)||
      new Set(cases.map(c=>JSON.stringify(c.input))).size<=size)break
    const groups=[]
    function choose(start,parts){
      if(parts.length===size){groups.push(parts);return}
      for(let i=start;i<changed.length&&groups.length<=40;i++){
        if(!parts.some(e=>e.path===changed[i].path))choose(i+1,[...parts,changed[i]])
      }
    }
    choose(0,[])
    if(groups.length>40){limited=true;break}
    for(const [i,parts] of groups.entries()){
      const next=data.files.map(file=>{
        const e=parts.find(p=>p.path===file.path)
        return e?{...file,text:file.text.slice(0,e.start)+e.after+file.text.slice(e.end)}:file
      })
      try{
        const rows=checkModules(next,data.entry,cases).rows
        if(rows.every(r=>r.ok)){
          tests.push({index:candidates.length+i,edit:{...parts[0],parts},ok:true,
            text:(size===2?"Two":"Three")+" files · "+(rows.length-failures.length)+"/"+rows.length+" → "+rows.length+"/"+rows.length+" · fixed "+failures.map(k=>k+1).join(", ")})
        }
      }catch{ /* unsupported combinations cannot be approved */ }
    }
  }
  const winners=tests.filter(t=>t.ok)
  if(winners.length>1||candidates.length>20){
    for(const t of winners){t.ok=false;t.text+=winners.length>1?" · Multiple fixes fit. Add distinguishing cases.":" · Too many candidates. Narrow the selection."}
  }
  return {tests,limited,failures,missingControl}
}

self.onmessage=({data})=>{
  try{
    if(data.mode==="modules"){
      const cases=JSON.parse(data.cases)
      const result=checkModules(data.files,data.entry,cases)
      if(data.edits)result.diagnosis=diagnoseModules(data,cases,result)
      result.calls=result.calls.map(keys=>keys.filter(key=>JSON.parse(key).length===2))
      if(data.baseline){
        try{result.before=checkModules(data.baseline,data.entry,cases).rows}
        catch{result.baselineError=true}
      }
      return self.postMessage(result)
    }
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
