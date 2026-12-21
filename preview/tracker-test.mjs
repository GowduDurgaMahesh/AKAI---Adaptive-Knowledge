import vm from "node:vm"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
class Node {
  constructor(tag){this.tag=tag;this.children=[];this.value="";this.checked=false}
  setAttribute(key,val){this[key]=val}
  append(...items){this.children.push(...items)}
  replaceChildren(...items){this.children=items}
  focus(){}
  reset(){for(const row of this.children)for(const field of row.children){field.value="";field.checked=false}}
}
const host=new Node("main")
const css=readFileSync("preview/index.html","utf8").split('<style id="trackerStyles">')[1].split('</style>')[0]
const doc={createElement:tag=>new Node(tag),getElementById:()=>({textContent:css}),querySelector:()=>host}
let allow=true
const ctx={document:doc,confirm:()=>allow}
const api=vm.runInNewContext(readFileSync("preview/tracker.js","utf8")+"\n;({trackerDraft,trackerSpec,trackerHTML,createTracker})",ctx)
const make=brief=>{
  const {name,fields}=api.trackerDraft(brief)
  const def=api.trackerSpec(name,fields)
  const html=api.trackerHTML(def)
  assert(!/fetch\(|localStorage|sessionStorage|PRIVATE/.test(html))
  assert(html.includes(".tracker form"))
  vm.runInNewContext(html.split("<script>")[1].split("</script>")[0],ctx)
  return host.children
}
const submit=form=>form.onsubmit({preventDefault(){}})
const fill=(form,...values)=>values.forEach((v,i)=>form.children[i].children[1].value=v)
for(const brief of ["website","tasks and expenses",""])assert.throws(()=>api.trackerDraft(brief))
for(const fields of ["A:count","A:text,a:money","A:js","A:text, <img>:date","A:text,B:text,C:date,D:count,E:money,F:text,G:check"])assert.throws(()=>api.trackerSpec("App",fields))
assert.throws(()=>api.trackerSpec("</title><script>","Title:text"))
{
 const [title,form,,search,total,list]=make("Build a task list called Study Plan")
 assert.equal(title.textContent,"Study Plan")
 fill(form,"Read");submit(form)
 const check=list.children[0].children[2].children[0];check.checked=true;check.onchange()
 assert.match(total.textContent,/Done · 1 \/ 1/)
 search.value="other";search.oninput();assert.match(total.textContent,/0 of 1/)
}
{
 const [,form,error,,total,list]=make("Expense tracker for PRIVATE")
 fill(form,"Tea","0.10","Food");submit(form)
 fill(form,"Bus","0.20","Travel");submit(form)
 assert.match(total.textContent,/₹0.30/)
 fill(form,"Invalid","1.234","Food");submit(form);assert(error.textContent)
 list.children[0].children.at(-2).onclick()
 fill(form,"Tea","5.00","Food");submit(form);assert.match(total.textContent,/₹5.20/)
 allow=false;list.children[0].children.at(-1).onclick();assert.equal(list.children.length,2)
 allow=true;list.children[0].children.at(-1).onclick();assert.match(total.textContent,/₹0.20/)
}
{
 const [,form,error,,total]=make("Manage inventory")
 for(const bad of ["-2","1.5","","1000000000"]){fill(form,"Book",bad);submit(form);assert(error.textContent)}
 fill(form,"Book","12");submit(form);assert.match(total.textContent,/Quantity · 12/)
}
{
 const [title,form,,,total]=make("Tracker called Reading Log with fields: Book:text, Pages:count, Read:check")
 assert.equal(title.textContent,"Reading Log")
 fill(form,"Sample","85");submit(form);assert.match(total.textContent,/Pages · 85/)
}
const nodes={},el=id=>nodes[id]??=new Node(id)
const tracker=api.createTracker(el)
el("trackerBrief").value="Build a task list for PRIVATE"
el("trackerPlan").onclick();el("trackerBuild").onclick()
assert(!el("trackerSource").value.includes("PRIVATE"))
const form=el("trackerRoot").children[1]
fill(form,"UNSAVED");submit(form)
assert(!el("trackerSource").value.includes("UNSAVED"))
allow=false;el("trackerClear").onclick();assert(tracker.dirty)
tracker.reset();assert(!tracker.dirty);assert(!el("trackerSource").value)
console.log("Standalone task, expense, inventory and custom trackers, validation, editing, search, confirmation and cleanup passed")
