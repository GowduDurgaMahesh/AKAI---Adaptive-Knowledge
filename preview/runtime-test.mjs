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
