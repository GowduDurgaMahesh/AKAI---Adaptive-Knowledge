import vm from "node:vm";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const html=readFileSync("preview/index.html","utf8")
const script=readFileSync("preview/check.js","utf8")
class Element {
  hidden=true;value="";textContent="";children=[];
  setAttribute(k,v){this[k]=v}
  add(o){this.children.push(o)}
  append(...o){this.children.push(...o)}
  replaceChildren(){this.children=[]}
  click(){return this.onclick?.()}
}
for(const scenario of ["visitor","denied","active"]){
 const e=Object.fromEntries(Array.from(html.matchAll(/id="(\w+)"/g),m=>[m[1],new Element()]))
 const window={};const location={origin:"https://gowdudurgamahesh.github.io",pathname:"/AKAI---Adaptive-Knowledge/",search:scenario==="visitor"?"":"?code=test"}
 const requests=[]
 let fail=false,approve=true,blob
 await vm.runInNewContext(script,{window,location,URLSearchParams,AbortSignal,history:{replaceState(){}},sessionStorage:{getItem:()=>"test",removeItem(){}},
  document:{getElementById:id=>e[id],createElement:()=>new Element()},Option:class{},confirm:()=>approve,Blob,
  URL:{createObjectURL:b=>{blob=b;return "example"}},setTimeout:()=>{},fetch:async(url,init)=>{
    if(url.includes("/token?"))return Response.json({access_token:"fake"})
    if(url.includes("logout"))return Response.json({})
    assert(url.endsWith("/functions/v1/coordinator"))
    const body=JSON.parse(init.body)
    if(body.action==="session")return Response.json({message:"access"},{status:scenario==="active"?200:403})
    requests.push(body)
    if(fail)return Response.json({message:"Unavailable"},{status:502})
    if(body.action==="documents")return Response.json({documents:Array.from({length:6},(_,i)=>"draft "+i)})
    return Response.json({message:"<script>example</script>"})
 }})
 if(scenario!=="active"){assert(e.studio.hidden);assert.equal(requests.length,0);continue}
 assert(!e.studio.hidden)
 const consent=()=>{e.consent.checked=true;e.consent.onchange()}
 const input=(field,text)=>{field.value=text;field.oninput()}
 input(e.goal,"Library");e.send.click();assert(!requests.length)
 consent();input(e.notes,"Public fixture");assert(!e.consent.checked)
 consent();const outgoing=e.review.textContent
 await Promise.all([e.send.click(),e.send.click()])
 assert.deepEqual(requests,[{action:"chat",goal:outgoing,publicConsent:true}])
 assert.equal(e.history.children[1].children[1],"<script>example</script>")
 assert(!e.consent.checked)
 input(e.turn,"Only one user");consent();await e.send.click()
 assert(requests[1].goal.includes("New message\nOnly one user"))
 assert(requests[1].goal.includes("AKAI\n<script>"))
 input(e.turn,"unsent");consent();e.plan.click();assert(!e.consent.checked)
 consent();await e.send.click()
 assert(!requests[2].goal.includes("unsent"));assert(!e.answer.hidden)
 e.documents.click();consent();await e.send.click()
 assert(!e.editor.hidden);assert.equal(e.doc.children.length,6)
 input(e.draft,"local edit");e.doc.value="5";e.doc.onchange()
 assert.equal(e.draft.value,"draft 5");assert(!e.review.textContent.includes("local edit"))
 consent();approve=false;await e.send.click();assert.equal(requests.length,4)
 approve=true;fail=true;await e.send.click();assert.equal(requests.length,5)
 e.doc.value="0";e.doc.onchange();assert.equal(e.draft.value,"local edit")
 e.download.click();const file=await blob.text()
 assert(file.includes("local edit")&&file.includes("draft 5")&&!file.includes("Public fixture")&&!file.includes("unsent"))
 e.forget.click();assert(!e.history.children.length&&!e.review.textContent.includes("Public fixture"))
 approve=false;e.clear.click();assert(e.goal.value)
 approve=true;e.clear.click();assert(!e.goal.value&&!e.draft.value&&e.editor.hidden&&!e.answer.textContent)
 await e.exit.click();assert(e.studio.hidden)
}
console.log("Visitor, invitation, consent, chat context, single submission, roadmap, drafts, export, recovery and clearing passed")
