import assert from "node:assert/strict"
import vm from "node:vm"
import {readFileSync} from "node:fs"
const read=name=>readFileSync("preview/"+name+".js","utf8")
const ctx=vm.createContext({}, {codeGeneration:{strings:false,wasm:false}})
for(const name of ["acorn.min","builder","testing","runtime"])vm.runInContext(read(name),ctx)
let design={brand:"Secret label",accent:"teal",screens:["list","detail","success"].map((layout,i)=>({layout,title:"Private",action:i===1?"Check out":"Next",items:["Private"],next:(i+1)%3}))}
let files=ctx.projectSource(design)
if(process.argv[2]){
  const [brief,source]=readFileSync(process.argv[2],"utf8").split("\n\nAKAI · Local source files\n")
  design=JSON.parse(brief.split("AKAI screen design v1\n")[1])
  files=JSON.parse(source)
}
const plan=ctx.runtimePlan(files,design)
for(const value of [design.brand,design.screens[0].items[0],"function decide"])assert(!JSON.stringify(plan).includes(value))
for(const patch of [{"rules.js":"function decide(input){return fetch('x')}"},{"app.js":"custom"},{"index.html":"custom"},{"rules.js":files["rules.js"]+"\nalert(1)"},{"style.css":""}])
  assert.throws(()=>ctx.runtimePlan({...files,...patch},design))
class Node {
  constructor(tag){this.tag=tag}
  children=[]
  append(...nodes){this.children.push(...nodes)}
  replaceChildren(){this.children=[]}
  focus(){}
  click(){this.onclick()}
  dispatchEvent(){this.oninput()}
  querySelectorAll(q){return this.children.flatMap(n=>[...(q===n.tag||q==="."+n.className?[n]:[]),...n.querySelectorAll(q)])}
  querySelector(q){return this.querySelectorAll(q)[0]}
}
function run(data){
  let receive,result
  const nodes={app:new Node(),status:new Node(),"design-data":new Node()}
  const parent={},window={parent,addEventListener:(_,fn)=>receive=fn}
  const sandbox=vm.createContext({window,Event,parent,self:{origin:"null"},location:{origin:"https://example.org"},document:{getElementById:id=>nodes[id],createElement:tag=>new Node(tag)}},{codeGeneration:{strings:false,wasm:false}})
  vm.runInContext(read("builder")+"\n;"+read("runner"),sandbox)
  receive({source:parent,origin:"https://example.org",ports:[{postMessage:r=>result=r,close(){}}],data})
  return result
}
const good=run(plan)
assert.equal(good.failure,"")
assert(good.steps.includes("reset"))
assert.equal(run({...plan,decisions:Array(6).fill(false)}).failure,"screen 2")
const form={...design,screens:design.screens.map(s=>({...s,layout:"form"}))}
assert.equal(run(ctx.runtimePlan(ctx.projectSource(form),form)).failure,"")
console.log(good.steps.length+" BookNest checks passed. Blocked checkout, unsupported scripts, synthetic data and form traversal verified.")

// Phase 25. Trigger the actual frame logic against a broken library rule.
const patch=rules=>({...files,"rules.js":rules})
const deny=patch('function decide(x){return {allowed:false,message:"Hold"}}')
let result=run(ctx.runtimePlan(deny,design))
assert.equal(result.denied,0)
const change=ctx.suggestFlowFix(deny,design,result.denied)
assert(change.reason.includes("return of a borrowed copy"))
assert(change.value.includes('message:"Hold"'))
const first=patch(change.value)
assert.deepEqual([...ctx.runtimePlan(first,design).decisions],[true,false,false,true,false,false])
result=run(ctx.runtimePlan(first,design))
assert.equal(result.denied,5)
const second=patch(ctx.suggestFlowFix(first,design,result.denied).value)
result=run(ctx.runtimePlan(second,design))
assert.equal(result.denied,4)
const third=patch(ctx.suggestFlowFix(second,design,result.denied).value)
assert.equal(run(ctx.runtimePlan(third,design)).failure,"")
for(const id of [null,undefined,1,2,-1,6,0])assert.equal(ctx.suggestFlowFix(files,design,id),null)
const single=patch('function decide(x){if(x.action==="checkout") return {allowed:false,message:"No"}\nreturn {allowed:true,message:""}}')
const fixed=ctx.suggestFlowFix(single,design,0)
assert.equal(run(ctx.runtimePlan(patch(fixed.value),design)).failure,"")
assert.equal(ctx.runtimePlan(patch(fixed.value),design).decisions[1],false)
console.log("Denial diagnosis, protected states, successive repairs and sandbox reruns passed")

const multiple={...design,screens:design.screens.map(s=>({...s,items:["A","B","C","D"]}))}
const batch=ctx.runtimePlan(ctx.projectSource(multiple),multiple)
const steps=run(batch).steps
for(const step of ["list 1 item 4","independent loans","return isolated","stale checkout rejected","stale return rejected","storage fallback","fresh session"])assert(steps.includes(step))
const forms=run(ctx.runtimePlan(ctx.projectSource(form),form))
assert.equal(forms.steps.filter(x=>x.startsWith("restore form")).length,form.screens.length)
const unreachable=structuredClone(batch)
unreachable.project.library=false
unreachable.project.screens[1].next=0
assert.equal(run(unreachable).failure,"coverage")
console.log("All list entries, simultaneous loans, return isolation, form restoration and fresh-session checks passed")
assert.throws(()=>ctx.runtimePlan(files,{...design,screens:Array(9).fill(design.screens[0])}))
assert.throws(()=>ctx.runtimePlan({...files,"rules.js":" ".repeat(100001)+"x"},design))

// Unfamiliar local control. Supply the design explicitly, as no inference is allowed.
const field={brand:"Trail Count",accent:"teal",direction:"Field observation practice",
  screens:["form","success"].map((layout,i)=>({layout,title:i?"Finished":"Observation",
    description:"Practice only",items:["Trail","Bird"],action:i?"Repeat":"Continue",next:1-i}))}
const trial=run(ctx.runtimePlan(ctx.projectSource(field),field))
assert.equal(trial.failure,"")
assert(trial.steps.some(x=>x.startsWith("restore form")))
