import {handle} from "../supabase/functions/coordinator/handler.ts";
import {catalog} from "../supabase/functions/coordinator/references.ts";
import assert from "node:assert/strict";
async function run(body,html="",active=true){
 const calls=[];
 const res=await handle(new Request("https://test.invalid",{method:"POST",headers:{origin:"https://gowdudurgamahesh.github.io",authorization:"Bearer fake","content-type":"application/json"},body:JSON.stringify({action:"research",...body})}),undefined,async(url,init)=>{
   if(url.includes("/rpc/akai_access"))return Response.json({status:active?"active":"denied"});
   assert(catalog.some(r=>r.url===url));
   assert.equal(init.redirect,"error");assert.equal(init.credentials,"omit");
   assert.deepEqual(init.headers,{accept:"text/html"});assert(!init.body);
   calls.push(url);
   if(html===null)throw Error();
   return new Response(html,{headers:{"content-type":"text/html"}});
 });
 return {calls,status:res.status,...await res.json()};
}
for(const body of [{ids:[]},{ids:["storage","storage"]},{ids:["https://invalid.example"]},{ids:["pages","text","storage","fetch"]},{ids:["storage"],goal:"Private"}]){
 const r=await run(body);assert.equal(r.status,400);assert.equal(r.calls.length,0);
}
const blocked=await run({ids:["storage"]},"",false);assert.equal(blocked.status,403);assert(!blocked.calls.length);
const hits=await run({ids:["storage","pages"]},"<script>static site hosting service</script> saved across browser sessions. Injected content.");
assert.equal(hits.results[0].status,"matched");assert(!JSON.stringify(hits).includes("Injected"));
assert.equal(hits.results[1].status,"unmatched");assert(!hits.results[1].note);
for(const html of [null,"x".repeat(2500001)]){
 const r=await run({ids:["storage"]},html);assert.equal(r.results[0].status,"unavailable")
}
console.log("Source allowlist, access, size cap, matching, isolation and failures passed")
