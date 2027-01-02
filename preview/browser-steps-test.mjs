// Fictional, local component fixtures only. Install the runner's React, Vue and browser tools first.
import {strict as assert} from "node:assert"
import {readFileSync,writeFileSync,readdirSync,mkdtempSync,rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {spawnSync} from "node:child_process"
import {fileURLToPath} from "node:url"
import {chromium} from "playwright"

const read=file=>readFileSync(new URL(file,import.meta.url),"utf8")
const runner=fileURLToPath(new URL("akai-runner.mjs",import.meta.url))
const temp=mkdtempSync(join(tmpdir(),"akai-ui-"))
const react={path:"App.jsx",text:`import {useState} from "react"
export default function App(){
  const [title,set]=useState(""),[saved,show]=useState(false)
  return <main><label>Title<input onChange={e=>set(e.target.value)}/></label>
  <button onClick={()=>show(true)}>Add</button>{saved&&<p>{title}</p>}</main>
}`}
const vue={path:"App.vue",text:`<script setup>
import {ref} from "vue"
const saved=ref(false)
</script>
<template><main><button @click="saved=true">Join</button><p v-if="saved">Joined</p></main></template>`}
const plan="fill Title = BookNest\nclick Add\nexpect BookNest"
function run(files,browserSteps,success=true){
  const payload={format:"akai-build-1",repo:"example/demo",commit:"a".repeat(40),entry:files[0].path,files,browserSteps}
  writeFileSync(join(temp,"input.json"),JSON.stringify(payload))
  const result=spawnSync(process.execPath,[runner,"--browser","input.json"],{cwd:temp,encoding:"utf8",timeout:90000})
  assert.equal(result.status,success?0:1,result.stderr+result.stdout)
  const outputs=readdirSync(temp).filter(f=>f.startsWith("AKAI-"))
  assert.equal(outputs.length,1)
  const file=join(temp,outputs[0]),text=readFileSync(file,"utf8")
  rmSync(file)
  assert(!text.includes("BookNest"))
  return JSON.parse(text)
}
let browser
try{
  const good=run([react],plan)
  assert.deepEqual(good.browser.map(r=>r.status),["passed","passed"])
  assert.equal(good.tests,"skipped")
  const other=run([vue,{path:"basic.test.js",text:'Deno.test("fixture",()=>{})'}],"click Join\nexpect Joined")
  assert.equal(other.tests,"passed")
  assert.equal(other.count,1)
  const broken=run([{...react,text:'import "./mobile.css";'+react.text},{path:"mobile.css",text:"@media(max-width:400px){button{display:none}}"}],plan,false)
  assert.deepEqual(broken.browser,[{width:360,status:"timeout",step:2},{width:1280,status:"passed",step:3}])
  const source=read("integrations.js")
  const html=read("index.html").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"")
  browser=await chromium.launch({chromiumSandbox:true,...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{})})
  const page=await browser.newPage()
  const fixture=source.slice(source.indexOf("function parseBrowserSteps"),source.indexOf("function createConnections"))+
    '\nconst el=id=>document.getElementById(id),working='+JSON.stringify([react])+',snapshot={repo:"example/demo",sha:"a".repeat(40)},api={locked:()=>false},waiting=false;\n'+
    source.slice(source.indexOf('  const offline=el("offlineBox")'),source.indexOf("  function refreshFunctions("))+
    '\nrefreshOffline(true)'
  await page.route("**/*",r=>r.fulfill(r.request().url().endsWith("fixture.js")?{contentType:"text/javascript",body:fixture}:{contentType:"text/html",body:html}))
  await page.goto("https://fixture.invalid/")
  await page.addScriptTag({url:"/fixture.js"})
  const set=value=>page.evaluate(value=>{el("browserSteps").value=value;el("browserSteps").oninput()},value)
  const load=async report=>{
    await page.locator("#offlineInput").setInputFiles({name:"report.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(report))})
    await page.waitForFunction(()=>document.getElementById("offlineReport").textContent.length>0)
    return page.textContent("#offlineReport")
  }
  await set("click Add")
  assert(await page.isDisabled("#offlineExport"))
  await set(plan)
  assert.match(await load(good),/Chromium 360 px · passed.*\nChromium 1280 px · passed/)
  await set(plan.replace("BookNest","Another"))
  assert.match(await load(good),/mismatched/)
  await set(plan)
  assert.match(await load({...good,browser:[good.browser[0],good.browser[0]]}),/mismatched/)
  assert.match(await load(other),/mismatched/)
  assert.match(await load({...good,browser:broken.browser}),/timeout · step 2 \(click\)/)
  console.log("React, Vue, Deno, phone-only regression, exact plan matching and report validation passed")
}finally{
  await browser?.close()
  rmSync(temp,{recursive:true,force:true})
}
