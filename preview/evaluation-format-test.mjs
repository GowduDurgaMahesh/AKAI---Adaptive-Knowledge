// Run with node evaluation-format-test.mjs. Only fictional responses, no network.
import assert from "node:assert/strict"
import vm from "node:vm"
import {readFileSync} from "node:fs"
const source=file=>readFileSync(new URL(file,import.meta.url),"utf8")
class LocalWorker {
  terminate(){}
  postMessage(data){
    const ctx=vm.createContext({self:{postMessage:result=>this.onmessage({data:result})},importScripts:()=>{}})
    vm.runInContext(source("acorn.min.js"),ctx)
    vm.runInContext(source("solve-worker.js"),ctx)
    ctx.self.onmessage({data})
  }
}
const ctx=vm.createContext({Option:class {},confirm:()=>true,Worker:LocalWorker,clearTimeout,setTimeout})
vm.runInContext(source("function-draft.js"),ctx)
const model=()=>"nvidia/nemotron-3.5-lightning:free"
function setup(replies){
  const fields={},calls=[]
  const el=id=>fields[id]??={textContent:"",value:id==="soloPath"?"solution.js":"",replaceChildren(){},add(){}}
  ctx.createFunctionDraft(el,{model,busy:()=>false,passages:()=>[],ask:async(body,guided,reportFormat)=>{
    assert.equal(guided,true)
    assert.equal(reportFormat,true)
    assert.match(body.goal,/starting exactly with function solve\(data\) \{/)
    calls.push(body.goal)
    return replies.shift()
  }})
  return {el,calls}
}
for(const failure of [{failure:"format"},undefined,{path:"wrong"}]){
  const {el,calls}=setup([failure])
  await el("evalBatch").onclick()
  await el("evalBatch").onclick()
  assert.equal(calls.length,1)
  assert.match(el("evalSummary").textContent,/1\/3 tasks attempted/)
  assert.match(el("evalSummary").textContent,/Incomplete/)
  const report=el("evalBatchResult").textContent
  assert.match(report,failure?.failure?/format checks/:/coordinator message/)
  assert.doesNotMatch(report,/quota/)
}
{
  const {el,calls}=setup([{failure:"format"}])
  el("evalTask").value="0"
  el("evalLoad").onclick()
  el("soloConsent").checked=true
  el("soloConsent").onchange()
  await el("soloSend").onclick()
  assert.equal(calls.length,1)
  assert.match(el("evalStatus").textContent,/format checks/)
}
const expressions=[
  "Array.isArray(data)?data.filter(x=>Number.isInteger(x)&&x>=3&&x<=9).length:0",
  "Number.isInteger(data)&&data>0?(data<=250?'small':data<=900?'medium':'large'):'invalid'",
  "Number.isInteger(data)&&data>=0?(data<=2?7*data:14+(data-2)*4):-1"
]
const {el,calls}=setup(expressions.map(expr=>({path:"solution.js",content:"function solve(data) { return "+expr+"; }"})))
await el("evalBatch").onclick()
assert.equal(new Set(calls).size,3)
assert.match(el("evalSummary").textContent,/Complete · 30\/30/)
console.log("Offline error handling, no retries and 30 fictional cases passed")

async function invoice(code){
  const {el,calls}=setup([{path:"solution.js",content:code}])
  el("evalTask").value="2"
  el("evalLoad").onclick()
  el("soloConsent").checked=true
  el("soloConsent").onchange()
  await el("soloSend").onclick()
  assert.equal(calls.length,1)
  return el("evalStatus").textContent
}
const flat=await invoice("function solve(data) { return Number.isInteger(data) && data >= 0 ? 14 + Math.max(0, data - 2) * 4 : -1; }")
console.log(flat)
assert.match(flat,/8\/10 passed/)
assert.match(flat,/0 expected 0, got 14/)
assert.match(flat,/1 expected 7, got 14/)
const tiered=await invoice("function solve(data) { return Number.isInteger(data) && data >= 0 ? Math.min(data,2)*7 + Math.max(0,data-2)*4 : -1; }")
assert.match(tiered,/10\/10 passed/)
for(const unsupported of ['Math.random()', 'Math["max"](0,data)', 'Math.max(0,data,1)', 'Math.max(0,other(data))', 'Math.max(...data)', 'other.max(data,0)', 'data.filter(Math=>Math.max(0,1)).length']){
  assert.match(await invoice("function solve(data) { return "+unsupported+"; }"),/Unsupported draft/)
}
console.log("Invoice regression and restricted operation checks passed")
