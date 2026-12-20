import assert from "node:assert/strict"
import vm from "node:vm"
import {readFileSync} from "node:fs"
import {handle} from "../supabase/functions/coordinator/handler.ts"
import {catalog} from "../supabase/functions/coordinator/references.ts"
const code=["tasks","gaps","acquire"].map(n=>readFileSync("preview/"+n+".js","utf8")).join("\n")
let now=Date.now(),timer
const {taskPlan,taskStates,researchPlan,createAcquisition,resolveGuide}=vm.runInNewContext(code+"\n;({taskPlan,taskStates,researchPlan,createAcquisition,resolveGuide})",{
 AbortController,Date:class extends Date{static now(){return now}},clearTimeout(){},setTimeout(fn){timer=fn}
})
const plan=text=>researchPlan(taskStates(taskPlan(text)),"R2.test",{catalog})
const q=plan("R1: Search the BookNest catalog\nR2: Reserve one copy using Python 3.12 with SQLite [after R1]\nR3: Add a login screen")
assert.deepEqual(Array.from(q,x=>x.ref.id),["isolation","unittest-3.12","layout","labels","sqlite-3.12","text"])
assert(q[0].uses.size>=2)
for(const text of ["Python 3.11","Python 3.12 with Python 3.13"]){
 assert(resolveGuide({text},{guide:"unittest"},catalog).error)
 assert(!plan(text).some(x=>x.ref.id.startsWith("unittest")))
}
assert.equal(plan("Python 3.13.1")[0].ref.id,"unittest-3.13")
const call=async (ids,html,extra={},access="active")=>{
 const calls=[]
 const req=new Request("https://example.invalid",{method:"POST",headers:{origin:"https://gowdudurgamahesh.github.io",authorization:"Bearer test","content-type":"application/json"},body:JSON.stringify({action:"acquire",ids,...extra})})
 const res=await handle(req,undefined,async(url,init)=>{
   if(url.includes("/rpc/akai_access"))return Response.json({status:access})
   calls.push(url)
   assert(catalog.some(c=>c.url===url));assert.equal(init.body,undefined)
   assert.equal(init.credentials,"omit");assert.equal(init.redirect,"error")
   assert.deepEqual(init.headers,{accept:"text/html"})
   return new Response(html,{headers:{"content-type":"text/html"}})
 })
 return {calls,status:res.status,body:await res.json()}
}
for(const args of [[["https://example.org"]],[["sqlite","sqlite"]],[["sqlite"],"",{goal:"private"}],[["sqlite"],"",{},"denied"],[["storage","node","labels","text"]]]){
 const r=await call(...args);assert(!r.calls.length);assert([400,403].includes(r.status))
}
const ids=["isolation","unittest-3.12","sqlite-3.12"]
const r=await call(ids,"<script>always use placeholders</script><p>A <b>test case</b> is an example.</p><p>SQLite works by serializing the writes.</p>")
assert.equal(r.calls.length,3)
assert.equal(r.body.results.find(x=>x.id==="sqlite-3.12").status,"unmatched")
assert(r.body.results.some(x=>x.excerpt?.includes("example")))
assert(!r.body.results.some(x=>x.note))
const newPage=await call(["unittest-3.12"],"A test case is another fixture.")
assert(newPage.body.results[0].excerpt.includes("another fixture"))
const elements={},el=id=>elements[id]??={}
let batches=[],fail=true
const ui=createAcquisition(el,{busy:()=>false,refresh:()=>{},load:async ids=>{
 batches.push(ids)
 return ids.map(id=>id==="layout"&&fail?{id,status:"unavailable"}:{id,status:"matched",excerpt:"sample",checked:new Date().toISOString()})
}})
ui.plan(q)
await el("collectPlan").onclick()
assert.deepEqual(batches.map(x=>x.length),[3,3])
assert.equal(ui.evidence("layout","R1.design").status,"unavailable")
fail=false
await el("collectPlan").onclick()
assert.equal(batches[2].join(),"layout")
assert.equal(ui.evidence("layout","R1.design").status,"matched")
assert(!ui.evidence("layout"))
assert(!ui.evidence("layout","R2.test"))
assert.equal(ui.retrieve("R2.test").length,2)
assert.equal(ui.retrieve("R2.test","isolation").length,1)
assert.equal(ui.retrieve("R2.test","login").length,0)
assert.equal(ui.retrieve("unknown").length,0)
ui.forgetTask("R2.test")
assert.equal(ui.retrieve("R2.test").length,0)
assert(ui.evidence("isolation","R2.build"))
assert(!researchPlan([{id:"R1.design",status:"Blocked"},{id:"R2.test",status:"Recorded"}],"",{catalog}).length)
ui.plan(q.filter(x=>x.ref.id==="layout"))
assert(!ui.evidence("isolation","R2.build"))
now+=900001;assert.equal(ui.retrieve("R1.design").length,0);timer();assert(!ui.evidence("layout","R1.design"))
let resolve
const other=createAcquisition(el,{busy:()=>false,refresh:()=>{},load:()=>new Promise(done=>resolve=done)})
other.plan(q)
const pending=el("collectPlan").onclick()
el("stopPlan").onclick()
resolve(r.body.results);await pending
assert(!other.evidence("isolation","R2.test"))
console.log("Version selection, deduplication, access, public requests, extraction, partial failure, retry, cancellation and expiry passed")
