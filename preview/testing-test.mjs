import vm from "node:vm"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {unzipSync,strFromU8} from "fflate"
const ctx=vm.createContext({}, {codeGeneration:{strings:false,wasm:false}})
for(const name of ["acorn.min","builder","testing"])vm.runInContext(readFileSync("preview/"+name+".js","utf8"),ctx)
const design=process.argv[2]?JSON.parse(readFileSync(process.argv[2],"utf8").split("AKAI screen design v1\n")[1]):
  {brand:"Test",accent:"teal",screens:["list","detail","success"].map((layout,i)=>({layout,title:layout,action:i===1?"Check out":"Next",items:["A","B"],next:(i+1)%3}))}
const files=process.argv[3]?Object.fromEntries(Object.entries(unzipSync(readFileSync(process.argv[3]))).map(([k,v])=>[k,strFromU8(v)])):ctx.projectSource(design)
const run=(patch={})=>ctx.inspectProject({...files,...patch},design)
const good=run()
assert(good.every(r=>r.state==="Pass"),JSON.stringify(good.filter(r=>r.state!=="Pass")))
assert.equal(good.length,22)
const invalid=run({"app.js":"let a=1;\nconst = 3"})
assert.equal(invalid.find(r=>r.state==="Fail").line,2)
const html=files["index.html"]
for(const [change,name] of [
  [html.replace('id="app"','id="missing"'),"Page wiring"],
  [html.replace('src="rules.js"','src="other.js"'),"Page wiring"],
  [html.replace('"next": 1','"next": 0'),"Screen navigation"],
  [html.replace('"next": 1','"next": 9'),"Screen navigation"],
  [html.replace('"next": 1','"next": 2'),"Screen navigation"],
  [html.replace('"brand":','"other":'),"Approved design"],
  [html.replace('"screens":','*'),"Screen navigation"]
])assert(run({"index.html":change}).some(r=>r.name===name&&r.state==="Fail"),name)
for(const css of ["body{","/* hi","a{color:var(--a}","a{content:'x}"])assert(run({"style.css":css}).some(r=>r.state==="Fail"))
assert(!ctx.cssBalance('/* } */ a{content:"}"}'))
assert.equal(ctx.inspectProject({},design).filter(r=>r.state==="Fail").length,4)
assert(run({"rules.js":"function decide(input){return {allowed:true,message:''}}"}).filter(r=>r.state==="Fail").length===2)
assert(run({"rules.js":"async function decide(){}"}).some(r=>r.state==="Fail"))
const custom=run({"rules.js":"function decide(input){globalThis.unexpected=true; return {allowed:true,message:''}}","app.js":"globalThis.unexpected=true"})
assert(!ctx.unexpected)
assert(custom.some(r=>r.name==="Decision table format"&&r.state==="Review"))
assert(!custom.some(r=>r.name.startsWith("checkout")))
assert(run({"app.js":"// decide('design-data')"}).some(r=>r.state==="Review"))
console.log(good.length+" baseline checks passed. Broken assets, invalid links, CSS, JS, bad decisions and custom logic handled.")
