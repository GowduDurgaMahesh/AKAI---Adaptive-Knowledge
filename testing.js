// Inspect text only. Never mount markup, load links, or run a project script.
function inspectProject(files,design){
  const rows=[]
  function add(file,name,ok,hint,line=1,soft=false){
    rows.push({file,name,state:ok?"Pass":soft?"Review":"Fail",hint:ok?"":hint,line})
  }
  const behavior=behaviorPlan(design)
  const game=behavior.kind==="race"?projectSource(design):null
  if(behavior.reason)add("app.js","Unsupported behavior",false,behavior.reason)
  const ready=new Set()
  for(const file of projectFiles){
    const ok=typeof files[file]==="string"&&!!files[file].trim()&&files[file].length<=100000
    add(file,"Source available",ok,"Generate this file or add up to 100,000 characters.")
    if(ok)ready.add(file)
  }
  const html=files["index.html"],css=files["style.css"]
  if(ready.has("index.html")){
    const expected=projectSource(design)["index.html"]
    const dataTag=/<script\s+type=["']application\/json["']\s+id=["']design-data["']\s*>([\s\S]*?)<\/script>/i
    const read=text=>{
      try{return JSON.parse(text.match(dataTag)[1])}catch{return null}
    }
    const data=read(html),ref=read(expected)
    const shell=text=>text.replace(dataTag,"@screens").replace(/>\s+</g,"><").trim()
    add("index.html","HTML template",shell(html)===shell(expected),"Markup differs from the generator. Check the viewport, app container and script order.",1,true)
    const clean=html.replace(/<!--[\s\S]*?-->/g,"").replace(dataTag,"")
    const containers=/<main\s+id=["']app["']/i.test(clean)&&/<p\s+id=["']status["']/i.test(clean)
    const rules=clean.search(/<script\s+src=["'](?:\.\/)?rules\.js["']\s+defer\s*>/i)
    const app=clean.search(/<script\s+src=["'](?:\.\/)?app\.js["']\s+defer\s*>/i)
    add("index.html","Page wiring",containers&&rules>=0&&app>rules&&/<link\s+rel=["']stylesheet["']\s+href=["'](?:\.\/)?style\.css["']\s*\/?>/i.test(clean),"Restore the app and status elements, style.css and deferred rules.js before app.js in the generated format.")
    const line=html.slice(0,Math.max(0,html.search(dataTag))).split("\n").length
    const screens=data?.screens
    let good=Array.isArray(screens)&&screens.length>=2&&screens.length<=8
    const seen=new Set()
    let n=0
    while(good&&!seen.has(n)){
      seen.add(n)
      const next=screens[n]?.next
      good=Number.isInteger(next)&&next>=0&&next<screens.length&&next!==n
      n=next
    }
    add("index.html","Screen navigation",good&&seen.size===screens.length,"Check the design-data JSON. Each next must point to another screen and every screen must be reachable from the first.",line)
    const match=good&&JSON.stringify(data.conditions)===JSON.stringify(ref.conditions)&&JSON.stringify(data.cart)===JSON.stringify(ref.cart)&&JSON.stringify(data.race)===JSON.stringify(ref.race)&&data.brand===ref.brand&&data.library===ref.library&&screens.length===ref.screens.length&&ref.screens.every((s,i)=>{
      const actual=screens[i]
      return Object.keys(s).every(k=>k==="items"
        ?Array.isArray(actual.items)&&s.items.length===actual.items.length&&s.items.every((item,j)=>item===actual.items[j])
        :s[k]===actual[k])
    })
    add("index.html","Approved design",match,"Screen data differs from the approved design. Compare the JSON or regenerate index.html.",line)
  }
  if(game&&ready.has("style.css"))add("style.css","Game board layout source",css===game["style.css"],"Restore the supported board layout before running the game test.")
  if(ready.has("style.css")){
    const issue=cssBalance(css)
    add("style.css","CSS delimiters",!issue,"Match closing brackets, quotes and comments near this line.",issue||1)
    const plain=css.replace(/\/\*[\s\S]*?\*\//g,"")
    add("style.css","Keyboard focus style",/:focus(?:-visible)?\b/.test(plain),"Check visible keyboard focus on buttons and fields.",1,true)
    add("style.css","Responsive layout hints",/@media\b|flex-wrap\s*:\s*wrap|\b(?:clamp|minmax)\(/i.test(plain),"Check the layout at narrow widths. No common responsive pattern found.",1,true)
  }
  for(const file of ["app.js","rules.js"]){
    if(!ready.has(file))continue
    let tree
    try{
      tree=acorn.parse(files[file],{ecmaVersion:2023,sourceType:"script",locations:true})
    }catch(error){
      const loc=error.loc
      add(file,"JavaScript syntax",false,loc?"Check the expression or delimiter at column "+(loc.column+1)+".":"Parser unavailable or source too complex. Simplify or reload.",loc?.line||1,!loc)
      continue
    }
    add(file,"JavaScript syntax",true)
    if(behavior.kind==="workflow"||behavior.kind==="cart"){
      add(file,behavior.kind==="cart"?"Cart logic":"Workflow logic",files[file]===projectSource(design)[file]||files[file]===projectSource(design,true)[file],"Regenerate the controller and rules before testing.")
      continue
    }
    if(game){
      add(file,file==="app.js"?"Game controller":"Game rules",files[file]===game[file],"This game requires verified move and win logic. Regenerate this file or review it independently.")
      continue
    }
    if(file==="app.js"){
      const stack=[tree]
      let usesData=false,usesRules=false
      while(stack.length){
        const node=stack.pop()
        if(node.type==="Literal"&&node.value==="design-data")usesData=true
        if(node.type==="CallExpression"&&node.callee?.name==="decide")usesRules=true
        for(const v of Object.values(node)){
          if(Array.isArray(v)){for(const x of v)if(x?.type)stack.push(x)}
          else if(v?.type)stack.push(v)
        }
      }
      add(file,"Design and rules references",usesData&&usesRules,"Check that app.js reads design-data and calls decide before applying an action.",1,true)
    }else{
      const fn=tree.body.find(x=>x.type==="FunctionDeclaration"&&x.id?.name==="decide")
      const valid=fn&&!fn.async&&!fn.generator&&fn.params.length===1
      add(file,"Rules entry point",valid,"Provide one synchronous function decide(input) that returns allowed and message.")
      if(valid){
        const cases=readDecisionTable(tree,fn)
        add(file,"Decision table format",!!cases,"Custom logic needs manual review. Only simple action and active guards with literal results can be checked.",fn.loc.start.line,true)
        if(cases)for(const row of cases){
          const expected=row.action==="checkout"?!row.active:row.action==="return"?row.active:true
          add(file,row.action+" · "+(row.active?"active":"inactive"),row.allowed===expected,"Expected "+(expected?"allow":"block")+" for this default rule. Check the matching return.",row.line,row.action==="continue")
        }
      }
    }
  }
  if(!game)rows.push(...projectLinks(files,design).findings)
  return rows
}

function cssBalance(css){
  const pairs={"{":"}","[":"]","(":")"},stack=[]
  let line=1,start=0,quote=""
  for(let i=0;i<css.length;i++){
    const c=css[i],next=css[i+1]
    if(c==="\n")line++
    if(quote==="/*"){
      if(c==="*"&&next==="/"){quote="";i++}
    }else if(c==="\\"){if(next==="\n")line++;i++}
    else if(quote){if(c===quote)quote=""}
    else if(c==="/"&&next==="*"){quote="/*";start=line;i++}
    else if(c==="'"||c==='"'){quote=c;start=line}
    else if(pairs[c])stack.push([pairs[c],line])
    else if("}])".includes(c)&&stack.pop()?.[0]!==c)return line
  }
  return quote?start:stack.at(-1)?.[1]
}

// Match only literal return records and a small set of boolean conditions.
// Unsupported syntax never counts as a verified decision.
function readDecisionTable(tree,fn){
  if(tree.body.length!==1||fn.params[0].type!=="Identifier")return null
  const name=fn.params[0].name
  const rows=[]
  for(const action of ["checkout","return","continue"])for(const active of [false,true])rows.push({action,active})
  function term(node,row,depth=0){
    if(depth>12)throw Error()
    const sub=n=>term(n,row,depth+1)
    if(node.type==="Literal"&&["string","boolean"].includes(typeof node.value))return node.value
    if(node.type==="MemberExpression"&&!node.computed&&node.object.type==="Identifier"&&node.object.name===name&&["action","active"].includes(node.property.name))return row[node.property.name]
    if(node.type==="UnaryExpression"&&node.operator==="!")return !sub(node.argument)
    if(["BinaryExpression","LogicalExpression"].includes(node.type)){
      const a=sub(node.left),b=sub(node.right)
      if(node.operator==="===")return a===b
      if(node.operator==="!==")return a!==b
      if(node.operator==="&&")return a&&b
      if(node.operator==="||")return a||b
    }
    throw Error()
  }
  try{
    for(const s of fn.body.body){
      const guard=s.type==="IfStatement"
      if(s.alternate)return null
      let ret=guard?s.consequent:s
      if(ret.type==="BlockStatement"&&ret.body.length===1)ret=ret.body[0]
      if(ret.type!=="ReturnStatement"||ret.argument?.type!=="ObjectExpression")return null
      const props=ret.argument.properties
      if(props.length!==2||props.some(p=>p.type!=="Property"||p.computed||p.kind!=="init"||p.value.type!=="Literal"))return null
      const value=key=>props.find(p=>(p.key.name??p.key.value)===key)?.value.value
      if(typeof value("allowed")!=="boolean"||typeof value("message")!=="string")return null
      const matches=rows.map(r=>!guard||term(s.test,r))
      for(const [i,r] of rows.entries())if(r.allowed===undefined&&matches[i]){
        r.allowed=value("allowed");r.line=ret.loc.start.line
      }
    }
    return rows.every(r=>r.allowed!==undefined)?rows:null
  }catch{return null}
}

function createTester(el,designer,coder,busy,open){
  let current=null, previous=null,run=0
  const counts=rows=>["Pass","Fail","Review"].map(state=>rows.filter(r=>r.state===state).length)
  const format=rows=>{
    const [pass,fail,review]=counts(rows)
    return pass+" passed · "+fail+" failed · "+review+" to review"
  }
  const reason=()=>{
    if(!designer.approved)return "Review and approve the design first."
    if(coder.stale)return "Rebuild the source for the current design in Code."
    if(coder.pending)return "Apply or discard the proposed file in Code first."
    return ""
  }
  function sync(){
    const why=reason()
    if(!designer.approved||coder.stale){
      previous=null;run=0;current=null
    }else if(current&&current.version!==coder.version){
      previous=current.rows;current=null
    }
    el("testing").disabled=busy()
    el("testStart").disabled=busy()||!!why
    el("testStart").textContent=run?"Run again":"Run checks"
    el("testGo").disabled=busy()
    el("testGo").textContent=designer.approved?"Open coding workspace":"Review design"
    el("testSave").disabled=busy()||!!why||!current
    el("testResults").hidden=!current||!!why
    if(!current){
      el("testFindings").replaceChildren()
      el("testPasses").replaceChildren()
      el("testDelta").textContent=""
    }
    el("testState").textContent=why||(current?"Run "+run+" · "+format(current.rows):previous?"Source changed. Run again to refresh the results.":"Ready to check four files. Missing files will be listed.")
  }
  function render(){
    const rows=current.rows
    const issues=el("testFindings"),passed=el("testPasses")
    issues.replaceChildren();passed.replaceChildren()
    el("testDelta").textContent=previous?"Previous run · "+format(previous):""
    for(const row of rows){
      const wrap=document.createElement("div")
      if(row.state==="Pass"){
        wrap.textContent=row.file+" · "+row.name;passed.append(wrap);continue
      }
      wrap.className="finding"+(row.state==="Fail"?" failed":"")
      const title=document.createElement("strong"),hint=document.createElement("p"),go=document.createElement("button")
      title.textContent=row.state+" · "+row.name
      hint.textContent=row.hint
      go.textContent="Open "+row.file+" · line "+row.line
      go.onclick=()=>{
        if(busy()||reason()||!current||current.version!==coder.version)return
        open("code");coder.jump(row.file,row.line)
      }
      wrap.append(title,hint,go);issues.append(wrap)
    }
    if(rows.every(r=>r.state==="Pass")){
      const message=document.createElement("strong")
      message.textContent="Static checks passed. Run the interaction test. Screen navigation alone cannot prove application behavior."
      issues.append(message)
    }
  }
  el("testGo").onclick=()=>open(designer.approved?"code":"design")
  el("testStart").onclick=()=>{
    if(busy()||reason())return
    const rows=inspectProject(coder.snapshot(),designer.value)
    if(current)previous=current.rows
    current={rows,version:coder.version,date:new Date().toISOString()}
    run++;render();sync()
    return rows
  }
  el("testSave").onclick=()=>{
    if(el("testSave").disabled||!current||current.version!==coder.version)return
    const lines=["AKAI · Static test report",current.date,"Design v"+designer.revision+" · Run "+run,format(current.rows),el("testDelta").textContent,
      "Local source checks only. No runtime, browser behavior or security certification.","",
      ...current.rows.map(r=>[r.state,r.file+(r.hint?" line "+r.line:""),r.name,r.hint].filter(Boolean).join(" · "))]
    const link=document.createElement("a")
    const url=URL.createObjectURL(new Blob([lines.join("\n")+"\n"],{type:"text/plain"}))
    link.href=url;link.download="AKAI-test-report.txt";link.click()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
  return {sync,run:el("testStart").onclick,
    get currentChecks(){return !reason()&&current?.version===coder.version?current?.rows||[]:[]}}
}

// Compare only the generated integration points. Keep source text and edit
// offsets out of the public diagnostic rows and downloadable reports.
function projectLinks(files,design){
  const findings=[],patches=new Map()
  const expected=projectSource(design)
  if(["race","cart","workflow"].includes(behaviorPlan(design).kind))return {findings,patches}
  const source=file=>typeof files[file]==="string"&&files[file].length<=100000?files[file]:""
  const html=source("index.html"),js=source("app.js"),rules=source("rules.js")
  const css=source("style.css")
  if(!html)return {findings,patches}
  const mask=s=>s.replace(/[^\r\n]/g," ")
  const markup=html.replace(/<!--[\s\S]*?-->/g,mask).replace(/(<script\b[^>]*>)([\s\S]*?)<\/script>/gi,(_,tag,body)=>tag+mask(body)+"</script>")
  const ids=new Map()
  const lineAt=(text,i)=>text.slice(0,i).split("\n").length
  const add=(file,name,line,hint,soft=false)=>{
    if(!findings.some(f=>f.file===file&&f.name===name))
      findings.push({file,name,line,hint,state:soft?"Review":"Fail"})
  }
  for(const tag of markup.matchAll(/<[a-z][^<>]*>/gi)){
    const m=tag[0].match(/\sid\s*=\s*(["'])([^"']+)\1/i)
    if(!m)continue
    if(ids.has(m[2])){
      add("index.html","Duplicate page ID",lineAt(markup,tag.index),"Use a unique ID for each element. Check the matching selectors in app.js and style.css.")
      return {findings,patches}
    }
    ids.set(m[2],tag.index)
  }
  const lineFor=id=>lineAt(markup,ids.get(id))
  const edits=new Map()
  function fix(file,start,end,value){
    if(!edits.has(file))edits.set(file,[])
    edits.get(file).push({start,end,value})
  }
  // Repair only the three asset names in an otherwise identical generated page.
  // Never rewrite custom markup, external URLs or a link to another existing file.
  const template=expected["index.html"]
  if(html!==template){
    const refs=[...markup.matchAll(/(?:href|src)="([a-zA-Z0-9_-]{1,80}\.(?:js|css))"/g)]
    const targets=["style.css","rules.js","app.js"]
    if(refs.length===targets.length&&new Set(refs.map(m=>m[1])).size===targets.length){
      let restored=html
      for(let i=refs.length-1;i>=0;i--){
        const m=refs[i],name=m[1],target=targets[i]
        if(projectFiles.includes(name)||!name.endsWith(target.slice(target.lastIndexOf("."))))continue
        const start=m.index+m[0].indexOf('"')+1
        restored=restored.slice(0,start)+target+restored.slice(start+name.length)
      }
      if(restored===template){
        for(const [i,m] of refs.entries())if(m[1]!==targets[i])
          add("index.html","Asset link · "+targets[i],lineAt(html,m.index),"Restore the generated reference to "+targets[i]+".")
        patches.set("index.html",restored)
      }
    }
  }
  // A full template line with one differing identifier is a narrow repair.
  // No global substitutions across comments, user content or unrelated lines.
  function anchor(file,text,start,end,want){
    const a=text.lastIndexOf("\n",start-1)+1,b=text.indexOf("\n",end)
    const restored=(text.slice(a,start)+want+text.slice(end,b<0?text.length:b)).trim()
    return expected[file].split("\n").some(s=>s.trim()===restored)
  }
  function tree(text){
    try{return acorn.parse(text,{ecmaVersion:2023,locations:true})}catch{return null}
  }
  const controller=js&&tree(js),policy=rules&&tree(rules)
  const entry=policy&&policy.body.find(n=>n.type==="FunctionDeclaration"&&n.id.name==="decide")
  if(controller){
    const stack=[controller]
    let calls=0,custom=false,visited=0
    const nodes=[]
    while(stack.length){
      const n=stack.pop()
      if(++visited>50000){add("app.js","Link check limit",1,"Simplify app.js and check its connections manually.",true);return {findings,patches}}
      if(n.type==="FunctionDeclaration"&&n.id?.name==="decide")custom=true
      if(n.type==="CallExpression"&&n.callee?.name==="decide")calls++
      if(["CallExpression","MemberExpression"].includes(n.type))nodes.push(n)
      for(const v of Object.values(n)){
        if(Array.isArray(v)){for(const x of v)if(x?.type)stack.push(x)}
        else if(v?.type)stack.push(v)
      }
    }
    let checked=0
    for(const n of nodes.reverse()){
      if(n.type==="CallExpression"&&n.callee.object?.name==="document"&&n.callee.property?.name==="getElementById"){
        const arg=n.arguments[0]
        if(arg?.type!=="Literal"||typeof arg.value!=="string")continue
        if(++checked>100)break
        let known=false
        for(const id of ["app","status","design-data"]){
          if(!ids.has(id)||id===arg.value)continue
          const replacement=JSON.stringify(id)
          if(!anchor("app.js",js,arg.start,arg.end,replacement))continue
          add("app.js","Page lookup · "+id,n.loc.start.line,"This generated lookup should read "+id+" from index.html line "+lineFor(id)+".")
          fix("app.js",arg.start,arg.end,replacement)
          known=true
        }
        if(!known&&!ids.has(arg.value))add("app.js","Unmatched element lookup",n.loc.start.line,"No matching static ID in index.html. Verify dynamically created elements before changing this lookup.",true)
      }
      if(!entry||custom)continue
      const rulesHint=" Check decide in rules.js line "+entry.loc.start.line+"."
      if(n.type==="CallExpression"&&n.callee.type==="Identifier"&&n.callee.name!=="decide"&&n.arguments[0]?.type==="ObjectExpression"){
        if(++checked>100)break
        if(anchor("app.js",js,n.callee.start,n.callee.end,"decide")){
          add("app.js","Decision function link",n.loc.start.line,"The generated controller calls a different function."+rulesHint)
          fix("app.js",n.callee.start,n.callee.end,"decide")
        }
      }
      if(n.type==="CallExpression"&&n.callee.name==="decide"&&calls===1){
        const obj=n.arguments[0]
        if(!obj||obj.type!=="ObjectExpression"||obj.properties.some(p=>p.computed||p.type==="SpreadElement"))continue
        for(const key of ["action","active"]){
          if(obj.properties.some(p=>(p.key?.name??p.key?.value)===key))continue
          add("app.js","Decision input · "+key,n.loc.start.line,"The call does not supply "+key+"."+rulesHint)
          for(const prop of obj.properties.slice(0,8))if(prop.shorthand&&anchor("app.js",js,prop.start,prop.end,key))
            fix("app.js",prop.start,prop.end,key)
        }
      }
      if(n.type==="MemberExpression"&&n.object.name==="result"&&!n.computed&&calls===1){
        if(++checked>100)break
        for(const key of ["allowed","message"]){
          if(n.property.name!==key&&anchor("app.js",js,n.property.start,n.property.end,key)){
            add("app.js","Decision result · "+key,n.loc.start.line,"The generated controller should read "+key+"."+rulesHint)
            fix("app.js",n.property.start,n.property.end,key)
          }
        }
      }
    }
    if(checked>100)add("app.js","Link check limit",1,"Review additional references manually.",true)
    if(calls===1&&!custom&&entry&&entry.body.body.length<=12){
      // Match only direct returns from the generated policy or its simple guards.
      for(const statement of entry.body.body){
        const body=statement.type==="IfStatement"?statement.consequent:statement
        const ret=body.type==="BlockStatement"&&body.body.length===1?body.body[0]:body
        if(ret.type!=="ReturnStatement"||ret.argument?.type!=="ObjectExpression")continue
        const props=ret.argument.properties
        if(props.length!==2||props.some(p=>p.computed||p.shorthand||p.key?.type!=="Identifier"))continue
        for(const prop of props)for(const key of ["allowed","message"]){
          if(props.some(p=>p.key.name===key))continue
          if(!anchor("rules.js",rules,prop.key.start,prop.key.end,key))continue
          add("rules.js","Returned decision · "+key,prop.loc.start.line,"app.js expects decide to return "+key+". Restore the generated return field.")
          fix("rules.js",prop.key.start,prop.key.end,key)
        }
      }
    }
    if(calls&&!custom&&policy&&!entry&&policy.body.length===1){
      const fn=policy.body[0]
      if(fn.type==="FunctionDeclaration"&&fn.id&&rules.slice(0,fn.id.start)+"decide"+rules.slice(fn.id.end)===expected["rules.js"]){
        add("rules.js","Controller entry mismatch",fn.loc.start.line,"app.js calls decide. Restore the generated function name in rules.js.")
        fix("rules.js",fn.id.start,fn.id.end,"decide")
      }
    }
  }
  if(ids.has("status")&&css){
    const clean=css.replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g,mask)
    let count=0
    for(const m of clean.matchAll(/#[a-zA-Z_][\w-]*(?=\s*\{)/g)){
      if(++count>100){add("style.css","Selector check limit",1,"Review additional selectors manually.",true);break}
      if(m[0]==="#status"||!anchor("style.css",css,m.index,m.index+m[0].length,"#status"))continue
      add("style.css","Status selector",lineAt(css,m.index),"This generated rule should target #status in index.html line "+lineFor("status")+".",true)
      fix("style.css",m.index,m.index+m[0].length,"#status")
    }
  }
  for(const [file,changes] of edits){
    let value=files[file]
    for(const {start,end,value:replacement} of changes.sort((a,b)=>b.start-a.start))
      value=value.slice(0,start)+replacement+value.slice(end)
    patches.set(file,value)
  }
  return {findings,patches}
}
