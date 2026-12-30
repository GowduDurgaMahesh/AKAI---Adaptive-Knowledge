import {probe} from "./akai-providers.mjs"
import assert from "node:assert/strict"
import {mkdtempSync,writeFileSync,readFileSync,copyFileSync,readdirSync,rmSync,symlinkSync} from "node:fs"
import {spawnSync} from "node:child_process"
import {join,resolve} from "node:path"
import {tmpdir} from "node:os"
for(const name of ["groq","cloudflare"]){
  const env={GROQ_API_KEY:"fictional-g",CLOUDFLARE_API_TOKEN:"fictional-c",CLOUDFLARE_ACCOUNT_ID:"a".repeat(32)}
  const g=name==="groq"
  let calls=0
  const result=await probe(name,env,(url,init)=>{
    calls++
    assert.equal(new URL(url).origin,g?"https://api.groq.com":"https://api.cloudflare.com")
    assert.equal(init.headers.Authorization,g?"Bearer fictional-g":"Bearer fictional-c")
    assert.equal(init.method,"GET")
    assert.equal(init.redirect,"error")
    assert(!init.body)
    return Response.json(g?{data:[{id:"openai/gpt-oss-120b"},{id:"private"}]}:{success:true,result:[{name:"@cf/openai/gpt-oss-120b"}]})
  })
  assert.equal(result,"Listed · openai/gpt-oss-120b")
  assert.equal(calls,1)
  for(const status of [403,429,500])assert(!/Listed|private/.test(await probe(name,env,()=>new Response("private",{status}))))
  assert.equal(await probe(name,{}),"Missing local credential")
}
const root=mkdtempSync(join(tmpdir(),"akai-review-"))
try{
  const runner=join(root,"akai-runner.mjs")
  copyFileSync("preview/akai-runner.mjs",runner)
  symlinkSync(resolve(process.env.AKAI_TOOLS||"preview","node_modules"),join(root,"node_modules"),"junction")
  for(const [answer,fail,save] of [["SAVE",false,true],["no",false,false],["SAVE",true,false]]){
    const cwd=mkdtempSync(join(root,"check-"))
    const data={format:"akai-build-1",entry:"App.jsx",files:[
      {path:"App.jsx",text:"export default function App(){return <h1>Books</h1>}"},
      {path:"books.test.js",text:'Deno.test("books",()=>{'+(fail?'throw Error()':'')+'})'}]}
    writeFileSync(join(cwd,"app.json"),JSON.stringify(data))
    const run=spawnSync(process.execPath,[runner,"--review","app.json"],{input:answer+"\n",cwd,timeout:45000,encoding:"utf8"})
    assert.equal(run.status,fail?1:0,run.stderr)
    assert.equal(run.stdout.includes("Type SAVE"),!fail)
    assert.equal(readdirSync(cwd).filter(f=>f.startsWith("AKAI-site-")).length,Number(save))
    const reports=readdirSync(cwd).filter(f=>f.startsWith("AKAI-result-"))
    assert.equal(reports.length,1)
    assert.equal(JSON.parse(readFileSync(join(cwd,reports[0]))).tests,fail?"failed":"passed")
  }
  console.log("Catalog probes and LangGraph approval, cancellation and failed tests passed")
}finally{rmSync(root,{recursive:true,force:true})}
