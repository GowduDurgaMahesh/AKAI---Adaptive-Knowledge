import vm from "node:vm";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const html=readFileSync("preview/index.html","utf8")
const script=readFileSync("preview/check.js","utf8")
for(const scenario of ["visitor","denied","active"]) {
 const elements=Object.fromEntries(Array.from(html.matchAll(/id="(\w+)"/g),m=>[m[1],{hidden:true,scrollIntoView(){}}]))
 const window={};const location={origin:"https://gowdudurgamahesh.github.io",pathname:"/AKAI---Adaptive-Knowledge/",search:scenario==="visitor"?"":"?code=test"}
 const plans=[]
 await vm.runInNewContext(script,{window,location,URLSearchParams,AbortSignal,history:{replaceState(){}},sessionStorage:{getItem:()=>"test",removeItem(){}},document:{getElementById:id=>elements[id]},fetch:async(url,init)=>{
 if(url.includes("/token?"))return Response.json({access_token:"fake"})
 if(url.includes("logout"))return Response.json({})
 assert(url.endsWith("/functions/v1/coordinator"))
 const body=JSON.parse(init.body)
 if(body.action==="session")return Response.json({message:"access"},{status:scenario==="active"?200:403})
 plans.push(body)
 return Response.json({message:"<script>example</script>"})
 }})
 if(scenario!=="active"){assert(elements.studio.hidden);assert.equal(plans.length,0);continue}
 assert(!elements.studio.hidden)
 elements.goal.value="Library";elements.goal.oninput();elements.send.onclick();assert(!plans.length);
 elements.consent.checked=true;elements.consent.onchange();elements.send.onclick();elements.send.onclick()
 await new Promise(r=>setImmediate(r))
 assert.deepEqual(plans,[{action:"plan",goal:"Library",publicConsent:true}])
 assert.equal(elements.answer.textContent,"<script>example</script>")
 assert.equal(elements.consent.checked,false)
 await elements.exit.onclick()
 assert.equal(elements.answer.textContent,"");assert(elements.studio.hidden)
}
console.log("Visitor, denied, consent, single submission, text rendering and sign-out passed")
