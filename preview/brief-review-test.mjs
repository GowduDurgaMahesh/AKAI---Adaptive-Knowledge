import {readFileSync} from "node:fs"
import vm from "node:vm"
import assert from "node:assert/strict"
class Element {
  children=[]
  replaceChildren(){this.children=[]}
  append(...items){this.children.push(...items)}
  focus(){this.focused=true}
}
const ctx=vm.createContext({document:{createElement:()=>new Element()}})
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
