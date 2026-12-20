import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import vm from "node:vm"
const read=file=>readFileSync("preview/"+file,"utf8")
const html=read("index.html")
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1])
assert.equal(ids.length,new Set(ids).size)
assert(html.includes('href="#views"')&&html.includes('id="views" tabindex="-1"'))
for(const page of [html,read("compatibility.html"),read("runtime.html")]){
  assert(page.includes('lang="en"')&&page.includes('name="viewport"'))
  for(const [,file] of page.matchAll(/(?:src|href)="\.\/([\w.-]+)\?v=\d+"/g))assert(read(file).length)
}
assert(read("compatibility.html").includes("connect-src 'none'"))
const channels=[],nodes={}
function element(){
  return {children:[],append(x){this.children.push(x)},replaceChildren(){this.children=[]},
    remove(){this.removed=true},setAttribute(k,v){this[k]=v}}
}
const el=id=>nodes[id]??=element()
const ctx=vm.createContext({document:{createElement:element},window:{addEventListener(){}},
  setTimeout:()=>1,clearTimeout(){},MessageChannel:class{
    constructor(){this.port1={close(){this.closed=true}};channels.push(this.port1)}
  }})
for(const file of ["builder.js","compatibility.js"])vm.runInContext(read(file),ctx)
assert.equal(read("sample.css"),ctx.projectSource({brand:"Test",screens:[],accent:"teal"})["style.css"])
new vm.Script(read("scenarios.js"))
const app=ctx.createCompatibility(el)
const run=()=>el("sampleChecks").onclick()
const finish=(width,results=["pass","pass","pass"])=>channels.at(-1).onmessage({data:{width,results}})
run()
const first=el("samplePanel").children[0]
assert.equal(first.sandbox,"allow-scripts")
assert.equal(first.width,"360")
el("stopChecks").onclick()
finish(360)
assert(first.removed&&channels[0].closed)
assert.equal(el("sampleResults").children.length,0)
run();finish(360)
assert.equal(el("samplePanel").children.at(-1).width,"1280")
finish(1280)
assert.match(el("sampleStatus").textContent,/6 of 6/)
assert(channels.every(c=>c.closed))
run();finish(1280);finish(1280,["pass","pass","error"])
assert.match(el("sampleStatus").textContent,/2 of 6/)
run();app.reset();finish(360)
assert.equal(el("sampleResults").children.length,0)
console.log("Shell IDs, asset links, sample stylesheet, isolated channels, cancellation, width mismatch and result totals passed")
