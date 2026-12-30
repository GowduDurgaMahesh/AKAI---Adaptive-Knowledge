import vm from "node:vm"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
let result
const context=vm.createContext({self:{postMessage:data=>result=data},importScripts(){}},{codeGeneration:{strings:false,wasm:false}})
for(const name of ["acorn.min","solve-worker"])vm.runInContext(readFileSync("preview/"+name+".js","utf8"),context)
const files=[
 {path:"src/main.js",text:'import {total as bill} from "./lib"; export function price(x){return bill(x)}'},
 {path:"src/lib/index.js",text:'import round from "../../math.mjs"; function total(y){return round(y*2)} export {total}'},
 {path:"math.mjs",text:'export default function adjust(n){return n+1}'}
]
function test(selected,baseline=null){
  result=null
  context.self.onmessage({data:{mode:"modules",files:selected,entry:{path:"src/main.js",name:"price"},baseline,cases:'[{"input":3,"expected":7},{"input":-1,"expected":-1}]'}})
  return result
}
const good=test(files)
assert.equal(good.modules,3)
assert.equal(good.trace.length,3)
assert(good.rows.every(r=>r.ok))
const changed=structuredClone(files)
changed[2].text=changed[2].text.replace("+1","+2")
const regression=test(changed,files)
assert(regression.before.every(r=>r.ok)&&regression.rows.every(r=>!r.ok))
assert(test(files,files.slice(0,2)).baselineError)
assert.match(test(files.slice(0,2)).error,/Select the dependency/)
assert.match(test([...files,{path:"src/lib.js",text:""}]).error,/Ambiguous/)
for(const [text,pattern] of [
 ['import {price} from "./src/main.js"',/Circular/],
 ['export default function calc(n){return calc(n)}',/Recursive/],
 ['import x from "pkg"',/relative/],
 ['import "./x.js"',/Side-effect/],
 ['export function wrong(n){return n}',/Missing/],
 ['globalThis.unwanted=true',/Top-level/],
 ['export default function x(y){return fetch(y)}',/Unresolved/],
 ['import x from "../a.js"',/leaves/],
 ['export default function x(y){return y +}',/parse/]
])assert.match(test([...files.slice(0,2),{path:"math.mjs",text}]).error,pattern)
assert.equal(context.unwanted,undefined)
console.log("Three-file entry, named/default aliases, nested paths, helper regression and unsupported imports passed")

function debug(source,cases){
  const selected=structuredClone(files)
  selected[2].text=source
  context.self.onmessage({data:{mode:"modules",files:selected,edits:[],entry:{path:"src/main.js",name:"price"},cases:JSON.stringify(cases)}})
  assert(!result.error,result.error)
  return result
}
const boundary='export default function adjust(n){return n>10}'
const cases=[{input:5,expected:true},{input:4,expected:false},{input:6,expected:true}]
const diagnosis=debug(boundary,cases)
assert.equal(diagnosis.calls[0].length,3)
assert.equal(diagnosis.diagnosis.tests[0].edit.path,"math.mjs")
assert.equal(diagnosis.diagnosis.tests[0].edit.after,">=")
assert(diagnosis.diagnosis.tests[0].ok)
assert(!debug(boundary,cases.slice(0,1)).diagnosis.tests[0].ok)
const ambiguous=debug('export default function adjust(n){return n>10||n>10}',cases)
assert.equal(ambiguous.diagnosis.tests.length,2)
assert(ambiguous.diagnosis.tests.every(t=>!t.ok))
const loss=debug(boundary,[...cases,{input:5,expected:false}])
assert.match(loss.diagnosis.tests[0].text,/Regression in 4/)
assert(!loss.diagnosis.tests[0].ok)
console.log("Cross-file boundary candidate, actual call path, ambiguity, missing controls and regression gate passed")

function paired(upper,lower,controls=true){
  const cases=[{input:10,expected:true},{input:20,expected:true}]
  if(controls)cases.push({input:15,expected:true},{input:21,expected:false},{input:9,expected:false})
  context.self.onmessage({data:{mode:"modules",edits:[],entry:{path:"a.js",name:"accept"},cases:JSON.stringify(cases),files:[
    {path:"a.js",text:'import {low} from "./b.js";export function accept(n){return low(n)&&('+upper+')}'},
    {path:"b.js",text:'export function low(n){return '+lower+'}'}
  ]}})
  assert(!result.error,result.error)
  return result.diagnosis.tests.filter(t=>t.ok)
}
assert.equal(paired("n<20","n>10")[0].edit.parts.length,2)
assert.equal(paired("n<20||n<20","n>10").length,0)
assert.equal(paired("n<20","n>10",false).length,0)
assert.equal(paired("n<20","n>10||n>10").length,0)
console.log("Two-file correction, ambiguous pairs and missing controls checked")
const linkedFiles=[
  {path:"a.js",text:'import {b} from "./b"; export function a(n){return n===1?n+2:b(n)}'},
  {path:"b.js",text:'import {c} from "./c"; export function b(n){return n===2?n-3:c(n)}'},
  {path:"c.js",text:'export function c(n){return n===3?n+4:n}'}
]
const inputs=[{input:1,expected:-1},{input:2,expected:5},{input:3,expected:-1},{input:4,expected:4}]
context.self.onmessage({data:{mode:"modules",files:linkedFiles,edits:[],entry:{path:"a.js",name:"a"},cases:JSON.stringify(inputs)}})
assert(!result.error,result.error)
const matches=result.diagnosis.tests.filter(t=>t.ok)
assert.equal(matches.length,1)
assert.equal(matches[0].edit.parts.length,3)
console.log("Three linked sign corrections with passing control checked")
