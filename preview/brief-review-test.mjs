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
