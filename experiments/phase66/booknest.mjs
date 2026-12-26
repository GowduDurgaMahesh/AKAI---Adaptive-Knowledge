// Reuse the local preview's Rust ABI, generator, static checks and fixed frame runner.
import vm from "node:vm"
import {readFileSync} from "node:fs"
const read=name=>readFileSync(new URL("../../preview/"+name+".js",import.meta.url),"utf8")
export const core=vm.runInNewContext(read("akai-core")+"\n;akaiCore")
if(!core)throw Error("Rust core unavailable")
const ctx=vm.createContext({},{codeGeneration:{strings:false,wasm:false}})
for(const name of ["acorn.min","builder","testing","privacy","delivery","runtime"])
  vm.runInContext(read(name),ctx)
export const design={brand:"BookNest",accent:"teal",screens:["list","detail","success"].map((layout,i)=>({
  layout,title:["Books","Book","Confirmation"][i],description:"Sample",action:i===1?"Check out":"Next",
  next:(i+1)%3,items:["Fiction"]
}))}

// Same minimal DOM model as preview/runtime-test.mjs. Only the repository's
// fixed runner and builder execute. Generated file text is never evaluated.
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

// Rebuild the exact fixture on demand so checkpoints never contain source files.
export function build({scenario,revision}){
  const files=ctx.projectSource(design,true)
  if(scenario==="privacy")files["style.css"]+="\n/* Contact reader@example.invalid */"
  if(scenario==="broken"||scenario==="repeat"){
    files["rules.js"]=files["rules.js"].replace("allowed:false","allowed:true")
    if(revision===2){
      const patch=ctx.suggestLoanRepair(files,design)
      if(!patch)throw Error("No deterministic repair")
      files[patch.path]=patch.value
      if(scenario==="repeat")files["rules.js"]=files["rules.js"].replace("allowed:false","allowed:true")
    }
  }
  return files
}
export function testFixture(state){
  const files=build(state)
  const failed=ctx.inspectProject(files,design).filter(r=>r.state!=="Pass")
  if(failed.length)return {passed:false,steps:0,repair:ctx.suggestLoanRepair(files,design)?.reason??""}
  const result=run(ctx.runtimePlan(files,design))
  return {passed:result.failure===""&&result.steps.includes("reset"),steps:result.steps.length,repair:""}
}
export function findings(state){return ctx.privacyReview(build(state)).rows.length}
export function releasable(state){
  const report=ctx.deliveryChecks(build(state),design)
  return !report.blocks&&!report.issues.length&&report.passed===report.total
}
