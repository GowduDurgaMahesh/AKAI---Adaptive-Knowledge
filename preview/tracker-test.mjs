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
const ctx={TextEncoder,document:doc,confirm:()=>allow}
const api=vm.runInNewContext(readFileSync("preview/tracker.js","utf8")+"\n;({trackerDraft,trackerSpec,trackerHTML,trackerTransfer,createTracker})",ctx)
const make=brief=>{
  const {name,fields}=api.trackerDraft(brief)
  const def=api.trackerSpec(name,fields)
  const html=api.trackerHTML(def)
  assert(!/fetch\(|sessionStorage|PRIVATE/.test(html))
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

let reads=0,writes=0,denied=false,full=false
const db=new Map()
ctx.localStorage={
  getItem(k){reads++;if(denied)throw Error();return db.get(k)??null},
  setItem(k,v){if(full)throw Error();writes++;db.set(k,v)},
  removeItem(k){if(denied)throw Error();db.delete(k)}
}
function device(root){
 const [status,,buttons]=root.children.at(-1).children
 const [enable,pause,load,remove]=buttons.children
 return {status,enable,pause,load,remove}
}
const schema="Inventory called Parts"
const one=make(schema),first=device(host)
one.write.onclick();fill(one.form,"Cable","6");submit(one.form)
assert.equal(reads,0);assert.equal(writes,0)
allow=false;first.enable.onclick();assert.equal(reads,0);assert.equal(writes,0)
allow=true;first.enable.onclick();assert.equal(db.size,1)
assert.match(first.status.textContent,/1 record\./)
const key=[...db.keys()][0]
assert(key.includes("standalone"))
one.write.onclick();fill(one.form,"Sensor","4");submit(one.form)
assert.equal(writes,2)
first.pause.onclick();one.write.onclick();fill(one.form,"Unsaved","8");submit(one.form)
assert.equal(writes,2)
const two=make(schema),second=device(host)
assert.equal(reads,2)
second.load.onclick();assert.match(two.total.textContent,/Quantity · 10/);assert(!second.enable.hidden)
two.browse.onclick();two.open();two.action("Edit");fill(two.form,"Cable","7");submit(two.form)
assert.equal(writes,2);second.enable.onclick();assert.equal(writes,3)
first.enable.onclick();assert.match(first.status.textContent,/differs/);assert.equal(writes,3)
first.remove.onclick();assert.equal(db.size,1)
two.action("Remove");assert.equal(JSON.parse(db.get(key)).rows.length,1)
full=true;two.write.onclick();fill(two.form,"Switch","3");submit(two.form)
assert.match(second.status.textContent,/paused/);assert.match(two.total.textContent,/Quantity · 7/)
assert.equal(JSON.parse(db.get(key)).rows.length,1)
full=false;second.enable.onclick()
allow=false;second.remove.onclick();assert(db.has(key))
allow=true;second.remove.onclick();assert(!db.has(key));assert.match(two.total.textContent,/Quantity · 7/)
denied=true;second.enable.onclick();assert.match(second.status.textContent,/unavailable/)
denied=false
for(const raw of ["broken",JSON.stringify({version:1,spec:api.trackerSpec("Parts","Item:text, Quantity:count"),rows:[["Test",-4]]})]){
 db.set(key,raw);second.load.onclick()
 assert.match(second.status.textContent,/damaged/)
 assert.equal(db.get(key),raw)
}
el("trackerBrief").value=schema;el("trackerPlan").onclick();el("trackerBuild").onclick()
const preview=el("trackerRoot"),app=controls(preview)
app.write.onclick();fill(app.form,"Demo","21");submit(app.form);device(preview).enable.onclick()
assert.equal(db.size,2);tracker.reset()
el("trackerLookup").value="Parts";el("trackerOpen").onclick()
assert.match(controls(preview).total.textContent,/Quantity · 21/)
assert(!el("trackerSource").value.includes("Demo"))
device(preview).remove.onclick();assert.equal(db.size,1);assert(db.has(key))
tracker.reset();el("trackerLookup").value="Parts";el("trackerOpen").onclick()
assert.match(el("trackerMessage").textContent,/No saved tracker/)
console.log("Device consent, reopening, pause, conflicts, quotas, blocked storage, validation, isolation and scoped deletion passed")

{
 const spec=api.trackerSpec("Test","Name:text,Cost:money,Qty:count,Due:date,Done:check")
 const transfer=api.trackerTransfer(spec)
 const rows=['=1+1',' +1','"quoted", text',"@user","'@user","తెలుగు","first\nsecond"].map((name,i)=>[name,1234,i,i?"2024-02-29":"",!!i])
 for(const kind of ["csv","json"]){
   const encoded=transfer.encode(rows,kind)
   assert.equal(JSON.stringify(transfer.decode("\uFEFF"+encoded)),JSON.stringify(rows))
 }
 assert.ok(transfer.encode(rows,"csv").includes('"\'=1+1"'))
 const header="Name,Cost,Qty,Due,Done\n"
 for(const bad of ['"bad','test,0,1,,yes','test,1.123,1,,true','test,1,0,2025-02-29,true','test,1,-2,,false','x,0,1,,true,extra','x,1','x,0,1,,false\n'.repeat(501)])assert.throws(()=>transfer.decode(header+bad))
 for(const bad of ['{}','{','Wrong\nx',transfer.encode([["x",1,1,"","false"]],"json"),"₹".repeat(840000)])assert.throws(()=>transfer.decode(bad))
 assert.equal(transfer.decode(header+'x,0,1,,true\n'.repeat(500)).length,500)
}
{
 const {form,write,total}=make("Build an inventory tracker")
 const [,,,,,data,info,,actions]=host.children.at(-2).children
 const [preview,append,replace]=actions.children
 data.value="Item,Quantity\nPaper,12";preview.onclick()
 assert.equal(replace.hidden,false)
 allow=false;replace.onclick();assert.match(total.textContent,/0 of 0/)
 allow=true;append.onclick();assert.match(total.textContent,/1 of 1/)
 data.value="Item,Quantity\nPen,3";preview.onclick()
 write.onclick();fill(form,"Book","4");replace.onclick();assert.match(info.textContent,/unfinished/)
 submit(form);assert.ok(replace.hidden);assert.match(total.textContent,/2 of 2/)
 preview.onclick();replace.onclick();assert.match(total.textContent,/1 of 1/)
}
console.log("CSV and JSON round trips, limits, validation, cancellation, draft and stale import checks passed")

{
 ctx.TextDecoder=TextDecoder
 make("Inventory")
 const [,,,,picker,data,info,,,]=host.children.at(-2).children
 async function select(name,content){
   const buffer=new TextEncoder().encode(content)
   picker.files=[{name,size:buffer.length,arrayBuffer:async()=>buffer.buffer}]
   await picker.onchange()
 }
 const csv="Item,Quantity\nBook,3"
 await select("bad.html",csv);assert.match(info.textContent,/Choose a/)
 await select("bad.json",csv);assert.match(info.textContent,/do not match/)
 await select("bad.csv","{}");assert.match(info.textContent,/do not match/)
 await select("bad.csv",csv+"\0");assert.equal(data.value,"")
 await select("stock.CSV",csv);assert.match(info.textContent,/Incoming 1/)
}
