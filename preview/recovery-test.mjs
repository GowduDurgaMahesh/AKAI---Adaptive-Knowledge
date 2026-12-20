import {createServer} from "node:http"
import {once} from "node:events"
import {readFileSync} from "node:fs"
import vm from "node:vm"
import assert from "node:assert/strict"
import {unzipSync} from "fflate"

// Use a private loopback port and only the fictional files generated here.
const ctx=vm.createContext({Blob,TextEncoder,TextDecoder},{codeGeneration:{strings:false,wasm:false}})
for(const name of ["builder","delivery","recovery"])
  vm.runInContext(readFileSync("preview/"+name+".js","utf8"),ctx)
async function release(version){
  const design={brand:"BookNest "+version,accent:"teal",screens:["list","detail","success"].map((layout,i)=>({
    title:"Page "+i,description:"Browse",items:["Fiction","History"],layout,next:(i+1)%3,action:i===1?"Borrow":"Next"
  }))}
  const files=ctx.projectSource(design,true)
  const text=ctx.privateProject("AKAI · Project handover\n\nPrivate review notes\n\nAKAI screen design v1\n"+JSON.stringify(design),files)
  return {backup:new File([text],"private.txt"),zip:new File([ctx.projectArchive(files,true)],"site.zip"),files}
}
// Full document validation and approval behavior are covered by interface-test.mjs.
function parse(raw){
  const {handover,files}=ctx.unpackProject(raw)
  return {files,design:JSON.parse(handover.split("AKAI screen design v1\n")[1])}
}
const first=await release("A"),second=await release("B")
const verify=(txt,zip)=>ctx.verifyReleasePair(txt,zip,parse)
await verify(new File([first.backup],"unnamed1"),new File([first.zip],"unnamed2"))
await assert.rejects(verify(first.zip,first.backup))
await assert.rejects(verify(first.backup,second.zip),/mismatch/)
await assert.rejects(verify(first.backup,new File([ctx.projectArchive(first.files)],"source.zip")),/mismatch/)
await assert.rejects(verify(first.backup,{name:"large.zip",size:2097153}),/selection/)
await assert.rejects(verify(new File([new Uint8Array([255])],"bad.txt"),first.zip))
let live={}
const server=createServer((req,res)=>{
  const path=req.url==="/"?"index.html":req.url.slice(1)
  if(!Object.hasOwn(live,path)){res.writeHead(404);res.end();return}
  res.end(live[path])
})
server.listen(0,"127.0.0.1")
await once(server,"listening")
const base="http://127.0.0.1:"+server.address().port
try{
  for(const item of [first,second,first]){
    const project=await verify(item.backup,item.zip)
    live=unzipSync(new Uint8Array(await item.zip.arrayBuffer()))
    assert.deepEqual(Object.keys(live),["index.html","style.css","app.js","rules.js",".nojekyll"])
    for(const [name,source] of Object.entries(project.files)){
      const response=await fetch(base+"/"+name)
      assert.equal(response.status,200)
      assert.equal(await response.text(),source)
      assert(!source.includes("Private review notes"))
    }
    assert.equal((await fetch(base+"/private.txt")).status,404)
    assert((await (await fetch(base)).text()).includes(project.design.brand))
  }
}finally{
  server.close()
  server.closeAllConnections()
  await once(server,"close")
}
console.log("Loopback release A → B → A verified. Missing, oversized, damaged and mismatched pairs rejected.")
