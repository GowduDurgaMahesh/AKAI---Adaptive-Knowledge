function comparison(repo,base,head){
  const branch=s=>s.length<=100&&s.split("/").every(part=>/^[A-Za-z0-9_][A-Za-z0-9._-]*$/.test(part)&&!part.includes("..")&&!part.endsWith(".")&&!part.endsWith(".lock"))
  if(!/^[a-zA-Z0-9-]{1,39}\/[a-zA-Z0-9_-][a-zA-Z0-9._-]{0,99}$/.test(repo)||!branch(base)||!branch(head)||base===head)return ""
  return "https://github.com/"+repo+"/compare/"+base+"..."+head+"?expand=1"
}
function screenSVG(d){
  const accent=({teal:"#00685e",blue:"#155398",indigo:"#5038ad",rust:"#933a20"})[d.accent]
  const escape=s=>s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")
  const text=(x,y,s,size=16,color="#132946")=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'">'+escape(s)+'</text>'
  const lines=(x,y,s,n,size)=>Array.from(s).reduce((a,c,i)=>{if(i%n===0)a.push("");a[a.length-1]+=c;return a},[]).map((line,i)=>text(x,y+i*(size+5),line,size)).join("")
  const box=(x,y,w,h,color)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="14" fill="'+color+'"/>'
  return '<svg xmlns="http://www.w3.org/2000/svg" font-family="Inter, sans-serif" width="'+(d.screens.length*460-20)+'" height="900">'+d.screens.map((s,i)=>
    '<g id="Screen-'+(i+1)+'" transform="translate('+460*i+' 0)">'+box(0,0,440,900,"#f2f6fa")+text(24,42,d.brand,15,accent)+
    lines(24,94,s.title,25,24)+lines(24,194,s.description,40,15)+s.items.map((item,j)=>box(20,334+j*104,400,94,"white")+lines(36,362+j*104,item,36,15)).join("")+
    box(20,776,400,64,accent)+text(36,814,s.action,15,"white")+text(24,876,"Next screen "+(s.next+1),14,accent)+'</g>').join("")+'</svg>'
}
function createIntegrations(el,api){
  let pending=false,bound="",epoch=0,timer
  const state=el("grantState"),link=el("compare"),note=el("handoffState")
  function hide(){if(timer)clearTimeout(timer);el("grantValue").value="";el("secretBox").hidden=true}
  function reset(){
    epoch++;hide();state.textContent=note.textContent="";link.hidden=true;link.href=""
    el("reviewRepo").value=el("reviewHead").value="";el("reviewBase").value="main"
  }
  function sync(){
    const m=api.memory.current,id=m?m.id+"/"+m.revision:""
    if(bound!==id){epoch++;hide();state.textContent="";bound=id}
    el("boundRevision").textContent=m?m.title+" · saved revision "+m.revision:"Save or open a private project to enable access."
    el("issueKey").disabled=el("revokeKey").disabled=!m||api.locked()||pending
  }
  async function rpc(path,args){
    const res=await fetch(api.origin+"/rest/v1/rpc/"+path,{method:"POST",headers:api.headers,body:JSON.stringify(args),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)})
    if(!res.ok)throw Error()
    return res.json()
  }
  el("verifyOAuth").onclick=async()=>{
    const target=el("oauthState")
    target.textContent="Checking AKAI session…"
    try{
      if((await rpc("akai_access",{cmd:"session",args:{}})).status!=="active")throw Error()
      target.textContent="Active AKAI session linked to GitHub. Repository permissions were not checked."
    }catch{target.textContent="Session unverified. Check your connection or sign in again."}
  }
  for(const id of ["reviewRepo","reviewBase","reviewHead"])el(id).oninput=()=>{link.hidden=true;link.href=""}
  el("reviewLink").onclick=()=>{
    const url=comparison(...["reviewRepo","reviewBase","reviewHead"].map(id=>el(id).value.trim()))
    link.hidden=!url;link.href=url
    note.textContent=url?"":"Enter owner/repository and two distinct branch names."
  }
  el("svgExport").onclick=()=>{
    const d=api.designer.value
    if(!api.designer.approved||!d||api.designer.validate(d)){note.textContent="Review and approve all screens first.";return}
    const a=document.createElement("a")
    a.href=URL.createObjectURL(new Blob([screenSVG(d)],{type:"image/svg+xml"}))
    a.download="AKAI-screens.svg";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
    note.textContent="SVG prepared locally. Import it in Figma to review the layout."
  }
  async function manage(cmd){
    const m=api.memory.current,version=epoch
    if(!m||pending||api.locked()||!confirm((cmd==="issue"?"Issue a status key and invalidate any previous key for ":"Revoke the status key for ")+m.title+" v"+m.revision+"?"))return
    hide();pending=true;sync();state.textContent="Updating access…"
    try{
      const r=await rpc("akai_grant",{cmd,mid:m.id,expected:m.revision})
      if(version!==epoch)return
      if(cmd==="issue"&&r.status==="issued"&&/^akai_r_[a-f0-9]{64}$/.test(r.key)){
        el("grantValue").value=r.key;el("secretBox").hidden=false;timer=setTimeout(hide,60000)
        state.textContent="Key issued. Select and copy the value now."
      }else if(cmd==="revoke"&&r.status==="revoked")state.textContent="Access revoked."
      else throw Error()
    }catch{if(version===epoch)state.textContent="Access change unconfirmed. Reopen the latest save and revoke or replace the key."}
    finally{pending=false;sync()}
  }
  el("issueKey").onclick=()=>manage("issue")
  el("revokeKey").onclick=()=>manage("revoke")
  el("hideKey").onclick=hide
  window.addEventListener("pagehide",hide)
  sync()
  return {sync,reset}
}

// Reference imports never reuse the AKAI session headers. No imported markup,
// script, stylesheet or infrastructure definition is mounted or executed.
const connectionGuide={
  GitHub:["OWNER/REPO","GITHUB_TOKEN · Public repository metadata", "Language and archive status"],
  Figma:["FILE_KEY","FIGMA_TOKEN · file_content:read","Top-level frame names"],
  Supabase:["PROJECT_REF","SUPABASE_ACCESS_TOKEN · Project read","Region and project status"],
  Cloudflare:["ACCOUNT_ID PAGES_PROJECT","CLOUDFLARE_API_TOKEN · Pages read","Latest deployment environment and status"],
  AWS:["REGION STACK_NAME","Configured AWS CLI v2 · cloudformation:ListStackResources","Stack resource types"]
}
function parseSnapshot(key,source){
  const {format,provider,values}=JSON.parse(source)
  if(format!=="akai-reference-1"||provider!==key||!Array.isArray(values)||!values.length||values.length>8)throw Error()
  if(!["AWS","Figma"].includes(key)&&values.length!==2)throw Error()
  for(const v of values){
    if(typeof v!=="string"||!v.trim()||/^(gh[pousr]_|github_pat_|figd_|sb[p_]|AKIA|ASIA|Bearer )/i.test(v))throw Error()
    if(key==="AWS"?!/^AWS::\w+::\w+$/.test(v):!/^[\p{L}\p{N} _+.#()-]{1,48}$/u.test(v))throw Error()
  }
  return {names:key==="Figma"?values:[],accent:"",snapshot:true,summary:connectionGuide[key][2]+" · "+values.join(", ")+" (local snapshot, unverified)"}
}
const referenceProviders={
  GitHub:["https://github.com/","UI source · CSS, HTML, JSX, TSX or Vue",".css,.html,.jsx,.tsx,.vue","design"],
  Figma:["https://www.figma.com/files/","Figma file JSON export",".json","design"],
  Supabase:["https://supabase.com/dashboard/projects","Schema only · SQL CREATE TABLE statements",".sql","documents"],
  Cloudflare:["https://dash.cloudflare.com/","Wrangler configuration · strict JSON",".json","delivery"],
  AWS:["https://console.aws.amazon.com/","CloudFormation template · JSON",".json","delivery"]
}
function publicRepo(name,ref){
  const repo=name.trim().replace(/^https:\/\/github\.com\//i,"").replace(/\/$/,"").replace(/\.git$/i,"")
  const revision=ref.trim()||"HEAD"
  if(!comparison(repo,revision,revision==="main"?"next":"main")||repo.includes("..")||/^(gh[pousr]_|github_pat_)/i.test(revision))throw Error("Invalid repository or revision.")
  return {repo,revision,base:"https://api.github.com/repos/"+repo+"/git/"}
}
async function publicGitJSON(url,max,signal){
  const response=await fetch(url,{signal,credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store",redirect:"error"})
  return boundedGitJSON(response,max)
}
async function boundedGitJSON(response,max){
  if(!response.ok||Number(response.headers.get("content-length"))>max)throw Error()
  const reader=response.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true})
  let bytes=0,text=""
  for(;;){
    const {done,value}=await reader.read()
    if(done)break
    if((bytes+=value.length)>max){await reader.cancel();throw Error()}
    text+=decoder.decode(value,{stream:true})
  }
  return JSON.parse(text+decoder.decode())
}
function readProjectReference(provider,source){
  if(!source||source.length>250000||source.includes("\0"))throw Error()
  const clean=s=>typeof s==="string"?s.replace(/[<>\x00-\x1f]/g," ").replace(/\s+/g," ").trim().slice(0,48):""
  const unique=a=>[...new Set(a.map(clean).filter(Boolean))].slice(0,8)
  let names=[],colors=[],summary="",accent=""
  if(provider==="GitHub"){
    const text=source.replace(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>/gi," ")
    names=unique([...text.matchAll(/<(?:h[1-3]|title|button)\b[^<>]*>\s*([^<>{}]{1,80})<\//gi)].map(m=>m[1]))
    colors=unique([...text.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/ig)].map(m=>"#"+(m[1].length===3?[...m[1]].map(c=>c+c).join(""):m[1]).toLowerCase()))
    if(!names.length&&!colors.length)throw Error()
  }else if(provider==="Supabase"){
    names=unique([...source.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g," ").matchAll(/\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?(?:"?[\w]+"?\.)?"?([a-z_]\w*)"?/gi)].map(m=>m[1]))
    if(!names.length)throw Error()
    summary="Table names · "+names.join(", ")+"\nReview relationships, ownership and access policies. No SQL was run."
  }else{
    const json=JSON.parse(source)
    if(provider==="Figma"){
      const stack=[json.document||json]
      while(stack.length&&names.length<8){
        const item=stack.pop()
        if(item?.type==="FRAME"&&item.name)names.push(item.name)
        else if(Array.isArray(item?.children))for(let i=item.children.length-1;i>=0;i--)stack.push(item.children[i])
      }
      names=unique(names)
      if(!names.length)throw Error()
    }else if(provider==="Cloudflare"){
      const keys=["main","assets","d1_databases","kv_namespaces","r2_buckets","workers_dev","durable_objects","routes"].filter(k=>Object.hasOwn(json,k))
      if(!keys.length)throw Error()
      summary="Wrangler sections · "+keys.join(", ")+"\nVerify bindings and target environment before deployment."
    }else if(provider==="AWS"){
      const types=unique(Object.values(json.Resources||{}).map(r=>r?.Type).filter(x=>/^AWS::\w+::\w+$/.test(x)))
      if(!types.length)throw Error()
      summary="Resource types · "+types.join(", ")+"\nReview permissions, region and pricing before deployment."
    }else throw Error()
  }
  if(!summary){
    const rgb=hex=>hex.slice(1).match(/../g).map(x=>parseInt(x,16))
    const color=colors.find(h=>Math.max(...rgb(h))-Math.min(...rgb(h))>32)
    if(color){
      const dist=h=>rgb(h).reduce((sum,v,i)=>sum+(v-rgb(color)[i])**2,0)
      accent=Object.entries({teal:"#00685e",blue:"#155398",indigo:"#5038ad",rust:"#933a20"}).sort((a,b)=>dist(a[1])-dist(b[1]))[0][0]
    }
    if(!accent&&!names.length)throw Error()
    summary=[names.length?"UI labels · "+names.join(" / "):"",colors.length?"Colours · "+colors.join(", "):"",accent?"Closest supported accent · "+accent:""].filter(Boolean).join("\n")
  }
  return {summary,names,accent}
}
function reviewTree(data){
  const files=data.tree.filter(x=>x.type==="blob"&&/^100(644|755)$/.test(x.mode)&&typeof x.path==="string")
  const count=re=>files.filter(x=>re.test(x.path)).length
  const ui=count(/\.(css|html|tsx|jsx|vue)$/i),tests=count(/(^|\/)(__tests__|tests?)\/|[.-](spec|test)\.|_test\.go$/i)
  const sql=count(/\.sql$/i),rust=count(/\.rs$/i),js=count(/\.[jt]sx?$/i)
  return [data.truncated?"Partial repository scan":"Repository scan",
    files.length+" files · "+ui+" UI candidates · "+js+" JS/TS · "+rust+" Rust · "+sql+" SQL · "+tests+" possible test files",
    "Based on file names only. Execution and deployment unverified.",
    "Suggested review · "+[ui?"Check a UI file before adapting the design.":"Identify the entry screen.",sql?"Compare schema with the database plan.":"",tests?"Run relevant tests before changes.":"Look for missing test coverage."].filter(Boolean).join(" ")].join("\n")
}
// Only evaluate built-in examples and parsed literal metadata, never an imported expression.
function correctionCheck(edit,paths,partial){
  const c=edit.check
  const skipped=reason=>({ok:false,text:"Unverified · "+reason})
  function result(title,rows){
    const before=rows.filter(r=>r.before===r.expected).length
    const after=rows.filter(r=>r.after===r.expected).length
    const ok=before<rows.length&&after===rows.length
    const changed=rows.filter(r=>r.before!==r.expected||r.after!==r.expected)
    return {ok,text:[title+" · "+(ok?"Improved":"Review required"),
      "Before "+before+"/"+rows.length+" matched · After "+after+"/"+rows.length+" matched",
      ...changed.slice(0,3).map(r=>r.name+" · "+r.before+" → "+r.after+" (expected "+r.expected+")")].join("\n")}
  }
  if(!c)return skipped("Missing check details.")
  if(c.kind==="import"){
    if(partial)return skipped("Repository listing is incomplete.")
    const matches=spec=>paths.has(c.dir+spec.slice(2)+c.suffix)
    return result("File path only · module loading untested",[{name:"Path exists",before:matches(c.spec),after:matches(edit.after.slice(1,-1)),expected:true}])
  }
  if(c.kind==="length"){
    if(c.size===null)return skipped("Spread elements have a runtime-dependent length.")
    const rows=[["Selected literal",c.size],["Empty",0],["Single item",1],["Three items",3]].map(([name,size])=>{
      const value=c.string?"x".repeat(size):new Array(size)
      return {name,before:value[edit.before],after:value[edit.after],expected:size}
    })
    return result("Length examples",rows)
  }
  if(c.kind==="type"){
    const positive=c.op==="==="||c.op==="=="
    const values=[["string",""],["number",0],["boolean",false],["object",{}],["object",null],["undefined",undefined],["symbol",Symbol()],["bigint",0n],["function",()=>{}]]
    const rows=values.map(([name,value])=>{
      const match=token=>(typeof value===token)===positive
      return {name:value===null?"null":name,before:match(c.original),after:match(edit.after.slice(1,-1)),expected:(name===c.target)===positive}
    })
    return result("typeof examples · assumed intent "+c.op+" "+c.target,rows)
  }
  return skipped("Unsupported check.")
}

// Summarize selected blobs without evaluating them.
function reviewSources(selected,paths,partial,edits){
  // Only offer literal edits from parsed syntax. Never rewrite comments or guess missing packages.
  const folded=new Map()
  if(!partial&&edits){
    for(const path of paths){
      const key=path.toLowerCase()
      folded.set(key,folded.has(key)?null:path)
    }
  }

  const results=[],packages=new Map(),extensions=["",".js",".jsx",".ts",".tsx",".mjs",".cjs",".json","/index.js","/index.ts","/index.tsx","/index.jsx"]
  for(const {path,text} of selected){
    if(text.includes("\0"))throw Error()
    const deps=new Set(),links=new Set(),roles=new Set(),notes=new Set()
    const dir=path.slice(0,path.lastIndexOf("/")+1)
    const add=name=>{if(typeof name==="string"&&/^(@?[\w.-]+)(\/[\w.-]+)*$/.test(name)&&name.length<=120)deps.add(name)}
    function edge(spec,line){
      if(typeof spec!=="string"||spec.length>180)return
      if(/^\.\.?\//.test(spec)){
        const stack=dir.split("/").filter(Boolean)
        for(const part of spec.split("/")){
          if(part===".."){if(!stack.length)return;stack.pop()}
          else if(part&&part!==".")stack.push(part)
        }
        const target=extensions.map(ext=>stack.join("/")+ext).find(p=>paths.has(p))
        if(target)links.add(target)
        else notes.add("L"+line+" · Check relative import against build settings")
      }else if(!spec.startsWith("node:"))add(spec.split("/").slice(0,spec.startsWith("@")?2:1).join("/"))
    }
    if(/(^|\/)package\.json$/.test(path)){
      const pkg=JSON.parse(text)
      if(!pkg||Array.isArray(pkg)||typeof pkg!=="object")throw Error()
      for(const section of ["dependencies","devDependencies","optionalDependencies","peerDependencies"]){
        const group=pkg[section]
        if(group&&typeof group==="object"&&!Array.isArray(group))Object.keys(group).forEach(add)
      }
      packages.set(dir,deps);roles.add("Node manifest")
      if(typeof pkg.scripts?.test!=="string"||!pkg.scripts.test.trim()||pkg.scripts.test.includes("no test specified"))notes.add("Check test setup · no usable test script detected")
    }else if(/(^|\/)Cargo\.toml$/.test(path)){
      roles.add("Rust manifest · simple sections")
      let section=false
      for(const line of text.split("\n")){
        if(/^\s*\[/.test(line))section=/^\s*\[(?:workspace\.|dev-|build-)?dependencies\]/.test(line)
        else if(section)add(line.match(/^\s*([\w-]+)\s*=/)?.[1])
      }
    }else if(path.endsWith(".html")||path.endsWith(".css")){
      roles.add(path.endsWith(".html")?"Static HTML · scripts disabled":"CSS · layout reference")
    }else if(path.endsWith(".rs")){
      roles.add("Rust · line hints")
      text.split("\n").forEach((line,i)=>{
        if(/^\s*\/\//.test(line))return
        const mod=line.match(/^\s*(?:pub\s+)?mod\s+(\w+)\s*;/)?.[1]
        if(mod){
          const root=/\/(main|lib|mod)\.rs$/.test("/"+path)?dir:path.slice(0,-3)+"/"
          const hit=[root+mod+".rs",root+mod+"/mod.rs"].find(p=>paths.has(p))
          if(hit)links.add(hit)
          else notes.add("L"+(i+1)+" · Check module location")
        }
        if(/\bfn\s+main\s*\(/.test(line))roles.add("entry point")
        if(/\b(todo|unimplemented)!\s*\(/.test(line))notes.add("L"+(i+1)+" · Review unfinished Rust implementation")
      })
    }else{
      let ast
      try{ast=acorn.parse(text,{ecmaVersion:"latest",sourceType:"module",locations:true,allowHashBang:true})}catch{}
      if(ast){
        roles.add("JavaScript")
        function propose(node,after,why,check){
          if(!edits||edits.length>=50||node.loc.start.line!==node.loc.end.line)return
          const before=text.slice(node.start,node.end)
          if(before===after||before.length>200)return
          edits.push({path,start:node.start,end:node.end,line:node.loc.start.line,before,after,why,check})
        }
        function checkImport(node){
          const spec=node?.value
          if(!edits||partial||typeof spec!=="string"||spec.length>180||!/^\.\/[a-zA-Z0-9_./-]+$/.test(spec)||spec.includes(".."))return
          const original=dir+spec.slice(2)
          const candidates=extensions.map(ext=>original+ext)
          if(candidates.some(p=>paths.has(p)))return
          const hits=candidates.filter(p=>folded.has(p.toLowerCase()))
          if(hits.length!==1)return
          const target=folded.get(hits[0].toLowerCase())
          if(!target||!target.startsWith(dir)||!paths.has(target)||target.slice(original.length)!==hits[0].slice(original.length))return
          const quote=text[node.start]
          propose(node,quote+"./"+target.slice(dir.length,original.length)+quote,"Match the letter case of "+target+" on case-sensitive systems.",{kind:"import",spec,dir,suffix:target.slice(original.length)})
        }
        function inspect(node){
          if(node.source)checkImport(node.source)
          if(node.type==="CallExpression"&&node.callee.name==="require")checkImport(node.arguments[0])
          if(node.type==="BinaryExpression"&&["===","!==","==","!="].includes(node.operator)){
            const [op,value]=node.left.operator==="typeof"?[node.left,node.right]:[node.right,node.left]
            if(op.type==="UnaryExpression"&&op.operator==="typeof"&&value.type==="Literal"&&typeof value.value==="string"){
              const name=value.value.toLowerCase()
              if(["string","number","boolean","object","function","undefined","symbol","bigint"].includes(name)){
                const quote=text[value.start]
                propose(value,quote+name+quote,"JavaScript typeof returns lowercase names. Confirm the intended comparison.",{kind:"type",op:node.operator,original:value.value,target:name})
              }
            }
          }
          if(node.type==="MemberExpression"&&!node.computed&&node.property.name==="lenght"&&
             (node.object.type==="ArrayExpression"||typeof node.object.value==="string"))
            propose(node.property,"length","Read the length of this array or string literal.",{
              kind:"length",string:typeof node.object.value==="string",
              size:node.object.type==="ArrayExpression"?(node.object.elements.some(e=>e?.type==="SpreadElement")?null:node.object.elements.length):node.object.value.length
            })
        }
        const queue=[ast]
        while(queue.length){
          const n=queue.pop()
          if(!n||typeof n.type!=="string")continue
          inspect(n)
          if(n.source)edge(n.source.value,n.loc.start.line)
          if(n.type==="CallExpression"){
            const call=n.callee
            if(call.name==="require")edge(n.arguments[0]?.value,n.loc.start.line)
            if(call.name==="fetch")roles.add("network client")
            if(["get","post","put","patch","delete"].includes(call.property?.name)&&["app","router"].includes(call.object?.name))roles.add("HTTP routes")
            if(["document","ReactDOM"].includes(call.object?.name))roles.add("UI")
            if(["describe","it","test"].includes(call.name))roles.add("tests")
          }
          if(n.type==="ThrowStatement"&&/not implemented|TODO/i.test(n.argument.arguments?.[0]?.value||""))notes.add("L"+n.loc.start.line+" · Review placeholder error")
          for(const value of Object.values(n)){
            if(Array.isArray(value)){for(const child of value)if(child?.type)queue.push(child)}
            else if(value?.type)queue.push(value)
          }
        }
      }else{
        roles.add("Import hints only · syntax unverified")
        text.split("\n").forEach((line,i)=>{
          const spec=line.match(/^\s*(?:import|export)\s+(?:.{0,300}?\bfrom\s*)?["']([^"']+)["']/)?.[1]
          if(spec)edge(spec,i+1)
        })
      }
    }
    results.push({path,dir,roles,links,deps,notes})
  }
  const list=set=>[...set].slice(0,8).join(", ")+(set.size>8?" …":"")
  const output=["Selected source review · "+results.length+" files"+(partial?" · partial tree":""),"Static evidence only. Verify findings before editing."]
  for(const {path,dir,roles,links,deps,notes} of results){
    if(/\.[cm]?[jt]sx?$/.test(path)){
      let parent=dir
      while(parent&&!paths.has(parent+"package.json"))parent=parent.slice(0,parent.lastIndexOf("/",parent.length-2)+1)
      const declared=packages.get(parent)
      if(declared){
        const uncertain=new Set([...deps].filter(d=>!declared.has(d)))
        if(uncertain.size)notes.add("Check imports absent from selected manifest (may be built-ins or aliases) · "+list(uncertain))
      }else if(deps.size)notes.add("Include the nearest package.json to compare imports")
    }
    output.push("",path+" · "+list(roles))
    if(links.size)output.push("Uses → "+list(links))
    if(deps.size)output.push("Packages · "+list(deps))
    if(notes.size)output.push(...[...notes].slice(0,5))
  }
  return output.join("\n").slice(0,6000)
}

function ciState(item){
  if(item?.status!=="completed")return ["queued","in_progress","waiting","pending","requested"].includes(item?.status)?item.status.replace("_"," "):"unknown"
  return ["success","failure","cancelled","timed_out","action_required","skipped","neutral","stale","startup_failure"].includes(item.conclusion)?item.conclusion.replace("_"," "):"unknown"
}
function ciLabel(value){
  return String(value||"Unnamed").replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g," ").slice(0,140)
}
async function readPublicRuns(snapshot,signal){
  const {sha,root,repo}=snapshot
  const data=await publicGitJSON(root+"actions/runs?head_sha="+sha+"&per_page=30",2500000,signal)
  if(!Array.isArray(data.workflow_runs))throw Error()
  const valid=n=>Number.isSafeInteger(n)&&n>0
  const runs=data.workflow_runs.filter(r=>r.head_sha===sha&&r.repository?.full_name?.toLowerCase()===repo.toLowerCase()&&valid(r.id)&&valid(r.run_attempt)).slice(0,30)
  return {runs,partial:data.total_count!==runs.length}
}
async function readPublicJobs(snapshot,run,signal){
  const data=await publicGitJSON(snapshot.root+"actions/runs/"+run.id+"/attempts/"+run.run_attempt+"/jobs?per_page=50",2500000,signal)
  if(!Array.isArray(data.jobs)||data.jobs.some(j=>j.run_id!==run.id||j.run_attempt!==run.run_attempt||j.head_sha!==snapshot.sha))throw Error()
  const lines=[]
  for(const job of data.jobs.slice(0,50)){
    lines.push(ciState(job)+" · "+ciLabel(job.name))
    const steps=Array.isArray(job.steps)?job.steps:[]
    const ordered=steps.slice().sort((a,b)=>Number(ciState(a)==="success")-Number(ciState(b)==="success"))
    for(const step of ordered.slice(0,25))lines.push("  "+step.number+" · "+ciState(step)+" · "+ciLabel(step.name))
    if(steps.length>25)lines.push("  More steps on GitHub")
  }
  if(!lines.length)return "No job details available for this attempt."
  if(data.total_count!==data.jobs.length||data.jobs.length>50)lines.unshift("Partial job list")
  const text=lines.join("\n")
  return text.length>12000?text.slice(0,12000)+"\nMore on GitHub":text
}

function parseBrowserSteps(text){
  if(typeof text!=="string"||text.length>2000)throw Error("Invalid browser steps")
  const steps=text.trim().split(/\r?\n/).map(line=>{
    const m=line.trim().match(/^(click|expect|fill) +(.{1,180})$/)
    if(!m)throw Error("Use click, fill or expect followed by a label or text")
    const [_,action,label]=m
    if(action!=="fill")return {action,label}
    const parts=label.split(" = ")
    if(parts.length!==2||parts.some(x=>!x.trim()))throw Error("Use fill Label = value")
    return {action,label:parts[0].trim(),value:parts[1].trim()}
  })
  if(steps.length>16||steps.at(-1).action!=="expect"||!steps.some(s=>s.action!=="expect"))throw Error("Use up to 16 steps including an action and a final expect")
  return steps
}

function importedBrowserResult(report,steps,ready){
  const results=report.browser
  if(results===undefined)return steps?"Browser steps were not run. Use --browser.":""
  if(!steps)throw Error()
  const plan=parseBrowserSteps(steps)
  if(!ready&&results==="skipped")return "Browser steps skipped. Check the build, types, startup and tests."
  if(!ready)throw Error()
  if(results==="unavailable")return "Chromium unavailable. Check Playwright and Chromium installation."
  if(!Array.isArray(results)||results.length!==2)throw Error()
  return results.map((r,i)=>{
    if(r.width!==[360,1280][i]||!Number.isInteger(r.step)||r.step<0||r.step>plan.length||
      !["passed","failed","timeout"].includes(r.status)||r.status==="passed"&&r.step!==plan.length)throw Error()
    const detail=r.status==="passed"?plan.length+" steps":r.step?"step "+r.step+" ("+plan[r.step-1].action+")":"opening screen"
    return "Chromium "+r.width+" px · "+r.status+" · "+detail
  }).join("\n")
}

function createConnections(el,api){
  const select=el("provider"),file=el("providerFile"),repo=el("repoName"),ref=el("repoRef"),path=el("repoPath"),result=el("providerResult")
  const refs=new Map()
  const owned=el("owned"),report=el("repoReport"),hint=el("accountHint").textContent
  let page=0,more=false
  function clearList(){page=0;more=false;owned.replaceChildren()}
  const panel=el("sourcePanel"),choices=el("sourceChoices"),filter=el("sourceFilter"),analysis=el("sourceResult")
  let inventory=[],paths=new Set(),partial=false
  const checked=new Set()
  let working=[],proposals=[],undo=[]
  const choice=el("fixChoice"),approval=el("fixApproval"),changedFile=el("fixFile")
  const fnSelect=el("repoFunction"),examples=el("repoCases"),outcome=el("repoTestResult")
  const linked=el("repoLinked")
  let baseline=[],functions=[],originals=[],probe=null,deadline
  let checkedEdits=null
  function clearDiagnosis(){
    if(!checkedEdits)return
    checkedEdits=null
    proposals=proposals.filter(e=>!e.trial)
    showEdits("Linked check cleared.")
  }
  function evidenceFor(edit){
    const linkedResult=checkedEdits?.get(edit)
    const basic=edit.trial?{ok:true,text:"Numeric adjustment · inferred from your examples."}:correctionCheck(edit,paths,partial)
    if(!linked.checked)return basic
    return {ok:basic.ok&&!!linkedResult?.ok,text:basic.text+"\n"+(linkedResult?.text||"Run linked cases before approving.")}
  }
  function stopProbe(message=""){
    clearDiagnosis()
    clearTimeout(deadline)
    probe?.terminate();probe=null
    el("repoTestStop").hidden=true
    el("repoTestRun").disabled=!functions.length||!examples.value.trim()
    outcome.textContent=message
  }
  function listFunctions(files){
    const list=[]
    for(const file of files){
      if(!/\.[cm]?js$/.test(file.path))continue
      let body
      try{body=acorn.parse(file.text,{ecmaVersion:2023,sourceType:"module",allowHashBang:true}).body}catch{continue}
      for(const statement of body){
        const fn=statement.type.startsWith("Export")?statement.declaration:statement
        if(fn?.type!=="FunctionDeclaration"||!fn.id||fn.async||fn.generator||fn.params.length!==1||fn.params[0].type!=="Identifier"||fn.end-fn.start>12000)continue
        list.push({path:file.path,name:fn.id.name,label:file.path+" · "+fn.id.name+"("+fn.params[0].name+")",source:file.text.slice(fn.start,fn.end)})
        if(list.length===100)return list
      }
    }
    return list
  }
  const offline=el("offlineBox"),entry=el("offlineEntry"),localResult=el("offlineReport"),inputReport=el("offlineInput")
  const browserSteps=el("browserSteps"),browserBox=el("browserTestBox")
  const stepsText=()=>browserBox.hidden?"":browserSteps.value.trim()
  function updateSteps(clear=false){
    if(clear)browserSteps.value=""
    browserBox.hidden=!/\.(jsx|tsx|vue)$/.test(entry.value)
    const help=el("browserStepsHelp")
    el("offlineExport").disabled=false
    try{
      help.textContent=stepsText()?parseBrowserSteps(stepsText()).length+" steps ready for export.":"Leave empty for standard checks."
    }catch(error){
      help.textContent=error.message
      el("offlineExport").disabled=true
    }
    resetReport()
  }
  let serial=0
  const sourceFiles=()=>working.filter(f=>/\.(m?js|ts|jsx|tsx|vue|css)$/.test(f.path))
  const testFile=p=>/(?:^|[._/-])test\.(m?js|ts|jsx|tsx)$/.test(p)
  function resetReport(){
    serial++;inputReport.value=localResult.textContent=""
  }
  const repoPage=el("repoPage")
  function layoutOptions(){
    repoPage.replaceChildren()
    for(const file of working)if(file.path.endsWith(".html"))repoPage.add(new Option(file.path,file.path))
    el("repoLayout").hidden=!repoPage.options.length
    el("repoPreviewNote").textContent=""
  }
  el("repoPreview").onclick=()=>{
    if(waiting||api.locked()||!snapshot)return
    const html=working.find(f=>f.path===repoPage.value&&f.path.endsWith(".html"))?.text
    const css=working.filter(f=>f.path.endsWith(".css")).map(f=>f.text).join("\n")
    if(!html||html.length>100000||css.length>100000){
      el("repoPreviewNote").textContent="Choose a smaller page or fewer CSS files."
      return
    }
    el("repoPreviewNote").textContent=""
    api.preview({html,css},"Selected GitHub layout · "+snapshot.sha.slice(0,8)+" · Static preview only.")
  }
  function refreshOffline(initial){
    if(initial)layoutOptions()
    resetReport()
    if(initial){
      entry.replaceChildren()
      const files=sourceFiles()
      for(const f of files)if(!testFile(f.path)&&!f.path.endsWith(".css"))entry.add(new Option(f.path,f.path))
      offline.hidden=!entry.options?.length
      updateSteps(true)
      el("offlineScope").textContent=files.length+" selected script or CSS files · "+files.filter(f=>testFile(f.path)).length+" test files · other formats excluded"
    }
  }
  function payload(){
    return JSON.stringify({format:"akai-build-1",repo:snapshot.repo,commit:snapshot.sha,entry:entry.value,files:sourceFiles(),...(stepsText()?{browserSteps:stepsText()}:{})})
  }
  entry.onchange=()=>updateSteps(true)
  browserSteps.oninput=()=>updateSteps()
  el("offlineExport").onclick=()=>{
    if(!snapshot||!entry.value||api.locked()||waiting||el("offlineExport").disabled)return
    const a=document.createElement("a")
    a.download="AKAI-project.json"
    a.href=URL.createObjectURL(new Blob([payload()],{type:"application/json"}))
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
  inputReport.onchange=async()=>{
    const file=inputReport.files?.[0]
    resetReport()
    if(!file||!entry.value||!snapshot)return
    const current=serial
    try{
      if(file.size>4096)throw Error()
      const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(payload()))
      const digest=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("")
      const r=JSON.parse(await file.text())
      if(serial!==current)return
      if(r.types!==undefined&&!["passed","failed","skipped"].includes(r.types))throw Error()
      if(r.format!=="akai-result-1"||r.digest!==digest)throw Error()
      const states=["failed","passed","timeout"]
      const built=r.build==="passed",hasTests=sourceFiles().some(f=>testFile(f.path))
      if(!["passed","failed"].includes(r.build)||!Number.isSafeInteger(r.count)||r.count<0||
        !(built?states.includes(r.startup):r.startup==="skipped")||
        !(built&&hasTests?[...states,"unverified"].includes(r.tests):r.tests==="skipped")||
        (r.tests==="passed"&&!r.count)||(r.tests==="skipped"&&r.count))throw Error()
      const browser=importedBrowserResult(r,stepsText(),built&&r.startup==="passed"&&r.types!=="failed"&&(!hasTests||r.tests==="passed"))
      const framework=/\.vue$/.test(entry.value)?"Vue":/\.[jt]sx$/.test(entry.value)?"React":""
      localResult.textContent=["Imported report · matching snapshot · self-reported, not release approval",
        "TypeScript · "+(r.types||"not reported"),"Bundle · "+r.build,
        (framework?framework+" server render":"Entry process")+" · "+r.startup,
        "Tests · "+r.tests+" · "+r.count+" reported cases",browser].filter(Boolean).join("\n")
    }catch{if(serial===current)localResult.textContent="Invalid or mismatched report. Export this selection and run it again."}
  }
  function refreshFunctions(initial){
    refreshOffline(initial)
    const index=fnSelect.selectedIndex
    functions=listFunctions(working)
    if(initial){originals=functions;baseline=working}
    fnSelect.replaceChildren()
    for(const [i,fn] of functions.entries())fnSelect.add(new Option(fn.label,String(i)))
    if(!initial&&functions[index])fnSelect.selectedIndex=index
    el("repoTests").hidden=!functions.length
    stopProbe(!initial&&examples.value?"Source changed. Check cases again.":"")
  }
  linked.onchange=()=>{stopProbe();previewEdit()}
  examples.oninput=()=>stopProbe()
  fnSelect.onchange=el("repoTestClear").onclick=()=>{examples.value="";stopProbe()}
  el("repoTestStop").onclick=()=>stopProbe("Stopped. No verified result.")
  el("repoTestRun").onclick=()=>{
    const index=fnSelect.selectedIndex,current=functions[index],original=originals[index]
    if(!current||current.label!==original?.label||!examples.value.trim()||waiting||api.locked()||probe)return
    try{
      clearDiagnosis()
      const worker=probe=new Worker("./solve-worker.js?v=7")
      el("repoTestRun").disabled=true;el("repoTestStop").hidden=false
      outcome.textContent="Checking locally…"
      deadline=setTimeout(()=>{if(probe===worker)stopProbe("Timed out. Reduce the input or function size.")},5000)
      worker.onerror=()=>{if(probe===worker)stopProbe("Worker unavailable. No verified result.")}
      worker.onmessage=({data})=>{
        if(worker!==probe)return
        if(data.error)return stopProbe(data.error)
        const {rows,before}=data
        const score=items=>items.filter(r=>r.ok).length+"/"+items.length
        const actual=r=>r.error?"no scalar result":JSON.stringify(r.actual)
        const lines=rows.map((row,i)=>{
          const prior=before?.[i]
          const label=prior?.ok&&!row.ok?"Regression":prior&&!prior.ok&&row.ok?"Fixed":row.ok?"Pass":"Fail"
          return (i+1)+". "+label+" · expected "+JSON.stringify(row.expected)+" · "+(prior?actual(prior)+" → ":"")+actual(row)
        })
        const header=data.trace?["Linked review · "+data.modules+" module(s)","Functions · "+data.trace.join(" → ")]:[]
        const diagnosis=data.diagnosis
        if(diagnosis){
          for(const i of diagnosis.failures.slice(0,3)){
            const route=data.calls[i].map(key=>JSON.parse(key).join(" · "))
            header.push("Case "+(i+1)+" reached · "+route.join(" → "))
          }
          if(diagnosis.missingControl)header.push("Add a passing case that reaches the same min or max call with numeric inputs.")
          if(diagnosis.limited)header.push("Candidate limit reached. Narrow the selection.")
          if(diagnosis.failures.length&&!diagnosis.tests.some(t=>t.ok))header.push("No unique correction passed with a control. Review failing cases.")
        }
        if(data.baselineError)header.push("Original unavailable. No regression comparison.")
        stopProbe([...header,before?"Original "+score(before)+" · Local copy "+score(rows):"Selected function · "+score(rows)+" passed",...lines,"Only these cases were checked. The app was not run."].join("\n"))
        if(diagnosis){
          checkedEdits=new Map()
          const count=proposals.length
          for(const test of diagnosis.tests){
            const edit=test.index<count?proposals[test.index]:{...test.edit,trial:true}
            if(test.index>=count)proposals.push(edit)
            checkedEdits.set(edit,test)
          }
          showEdits("Linked checks complete.")
          const best=proposals.findIndex(e=>evidenceFor(e).ok)
          if(best>=0){choice.selectedIndex=best;previewEdit()}
        }
      }
      if(linked.checked){
        worker.postMessage({mode:"modules",edits:proposals,entry:{path:current.path,name:current.name},files:working,baseline:undo.length?baseline:null,cases:examples.value})
      }else worker.postMessage({mode:"repository",source:current.source,original:original.source,cases:examples.value})
    }catch{stopProbe("Local checks unavailable.")}
  }
  function resetEdits(){
    offline.hidden=true;offline.open=false;entry.replaceChildren();updateSteps(true);browserBox.open=false;el("offlineScope").textContent=""
    linked.checked=false;baseline=[];functions=[];originals=[];examples.value="";fnSelect.replaceChildren();el("repoTests").hidden=true;stopProbe()
    working=[];proposals=[];undo=[];layoutOptions()
    choice.replaceChildren();changedFile.replaceChildren()
    approval.checked=false;el("fixApply").disabled=true;el("fixPanel").hidden=true
    for(const id of ["fixReason","fixBefore","fixAfter","fixStatus","fixEvidence","fixHistory"])el(id).textContent=""
  }
  function previewEdit(){
    approval.checked=false;el("fixApply").disabled=true
    const edit=proposals[choice.selectedIndex]
    el("fixReview").hidden=!edit
    for(const id of ["fixReason","fixBefore","fixAfter","fixEvidence"])el(id).textContent=""
    if(!edit)return
    const result=evidenceFor(edit)
    el("fixEvidence").textContent=result.text
    approval.disabled=!result.ok
    if(edit.parts){
      el("fixReason").textContent="Apply or undo all displayed changes together."
      for(const part of edit.parts){
        const text=working.find(f=>f.path===part.path).text
        const line=text.slice(0,part.start).split("\n").pop().slice(-80)
        const tail=text.slice(part.end).split("\n")[0].slice(0,80)
        for(const [id,value] of [["fixBefore",part.before],["fixAfter",part.after]])
          el(id).textContent+=part.path+" · L"+part.line+" · "+line+value+tail+"\n"
      }
      return
    }
    const text=working.find(f=>f.path===edit.path).text
    const left=text.slice(Math.max(0,edit.start-100),edit.start).split(/[\r\n]/).pop()
    const right=text.slice(edit.end,edit.end+100).split(/[\r\n]/)[0]
    el("fixReason").textContent=edit.why+"   "+edit.before+" → "+edit.after
    el("fixBefore").textContent=left+edit.before+right
    el("fixAfter").textContent=left+edit.after+right
  }
  function showEdits(message){
    choice.replaceChildren();changedFile.replaceChildren()
    proposals.forEach((item,i)=>choice.add(new Option((item.parts?item.parts.length+" files · ":"")+item.path+" · L"+item.line+" · "+item.before+" → "+item.after,String(i))))
    const files=[...new Set(undo.flatMap(edit=>(edit.parts||[edit]).map(p=>p.path)))]
    for(const path of files)changedFile.add(new Option(path,path))
    if(undo.length)changedFile.value=undo.at(-1).path
    el("fixHistory").hidden=!undo.length
    el("fixHistory").textContent=undo.length?"Latest applied checks · "+undo.length+" local edits\n"+undo.slice(-5).reverse().map(e=>(e.parts||[e]).map(p=>p.path+" · L"+p.line).join(", ")+"\n"+e.evidence).join("\n\n"):""
    el("fixPanel").hidden=false;el("fixActions").hidden=!undo.length
    el("fixStatus").textContent=message+" "+(proposals.length?proposals.length+" suggestion(s) available.":"No supported automatic corrections found.")+" No code executed."
    previewEdit()
  }
  choice.onchange=previewEdit
  approval.onchange=()=>{el("fixApply").disabled=!approval.checked||!proposals.length||waiting||api.locked()}
  function revise(revert){
    if(waiting||api.locked()||(!revert&&!approval.checked))return
    const edit=revert?undo.at(-1):proposals[choice.selectedIndex]
    if(!edit)return
    const evidence=revert?null:evidenceFor(edit)
    if(!revert&&!evidence.ok){previewEdit();return}
    const parts=edit.parts||[edit]
    try{
      const next=working.slice(),updates=[]
      for(const part of parts){
        const i=next.findIndex(f=>f.path===part.path),file=next[i]
        const [from,to]=revert?[part.after,part.before]:[part.before,part.after]
        if(!file||file.text.slice(part.start,part.start+from.length)!==from)throw Error()
        const text=file.text.slice(0,part.start)+to+file.text.slice(part.start+from.length)
        acorn.parse(text,{ecmaVersion:"latest",sourceType:"module",allowHashBang:true})
        next[i]={...file,text}
      }
      const summary=reviewSources(next,paths,partial,updates)
      if(!revert&&updates.some(e=>parts.some(p=>p.path===e.path&&p.start===e.start)))throw Error()
      if(revert)undo.pop();else undo.push({...edit,evidence:evidence.text})
      checkedEdits=null;working=next;proposals=updates;refreshFunctions(false)
      analysis.textContent=(undo.length?"Local copy · "+undo.length+" edits · targeted checks passed · app untested\n":"")+summary
      showEdits((revert?"Undone":"Applied locally")+" · "+edit.path+" · syntax checked.")
      api.changed()
      if(linked.checked&&examples.value.trim())el("repoTestRun").click()
    }catch{previewEdit();el("fixStatus").textContent="Validation failed. Local copy unchanged."}
  }
  el("fixApply").onclick=()=>revise(false)
  el("fixUndo").onclick=()=>revise(true)
  el("fixSave").onclick=()=>{
    const file=working.find(f=>f.path===changedFile.value)
    if(!file||!undo.some(e=>(e.parts||[e]).some(p=>p.path===file.path))||waiting||api.locked())return
    const link=document.createElement("a")
    link.download="AKAI-"+file.path.split("/").pop().replace(/[^a-zA-Z0-9._-]/g,"_")+".txt"
    link.href=URL.createObjectURL(new Blob([file.text],{type:"text/plain;charset=utf-8"}))
    link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }
  function clearSources(){
    resetEdits()
    checked.clear();choices.replaceChildren();filter.value=analysis.textContent=""
    inventory=[];paths.clear();panel.open=false;panel.hidden=true
  }
  function paintSources(){
    const matches=inventory.filter(item=>item.path.toLowerCase().includes(filter.value.toLowerCase()))
    choices.replaceChildren()
    for(const item of matches.slice(0,80)){
      const label=document.createElement("label"),box=document.createElement("input")
      box.type="checkbox";box.checked=checked.has(item);box.disabled=waiting||(!box.checked&&checked.size>=16)
      box.onchange=()=>{
        if(box.checked)checked.add(item);else checked.delete(item)
        if(analysis.textContent){resetEdits();analysis.textContent="";api.changed()}
        paintSources()
      }
      label.append(box," "+item.path);choices.append(label)
    }
    choices.append(matches.length>80?"Showing 80 of "+matches.length+" · filter to narrow results":matches.length?"":"No matching files")
    el("sourceRun").disabled=waiting||api.locked()||!checked.size
    el("sourceRun").textContent="Analyze selected files ("+checked.size+"/16)"
  }
  filter.oninput=paintSources
  const runList=el("ciRuns"),ciSummary=el("ciSummary"),jobs=el("ciJobs")
  let snapshot=null,runs=[]
  function clearRuns(){
    runs=[];runList.replaceChildren();ciSummary.textContent=jobs.textContent=""
    el("ciDetails").hidden=true;el("ciLink").removeAttribute("href")
  }
  function selectRun(){
    jobs.textContent=""
    const run=runs[runList.selectedIndex]
    if(!run||!snapshot)return
    el("ciLink").href="https://github.com/"+snapshot.repo+"/actions/runs/"+run.id+"/attempts/"+run.run_attempt
  }
  runList.onchange=selectRun
  el("ciLoad").onclick=()=>load(async signal=>{
    clearRuns()
    ciSummary.textContent="Looking up public workflows…"
    return {ci:await readPublicRuns(snapshot,signal)}
  },false,"ci")
  el("ciInspect").onclick=()=>load(async signal=>{
    jobs.textContent="Reading job steps…"
    return {jobs:await readPublicJobs(snapshot,runs[runList.selectedIndex],signal)}
  },false,"jobs")
  function clearScan(){
    clearRuns();snapshot=null;el("ciBox").hidden=true;el("ciRevision").textContent=""
    clearSources();report.textContent="";report.hidden=true;tree=[];path.replaceChildren()}
  let epoch=0,controller,tree=[],waiting=false
  const provider=()=>select.value||"GitHub"
  function cancel(){
    epoch++;controller?.abort();controller=null;waiting=false
  }
  function sync(message=""){
    const key=provider(),entry=refs.get(key),spec=referenceProviders[key]
    const [args,scope,fields]=connectionGuide[key]
    el("connectScope").textContent=scope+" · "+fields
    el("connectCommand").textContent="node akai-connect.mjs "+key+" "+args
    el("providerHint").textContent=spec[1]+" · max 250 KB"
    el("providerLink").href=spec[0];file.accept=spec[2]
    el("repoFields").hidden=key!=="GitHub"
    el("repoChoice").hidden=!tree.length
    if(!panel.hidden)paintSources()
    if(!el("fixPanel").hidden)previewEdit()
    const unavailable=!api.canList(),busy=waiting||api.locked()
    el("accountHint").textContent=unavailable?"GitHub list unavailable. Sign in again or enter a public URL below.":hint
    el("ciLoad").disabled=busy||!snapshot
    runList.disabled=el("ciInspect").disabled=busy||!runs.length
    el("forgetGit").disabled=unavailable||api.locked()
    el("mine").disabled=busy||unavailable
    el("mineBox").hidden=!page
    owned.disabled=busy
    el("olderRepos").disabled=busy||!more||unavailable
    el("newerRepos").disabled=busy||page<=1||unavailable
    el("applyReference").hidden=!entry||spec[3]!=="design"||(entry.snapshot&&key==="GitHub")
    el("inspectReference").hidden=!entry||spec[3]==="design"
    el("inspectReference").textContent=key==="Supabase"?(entry?.snapshot?"Open documents":"Review database schema"):"Open delivery"
    el("removeProvider").disabled=!entry&&!tree.length&&!waiting&&!page&&!repo.value&&!report.textContent
    for(const id of ["repoBrowse","repoFetch","connectFile","providerFile","repoPath","applyReference","inspectReference"])el(id).disabled=waiting||api.locked()
    result.textContent=[message,entry?entry.label+"\n"+entry.summary:""].filter(Boolean).join("\n")
    el("linkedList").textContent=refs.size?"Local references · "+[...refs.keys()].join(", "):"No references loaded"
  }
  function reset(){
    cancel();refs.clear();clearScan();clearList()
    repo.value=ref.value=file.value="";select.value="GitHub";sync()
  }
  function invalidate(){cancel();clearScan();sync()}
  function list(n){
    if(!api.canList())return
    return load(async signal=>{
      const rows=await api.ownedRepos(n,signal)
      if(!Array.isArray(rows))throw Error()
      const options=[]
      for(const r of rows){
        if(r?.private!==false||r.visibility!=="public"||typeof r.full_name!=="string")continue
        try{if(publicRepo(r.full_name,"").repo===r.full_name)options.push(r.full_name)}catch{}
      }
      return {options,n,more:rows.length===30}
    },true)
  }
  el("mine").onclick=()=>list(1)
  el("olderRepos").onclick=()=>list(page+1)
  el("newerRepos").onclick=()=>list(page-1)
  function changeTarget(){
    const previous=refs.get("GitHub")
    if(previous?.remote)refs.delete("GitHub")
    const changed=previous?.remote||report.textContent
    invalidate()
    if(changed)api.changed()
  }
  owned.onchange=()=>{
    if(!owned.value)return
    repo.value=owned.value;ref.value="";changeTarget()
  }
  repo.oninput=()=>{owned.value="";changeTarget()}
  ref.oninput=changeTarget
  select.onchange=()=>{file.value="";clearList();invalidate()}
  el("forgetGit").onclick=()=>{
    if(api.locked()||!api.canList())return
    cancel();api.forgetGit();clearList()
    sync("GitHub list access forgotten in this tab.")
  }
  el("removeProvider").onclick=()=>{
    refs.delete(provider());clearList();repo.value=ref.value=file.value="";invalidate();api.changed()
  }
  async function load(work,listing=false,kind=""){
    if(waiting||api.locked())return
    cancel()
    const id=epoch,key=provider()
    waiting=true;sync("Reading reference…")
    try{
      controller=new AbortController()
      const data=await work(AbortSignal.any([controller.signal,AbortSignal.timeout(checked.size>6?45000:18000)]))
      if(epoch!==id)return
      if(data.ci){
        runs=data.ci.runs
        const count=state=>runs.filter(r=>ciState(r)===state).length
        const ok=count("success"),failed=count("failure")+count("timed out")+count("startup failure")
        ciSummary.textContent="GitHub Actions · "+snapshot.sha.slice(0,12)+" · "+(runs.length?
          ok+" successful · "+failed+" failed · "+(runs.length-ok-failed)+" other or pending · local edits untested":
          "No matching public runs. Build and tests unverified.")+(data.ci.partial?" · partial results":"")
        runs.forEach((run,i)=>runList.add(new Option(ciState(run)+" · "+ciLabel(run.name)+" · attempt "+run.run_attempt,String(i))))
        el("ciDetails").hidden=!runs.length;selectRun();sync("Public workflow lookup complete.")
      }else if(data.jobs){
        jobs.textContent=data.jobs;sync("Job lookup complete.")
      }else if(data.options){
        page=data.n;more=data.more
        owned.replaceChildren(new Option("Select a repository",""))
        for(const name of data.options)owned.add(new Option(name,name))
        sync("Page "+page+" · "+data.options.length+" public repositories")
      }else if(data.analysis){
        resetEdits();working=data.selected;proposals=data.edits;refreshFunctions(true);showEdits("")
        analysis.textContent=data.analysis;sync("Local review ready.");api.changed()
      }else if(data.tree){
        clearRuns();snapshot=data.snapshot
        el("ciBox").hidden=false;el("ciRevision").textContent=snapshot.repo+" · "+snapshot.sha.slice(0,12)+" · review again for a newer revision"
        clearSources()
        inventory=data.inventory;paths=data.paths;partial=data.partial;panel.hidden=!inventory.length
        report.textContent=data.report;report.hidden=false
        tree=data.tree
        path.replaceChildren()
        tree.forEach((item,i)=>path.add(new Option(item.path,String(i))))
        sync(data.note);api.changed()
      }else{
        const parsed=data.snapshot?parseSnapshot(key,data.text):readProjectReference(key,data.text)
        if(data.snapshot&&!confirm("Replace the "+key+" reference with this local summary? Review before sharing.\n"+parsed.summary)){sync("Import cancelled.");return}
        refs.set(key,{...parsed,label:data.label,remote:!!data.remote})
        sync("Reference loaded locally.");api.changed()
      }
    }catch{
      if(epoch===id&&kind){
        const message="GitHub Actions unavailable. Check public access or retry later. Results unverified."
        if(kind==="jobs")jobs.textContent=message
        else ciSummary.textContent=message
        sync(message)
      }else if(epoch===id)sync(listing?"GitHub list unavailable. Try signing in again or use a public URL.":"Could not load this reference. Check the format, size, public access and revision. Any previous reference is unchanged.")
    }finally{
      if(epoch===id){waiting=false;controller=null;sync(result.textContent.split("\n")[0])}
    }
  }
  el("repoBrowse").onclick=()=>load(async signal=>{
    const {base,revision,repo:name}=publicRepo(repo.value,ref.value)
    const root="https://api.github.com/repos/"+name+"/"
    const [commit]=await publicGitJSON(root+"commits?sha="+encodeURIComponent(revision)+"&per_page=1",1000000,signal)
    const treeId=commit?.commit?.tree?.sha,sha=commit?.sha
    if(!/^[0-9a-f]{40}$/.test(sha)||!/^[0-9a-f]{40}$/.test(treeId))throw Error()
    const data=await publicGitJSON(base+"trees/"+treeId+"?recursive=1",4000000,signal)
    if(data.sha!==treeId)throw Error()
    const items=data.tree.filter(x=>x.type==="blob"&&/^100(644|755)$/.test(x.mode)&&/^[0-9a-f]{40}$/.test(x.sha)&&x.size>0&&x.size<=250000&&/\.(css|html|tsx|jsx|vue)$/i.test(x.path))
    const files=data.tree.filter(x=>x.type==="blob"&&/^100(644|755)$/.test(x.mode)&&typeof x.path==="string")
    const inventory=files.filter(x=>/^[0-9a-f]{40}$/.test(x.sha)&&x.size>0&&x.size<=250000&&/(?:\.(?:[cm]?js|[jt]sx?|vue|css|html|rs)|(?:^|\/)(?:package\.json|Cargo\.toml))$/.test(x.path))
    return {snapshot:{repo:name,root,sha},inventory,paths:new Set(files.map(x=>x.path)),partial:!!data.truncated,tree:items.slice(0,200),report:reviewTree(data),note:!items.length?"No eligible UI files. Review the scan below.":(items.length>200||data.truncated?"Partial list · ":"")+Math.min(200,items.length)+" eligible files. Choose one."}
  })
  async function readBlob(item,signal){
    const {base,repo:name}=publicRepo(repo.value,ref.value)
    const data=await publicGitJSON(base+"blobs/"+item.sha,450000,signal)
    if(data.sha!==item.sha||data.encoding!=="base64"||data.size!==item.size)throw Error()
    const bytes=Uint8Array.from(atob(data.content),c=>c.charCodeAt(0))
    if(bytes.length!==item.size)throw Error()
    return {remote:true,text:new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes),label:name+" / "+item.path+" · "+item.sha.slice(0,10)}
  }
  el("repoFetch").onclick=()=>load(signal=>readBlob(tree[Number(path.value)],signal))
  el("sourceRun").onclick=()=>load(async signal=>{
    if(!checked.size||checked.size>16)throw Error()
    const selected=[]
    for(const item of [...checked]){
      const {text}=await readBlob(item,signal)
      selected.push({path:item.path,text})
    }
    const edits=[]
    return {analysis:reviewSources(selected,paths,partial,edits),selected,edits}
  })
  el("connectFile").onchange=event=>{
    const input=event.target.files?.[0];event.target.value=""
    if(input)load(async()=>{
      if(input.size>4096||!input.name.toLowerCase().endsWith(".json"))throw Error()
      return {label:"Account snapshot",snapshot:true,text:await input.text()}
    })
  }
  file.onchange=()=>{
    const input=file.files?.[0];file.value=""
    if(input)load(async()=>{
      if(input.size>250000||!referenceProviders[provider()][2].split(",").some(ext=>input.name.toLowerCase().endsWith(ext)))throw Error()
      return {label:"Local file · "+input.name,text:await input.text()}
    })
  }
  el("applyReference").onclick=()=>{
    const entry=refs.get(provider())
    if(!entry||api.locked()||!["GitHub","Figma"].includes(provider()))return
    const d=api.designer.value
    if(!d&&entry.names.length<2&&!entry.accent){sync("Use two labels or create a design first.");return}
    if(!confirm(d?"Apply the suggested accent and add reference notes? Existing screens stay intact. Approval resets and generated files may become stale.":"Create editable sample screens using this reference? Review all labels before saving or sharing."))return
    const names=entry.names.length>=2?entry.names:["Overview","Details"]
    const design=d?{...d,accent:entry.accent||d.accent,screens:d.screens.map((s,i)=>({...s,note:[s.note,entry.names[i]?"Reference · "+entry.names[i]:""].filter(Boolean).join(" ").slice(0,400)}))}:
      {brand:"My project",direction:"Draft from a "+provider()+" reference. Review the sample content and screen order.",accent:entry.accent||"indigo",screens:names.map((title,i)=>({title:(i+1)+". "+title,layout:"detail",description:"Review the content for "+title+".",items:["Primary content","Supporting detail"],action:i===names.length-1?"Start over":"Next",next:(i+1)%names.length}))}
    if(api.designer.validate(design)){sync("Review the current design before applying.");return}
    api.designer.mount(design);api.open("design");api.changed()
  }
  el("inspectReference").onclick=()=>{if(!api.locked())api.open(referenceProviders[provider()][3])}
  sync()
  return {reset,refresh:()=>sync(),get dirty(){return !!(refs.size||repo.value||waiting||page)},forProvider:key=>refs.get(key)?.summary||"",get summary(){return [ciSummary.textContent,analysis.textContent,report.textContent,...[...refs].map(([k,v])=>k+" · "+v.summary)].filter(Boolean).join("\n")}}
}
