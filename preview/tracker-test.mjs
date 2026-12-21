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
  return controls(host)
}
function controls(root){
 const [title,nav,heading,overview,records,detail,editor]=root.children
 const [home,browse,write]=nav.children
 const [metrics,,recent]=overview.children,[search,total,list]=records.children,[form,error]=editor.children
 const action=label=>detail.children.at(-1).children.find(b=>b.textContent===label).onclick()
 const open=(index=0)=>list.children[index].children.at(-1).onclick()
 return {title,heading,home,browse,write,metrics,recent,overview,records,detail,editor,search,total,list,form,error,action,open}
}
const submit=form=>form.onsubmit({preventDefault(){}})
const fill=(form,...values)=>values.forEach((v,i)=>form.children[i].children[1].value=v)
for(const brief of ["website","tasks and expenses",""])assert.throws(()=>api.trackerDraft(brief))
for(const fields of ["A:count","A:text,a:money","A:js","A:text, <img>:date","A:text,B:text,C:date,D:count,E:money,F:text,G:check"])assert.throws(()=>api.trackerSpec("App",fields))
assert.throws(()=>api.trackerSpec("</title><script>","Title:text"))
{
 const {title,form,search,total,list,browse,write,metrics,overview,editor,detail,action}=make("Build a task list called Study Plan")
 assert.equal(title.textContent,"Study Plan")
 assert(!overview.hidden&&editor.hidden&&detail.hidden)
 write.onclick();fill(form,"Read");browse.onclick()
 assert.equal(write.textContent,"Resume draft")
 write.onclick();assert.equal(form.children[0].children[1].value,"Read")
 submit(form);assert(!detail.hidden)
 action("Back to records")
 const check=list.children[0].children[2].children[0];check.checked=true;check.onchange()
 assert.match(total.textContent,/Done · 1 \/ 1/)
 assert.equal(metrics.children[1].children[1].textContent,"1 / 1")
 search.value="other";search.oninput();assert.match(total.textContent,/0 of 1/)
}
{
 const {form,error,total,list,metrics,write,browse,home,search,open,action,detail,records,recent,overview}=make("Expense tracker for PRIVATE")
 write.onclick();fill(form,"Tea","0.10","Food");submit(form)
 write.onclick();fill(form,"Bus","0.20","Travel");submit(form)
 assert.match(total.textContent,/₹0.30/)
 write.onclick();fill(form,"Invalid","1.234","Food");submit(form);assert(error.textContent)
 form.children.at(-1).onclick()
 browse.onclick();search.value="Food";search.oninput()
 assert.match(total.textContent,/1 of 2 records.*₹0.10/)
 assert.equal(metrics.children[1].children[1].textContent,"₹0.30")
 open();action("Edit")
 fill(form,"Tea","5.00","Food");home.onclick()
 recent.children[0].children.at(-1).onclick()
 allow=false;action("Edit");assert(!detail.hidden)
 allow=true;write.onclick();submit(form)
 assert.equal(detail.children[0].textContent,"Tea")
 action("Back to records");assert(!records.hidden)
 assert.equal(search.value,"Food")
 assert.match(total.textContent,/₹5.00/)
 assert.equal(metrics.children[1].children[1].textContent,"₹5.20")
 open();allow=false;action("Remove");assert.equal(list.children.length,1)
 allow=true;action("Remove");assert.equal(total.textContent,"0 of 1 records   ·   Amount · ₹0.00")
 home.onclick();assert.equal(metrics.children[1].children[1].textContent,"₹0.20")
 recent.children[0].children.at(-1).onclick();action("Back to overview");assert(!overview.hidden)
}
{
 const {form,error,total,write}=make("Manage inventory")
 write.onclick()
 for(const bad of ["-2","1.5","","1000000000"]){fill(form,"Book",bad);submit(form);assert(error.textContent)}
 fill(form,"Book","12");submit(form);assert.match(total.textContent,/Quantity · 12/)
}
{
 const {title,form,total,write}=make("Tracker called Reading Log with fields: Book:text, Pages:count, Read:check")
 assert.equal(title.textContent,"Reading Log")
 write.onclick();fill(form,"Sample","85");submit(form);assert.match(total.textContent,/Pages · 85/)
}
const nodes={},el=id=>nodes[id]??=new Node(id)
const tracker=api.createTracker(el)
el("trackerBrief").value="Build a task list for PRIVATE"
el("trackerPlan").onclick();el("trackerBuild").onclick()
assert(!el("trackerSource").value.includes("PRIVATE"))
const {form,write}=controls(el("trackerRoot"));write.onclick()
fill(form,"UNSAVED");submit(form)
assert(!el("trackerSource").value.includes("UNSAVED"))
allow=false;el("trackerClear").onclick();assert(tracker.dirty)
tracker.reset();assert(!tracker.dirty);assert(!el("trackerSource").value)
console.log("Connected tracker screens, draft recovery, validation, edits, search, totals, confirmation and cleanup passed")
