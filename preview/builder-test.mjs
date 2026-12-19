import vm from "node:vm"
import {readFileSync} from "node:fs"
import assert from "node:assert/strict"
import {unzipSync,strFromU8} from "fflate"
class Node {
  children=[]
  append(...nodes){this.children.push(...nodes)}
  replaceChildren(){this.children=[]}
  focus(){}
}
const design=process.argv[2]?JSON.parse(readFileSync(process.argv[2],"utf8").split("AKAI screen design v1\n")[1]):
  {brand:"Test",accent:"teal",screens:["list","detail","success"].map((layout,i)=>({layout,title:layout,action:i===1?"Check out":"Next",items:["A","B"],next:(i+1)%3}))}
const elements={app:new Node(),status:new Node(),"design-data":new Node()}
const store=new Map()
const ctx={Blob,TextEncoder,document:{createElement:()=>new Node(),getElementById:id=>elements[id]},localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}}
vm.runInNewContext(readFileSync("preview/builder.js","utf8"),ctx)
design.screens[0].note="private review"
const files=ctx.projectSource(design)
const zip=unzipSync(new Uint8Array(await ctx.projectArchive(files).arrayBuffer()))
assert.deepEqual(Object.keys(zip),["index.html","style.css","app.js","rules.js"])
for(const [name,text] of Object.entries(files)){
  assert.equal(strFromU8(zip[name]),text)
  assert(!text.includes("private review"))
  if(name.endsWith(".js"))new vm.Script(text)
}
elements["design-data"].textContent=files["index.html"].split('id="design-data">')[1].split("</script>")[0]
const rows=()=>elements.app.children.find(n=>n.className==="rows").children
const advance=()=>elements.app.children.at(-1).children.at(-1).onclick()
assert(!ctx.decide({action:"checkout",active:true}).allowed)
assert(!ctx.decide({action:"return",active:false}).allowed)
ctx.runProject(ctx.loanStorage)
rows()[0].onclick();advance();advance()
ctx.runProject(ctx.loanStorage)
assert.match(rows()[0].textContent,/Checked out$/)
assert.match(rows()[1].textContent,/Available$/)
rows()[0].onclick();advance();advance()
assert.match(rows()[0].textContent,/Available$/)
console.log("ZIP contents, copy availability, reload and return passed")

const saved=JSON.stringify([...store])
ctx.runProject(null)
rows()[0].onclick();advance();advance()
assert.match(rows()[0].textContent,/Checked out$/)
assert.equal(JSON.stringify([...store]),saved)
ctx.runProject(null)
assert.match(rows()[0].textContent,/Available$/)
assert(!ctx.projectSource(design,true)["app.js"].includes("localStorage"))
assert(!ctx.projectSource({...design,screens:design.screens.slice(0,2)})["app.js"].includes("localStorage"))
console.log("Memory-only checkout, reload and device isolation passed")
