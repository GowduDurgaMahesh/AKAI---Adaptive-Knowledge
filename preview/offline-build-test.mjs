// Set AKAI_TOOLS to a dedicated directory containing the three pinned tools.
import assert from "node:assert/strict"
import {spawnSync} from "node:child_process"
import {mkdtempSync,rmSync,readFileSync,writeFileSync,readdirSync,copyFileSync} from "node:fs"
import {tmpdir} from "node:os"
import {join,resolve} from "node:path"
import {createHash} from "node:crypto"
const tools=resolve(process.env.AKAI_TOOLS||"preview")
const runner=join(tools,"akai-runner.mjs")
if(runner!==resolve("preview/akai-runner.mjs"))copyFileSync("preview/akai-runner.mjs",runner)
const fixture=[
 {path:"main.ts",text:'import {sum} from "./lib/sum.ts"; if(sum(3,4)!==7)throw Error()'},
 {path:"lib/sum.ts",text:'export function sum(a:number,b:number){return a+b}'},
 {path:"sum.test.ts",text:'import {sum} from "./lib/sum.ts"; Deno.test("sum",()=>{if(sum(1,2)!==3)throw Error()})'}
]
function check(files,expected,types){
  const cwd=mkdtempSync(join(tmpdir(),"akai-fixture-"))
  try{
    const bytes=JSON.stringify({format:"akai-build-1",entry:"main.ts",files})
    writeFileSync(join(cwd,"source.json"),bytes)
    const run=spawnSync(process.execPath,[runner,"--run","source.json"],{cwd,encoding:"utf8",timeout:40000})
    const name=readdirSync(cwd).find(n=>n.startsWith("AKAI-result-"))
    assert(name,run.stderr)
    const r=JSON.parse(readFileSync(join(cwd,name)))
    assert.equal(r.digest,createHash("sha256").update(bytes).digest("hex"))
    assert.equal([r.build,r.startup,r.tests].join(" "),expected)
    if(types)assert.equal(r.types,types,run.stderr)
    assert.equal(run.status,types!=="failed"&&expected==="passed passed passed"?0:1)
  }finally{rmSync(cwd,{recursive:true,force:true})}
}
const change=(i,text)=>fixture.map((f,j)=>i===j?{...f,text}:f)
check(fixture,"passed passed passed","passed")
check(change(1,'export function sum(a:number,b:number):string{return a+b}'),"passed passed passed","failed")
check(fixture.slice(0,2),"passed passed skipped")
check(fixture.slice(0,1),"failed skipped skipped")
check(change(0,'import "external-package"'),"failed skipped skipped")
check(change(0,'throw Error("startup")'),"passed failed passed")
check(change(0,'Deno.env.get("EXAMPLE")'),"passed failed passed")
check(change(2,'Deno.test("failure",()=>{throw Error()})'),"passed passed failed")
check(change(2,'Deno.test.ignore("skipped",()=>{})'),"passed passed unverified")
console.log("Nine offline fixtures passed for build, startup, permissions, missing dependencies, failed and skipped tests")
