import vm from "node:vm"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {unzipSync,strFromU8} from "fflate"
class UI{
  children=[];value="";textContent=""
  append(...children){this.children.push(...children)}
  replaceChildren(){this.children=[]}
  setAttribute(){}
}
const ctx=vm.createContext({document:{createElement:()=>new UI()}},{codeGeneration:{strings:false,wasm:false}})
for(const name of ["acorn.min","builder","privacy","testing"])vm.runInContext(readFileSync("preview/"+name+".js","utf8"),ctx)
const design=process.argv[2]?JSON.parse(readFileSync(process.argv[2],"utf8").split("AKAI screen design v1\n")[1]):
  {brand:"Demo",accent:"teal",screens:["list","detail","success"].map((layout,i)=>({layout,title:layout,action:i===1?"Check out":"Next",items:["A","B"],next:(i+1)%3}))}
const files=ctx.projectSource(design)
function checkStorage(source){
  const r=ctx.privacyReview(source)
  assert.equal(r.checked,4)
  assert.equal(r.rows.length,1,JSON.stringify(r.rows))
  assert.equal(r.rows[0].title,"Persistent device storage")
  assert.equal(r.rows[0].file,"app.js")
  console.log(ctx.privacySummary(r),r.rows[0].title,r.rows[0].line)
}
if(process.argv[3])checkStorage(Object.fromEntries(Object.entries(unzipSync(readFileSync(process.argv[3]))).map(([k,v])=>[k,strFromU8(v)])))
checkStorage(files)
const temporary=ctx.projectSource(design,true)
assert.equal(ctx.privacyReview(temporary).rows.length,0)
assert(ctx.inspectProject(temporary,design).every(r=>r.state==="Pass"))
assert.equal(ctx.privacyReview({}).checked,0)
const sample=ctx.privacyReview({
 "index.html":'<form><input><iframe></iframe></form><p>case@example.invalid</p>',
 "style.css":'@import "https://example.invalid/demo.css";',
 "app.js":'// localStorage\nconst api_key="FICTIONAL_TEST_ONLY";\nconsole.log("demo");\nfetch("https://example.invalid/");\nglobalThis.unexpected=true;\nsessionStorage.getItem("example");',
 "rules.js":"let = ;"
})
const report=ctx.privacyReport({...sample,date:"demo"})
for(const name of ["Possible credential","Form data","Template policy changed","Possible email","Stylesheet resources","Network API","Tab storage","Console output","Embedded content","incomplete"])assert(report.includes(name),name)
for(const excluded of ["FICTIONAL_TEST_ONLY","example.invalid","Persistent device storage","unexpected","api_key"])assert(!report.includes(excluded))
assert(!ctx.unexpected)
assert.equal(sample.checked,3)
assert.equal(sample.rows[0].line,2)
const e={},el=k=>e[k]??=new UI()
const designer={approved:true,value:design,revision:1}
let privacy
const coder=ctx.createCoder(el,designer,()=>false,()=>assert.fail(),()=>{},()=>privacy?.sync())
privacy=ctx.createPrivacy(el,designer,coder,()=>false,()=>{})
el("buildMode").value="auto";el("generate").onclick()
el("privacyStart").onclick()
assert(!el("storageChoice").hidden)
el("privacyChange").onclick()
assert.equal(coder.snapshot()["app.js"],temporary["app.js"])
assert.equal(coder.storageMode(),"memory")
assert(el("privacyState").textContent.includes("0 to review"))
el("privacyChange").onclick()
assert.equal(coder.snapshot()["app.js"],files["app.js"])
el("fileTabs").children[2].onclick()
el("fileSource").value+="\n// local edit"
el("fileSource").oninput()
el("privacyStart").onclick()
assert(el("storageChoice").hidden)
coder.switchStorage()
assert(coder.snapshot()["app.js"].endsWith("// local edit"))
console.log("Report redaction, no execution, incomplete files, memory switch, reversal and manual edits passed")
const fakeRevisionKey="akai_r_"+"a".repeat(64)
for(const path of Object.keys(files)){
  const scan=ctx.privacyReview({...files,[path]:files[path]+"\n"+fakeRevisionKey})
  assert(scan.rows.some(row=>row.file===path&&row.title==="Possible credential"))
  assert(!JSON.stringify(scan).includes(fakeRevisionKey))
}

const risks=ctx.privacyReview({...temporary,"index.html":'<input type="file">',"app.js":'debugger; fetch("http://fictional.invalid")'})
for(const title of ["Unencrypted address","Debugger statement","File selection"])assert(risks.rows.some(item=>item.title===title),title)
assert(!ctx.privacyReview({...temporary,"app.js":'// debugger;\nconst url="https://fictional.invalid"'}).rows.some(item=>/Debugger statement|Unencrypted address/.test(item.title)))
