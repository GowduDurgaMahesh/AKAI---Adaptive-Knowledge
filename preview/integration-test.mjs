import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import vm from "node:vm"
import {status,server} from "./akai-status.mjs"
const key="akai_r_"+"a".repeat(64)
let calls=0
const read=()=>status(key,async(url,options)=>{
  calls++
  assert.equal(new URL(url).hostname,"gogrmssfeppezytujztb.supabase.co")
  assert.equal(options.redirect,"error")
  assert.deepEqual(JSON.parse(options.body),{token:key})
  return {ok:true,json:async()=>({status:"ok",revision:2,remaining:19,document:"private"})}
})
const reply=server(read)
const rpc=(method,params,id=1)=>reply({jsonrpc:"2.0",id,method,params})
assert.ok((await rpc("tools/list")).error)
await rpc("initialize")
await reply({jsonrpc:"2.0",method:"notifications/initialized"})
const [tool]= (await rpc("tools/list")).result.tools
assert.equal(tool.name,"akai_revision_status")
for(const params of [{name:"publish"},{name:tool.name,arguments:{url:"other"}}])assert.ok((await rpc("tools/call",params)).error)
assert.equal(calls,0)
assert.deepEqual(JSON.parse((await rpc("tools/call",{name:tool.name})).result.content[0].text),{status:"ok",revision:2,remaining:19})
assert.equal(calls,1)
assert.equal((await status("invalid")).status,"unavailable")
const ctx={window:{addEventListener(){}},confirm:()=>true,AbortSignal,setTimeout:()=>1,clearTimeout(){},fetch:async(_,o)=>({ok:true,json:async()=>JSON.parse(o.body).cmd==="issue"?{status:"issued",key}:{status:"revoked"}})}
vm.runInNewContext(readFileSync("preview/integrations.js","utf8"),ctx)
assert.equal(ctx.comparison("org/repo","main","new/ui"),"https://github.com/org/repo/compare/main...new/ui?expand=1")
for(const bad of ["../../x","x?","//bad","main","x#","x%0a"])assert.equal(ctx.comparison("org/repo","main",bad),"")
const svg=ctx.screenSVG({brand:"A & B",accent:"blue",screens:[{title:"BookNest",action:"Save",items:["<script>"],description:"Read",note:"private",next:0}]})
assert.match(svg,/A &amp; B/)
assert.doesNotMatch(svg,/private|<script>/)
const fields={},el=id=>fields[id]??={}
const memory={current:null}
const ui=ctx.createIntegrations(el,{memory,locked:()=>false})
assert.ok(el("issueKey").disabled)
memory.current={title:"BookNest",id:"1",revision:1};ui.sync()
await el("issueKey").onclick()
assert.equal(el("grantValue").value,key)
memory.current.revision++;ui.sync()
assert.equal(el("grantValue").value,"")
await el("revokeKey").onclick()
assert.equal(el("grantState").textContent,"Access revoked.")
console.log("REST filtering, MCP lifecycle and scope, GitHub links, SVG privacy and key controls passed")
