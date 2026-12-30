import assert from "node:assert/strict"
import {handle} from "../supabase/functions/coordinator/handler.ts"
import {model,guardFor} from "../supabase/functions/coordinator/pricing.ts"
const row={id:model,pricing:{prompt:"0",completion:"0.00",request:0},architecture:{input_modalities:["text"],output_modalities:["text"]}}
const action={action:"chat",publicConsent:true,goal:"fictional task"}
const metadata={action:"quota",scope:"planning"}
function fixture(){
 const f={posts:0,rows:[row],age:0,cost:0,left:1,locked:false,suspended:false,free:true}
 let ticket
 const guard=async(op,id)=>{
   if(f.suspended)return "suspended"
   if(op==="suspend"||op==="release"){
     assert.equal(ticket,id)
     f.suspended=op==="suspend";f.locked=false
     return "ok"
   }
   if(f.locked)return "busy"
   if(op==="reserve"){ticket=id;f.locked=true}
   return "ok"
 }
 const send=async(url,init)=>{
   url=url.split("?")[0]
   if(url.includes("akai_access"))return Response.json({status:"active"})
   if(url.endsWith("/key")){f.keyChecks=(f.keyChecks||0)+1;if(f.keyResponse)return f.keyResponse();return Response.json({data:{is_free_tier:f.free,free_model_daily_requests:{remaining:f.left}}})}
   if(url.endsWith("/endpoints")){
     assert.equal(init.body,undefined)
     assert(!JSON.stringify(init).includes("sk-or-"))
     return Response.json({data:{architecture:row.architecture,endpoints:f.endpoints??[{model_id:model,pricing:{prompt:"0",completion:"0",discount:0}}]}})
   }
   if(url.endsWith("/models")){
     assert.equal(init.body,undefined)
     assert(!JSON.stringify(init).includes("sk-or-"))
     return Response.json({data:f.rows},{headers:{age:String(Array.isArray(f.age)?f.age.shift():f.age)}})
   }
   assert(url.endsWith("/chat/completions"))
   f.request=JSON.parse(init.body);f.sent=f.request.model
   f.posts++
   if(f.timeout)throw Error("unknown")
   await new Promise(r=>setTimeout(r,10))
   return Response.json({usage:{cost:f.cost},choices:[{finish_reason:"stop",message:{content:"done"}}]})
 }
 f.run=async(body=action)=>handle(new Request("https://example.invalid",{method:"POST",headers:{origin:"https://gowdudurgamahesh.github.io",authorization:"Bearer session","content-type":"application/json"},body:JSON.stringify(body)}),"sk-or-example",send,{},guard)
 return f
}
for(const patch of [{prompt:"0.000001"},{prompt:undefined},{completion:null},{request:false},{request:""},{completion:"1e-500"},{internal_reasoning:"1"},{other:null}]){
 const f=fixture()
 f.rows=[{...row,pricing:{...row.pricing,...patch}}]
 assert.equal((await f.run()).status,503);assert.equal(f.posts,0)
}
for(const patch of [{rows:[]},{rows:[row,row]},{rows:[{...row,architecture:null}]},{age:70},{left:0},{free:false},{locked:true}]){
 const f=Object.assign(fixture(),patch)
 assert(!(await f.run()).ok);assert.equal(f.posts,0)
}
const compact=fixture()
compact.rows=[{...row,pricing:{prompt:"0",completion:"0"}}]
assert.equal((await compact.run()).status,200)
for(const endpoints of [[],[{model_id:model,pricing:{prompt:0,completion:0,request:0.01}}],[{model_id:"other",pricing:row.pricing}],[{model_id:model,pricing:{prompt:0}}]]){
 const test=Object.assign(fixture(),{endpoints})
 assert.equal((await test.run()).status,503);assert.equal(test.posts,0)
}
const f=fixture()
f.rows.push({...row,id:"example/new:free"},{...row,id:"example/paid"})
const snapshot=await (await f.run(metadata)).json()
assert.deepEqual(snapshot.candidates,["example/new:free",model])
assert.equal(f.posts,0)
f.rows.shift()
assert.equal((await f.run()).status,503);assert.equal(f.posts,0)
const race=fixture()
assert.deepEqual((await Promise.all([race.run(),race.run()])).map(x=>x.status).sort(),[200,503])
assert.equal(race.posts,1)
for(const patch of [{cost:undefined},{cost:0.03},{timeout:true}]){
 const f=Object.assign(fixture(),patch)
 assert(!(await f.run()).ok);assert(f.suspended)
 assert(!(await f.run()).ok);assert.equal(f.posts,1)
}
const guard=guardFor("https://db.invalid","server-only",async(url,init)=>{
 assert.equal(url,"https://db.invalid/rest/v1/rpc/akai_price_guard")
 assert.deepEqual(JSON.parse(init.body),{action:"reserve",ticket:"test",remaining:1})
 return Response.json("ok")
})
assert.equal(await guard("reserve","test",1),"ok")
console.log("Pricing, metadata isolation, stale and changed prices, quota race and persistent guard protocol passed with mock services")
const staleOnce=Object.assign(fixture(),{age:[90,0]})
assert.equal((await staleOnce.run()).status,200)
assert.equal(staleOnce.posts,1)
const alt="sample/alternate:free"
const fake=fixture()
fake.rows.push({...row,id:alt})
fake.endpoints=[{model_id:alt,context_length:32768,pricing:row.pricing,supported_parameters:["response_format","max_tokens"],uptime_last_30m:99.8}]
const report=await (await fake.run({...metadata,scope:"design"})).json()
assert.equal(report.ranked[0].id,alt)
assert.equal(fake.posts,0)
assert(!(await fake.run()).ok)
for(const approvedModel of ["sample/paid","../sample:free","unknown/model:free"]){
 assert(!(await fake.run({...action,approvedModel})).ok)
}
assert.equal(fake.posts,0)
assert((await fake.run({...action,approvedModel:alt})).ok)
assert.equal(fake.sent,alt)
fake.endpoints[0].pricing={...row.pricing,request:1}
assert(!(await fake.run({...action,approvedModel:alt})).ok)
assert.equal(fake.posts,1)
console.log("Stale metadata recovery, changed prices, model consent and no automatic switch passed")
const held=fixture()
held.rows.push({...row,id:"liquid/lfm-3-1.7b:free"})
assert(!(await held.run({...action,approvedModel:"liquid/lfm-3-1.7b:free"})).ok)
assert.equal(held.posts,0)
assert.match((await (await held.run(metadata)).json()).message,/zero usage unverified/)
for(const [status,age,pattern] of [[401,"0",/Key rejected/],[403,"0",/Access denied/],[429,"0",/rate limited/],[500,"0",/unavailable/],[200,"12",/cached/],[200,"0",/account tier/]]){
 const run=fixture()
 run.keyResponse=()=>Response.json({error:"privateFixture"},{status,headers:{age}})
 const res=await run.run()
 assert.equal(res.status,503)
 const {message}=await res.json()
 assert.match(message,pattern)
 assert(!message.includes("privateFixture"))
 assert.equal(run.keyChecks,1)
 assert.equal(run.posts,0)
}
const glm="z-ai/glm-5.3:free",provider="fictional/fp4"
const routed=fixture()
routed.rows=[{...row,id:glm}]
routed.endpoints=[{tag:provider,model_id:glm,context_length:65536,pricing:row.pricing}]
const catalogQuery={...metadata,action:"catalog"}
const catalog=await (await routed.run(catalogQuery)).json()
assert.deepEqual(catalog.ranked[0].providers,[provider])
assert(!routed.keyChecks&&!routed.posts)
assert.equal((await routed.run({...catalogQuery,goal:"private"})).status,400)
const approved={...action,approvedModel:glm,approvedProvider:provider}
assert.equal((await routed.run(approved)).status,200)
assert.deepEqual(routed.request.provider,{only:[provider],order:[provider],allow_fallbacks:false,max_price:{prompt:0,completion:0,request:0}})
assert.deepEqual(routed.request.reasoning,{effort:"low",exclude:true})
routed.endpoints[0].tag="other"
assert.equal((await routed.run(approved)).status,503)
routed.endpoints[0].tag=provider
routed.endpoints[0].pricing={...row.pricing,completion:"0.01"}
assert.equal((await routed.run(approved)).status,503)
assert.equal(routed.posts,1)
console.log("Provider pin, catalog isolation, GLM, quota diagnostics and price drift passed")
