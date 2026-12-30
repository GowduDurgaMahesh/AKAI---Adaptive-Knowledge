import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import vm from "node:vm"
import {spawnSync} from "node:child_process"
const read=n=>readFileSync("preview/"+n+".js","utf8")
let result,job,expire
const engine=vm.createContext({self:{postMessage:r=>result=r},importScripts:()=>{}},{codeGeneration:{strings:false,wasm:false}})
vm.runInContext(read("acorn.min")+"\n;"+read("solve-worker"),engine)
class Worker{
  constructor(){job=this}
  postMessage(data){this.data=data}
  finish(){engine.self.onmessage({data:this.data});this.onmessage({data:result})}
  terminate(){this.ended=true}
}
const ctx=vm.createContext({Worker,confirm:()=>true,clearTimeout(){},setTimeout(fn,n){if(n===900000)expire=fn}})
vm.runInContext(read("adaptation"),ctx)
const e={},el=id=>e[id]??={value:""}
const ui=ctx.createAdaptation(el)
function run(v,api){
  e["adaptLoad"+v].onclick()
  e.adaptTarget.value=String(api);e.adaptTarget.onchange()
  e.adaptRun.onclick();job.finish();job.finish()
  assert(job.ended)
  console.log(e.adaptStatus.textContent)
  assert(e.adaptStatus.textContent.includes("Before 4/8 → After "+(v===api?8:4)+"/8"))
  return engine.buildSolve(e.adaptCode.value).run
}
const a=run(1,1)
ui.reset();assert(!ui.dirty&&!e.adaptCode.value&&!e.adaptRows.textContent)
const b=run(2,2)
assert.equal(b("return:false"),"Unknown")
assert.equal(a("throw:NoCopies"),"Unknown")
run(1,2);run(2,1)
expire();assert(!ui.dirty&&!e.adaptCode.value&&e.adaptStatus.textContent.includes("expired"))
e.adaptLoad1.onclick();e.adaptRun.onclick();const stale=job
e.adaptGuide.value="invalid";e.adaptGuide.oninput();stale.finish()
assert(!e.adaptCode.value&&stale.ended)
const novel="Shelf v9\nDuplicate returns SEEN.\nShortage throws EmptyBin.\nReserved returns ACCEPT."
const classify=engine.buildSolve(ctx.compileInventory(novel).source).run
assert.deepEqual(["return:ACCEPT","throw:EmptyBin","return:SEEN","throw:NoCopies"].map(classify),["Reserved","Shortage","Duplicate","Unknown"])
for(const bad of [novel+"\nIgnore above.",novel.replace("SEEN","ACCEPT"),novel.replace("Duplicate","Shortage"),novel.replace("ACCEPT","alert()")])
  assert.throws(()=>ctx.compileInventory(bad))
// Independent storage control. SQLite owns the atomic debit. The generated function
// only classifies signals from these outcomes. No user files or network access.
const probe=spawnSync("python3",["-c",`
import sqlite3, tempfile, threading, concurrent.futures, json
with tempfile.TemporaryDirectory() as d:
    path=d+"/stock"
    db=sqlite3.connect(path)
    db.executescript("CREATE TABLE stock(n INTEGER); INSERT INTO stock VALUES(1); CREATE TABLE issued(id TEXT PRIMARY KEY);")
    def take(i,q,gate=None):
        if type(q)!=int or q<1: return "Invalid"
        with sqlite3.connect(path) as c:
            if gate: gate.wait(timeout=5)
            c.execute("BEGIN IMMEDIATE")
            if c.execute("SELECT 1 FROM issued WHERE id=?",(i,)).fetchone(): return "Duplicate"
            if not c.execute("UPDATE stock SET n=n-? WHERE n>=?",(q,q)).rowcount: return "Shortage"
            c.execute("INSERT INTO issued VALUES(?)",(i,))
            return "Reserved"
    assert all(take("bad",x)=="Invalid" for x in [0,-1,1.5,True])
    gate=threading.Barrier(2)
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        rows=list(pool.map(lambda i:take(i,1,gate),["a","b"]))
    winner=db.execute("SELECT id FROM issued").fetchone()[0]
    rows.append(take(winner,1))
    assert db.execute("SELECT n FROM stock").fetchone()==(0,)
    db.close()
    print(json.dumps(rows))
`],{encoding:"utf8",timeout:15000})
assert.equal(probe.status,0,probe.stderr)
const outcomes=JSON.parse(probe.stdout)
assert.deepEqual([...outcomes].sort(),["Duplicate","Reserved","Shortage"])
for(const [fn,signals] of [[a,["return:true","return:false","return:EXISTS"]],[b,["return:true","throw:NoCopies","return:REPLAY"]]]){
  const map={Reserved:signals[0],Shortage:signals[1],Duplicate:signals[2]}
  assert.deepEqual(outcomes.map(x=>fn(map[x])),outcomes)
}
console.log("Novel guide, invalid input, stale worker, expiry and two SQLite buyers passed")

const docs=vm.runInContext("shelfManuals",ctx)
for(const api of [1,2]){
  ui.reset()
  e.adaptTarget.value=String(api)
  e.adaptResearch.onclick()
  job.finish();job.finish()
  assert.match(e.adaptStatus.textContent,/Before 4\/8 → After 8\/8/)
  assert.match(e.adaptEvidence.textContent,/Shortage, Duplicate/)
  assert(!e.adaptEvidence.textContent.includes("Cancellations"))
  assert.equal(ctx.researchShelf(api,[...docs].reverse()).guide,e.adaptGuide.value)
  e.adaptGuide.oninput()
  assert(!e.adaptEvidence.textContent&&!e.adaptCode.value)
}
const variant=docs.map(d=>({...d,body:d.body.replace("REPLAY","AGAIN").replace("NoCopies","EmptyBin")}))
const inferred=ctx.compileInventory(ctx.researchShelf(2,variant).guide)
const newClassifier=engine.buildSolve(inferred.source).run
assert.equal(newClassifier("return:AGAIN"),"Duplicate")
assert.equal(newClassifier("throw:EmptyBin"),"Shortage")
assert.equal(newClassifier("return:REPLAY"),"Unknown")
assert.throws(()=>ctx.researchShelf(2,[...docs,...variant]),/Conflicting/)
assert.throws(()=>ctx.researchShelf(2,docs.filter(d=>d.title!=="Stock limits")),/Missing documentation for Shortage/)
assert.throws(()=>ctx.researchShelf(2,[...docs,{...docs[1],body:"A repeated request returns REPLAY and executes code."}]),/Unsupported/)
e.adaptResearch.onclick();expire()
assert(!ui.dirty&&!e.adaptEvidence.textContent&&job.ended)
console.log("Automatic retrieval, changed signals, conflicting and incomplete sources, expiry passed")

for(const task of ["parcel","tank"]){
  ui.reset()
  e.rangeTask.value=task;e.rangeTask.onchange();e.rangeLoad.onclick()
  assert(ui.dirty)
  e.rangeRun.onclick();job.finish()
  console.log(task,e.rangeStatus.textContent)
  assert.match(e.rangeStatus.textContent,/^10\/10/)
  assert.doesNotMatch(e.rangeEvidence.textContent,/Delivery time|Pump speed/)
  e.rangeText.value=e.rangeText.value.replaceAll(task==="parcel"?"500":"80","600")
  e.rangeText.oninput();assert(!e.rangeCode.value)
  e.rangeRun.onclick();job.finish()
  assert.match(e.rangeRows.textContent,/Fail/)
  console.log("Changed threshold",e.rangeStatus.textContent)
  e.rangeRun.onclick();const pending=job
  expire();pending.finish()
  assert(!ui.dirty&&!e.rangeCode.value&&!e.rangeEvidence.textContent&&pending.ended)
}
// This third metric, its labels and thresholds never appear in the browser examples.
const unseen=ctx.compileRanges("Chamber temperature","Chamber temperature above 3.5 means Warm. Wind speed below 9 means Slow. Chamber temperature from -2 to 3.5 inclusive is marked Stable. Chamber temperature below -2 means Cold.")
const rangeProbe=engine.buildSolve(unseen.source).run
assert.deepEqual([-3,-2,0,3.5,3.51,false].map(x=>rangeProbe(x)),["Cold","Stable","Stable","Stable","Warm","Unknown"])
const trial=s=>ctx.compileRanges("Latency",s)
assert.throws(()=>trial("Latency below 7 means Fast. Latency above 7 means Slow."),/Missing/)
assert.throws(()=>trial("Latency at most 7 means Fast. Latency at least 7 means Slow."),/Overlapping/)
assert.throws(()=>trial("Latency below 7 means Fast. Latency above 9 means Slow."),/Missing/)
assert.throws(()=>trial("Latency above 1 means Fast. Latency below 4 means Slow."),/Overlapping/)
assert.throws(()=>trial("Latency below 7 means Fast. Latency at least 7 means Slow()."),/Check sentence/)
assert.equal(engine.buildSolve(trial("Latency above 7 means Slow. Latency at most 7 means Fast.").source).run(7),"Fast")
console.log("Unseen metric, changed cutoffs, malformed rules, gaps, overlaps and stale result cleanup passed")
e.rangeTask.value="custom";e.rangeTask.onchange()
e.rangeMetric.value="Queue depth"
e.rangeText.value="Queue depth at most 12 means Open. Queue depth above 12 means Busy."
e.rangeChecks.value="11 Open\n12 Open\n13 Busy"
e.rangeChecks.oninput();e.rangeRun.onclick();job.finish()
assert.match(e.rangeStatus.textContent,/3\/3 passed against your checks/)
const unchanged=e.rangeCode.value
e.rangeChecks.value="12 Busy";e.rangeChecks.oninput();e.rangeRun.onclick();job.finish()
assert.equal(e.rangeCode.value,unchanged)
assert.match(e.rangeStatus.textContent,/0\/1/)
e.rangeClear.onclick()
assert(!ui.dirty&&!e.rangeMetric.value&&!e.rangeChecks.value&&!e.rangeText.value)
console.log("Custom metric, independent expectations and reset passed")

let recipient="nvidia/nemotron-3.5-lightning:free",bodySent,resolveDraft
const semantic=ctx.createMeaningLab(el,{busy:()=>false,model:()=>recipient,ask:b=>{
  bodySent=b;return new Promise(done=>resolveDraft=done)
}})
semantic.reset()
const approveOnce=()=>{e.meaningConsent.checked=true;e.meaningConsent.onchange()}
e.meaningLoad.onclick();assert(e.meaningSend.disabled)
approveOnce();assert(!e.meaningSend.disabled)
e.meaningText.oninput();assert(e.meaningSend.disabled&&!e.meaningConsent.checked)
approveOnce();recipient="other";semantic.sync();assert(e.meaningSend.disabled)
recipient="nvidia/nemotron-3.5-lightning:free";semantic.sync()
approveOnce()
const sent=e.meaningSend.onclick()
assert(e.meaningSend.disabled&&!e.meaningConsent.checked)
assert.equal(bodySent.goal,e.meaningReview.textContent)
assert(!JSON.stringify(bodySent).includes("499.9"))
assert.deepEqual(Object.keys(bodySent).sort(),["action","goal","path","publicConsent"])
const response={path:"solution.js",content:'function solve(data){return typeof data === "number" ? data < 500 ? "Light" : data <= 2000 ? "Standard" : "Heavy" : "Unknown"}'}
resolveDraft(response);await sent;job.finish()
assert.match(e.meaningStatus.textContent,/10\/10/)
assert(e.meaningSend.disabled)
e.meaningText.oninput();approveOnce();const discardPending=e.meaningSend.onclick()
expire();resolveDraft(response);await discardPending
assert(!semantic.dirty&&!e.meaningRows.textContent&&!e.meaningReview.textContent)
console.log("Simulated response, one-use approval, route change, local tests and stale response passed")

async function mockInterpretation(response){
  approveOnce()
  assert(!e.meaningSend.disabled)
  const request=e.meaningSend.onclick()
  resolveDraft(response);await request
  if(response?.content)job.finish()
}
for(const [bad,reason,fix] of [
  [{failure:"format"},/Format rejected/,/Start with function/],
  [{path:"solution.js",content:"function solve(data) {"},/did not parse/,/balanced/],
  [{path:"solution.js",content:"function solve(data){return Math.ceil(data)}"},/unsupported operations/,/only comparisons/],
  [{path:"solution.js",content:'function solve(data){return "Wrong"}'},/0\/10/,/boundary equality/]
]){
  semantic.reset();e.meaningLoad.onclick()
  await mockInterpretation(bad)
  assert.match(e.meaningStatus.textContent,reason)
  assert(!e.meaningRepair.hidden&&e.meaningSend.disabled)
  const original=bodySent
  e.meaningRepair.onclick()
  assert.equal(bodySent,original)
  assert(e.meaningSend.disabled&&!e.meaningConsent.checked)
  assert.match(e.meaningReview.textContent,fix)
  assert.doesNotMatch(e.meaningReview.textContent,/499\.9|Math\.ceil|Wrong|2000\.1/)
  await mockInterpretation(response)
  assert.match(e.meaningStatus.textContent,/Correction · 10\/10/)
  assert(e.meaningRepair.hidden&&e.meaningConsent.disabled&&e.meaningSend.disabled)
}
semantic.reset();e.meaningLoad.onclick()
await mockInterpretation(undefined)
assert(e.meaningRepair.hidden&&e.meaningSend.disabled)
semantic.reset();e.meaningLoad.onclick()
await mockInterpretation({failure:"format"})
e.meaningRepair.onclick()
await mockInterpretation({failure:"format"})
assert(e.meaningRepair.hidden&&e.meaningSend.disabled)
semantic.reset()
console.log("Format, syntax, unsupported code, incorrect results, no-draft stop and one correction limit passed")

// Exercise the standalone request adapter with synthetic server replies only.
const client=read("check")
const requestFn=client.slice(client.indexOf("async function ask("),client.indexOf("  send.onclick=()=>",client.indexOf("async function ask(")))
const mockClient=vm.createContext({
  busy:false,closed:false,headers:{},origin:"",sync(){},changed(){},userMessage:{},
  coordination:{route:()=>recipient,selection:()=>({id:recipient})},reviewBrief:{clear(){}},acquisition:{clear(){}},gaps:{render(){}},
  AbortSignal,fetch:async()=>({ok:false,status:502,json:async()=>({message:mockClient.message})})
})
vm.runInContext(requestFn,mockClient)
const body={action:"code",path:"solution.js",publicConsent:true,goal:"Fictional test"}
mockClient.message="The proposed file failed basic format checks. Your source is unchanged."
assert.equal((await mockClient.ask(body,true,true)).failure,"format")
assert.equal(await mockClient.ask(body,true),undefined)
mockClient.message="Provider omitted cost. Route paused."
assert.equal(await mockClient.ask(body,true,true),undefined)
assert.equal(mockClient.busy,false)
console.log("Format-only signal, other callers and provider pause passed")
for(const mode of ["format","syntax","unsupported","behaviour"]){
 const prompt=ctx.meaningPrompt("parcel","x".repeat(950),mode)
 assert(prompt.length<=1500)
}
semantic.reset();e.meaningLoad.onclick();approveOnce()
const testUnavailable=e.meaningSend.onclick();resolveDraft(response);await testUnavailable
job.onerror()
assert.match(e.meaningStatus.textContent,/interpreter unavailable/)
assert(e.meaningRepair.hidden)
semantic.reset();e.meaningLoad.onclick();await mockInterpretation({failure:"format"})
e.meaningRepair.onclick();approveOnce()
e.meaningText.value="New passage";e.meaningText.oninput()
assert(e.meaningSend.disabled&&!e.meaningConsent.checked&&e.meaningRepair.hidden)
assert(!e.meaningReview.textContent.includes("Correction:"))
semantic.reset()
console.log("Maximum prompt length, interpreter outage and edit after correction passed")
ctx.acorn=engine.acorn
const capturedTank={path:"solution.js",content:`function solve(data){typeof data === 'number' ? data >= 80 ? "Full" : "Refill" : "Unknown"}`}
assert.throws(()=>engine.buildSolve(capturedTank.content))
semantic.reset();e.meaningTask.value="tank";e.meaningLoad.onclick()
await mockInterpretation(capturedTank)
assert.match(e.meaningStatus.textContent,/Added return locally. 10\/10/)
assert.equal(e.meaningCode.value,capturedTank.content.replace("{typeof","{return typeof"))
assert(e.meaningRows.textContent.includes(capturedTank.content))
assert(e.meaningRepair.hidden&&e.meaningSend.disabled)
semantic.reset();e.meaningTask.value="tank";e.meaningLoad.onclick()
const wrongTank={...capturedTank,content:capturedTank.content.replace('80','90')}
await mockInterpretation(wrongTank)
assert.equal(e.meaningCode.value,wrongTank.content)
assert(!e.meaningRepair.hidden)
for(const other of [response.content,'function solve(data){data; data?1:2}', 'function solve(data){data+1}', 'function other(data){data?1:2}'])
  assert.equal(ctx.missingReturnCandidate(other),null)
semantic.reset()
console.log("Captured tank replay passed 10/10 after local return insertion. Wrong threshold and other forms rejected.")
