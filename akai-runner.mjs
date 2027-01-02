// Run from a dedicated tools directory. Only use reviewed, trusted projects.
// npm install --ignore-scripts --no-audit --no-fund esbuild@0.28.2 deno@2.9.10 typescript@5.9.3
// node akai-runner.mjs --run AKAI-project.json
import ts from "typescript"
import {build,version} from "esbuild"
import {existsSync,copyFileSync,readFileSync,writeFileSync,mkdtempSync,rmSync,statSync} from "node:fs"
import {join,posix} from "node:path"
import {tmpdir} from "node:os"
import {fileURLToPath} from "node:url"
import {createHash} from "node:crypto"
import {spawnSync} from "node:child_process"

if(process.argv.length!==4||!["--run","--site","--review","--browser"].includes(process.argv[2]))throw Error("Review the files first. Use node akai-runner.mjs --run AKAI-project.json")
const input=process.argv[3]
if(statSync(input).size>10000000)throw Error("Input too large")
const bytes=readFileSync(input),data=JSON.parse(bytes)
if(data.format!=="akai-build-1"||!Array.isArray(data.files)||!data.files.length||data.files.length>16)throw Error("Invalid selection")
const files=new Map()
for(const {path,text} of data.files){
  if(typeof path!=="string"||!/^[\w./-]+\.(m?js|ts|jsx|tsx|vue|css)$/.test(path)||path.startsWith("/")||path.startsWith("../")||posix.normalize(path)!==path||
    files.has(path)||typeof text!=="string"||text.length>250000)throw Error("Invalid source file")
  files.set(path,text)
}
const tests=[...files.keys()].filter(p=>/(?:^|[._/-])test\.([m]?js|ts|jsx|tsx)$/.test(p))
if(/\.css$/.test(data.entry)||!files.has(data.entry)||tests.includes(data.entry))throw Error("Choose a non-test entry file")
// Only the explicit --browser mode runs a reviewed component in Chromium.
// No local server, persistent profile, external assets or project-defined test commands.
function readSteps(text){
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

function markup(){return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\'; style-src \'self\'; base-uri \'none\'; form-action \'none\'"><title>AKAI local preview</title>'+(existsSync(join(dir,"app.css"))?'<link rel="stylesheet" href="./app.css">':'')+'<div id="root"></div><script src="./app.js"></script></html>'}

async function browserChecks(steps){
  const {chromium}=await import("playwright")
  const browser=await chromium.launch({chromiumSandbox:true,timeout:15000,...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{})})
  const base="https://akai.invalid/"
  const assets=new Map([[base,["text/html",markup()]],[base+"app.js",["text/javascript",readFileSync(join(dir,"app.js"))]]])
  if(existsSync(join(dir,"app.css")))assets.set(base+"app.css",["text/css",readFileSync(join(dir,"app.css"))])
  const results=[]
  try{
    for(const width of [360,1280]){
      const result={width,status:"failed",step:0}
      results.push(result)
      const context=await browser.newContext({offline:true,serviceWorkers:"block",acceptDownloads:false,viewport:{width,height:800}})
      let issue=false
      const timer=setTimeout(()=>context.close().catch(()=>{}),30000)
      try{
        await context.route("**/*",route=>{
          const request=route.request()
          const asset=assets.get(request.url())
          if(!asset||request.method()!=="GET"){issue=true;return route.abort()}
          return route.fulfill({contentType:asset[0],body:asset[1]})
        })
        const page=await context.newPage()
        context.on("page",other=>{issue=true;other.close().catch(()=>{})})
        page.on("pageerror",()=>{issue=true})
        page.on("dialog",d=>{issue=true;d.dismiss().catch(()=>{})})
        page.on("framenavigated",f=>{if(f!==page.mainFrame()||!f.url().startsWith(base))issue=true})
        page.setDefaultTimeout(3000)
        await page.goto(base)
        await page.locator("#root").waitFor({state:"visible"})
        if(issue)throw Error()
        for(const [i,step] of steps.entries()){
          result.step=i+1
          const root=page.locator("#root")
          if(step.action==="fill")await root.getByLabel(step.label,{exact:true}).fill(step.value)
          if(step.action==="click")await root.getByRole("button",{name:step.label,exact:true}).click()
          if(step.action==="expect")await root.getByText(step.label,{exact:true}).waitFor({state:"visible"})
          if(issue)throw Error()
        }
        result.status="passed"
      }catch(error){
        result.status=error.name==="TimeoutError"||context.pages().length===0?"timeout":"failed"
      }finally{
        clearTimeout(timer)
        await context.close()
      }
    }
  }finally{await browser.close()}
  return results
}

const browserMode=process.argv[2]==="--browser"
if(browserMode&&!/\.(jsx|tsx|vue)$/.test(data.entry))throw Error("Choose a React or Vue entry")
const steps=browserMode?readSteps(data.browserSteps):null
const family=process.platform==="linux"?"-glibc":""
const binary=process.platform==="win32"?"deno.exe":"deno"
const deno=fileURLToPath(new URL("./node_modules/@deno/"+process.platform+"-"+process.arch+family+"/"+binary,import.meta.url))
const dir=mkdtempSync(join(tmpdir(),"akai-check-"))
const env={DENO_DIR:dir,DENO_NO_UPDATE_CHECK:"1",NO_COLOR:"1",HOME:dir,TMPDIR:dir,TEMP:dir,TMP:dir}
if(process.platform==="win32")env.SystemRoot=process.env.SystemRoot
const exec=args=>spawnSync(deno,args,{cwd:dir,env,encoding:"utf8",timeout:15000,killSignal:"SIGKILL",maxBuffer:1000000,windowsHide:true,stdio:["ignore","pipe","pipe"]})
const report={format:"akai-result-1",digest:createHash("sha256").update(bytes).digest("hex"),build:"skipped",startup:"skipped",tests:"skipped",count:0}
const limits=["--quiet","--no-config","--no-lock","--no-remote","--no-npm","--no-prompt","--deny-read","--deny-write","--deny-net","--deny-env","--deny-run","--deny-ffi","--deny-sys","--deny-import","--no-check","--v8-flags=--max-old-space-size=128"]
const react=/\.[jt]sx$/.test(data.entry)
const vue=/\.vue$/.test(data.entry)
const framework=react||vue
const compiler=vue?await import("@vue/compiler-sfc"):null
const components=new Map()
function compileComponent(path){
  if(components.has(path))return components.get(path)
  const {descriptor:d,errors}=compiler.parse(files.get(path),{filename:path})
  if(errors.length||!d.template||d.template.src||d.template.lang||d.script||d.scriptSetup?.src||
    (d.scriptSetup?.lang&&d.scriptSetup.lang!=="js")||d.styles.length||d.customBlocks.length)
    throw Error("Use a local template, optional JavaScript script setup and imported CSS")
  const id=createHash("sha256").update(path).digest("hex").slice(0,10)
  let code
  if(d.scriptSetup){
    code=compiler.compileScript(d,{id,inlineTemplate:true,fs:{fileExists:()=>false,readFile:()=>undefined}}).content
  }else{
    const result=compiler.compileTemplate({source:d.template.content,id,filename:path})
    if(result.errors.length)throw Error("Invalid template")
    code=result.code+"\nexport default {render}"
  }
  components.set(path,code)
  return code
}
const tools=fileURLToPath(new URL(".",import.meta.url))
const runtime=vue?{
  "vue":"vue/dist/vue.runtime.esm-bundler.js",
  "vue/server-renderer":"@vue/server-renderer/dist/server-renderer.esm-bundler.js"
}:{
  "react":"react/index.js","react/jsx-runtime":"react/jsx-runtime.js",
  "react-dom":"react-dom/index.js","react-dom/client":"react-dom/client.js","react-dom/server":"react-dom/server.edge.js"
}
const plugin={name:"selected-files",setup(api){
  api.onResolve({filter:/.*/},args=>{
    if(args.kind==="entry-point")return {namespace:"selection",path:args.path}
    if(args.namespace==="file")return
    if(framework&&args.kind==="import-statement"&&Object.hasOwn(runtime,args.path))
      return {path:join(tools,"node_modules",runtime[args.path])}
    if(!["import-statement","import-rule"].includes(args.kind)||!/^\.{1,2}\//.test(args.path))return {errors:[{text:"Unsupported import"}]}
    const base=posix.join(posix.dirname(args.importer),args.path)
    const hits=["",".js",".mjs",".ts",".jsx",".tsx",...(vue?[".vue","/index.vue"]:[]),"/index.js","/index.mjs","/index.ts","/index.jsx","/index.tsx"].map(ext=>base+ext).filter(p=>files.has(p))
    if(hits.length!==1)return {errors:[{text:"Missing or ambiguous selected dependency"}]}
    return {namespace:"selection",path:hits[0]}
  })
  if(vue)api.onLoad({filter:/\.vue$/,namespace:"selection"},args=>({contents:compileComponent(args.path),loader:"js"}))
  api.onLoad({filter:/.*/,namespace:"selection"},args=>({contents:files.get(args.path),loader:args.path.split(".").pop().replace(/^mjs$/,"js")}))
}}
async function bundle(entry,name,mode){
  const input=vue&&mode?{stdin:{contents:'import App from "./'+entry+'";'+
    (mode==="server"?'import {createSSRApp} from "vue";import {renderToString} from "vue/server-renderer";const html=await renderToString(createSSRApp(App));if(!html.trim()||html==="<!---->")throw Error();console.log("AKAI_RENDER_OK")':
    'import {createApp} from "vue";createApp(App).mount("#root")')}}:mode?{stdin:{contents:'import App from "./'+entry+'";import {createElement} from "react";'+
    (mode==="server"?'import {renderToString} from "react-dom/server";const html=renderToString(createElement(App));if(!html.trim())throw Error();console.log("AKAI_RENDER_OK")':
    'import {createRoot} from "react-dom/client";createRoot(document.getElementById("root")).render(createElement(App))')}}:{entryPoints:[entry]}
  const result=await build({...input,plugins:[plugin],bundle:true,platform:framework?"browser":"neutral",format:mode==="browser"?"iife":"esm",
    jsx:"automatic",define:vue?{"process.env.NODE_ENV":'"production"',"__VUE_OPTIONS_API__":"true","__VUE_PROD_DEVTOOLS__":"false","__VUE_PROD_HYDRATION_MISMATCH_DETAILS__":"false"}:react?{"process.env.NODE_ENV":'"production"'}:{},outfile:join(dir,name),write:false,logLevel:"silent",metafile:true,tsconfigRaw:{}})
  if(result.warnings.length||Object.values(result.metafile.outputs).some(x=>x.imports.length))throw Error("Incomplete bundle")
  for(const file of result.outputFiles){
    if(file.path.endsWith(".css")&&mode!=="browser")continue
    if(![join(dir,name),join(dir,"app.css")].includes(file.path))throw Error()
    writeFileSync(file.path,file.contents,{flag:"wx"})
  }
}
// Only selected sources and the pinned compiler's standard declarations are visible.
function typeCheck(){
  const root="/selected/",lib="/standard/"
  const sources=new Map([...files].map(([name,text])=>[root+name,text]))
  if(react){
    for(const path of ["@types/react/index.d.ts","@types/react/global.d.ts","@types/react/jsx-runtime.d.ts","@types/react-dom/index.d.ts","@types/react-dom/server.d.ts","@types/react-dom/client.d.ts","csstype/index.d.ts"])
      sources.set("/node_modules/"+path,readFileSync(join(tools,"node_modules",path),"utf8"))
  }
  sources.set("/runtime.d.ts",[
    "declare namespace Deno {",
    "function test(name:string,fn:()=>void|Promise<void>):void;",
    "namespace test {function ignore(name:string,fn:()=>void|Promise<void>):void;}",
    "namespace env {function get(key:string):string|undefined;}",
    "}"
  ].join("\n"))
  const standard=name=>/^\/standard\/lib(?:\.[a-z0-9]+)*\.d\.ts$/.test(name)
  function read(name){
    if(!sources.has(name)&&standard(name)){
      try{sources.set(name,readFileSync(new URL("./node_modules/typescript/lib/"+name.slice(lib.length),import.meta.url),"utf8"))}catch{}
    }
    return sources.get(name)
  }
  const options={jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022,moduleResolution:ts.ModuleResolutionKind.Bundler,
    strict:true,types:[],noEmit:true,allowJs:true,allowImportingTsExtensions:true,skipLibCheck:true,lib:["lib.es2022.d.ts","lib.dom.d.ts"]}
  const host={
    fileExists:name=>read(name)!==undefined,readFile:read,getCurrentDirectory:()=>root,
    getDefaultLibFileName:()=>lib+"lib.es2022.d.ts",getCanonicalFileName:n=>n,
    useCaseSensitiveFileNames:()=>true,getNewLine:()=>"\n",writeFile(){},
    getSourceFile(name,target){
      const text=read(name)
      if(text!==undefined)return ts.createSourceFile(name,text,target)
    }
  }
  const program=ts.createProgram([...sources.keys()].filter(p=>!p.endsWith(".css")),options,host)
  const problems=ts.getPreEmitDiagnostics(program)
  for(const p of problems.slice(0,8)){
    const f=p.file,location=f&&p.start!=null?f.getLineAndCharacterOfPosition(p.start):null
    console.error("TS"+p.code,location?JSON.stringify(f.fileName)+" line "+(location.line+1):"compiler")
  }
  return problems.length?"failed":"passed"
}
const state=r=>r.error?.code==="ETIMEDOUT"?"timeout":r.error||r.status!==0?"failed":"passed"
try{
  const v=exec(["--version"])
  if(ts.version!=="5.9.3"||version!=="0.28.2"||!v.stdout?.startsWith("deno 2.9.10 "))throw Error("Install the pinned tools beside this runner first.")
  const targets=tests.map((_,i)=>"suite"+i+".test.mjs")
  async function compile(){
    report.types=!vue&&[...files.keys()].some(p=>/\.tsx?$/.test(p))?typeCheck():"skipped"
    try{
      if(vue&&[...files.keys()].some(p=>/\.(tsx?|jsx)$/.test(p)))throw Error("Select JavaScript modules and tests for Vue.")
      if(framework){
        await bundle(data.entry,"app.js","browser")
        await bundle(data.entry,"entry.mjs","server")
      }else await bundle(data.entry,"entry.mjs")
      for(const [i,path] of tests.entries())await bundle(path,targets[i])
      report.build="passed"
    }catch(e){
      report.build="failed"
      const loc=e.errors?.[0]?.location
      if(loc)console.error("Check",JSON.stringify(loc.file), "line",loc.line)
    }
  }
  function verify(){
    if(report.build==="passed"){
      const startup=exec(["run",...limits,"entry.mjs"])
      report.startup=state(startup)
      if(framework&&report.startup==="passed"&&!startup.stdout.trim().endsWith("AKAI_RENDER_OK"))report.startup="failed"
      if(tests.length){
        const run=exec(["test",...limits,"--reporter=junit",...targets])
        report.tests=state(run)
        const xml=run.stdout||""
        const count=Number(xml.match(/<testsuites [^>]*?tests="(\d+)"/)?.[1]||0)
        report.count=count
        if(report.tests==="passed"&&(!count||!xml.trim().endsWith("</testsuites>")||/<skipped\b|(?:disabled|failures|errors)="[1-9]/.test(xml)))report.tests="unverified"
      }
    }
  }
  function save(){
    const out=mkdtempSync(join(process.cwd(),"AKAI-site-"))
    for(const name of ["app.js","app.css"])if(existsSync(join(dir,name)))copyFileSync(join(dir,name),join(out,name))
    writeFileSync(join(out,"index.html"),markup(),{flag:"wx"})
    console.log("Local browser build",out)
  }
  const eligible=()=>framework&&report.types!=="failed"&&[report.build,report.startup,report.tests].every(s=>s==="passed")
  if(process.argv[2]==="--review"){
    // Keep prompts, source, project identifiers and credentials out of graph state.
    process.env.LANGSMITH_TRACING=process.env.LANGCHAIN_TRACING_V2=process.env.LANGCHAIN_TRACING="false"
    const {StateGraph,Annotation,MemorySaver,Command,interrupt,START,END}=await import("@langchain/langgraph")
    const {createInterface}=await import("node:readline")
    const schema=Annotation.Root({built:Annotation(),passed:Annotation(),approved:Annotation()})
    const graph=new StateGraph(schema)
      .addNode("compile",async()=>{await compile();return {built:report.build==="passed"}})
      .addNode("verify",()=>{verify();return {passed:eligible()}})
      .addNode("review",()=>({approved:interrupt("Save the verified browser build locally?")===true}))
      .addNode("save",()=>{save();return {approved:true}})
      .addEdge(START,"compile")
      .addConditionalEdges("compile",s=>s.built?"verify":END)
      .addConditionalEdges("verify",s=>s.passed?"review":END)
      .addConditionalEdges("review",s=>s.approved?"save":END)
      .addEdge("save",END).compile({checkpointer:new MemorySaver()})
    const config={configurable:{thread_id:crypto.randomUUID()}}
    const pending=await graph.invoke({built:false,passed:false,approved:false},config)
    if(pending.__interrupt__?.length){
      console.log("Bundle and startup passed ·",report.count,"tests passed · TypeScript",report.types)
      console.log("Save this local site? Type SAVE to approve. Any other input cancels.")
      const lines=createInterface({input:process.stdin,terminal:false})
      let approved=false
      try{for await(const line of lines){approved=line.trim()==="SAVE";break}}finally{lines.close()}
      if(!readFileSync(input).equals(bytes)){approved=false;console.log("Input changed. Review a fresh build.")}
      await graph.invoke(new Command({resume:approved}),config)
      if(!approved)console.log("Site creation cancelled.")
    }
  }else{
    await compile()
    verify()
    if(browserMode){
      if(framework&&report.types!=="failed"&&report.build==="passed"&&report.startup==="passed"&&(!tests.length||report.tests==="passed")){
        try{
          report.browser=await browserChecks(steps)
          for(const row of report.browser)console.log("Browser",row.width,"px",row.status,"· step",row.step)
        }catch{report.browser="unavailable";console.error("Browser check unavailable. Verify the Playwright installation and Chromium sandbox.")}
      }else report.browser="skipped"
    }
    if(process.argv[2]==="--site"&&eligible())save()
  }
}finally{rmSync(dir,{force:true,recursive:true})}
const output="AKAI-result-"+report.digest.slice(0,12)+"-"+Date.now()+".json"
writeFileSync(output,JSON.stringify(report),{flag:"wx"})
console.log("TypeScript",report.types,"· Bundle",report.build,"· startup",report.startup,"· tests",report.tests,"· cases",report.count,"·",output)
if(browserMode){
  if(!Array.isArray(report.browser)||report.browser.some(r=>r.status!=="passed"))process.exitCode=1
}else if(report.types==="failed"||[report.build,report.startup,report.tests].some(s=>s!=="passed"))process.exitCode=1

