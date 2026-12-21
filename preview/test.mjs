import {handle} from "../supabase/functions/coordinator/handler.ts";
import assert from "node:assert/strict";
const key="sk-or-fixture",origin="https://gowdudurgamahesh.github.io",authorization="Bearer fixture";
const payload={action:"plan",goal:"public books",publicConsent:true};
async function check(body,options={},overrides={}){
 const calls=[];
 const req=new Request("https://example.invalid",{method:"POST",headers:{"Content-Type":"application/json",origin,authorization,...overrides},body:JSON.stringify(body)});
 const res=await handle(req,options.key??key,async(url,init)=>{
   if(url.endsWith("/endpoints"))return Response.json({data:{architecture:{input_modalities:["text"],output_modalities:["text"]},endpoints:[{model_id:"nvidia/nemotron-3.5-lightning:free",pricing:{prompt:"0",completion:"0"}}]}})
   if(url.endsWith("/models")){
     assert.equal(init.body,undefined)
     assert.equal(init.headers.Authorization,undefined)
     return Response.json({data:[{id:"nvidia/nemotron-3.5-lightning:free",pricing:{prompt:"0",completion:"0",request:"0"},architecture:{input_modalities:["text"],output_modalities:["text"]}}]})
   }
   calls.push({url,init});
   if(url.includes("akai_access")) return Response.json({status:options.status??"active",projects:[{name:"PRIVATE"}]});
   if(url.endsWith("/key"))return Response.json({data:{is_free_tier:options.free??true,free_model_daily_requests:{remaining:options.left??1}}});
   return Response.json({usage:options.missing?{}:{cost:options.cost??0},choices:[{finish_reason:options.finish??"stop",message:{content:options.answer??"Plan"}}]});
 },options.routes,async()=>"ok");
 return {status:res.status,calls,response:await res.json()};
}
for(const [data,opt,h,status,count] of [
 [payload,{}, {origin:"https://example.org"},403,0],
 [payload,{}, {authorization:""},401,0],
 [payload,{status:"denied"},{},403,1],
 [payload,{key:""},{},503,1],
 [{action:"session"},{},{},200,1],
 [{...payload,publicConsent:false},{},{},400,1],
 [{...payload,goal:"sk-or-private"},{},{},400,1],
 [{...payload,project:"id"},{},{},400,1],
 [payload,{free:false},{},429,2],[payload,{left:0},{},429,2],
 [payload,{cost:1},{},502,3],[payload,{answer:key},{},502,3],
 [payload,{},{},200,3]]){
 const r=await check(data,opt,h);
 assert.equal(r.status,status);assert.equal(r.calls.length,count);
 assert(!JSON.stringify(r.response).includes(key));
 if(count===3){
 const post=r.calls[2].init;
 assert(!post.body.includes("PRIVATE"));assert(!JSON.stringify(post).includes(authorization));
 const b=JSON.parse(post.body);
 assert.deepEqual(b.provider,{allow_fallbacks:false,max_price:{prompt:0,completion:0,request:0}});
 assert.equal(b.model,"nvidia/nemotron-3.5-lightning:free");
 assert.equal(b.messages[1].content,payload.goal);
 }
}
for(const [opt,pattern] of [
 [{missing:true},/omitted cost/],
 [{cost:"0"},/did not report zero/],
 [{answer:""},/no text/],
 [{finish:"length",answer:"Partial"},/output limit/],
 [{finish:"error"},/provider returned an error/],
 [{finish:"content_filter"},/safety checks/]
]){
 const r=await check(payload,opt);
 assert.equal(r.status,502);
 assert.match(r.response.message,pattern);
 assert.equal(r.calls.length,3);
}
console.log("19 coordinator scenarios passed");
const markers=["PRD","TRD","FLOW","DESIGN","SCHEMA","BUILD"];
const answer=markers.map(m=>"["+m+"]\n"+m+" details ".repeat(10)).join("\n");
const doc={...payload,action:"documents"};
const valid=await check(doc,{answer});
assert.equal(valid.status,200);
const documentSystem=JSON.parse(valid.calls[2].init.body).messages[0].content
for(const asset of ["index.html","style.css","app.js","rules.js"])assert(documentSystem.includes(asset))
assert(documentSystem.includes("reset-on-refresh"))
assert.deepEqual(valid.response.documents.map(s=>s.split(" ")[0]),markers);
for(const wrong of [answer.replace("[PRD]",""),answer.replace("[TRD]","[PRD]"),answer.slice(0,-70),answer+ "\n[BUILD]\nagain"]){
 assert.equal((await check(doc,{answer:wrong})).status,502);
}
for(const action of ["chat","documents","plan"]){
 assert.equal((await check({action,goal:"public",publicConsent:false})).calls.length,1);
 assert.equal((await check({action,goal:"x".repeat(8001),publicConsent:true})).status,400);
 assert.equal((await check({action,goal:"public",publicConsent:true},{free:false})).calls.length,2);
}
assert.equal((await check({...payload,action:"chat"})).status,200);
console.log("Document ordering, missing sections, chat and consent checks passed");
const designTask={...payload,action:"design"}
const sampleDesign={brand:"Books",direction:"Clean",accent:"teal",screens:["Home","View","Done"].map(title=>({title,layout:"detail",description:"Read book",action:"Next",items:["One","Two"],html:"discard"}))}
const validDesign=await check(designTask,{answer:JSON.stringify(sampleDesign)})
assert.equal(validDesign.status,200)
assert.equal(validDesign.response.design.screens[2].next,0)
assert(!JSON.stringify(validDesign.response.design).includes("discard"))
for(const patch of [{screens:[]},{brand:"<script>"},{accent:"red"},{screens:Array(4).fill(sampleDesign.screens[1])},{direction:"x".repeat(401)}]){
  assert.equal((await check(designTask,{answer:JSON.stringify({...sampleDesign,...patch})})).status,502)
}
assert.equal((await check({...designTask,publicConsent:false})).calls.length,1)
assert.equal((await check(designTask,{left:0})).calls.length,2)
assert.equal((await check(designTask,{cost:1,answer:JSON.stringify(sampleDesign)})).status,502)
console.log("Design validation and zero-only checks passed")
const coding={...payload,action:"code",path:"rules.js"}
const rule='function decide(input) { return {allowed: false, message: "Review"}; }'
for(const [path,answer] of [["rules.js",rule],["style.css","body {color:black}"],["app.js","decide(JSON.parse(document.getElementById('design-data').textContent))"]]){
 const r=await check({...coding,path},{answer})
 assert.equal(r.status,200)
 assert.equal(r.response.content,answer+"\n")
 assert.equal(r.response.path,path)
}
for(const [path,answer] of [["solution.js","function solve(data) { return data.length }"],["solution.py","def solve(data):\n    return len(data)"]]){
 const req={...coding,path}
 assert.equal((await check(req,{answer})).status,200)
 for(const opt of [{answer,cost:1},{answer,missing:true},{answer:"not a function"},{answer,free:false}])
   assert.notEqual((await check(req,opt)).status,200)
 assert.equal((await check({...req,publicConsent:false},{answer})).status,400)
}
for(const patch of [{path:"../other.js"},{path:"index.html"},{publicConsent:false},{source:"private"},{goal:"x".repeat(1501)}]){
 const r=await check({...coding,...patch});assert.equal(r.calls.length,1);assert.equal(r.status,400)
}
for(const options of [{cost:1,answer:rule},{missing:true,answer:rule},{answer:rule+"fetch('test')"},{answer:"invalid"}])assert.equal((await check(coding,options)).status,502)
assert.equal((await check(coding,{free:false})).calls.length,2)
console.log("AI file validation, consent and price checks passed")

const routes={planning:"sk-or-a01",design:"sk-or-b02",coding:"sk-or-c03"}
const session=await check({action:"session"},{routes})
assert(session.response.routing.every(r=>r.configured&&r.source==="dedicated"))
assert(!JSON.stringify(session.response).includes("sk-or-"))
for(const [scope,credential] of Object.entries(routes)){
 const q=await check({action:"quota",scope},{routes,left:7})
 assert.equal(q.calls.length,2)
 assert.equal(q.calls[1].init.headers.Authorization,"Bearer "+credential)
 assert.equal(q.calls[1].init.body,undefined)
 assert.equal(q.response.remaining,7)
 assert.equal((await check({action:"quota",scope},{routes,left:0})).status,429)
}
for(const [task,scope] of [[payload,"planning"],[coding,"coding"],[designTask,"design"]]){
 const r=await check(task,{routes})
 for(const call of r.calls.slice(1))assert.equal(call.init.headers.Authorization,"Bearer "+routes[scope])
 assert.equal((await check(task,{routes:{[scope]:"invalid"}})).calls.length,1)
 assert.equal((await check(task,{routes,left:0})).calls.length,2)
}
assert.equal((await check({action:"quota",scope:"testing"})).status,400)
assert.equal((await check({action:"quota",scope:"coding",goal:"private"})).status,400)
assert.equal((await check({...payload,scope:"coding"})).status,400)
assert.equal((await check(payload,{routes,answer:routes.coding})).status,502)
console.log("Workspace credentials, private routing, quota checks and no fallback passed")
