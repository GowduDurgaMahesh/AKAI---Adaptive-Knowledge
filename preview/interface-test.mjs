import {catalog} from "../supabase/functions/coordinator/references.ts";
import vm from "node:vm";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
const html=readFileSync("preview/index.html","utf8")
const script=["acorn.min","testing","privacy"].map(f=>readFileSync("preview/"+f+".js","utf8")).join("\n;")+"\n;"+readFileSync("preview/builder.js","utf8")+"\n"+readFileSync("preview/designer.js","utf8")+"\n"+readFileSync("preview/check.js","utf8")
class Element {
  hidden=true;value="";textContent="";children=[];
  focus(){}
  setSelectionRange(start,end){this.selection=[start,end]}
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
 let fail=false,approve=true,blob,timer,now=Date.now()
 await vm.runInNewContext(script,{getComputedStyle:()=>({lineHeight:"22px"}),window,location,URLSearchParams,AbortSignal,history:{replaceState(){}},sessionStorage:{getItem:()=>"test",removeItem(){}},
  document:{getElementById:id=>e[id],createElement:()=>new Element()},Option:class{},TextEncoder,TextDecoder,Date:class extends Date{static now(){return now}},clearTimeout:()=>{},confirm:()=>approve,Blob,
  URL:{createObjectURL:b=>{blob=b;return "example"}},setTimeout:(fn,ms)=>{if(ms===900000)timer=fn},fetch:async(url,init)=>{
    if(url.includes("/token?"))return Response.json({access_token:"fake"})
    if(url.includes("logout"))return Response.json({})
    assert(url.endsWith("/functions/v1/coordinator"))
    const body=JSON.parse(init.body)
    if(body.action==="session")return Response.json({message:"access",catalog},{status:scenario==="active"?200:403})
    requests.push(body)
    if(body.action==="research")return Response.json({results:body.ids.map(id=>({id,status:"matched",checked:new Date().toISOString(),note:"temporary source fixture"}))})
    if(fail)return Response.json({message:"Unavailable"},{status:502})
    if(body.action==="code")return Response.json({path:body.path,content:"mock proposal"})
    if(body.action==="design")return Response.json({design:{brand:"BookNest",accent:"teal",direction:"Readable",screens:["List","Book","Return"].map((title,i)=>({title,description:"View a book",action:"Next",layout:"list",items:["A","B"],next:(i+1)%3}))}})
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
 assert(!e.consent.checked);assert(!e.notes.value)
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
 const restore=async(text,name="AKAI-project-handover.txt")=>{
   e.handover.files=[{name,size:text.length,arrayBuffer:async()=>new TextEncoder().encode(text).buffer}]
   e.handover.onchange();await e.restore.click()
 }
 const fixture=process.argv[2]?readFileSync(process.argv[2],"utf8"):file
 const before=requests.length
 await restore(fixture.replace("[ ] Design","[x] Design").replaceAll("\n","\r\n"))
 assert(!e.editor.hidden);assert(e.steps.children[1].children[0].children[0].checked)
 const first=e.draft.value;assert(first.length);assert(!e.review.textContent.includes(first))
 assert(!e.goal.value&&!e.consent.checked)
 for(const bad of ["junk",fixture.replace("01 ·","03 ·"),fixture.replace("Workspace checklist",""),"x".repeat(524289)]){
   await restore(bad);assert.equal(e.draft.value,first);assert(e.message.textContent.startsWith("Invalid")||e.message.textContent.startsWith("Choose"))
 }
 input(e.draft,"PRIVATE EDIT");approve=false;await restore(fixture);assert.equal(e.draft.value,"PRIVATE EDIT")
 approve=true;assert.equal(requests.length,before)
 input(e.goal,"localStorage library demo")
 e.research.click();e.suggest.click();await e.lookup.click()
 assert.deepEqual(requests.at(-1),{action:"research",ids:["storage"]})
 const attach=()=>{const b=e.facts.children[0].children.at(-1).children[0];b.checked=true;b.onchange()}
 assert(!e.review.textContent.includes("temporary source fixture"));attach()
 assert(e.review.textContent.includes("temporary source fixture"));assert(!e.consent.checked)
 e.chat.click();consent();now+=900001;timer()
 assert(!e.consent.checked&&!e.facts.children.length&&!e.review.textContent.includes("temporary source fixture"))
 e.research.click();e.suggest.click();await e.lookup.click();attach();e.chat.click();consent()
 fail=true;await e.send.click();assert(e.facts.children.length)
 fail=false;consent();await e.send.click()
 assert(!requests.at(-1).goal.includes("PRIVATE EDIT"))
 assert(requests.at(-1).goal.includes("temporary source fixture"))
 assert(!e.facts.children.length&&!e.review.textContent.includes("temporary source fixture"))
 e.design.click();assert.equal(e.guidance.hidden,false)
 assert(e.guide.textContent.includes("draft 2")||e.guide.textContent.includes("Screens"))
 const prior=requests.length
 e.sample.click()
 assert.equal(requests.length,prior)
 assert.equal(e.mockBrand.textContent,"Field Notes")
 assert(e.approveDesign.disabled)
 e.advance.click();e.advance.click();e.advance.click()
 assert(!e.approveDesign.disabled)
 e.security.click();assert(e.privacyStart.disabled&&e.privacySave.disabled)
 e.testing.click();assert(e.testStart.disabled&&e.testSave.disabled)
 e.code.click();assert(e.workbench.hidden&&e.zip.disabled);e.toDesign.click();e.approveDesign.click();assert(!e.spec.value)
 approve=true;e.confirmDesign.click();assert.equal(JSON.parse(e.spec.value).screens.length,4)
 e.code.click();assert(!e.workbench.hidden&&e.zip.disabled)
 e.generate.click();assert(e.fileSource.value.includes("Field Notes"))
 input(e.fileSource,"private source");approve=false;e.generate.click();assert.equal(e.fileSource.value,"private source")
 e.fileTabs.children[3].click();input(e.codePrompt,"fictional")
 assert(e.askCode.disabled);e.codeConsent.checked=true;e.codeConsent.onchange()
 await e.askCode.click();assert.deepEqual(requests.at(-1),{path:"rules.js",action:"code",goal:"fictional",publicConsent:true})
 assert(!e.codeConsent.checked&&e.fileTabs.children[0].disabled);e.acceptFile.click()
 assert.equal(e.fileSource.value,"mock proposal")
 e.buildMode.value="auto";e.buildMode.onchange();e.generate.click()
 assert(!e.zip.disabled);e.zip.click();assert.equal(blob.type,"application/zip")
 e.fileTabs.children[0].click();assert.equal(e.fileSource.value,"private source")
 const callsBefore=requests.length
 e.testing.click();assert(!e.testingPane.hidden&&e.controls.hidden)
 e.testStart.click();assert(!e.testSave.disabled&&e.testFindings.children.length>0)
 e.testSave.click();const report=await blob.text();assert(!report.includes("private source")&&!report.includes("PRIVATE EDIT"))
 e.testFindings.children[0].children[2].click();assert(!e.codePane.hidden&&e.fileLabel.textContent==="index.html")
 approve=true;e.buildMode.value="manual";e.buildMode.onchange();e.generate.click()
 assert(e.testSave.disabled&&e.testResults.hidden)
 e.fileTabs.children[3].click();e.generate.click()
 e.testing.click();e.testStart.click();assert(e.testState.textContent.includes("22 passed")&&e.testDelta.textContent.includes("Previous run"))
 e.testGo.click();e.fileTabs.children[2].click()
 const original=e.fileSource.value
 input(e.fileSource,"// example\nlet = ;")
 e.testing.click();e.testStart.click()
 assert(e.testState.textContent.includes("1 failed"))
 e.testFindings.children[0].children[2].click()
 assert.equal(e.fileLabel.textContent,"app.js");assert.equal(e.fileSource.selection[0],11)
 input(e.fileSource,original);assert(e.testSave.disabled)
 e.testing.click();e.testStart.click();assert(e.testState.textContent.includes("22 passed")&&e.testDelta.textContent.includes("1 failed"))
 e.security.click();assert(e.controls.hidden&&!e.securityPane.hidden)
 e.privacyStart.click();assert(e.privacyState.textContent.includes("4 of 4")&&e.storageChoice.hidden)
 e.privacyGo.click()
 input(e.fileSource,original+'\nconst apiKey="demoValueForTestOnly";')
 assert(e.privacyResults.hidden&&e.privacySave.disabled)
 e.security.click();e.privacyStart.click()
 assert(e.privacyState.textContent.includes("1 flagged for action"))
 e.privacySave.click()
 const summary=await blob.text()
 assert(summary.includes("Possible credential")&&!summary.includes("demoValueForTestOnly")&&!summary.includes("PRIVATE EDIT"))
 e.privacyRows.children[0].children[2].click()
 assert(!e.codePane.hidden&&e.fileLabel.textContent==="app.js")
 input(e.fileSource,original)
 e.security.click();e.privacyStart.click()
 assert(e.privacyPrior.textContent.includes("1 flagged for action")&&e.privacyState.textContent.includes("0 flagged for action"))
 assert.equal(requests.length,callsBefore)
 e.design.click();approve=true
 input(e.dNote,"LOCAL REVIEW")
 assert(e.privacyResults.hidden&&e.privacySave.disabled&&!e.privacyPrior.textContent)
 assert(e.workbench.hidden&&e.zip.disabled&&e.testResults.hidden&&e.testSave.disabled&&!e.testDelta.textContent)
 assert(!e.spec.value&&e.approveDesign.disabled)
 e.addScreen.click();assert.equal(e.strip.children.length,5)
 e.removeScreen.click();assert.equal(e.strip.children.length,4)
 input(e.dTitle,"<script>");assert(e.saveDesign.disabled)
 input(e.dTitle,"My screen");assert(!e.saveDesign.disabled)
 e.variant.value="loading";e.variant.onchange();assert(e.advance.disabled)
 e.variant.value="error";e.variant.onchange();e.advance.click();assert.equal(e.variant.value,"normal")
 e.device.value="wide";e.device.onchange();assert.equal(e.surface.className,"wide")
 input(e.dNext,"2");assert(e.reviewState.textContent.includes("unreachable"))
 input(e.dNext,"1")
 e.saveDesign.click();const combined=await blob.text()
 assert(combined.includes("AKAI screen design v1")&&combined.includes("PRIVATE EDIT"))
 await restore(combined);assert(!e.canvas.hidden&&!e.spec.value);assert.equal(e.dTitle.value,"My screen")
 const oldTitle=e.dTitle.value
 await restore(combined.replace('"next": 1','"next": 99'));assert.equal(e.dTitle.value,oldTitle)
 input(e.goal,"Public app");fail=true;consent();await e.send.click()
 assert.equal(e.dTitle.value,oldTitle)
 fail=false;consent();await e.send.click()
 assert.equal(requests.at(-1).action,"design")
 assert.equal(requests.at(-1).goal,"Project brief\nPublic app")
 assert.equal(e.mockBrand.textContent,"BookNest")
 e.clear.click();assert(!e.dTitle.value&&!e.mockBrand.textContent&&!e.spec.value)
 e.design.click();e.sample.click();e.saveDesign.click()
 const only=await blob.text();assert(!only.includes("PRIVATE EDIT"))
 await restore(only);assert.equal(e.mockBrand.textContent,"Field Notes");assert(e.editor.hidden)
 await e.exit.click();assert(e.studio.hidden)
}
console.log("Visitor, invitation, consent, chat context, single submission, roadmap, drafts, export, recovery and clearing passed")
