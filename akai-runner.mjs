// Run from a dedicated tools directory. Only use reviewed, trusted projects.
// npm install --ignore-scripts --no-audit --no-fund esbuild@0.28.2 deno@2.9.10 typescript@5.9.3
// node akai-runner.mjs --run AKAI-project.json
import ts from "typescript"
import {build,version} from "esbuild"
import {readFileSync,writeFileSync,mkdtempSync,rmSync,statSync} from "node:fs"
import {join,posix} from "node:path"
import {tmpdir} from "node:os"
import {fileURLToPath} from "node:url"
import {createHash} from "node:crypto"
import {spawnSync} from "node:child_process"

if(process.argv.length!==4||process.argv[2]!=="--run")throw Error("Review the files first. Use node akai-runner.mjs --run AKAI-project.json")
const input=process.argv[3]
if(statSync(input).size>10000000)throw Error("Input too large")
const bytes=readFileSync(input),data=JSON.parse(bytes)
if(data.format!=="akai-build-1"||!Array.isArray(data.files)||!data.files.length||data.files.length>6)throw Error("Invalid selection")
const files=new Map()
for(const {path,text} of data.files){
  if(typeof path!=="string"||!/^[\w./-]+\.(m?js|ts)$/.test(path)||path.startsWith("/")||path.startsWith("../")||posix.normalize(path)!==path||
    files.has(path)||typeof text!=="string"||text.length>250000)throw Error("Invalid source file")
  files.set(path,text)
}
const tests=[...files.keys()].filter(p=>/(?:^|[._/-])test\.([m]?js|ts)$/.test(p))
if(!files.has(data.entry)||tests.includes(data.entry))throw Error("Choose a non-test entry file")
const family=process.platform==="linux"?"-glibc":""
const binary=process.platform==="win32"?"deno.exe":"deno"
const deno=fileURLToPath(new URL("./node_modules/@deno/"+process.platform+"-"+process.arch+family+"/"+binary,import.meta.url))
const dir=mkdtempSync(join(tmpdir(),"akai-check-"))
const env={DENO_DIR:dir,DENO_NO_UPDATE_CHECK:"1",NO_COLOR:"1",HOME:dir,TMPDIR:dir,TEMP:dir,TMP:dir}
if(process.platform==="win32")env.SystemRoot=process.env.SystemRoot
const exec=args=>spawnSync(deno,args,{cwd:dir,env,encoding:"utf8",timeout:15000,killSignal:"SIGKILL",maxBuffer:1000000,windowsHide:true,stdio:["ignore","pipe","pipe"]})
const report={format:"akai-result-1",digest:createHash("sha256").update(bytes).digest("hex"),build:"skipped",startup:"skipped",tests:"skipped",count:0}
const limits=["--quiet","--no-config","--no-lock","--no-remote","--no-npm","--no-prompt","--deny-read","--deny-write","--deny-net","--deny-env","--deny-run","--deny-ffi","--deny-sys","--deny-import","--no-check","--v8-flags=--max-old-space-size=128"]
const plugin={name:"selected-files",setup(api){
  api.onResolve({filter:/.*/},args=>{
    if(args.kind==="entry-point")return {namespace:"selection",path:args.path}
    if(args.kind!=="import-statement"||!/^\.{1,2}\//.test(args.path))return {errors:[{text:"Only relative static imports are supported"}]}
    const base=posix.join(posix.dirname(args.importer),args.path)
    const hits=["",".js",".mjs",".ts","/index.js","/index.mjs","/index.ts"].map(ext=>base+ext).filter(p=>files.has(p))
    if(hits.length!==1)return {errors:[{text:"Missing or ambiguous selected dependency"}]}
    return {namespace:"selection",path:hits[0]}
  })
  api.onLoad({filter:/.*/,namespace:"selection"},args=>({contents:files.get(args.path),loader:args.path.endsWith(".ts")?"ts":"js"}))
}}
async function bundle(entry,name){
  const result=await build({entryPoints:[entry],plugins:[plugin],bundle:true,platform:"neutral",format:"esm",write:false,logLevel:"silent",metafile:true,tsconfigRaw:{}})
  if(result.warnings.length||Object.values(result.metafile.outputs).some(x=>x.imports.length))throw Error("Incomplete bundle")
  writeFileSync(join(dir,name),result.outputFiles[0].contents,{flag:"wx"})
}
// Only selected sources and the pinned compiler's standard declarations are visible.
function typeCheck(){
  const root="/selected/",lib="/standard/"
  const sources=new Map([...files].map(([name,text])=>[root+name,text]))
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
  const options={module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022,moduleResolution:ts.ModuleResolutionKind.Bundler,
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
  const program=ts.createProgram([...sources.keys()],options,host)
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
  report.types=[...files.keys()].some(p=>p.endsWith(".ts"))?typeCheck():"skipped"
  const targets=tests.map((_,i)=>"suite"+i+".test.mjs")
  try{
    await bundle(data.entry,"entry.mjs")
    for(const [i,path] of tests.entries())await bundle(path,targets[i])
    report.build="passed"
  }catch(e){
    report.build="failed"
    const loc=e.errors?.[0]?.location
    if(loc)console.error("Check",JSON.stringify(loc.file), "line",loc.line)
  }
  if(report.build==="passed"){
    report.startup=state(exec(["run",...limits,"entry.mjs"]))
    if(tests.length){
      const run=exec(["test",...limits,"--reporter=junit",...targets])
      report.tests=state(run)
      const xml=run.stdout||""
      const count=Number(xml.match(/<testsuites [^>]*?tests="(\d+)"/)?.[1]||0)
      report.count=count
      if(report.tests==="passed"&&(!count||!xml.trim().endsWith("</testsuites>")||/<skipped\b|(?:disabled|failures|errors)="[1-9]/.test(xml)))report.tests="unverified"
    }
  }
}finally{rmSync(dir,{force:true,recursive:true})}
const output="AKAI-result-"+report.digest.slice(0,12)+"-"+Date.now()+".json"
writeFileSync(output,JSON.stringify(report),{flag:"wx"})
console.log("TypeScript",report.types,"· Bundle",report.build,"· startup",report.startup,"· tests",report.tests,"· cases",report.count,"·",output)
if(report.types==="failed"||[report.build,report.startup,report.tests].some(s=>s!=="passed"))process.exitCode=1
