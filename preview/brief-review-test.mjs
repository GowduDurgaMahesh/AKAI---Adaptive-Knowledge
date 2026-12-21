import {readFileSync} from "node:fs"
import vm from "node:vm"
import assert from "node:assert/strict"
class Element {
  children=[]
  replaceChildren(){this.children=[]}
  append(...items){this.children.push(...items)}
  focus(){this.focused=true}
}
let clock=100000,alarm
const ctx=vm.createContext({AbortController,Date:class extends Date{static now(){return clock}},setTimeout:fn=>{alarm=fn},clearTimeout:()=>{},document:{createElement:()=>new Element()}})
vm.runInContext(readFileSync("preview/acquire.js","utf8"),ctx)
vm.runInContext(readFileSync("preview/gaps.js","utf8"),ctx)
const catalog=[{id:"isolation",title:"SQLite transaction isolation"},{id:"rls",title:"Row permissions"},{id:"fetch",title:"Fetch errors"}]
const inspect=(brief,message="",facts=[])=>ctx.inspectBrief(brief,message,catalog,facts)
const titles=(...args)=>Array.from(inspect(...args),i=>i.title)
assert.equal(inspect(" ").length,0)
const brief="Build a shared web booking app for students using SQLite."
const gaps=titles(brief)
console.log(gaps)
assert(gaps.includes("Competing requests")&&gaps.includes("Permissions")&&gaps.includes("Retention"))
assert(!gaps.includes("Platform")&&!gaps.includes("Audience"))
assert.equal(inspect(brief).find(i=>i.title==="Concurrent updates").guide,catalog[0].title)
const resolved=titles(brief,"First request wins. Students can edit their own bookings. Delete after 30 days.")
assert(!resolved.includes("Competing requests")&&!resolved.includes("Permissions")&&!resolved.includes("Retention"))
assert(resolved.includes("Concurrent updates"))
assert(inspect(brief,"",[{ref:catalog[0]}]).some(i=>i.matched))
assert(!inspect(brief).some(i=>i.matched))
assert(titles("Build a shared offline app").includes("Offline changes"))
assert(!titles("Build a shared offline app. Merge edits on reconnect.").includes("Offline changes"))
assert(titles("Build a tool").includes("Platform"))
assert(titles("Use Python 3.10 and Python 3.12.").includes("Python compatibility"))
assert(inspect("Use Python 3.10 and Python 3.12.").some(i=>i.kind==="Decide"&&i.question.includes("3.12")))
assert(!titles("Personal web calculator. No accounts. No external APIs. No payments.").some(t=>["API contract","Permissions","Payment scope"].includes(t)))
assert(titles("Personal web calculator.","Add a REST API").includes("API contract"))
const elements={},el=id=>elements[id]??=new Element()
let view=""
const render=ctx.createBriefReview(el,v=>view=v)
render(brief,"",catalog,[],false)
const panel=el("briefReview"),list=el("briefItems")
assert(!panel.hidden&&list.children.length===gaps.length)
panel.open=true
render("Android calculator for students","",catalog,[],true)
assert(panel.open&&el("briefKnowledge").disabled&&list.children.length===1)
render(brief,"",catalog,[],false);el("briefKnowledge").onclick()
assert.equal(view,"research");assert(el("suggest").focused)
render("","",catalog,[],false)
assert(panel.hidden&&!panel.open&&!list.children.length&&!el("briefSummary").textContent)
console.log("Decision updates, research, negation, guide status, navigation and reset passed")

let calls=[],finish,signal
const loader=(ids,s)=>new Promise(resolve=>{calls.push([...ids]);signal=s;finish=resolve})
const review=ctx.createBriefReview(el,v=>view=v,loader)
const fetchGuides=()=>el("briefFetch").onclick()
const out=el("briefPassages"),receipt=el("briefReceipt")
const testCatalog=[...catalog,{id:"storage",title:"Browser storage"},{id:"layout",title:"Responsive layouts"},{id:"sqlite",title:"Python SQL"},{id:"sqlite-3.12",title:"Python 3.12 SQL"}].map(r=>({...r,url:"https://example.org/"+r.id}))
const match=id=>({id,checked:new Date().toISOString(),status:"matched",excerpt:"Passage for "+id})
const renderText=(text,visible=true)=>review(text,"",testCatalog,[],false,visible)
renderText(brief)
assert(!calls.length)
let work=fetchGuides()
assert.deepEqual(calls[0],["isolation"])
await fetchGuides();assert.equal(calls.length,1)
renderText("New project")
assert(signal.aborted);finish([match("isolation")]);await work
assert(!out.children.length&&!receipt.textContent)
renderText(brief)
work=fetchGuides();finish([match("isolation"),match("foreign")]);await work
assert.equal(out.children.length,1)
assert.match(receipt.textContent,/1 of 1/)
renderText(brief,false);assert(panel.hidden&&out.children.length===1)
renderText(brief);assert(!panel.hidden)
clock+=900001;alarm();assert(!out.children.length&&/expired/.test(receipt.textContent))
renderText("Build a Python 3.12 SQLite app")
work=fetchGuides();assert.deepEqual(calls.at(-1),["sqlite-3.12"])
finish([{...match("sqlite-3.12"),excerpt:"X".repeat(301)}]);await work
assert.match(receipt.textContent,/0 of 1/)
renderText("Build a Python 3.99 SQLite app");assert(el("briefGuides").hidden)
renderText("Build a Python 3.12 and Python 3.10 SQLite app");assert(el("briefGuides").hidden)
renderText("Build a responsive offline web booking system with SQLite and a REST API")
work=fetchGuides()
const ids=calls.at(-1)
assert.equal(ids.length,3);assert.equal(new Set(ids).size,3)
finish([match(ids[0]),{id:ids[1],status:"unmatched"},match(ids[2]),match(ids[2])]);await work
assert.match(receipt.textContent,/1 of 4 guides matched · 1 pending/)
work=fetchGuides();assert.deepEqual(calls.at(-1),["layout"]);finish([match("layout")]);await work
work=fetchGuides();assert.deepEqual(calls.at(-1),ids.slice(1))
finish(ids.slice(1).map(match));await work
assert.match(receipt.textContent,/4 of 4/)
el("briefRelease").onclick();assert(!out.children.length)
work=fetchGuides();el("briefRelease").onclick();finish(ids.map(match));await work
assert(signal.aborted&&!out.children.length)
review.clear()
console.log("Guide IDs, cancellation, stale replies, version routing, partial failures, batches, expiry and cleanup passed")

// Run the real restricted interpreter with simulated provider replies.
let job,reply,route="nvidia/nemotron-3.5-lightning:free"
const engine=vm.createContext({self:{postMessage:r=>reply=r},importScripts(){}},{codeGeneration:{strings:false,wasm:false}})
for(const file of ["acorn.min","solve-worker"])vm.runInContext(readFileSync("preview/"+file+".js","utf8"),engine)
ctx.Worker=class{
  constructor(){job=this}
  postMessage(data){this.data=data}
  terminate(){this.ended=true}
  finish(){engine.self.onmessage({data:this.data});this.onmessage({data:reply})}
}
engine.Response=ctx.Response=Response
const sent=[],remote={model:()=>route,request:prompt=>{sent.push(prompt);return new Promise(r=>finish=r)}}
const paired=ctx.createBriefReview(el,()=>{},loader,remote)
const query="Private marker: web app with HTTP API"
const offer=async excerpt=>{
  paired(query,"",testCatalog,[],false)
  const task=fetchGuides()
  finish([{...match("fetch"),excerpt}]);await task
}
const trial=el("fetchTrial"),ok=el("trialConsent"),send=el("trialSend"),report=el("trialStatus")
const approve=()=>{ok.checked=true;ok.onchange()}
const raw="Use response.ok here. Do not copy these words."
const perfect="function solve(data){return data >= 200 && data < 300}"
const partial="function solve(data){return data === 200}"
let lastCases
const runTrial=async source=>{
  approve();assert(!send.disabled)
  const req=send.onclick()
  assert(!ok.checked&&send.disabled)
  finish({path:"solution.js",content:source})
  await req;lastCases=job.data.cases;job.finish();if(job.data.mode==="fetch-audit")job.finish()
  assert(send.disabled&&!ok.checked)
}
await offer("Unrelated passage");assert(trial.hidden)
paired.clear();await offer(raw)
assert(!trial.hidden&&send.disabled)
approve();route="other";paired(query,"",testCatalog,[],false)
assert(send.disabled&&!ok.checked)
route="nvidia/nemotron-3.5-lightning:free";paired(query,"",testCatalog,[],false)
await runTrial(partial);const firstCases=job.data.cases
await runTrial(perfect)
assert.equal(firstCases,lastCases)
assert.match(report.textContent,/10\/16.*16\/16.*6 more/)
assert(sent[1].startsWith(sent[0])&&!sent[0].includes("Response.ok")&&sent[1].includes("Response.ok"))
assert(!sent.join("").includes("Private marker")&&!sent.join("").includes("Do not copy")&&!sent[1].includes(partial))
assert.equal(sent.length,2);assert(send.hidden)
for(const [a,b,pattern] of [[perfect,perfect,/No change/],[perfect,partial,/6 fewer/],[partial,"not code",/incomplete/]]){
  paired.clear();await offer(raw);await runTrial(a);await runTrial(b);assert.match(report.textContent,pattern)
}
paired.clear();await offer(raw);approve()
const pending=send.onclick();paired("changed","",testCatalog,[],false)
finish({path:"solution.js",content:perfect});await pending
assert(trial.hidden&&!report.textContent&&!el("trialResults").textContent)
await offer(raw);approve();clock+=900001
const count=sent.length;await send.onclick()
assert(trial.hidden&&!ok.checked&&sent.length===count)
console.log("Paired HTTP checks, tie, gain, regression, invalid draft, scope, consent and expiry passed")

const originalGuided="function solve(data){return data.ok}"
const actualCases=ctx.fetchTrialCases()
const mismatch=ctx.numericFetchMismatch(originalGuided,actualCases)
assert.equal(mismatch.length,16)
assert(mismatch.every(r=>r.actual===undefined&&!r.ok))
assert.equal(ctx.numericFetchMismatch("function solve(data){return data.ok || true}",actualCases),null)
assert.equal(ctx.numericFetchMismatch(originalGuided,[{input:{ok:true},expected:true}]),null)
paired.clear();await offer(raw)
await runTrial("function solve(data){return data >= 200 && data < 300}")
approve();const last=send.onclick()
finish({path:"solution.js",content:originalGuided});await last
assert.match(report.textContent,/16\/16.*0\/16/)
assert.match(el("trialResults").textContent,/Input mismatch/)
assert.equal(sent.at(-1).includes("200 through 299"),true)
assert(!sent.at(-2).includes("200 through 299"))
console.log("Captured Fetch drafts replayed: 16/16 baseline, 0/16 numeric input mismatch")
assert.equal(job.data.mode,"fetch-audit")
job.finish()
assert.match(el("auditFetchStatus").textContent,/Baseline selected · 400\/400/)
assert.match(el("auditFetchRows").textContent,/With note · 0\/16 original checks · 0\/400/)
assert.match(el("auditFetchRows").textContent,/Local correction of data.ok · 16\/16 original checks · 400\/400/)
const hiddenFault="function solve(data){return data>=200 && data<300 && !(data===207)}"
const result54=engine.auditFetchDrafts([hiddenFault,partial])
assert.equal(result54.scores[0].sample,16)
assert.equal(result54.scores[0].passed,399)
assert.equal(result54.scores[0].firstFailure,207)
assert.match(result54.winner,/Local replacement/)
assert.equal(engine.auditFetchDrafts([partial,perfect]).winner,"With note")
assert.equal(engine.auditFetchDrafts([perfect,perfect]).winner,"Baseline")
assert.equal(engine.auditFetchDrafts([null,"malformed"]).winner,"")
assert.equal(engine.auditFetchDrafts([null,originalGuided]).winner,"Local correction of data.ok")
paired.clear();assert(!el("auditFetchSource").value&&el("auditFetchBox").hidden)
await offer(raw)
const beforeReplay=sent.length
el("auditFetchReplay").onclick();job.finish()
assert.equal(sent.length,beforeReplay)
assert.match(el("auditFetchStatus").textContent,/Phase 53 replay · Baseline selected/)
el("auditFetchReplay").onclick();const abandoned=job
paired.clear();abandoned.finish()
assert(abandoned.ended&&el("auditFetchBox").hidden&&!el("auditFetchSource").value)
console.log("400-status verification, 207 regression, correction, ties, offline replay and cancellation passed")
