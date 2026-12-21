import vm from "node:vm"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
const read=n=>readFileSync("preview/"+n+".js","utf8")
let result
const ctx=vm.createContext({self:{postMessage:data=>result=data},importScripts:path=>assert.equal(path,"./acorn.min.js?v=1")})
vm.runInContext(read("acorn.min")+"\n;"+read("solve-worker"),ctx)
const test=(source,cases)=>{ctx.self.onmessage({data:{source,cases:JSON.stringify(cases)}});return result}
const elements={},el=id=>elements[id]??={value:"",children:[],replaceChildren(){this.children=[]},append(n){this.children.push(n)}}
let job,terminated=0
class Worker{
 constructor(){job=this}
 postMessage(data){this.data=data}
 terminate(){terminated++}
 finish(){ctx.self.onmessage({data:this.data});this.onmessage({data:result})}
}
const create=vm.runInNewContext(read("behaviour")+"\ncreateBehaviour",{clearTimeout,setTimeout,Worker,document:{createElement:()=>({})}})
const ui=create(el)
el("probeSample").onclick()
const sample=el("probeSource").value,cases=JSON.parse(el("probeCases").value)
el("probeRun").onclick();job.finish()
assert.match(el("probeStatus").textContent,/5\/7 passed .*7\/7 passed/)
assert.equal(el("probeSource").value,sample)
assert(el("probeCode").textContent.includes("Number.isInteger"))
assert.equal(terminated,1)
el("probeRun").onclick();el("probeStop").onclick();job.finish()
assert(el("probeFix").hidden&&!el("probeList").children.length&&terminated===2)
el("probeRun").onclick();el("probeCases").oninput();job.finish()
assert(!el("probeStatus").textContent)
ui.reset();assert(!ui.dirty)
assert(!test(sample,[...cases,{input:[200.1],expected:1}]).fixed)
const filter="function solve(data){return data.filter(n=>typeof n==='number'&&n>=200&&n<300).length}"
assert(test(filter,cases.filter(c=>c.input!==null)).fixed)
assert(test("function solve(data){let n=0;for(const x of data)if(Number.isInteger(x))n+=1;return n}",[{input:[1,2.2,"3"],expected:1}]).rows[0].ok)
assert(test("function solve(data){return data>0?data*2:0}",[{input:4,expected:8}]).rows[0].ok)
for(const body of ["while(true){}","return data.map(x=>x)","return window","return data.extra","return solve(data)","return 1;return 2","if(false)return unknown();return 0"]){
 assert(test("function solve(data){"+body+"}",cases).error)
}
for(const inputs of [[],Array(33).fill(cases[0]),[{input:{},expected:1}],[{input:Array(129).fill(1),expected:1}],[{input:1}]]){
 assert(test(sample,inputs).error)
}
console.log("Worker checks passed for BookNest, filters, invalid syntax, bounded cases, stop, stale replies and repair regression")
