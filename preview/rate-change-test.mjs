import {createRequire} from "node:module"
import {readFileSync} from "node:fs"
import assert from "node:assert/strict"
import vm from "node:vm"
const {chromium}=createRequire(import.meta.url)("playwright")
const read=f=>readFileSync(new URL(f,import.meta.url),"utf8")
const api=vm.createContext({},{codeGeneration:{strings:false,wasm:false}})
for(const f of ["acorn.min.js","logic.js"])vm.runInContext(read(f),api)
const studio=`Studio cost
Inputs: hours
Show charge = 14 + max(0,hours-2)*4
Test 0 -> 0
Test 1 -> 7
Test 2 -> 14
Test 3 -> 18
Test 5 -> 26`
const print=`Build an app called Print desk. Ask for sheets. Infer fee from examples. For 12 expect 39. For 4 expect 11. For 6 expect 15. For 0 expect 3. For 9 expect 27.`
const faulty=api.compileLogic(studio)
const before=JSON.stringify(faulty)
assert(api.logicRepair(faulty).proposal)
assert.equal(JSON.stringify(faulty),before)
for(const brief of [studio.replace("Test 1 -> 7","Test 1 -> 8"),studio.replace("Test 2 -> 14","Test 4 -> 22"),studio.replace("Test 0 -> 0","Test 0 -> 14")])
  assert(!api.logicRepair(api.compileLogic(brief)).proposal)
for(const brief of [print.replace("expect 39","expect 40"),print.replace("For 6 expect 15.","For 8 expect 23."),print.replace("For 4 expect 11.","For 0 expect 3.")])
  assert.throws(()=>api.compileLogic(brief))
const html=read("index.html")
const panel=html.slice(html.indexOf('<label>App rules<textarea'),html.indexOf('<details class="taskCard" id="trackerPanel"'))
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--disable-gpu"]})
try{
  for(const width of [360,1280]){
    const page=await browser.newPage({viewport:{width,height:800},offline:true})
    const errors=[]
    page.on("pageerror",e=>errors.push(e.message))
    page.setDefaultTimeout(4000)
    await page.setContent(panel)
    for(const f of ["acorn.min.js","logic.js"])await page.addScriptTag({content:read(f)})
    await page.evaluate(()=>createLogicPanel(id=>document.getElementById(id))&&true)
    for(const [brief,checks] of [[studio,[[0,0],[1,7],[1.5,10.5],[2,14],[2.25,15],[4,22],[8,38],[24,102]]],[print,[[1,5],[5,13],[5.5,14],[6,15],[6.5,17],[7,19],[10,31],[15,51]]]]){
      await page.fill("#logicBrief",brief)
      await page.click("#logicRun")
      if(brief===studio){
        assert.match(await page.innerText("#logicStatus"),/3 of 5.*prorate/)
        assert(await page.isDisabled("#logicSave"))
        await page.click("#logicApply")
      }
      assert.match(await page.innerText("#logicStatus"),/5 of 5.*Control replay passed/)
      assert(await page.isDisabled("#logicSave"))
      await page.check("#logicAccept")
      const [download]=await Promise.all([page.waitForEvent("download"),page.click("#logicSave")])
      const exported=await browser.newPage({viewport:{width,height:800},offline:true})
      exported.setDefaultTimeout(3000)
      exported.on("pageerror",e=>errors.push(e.message))
      await exported.setContent(readFileSync(await download.path(),"utf8"))
      for(const [input,expected] of checks){
        await exported.fill("input",String(input))
        await exported.click("button:text-is('Calculate')")
        assert.equal(await exported.locator("output").innerText(),String(expected))
      }
      assert(await exported.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      await exported.close()
    }
    assert.deepEqual(errors,[])
    await page.close()
    console.log(width,"repair review, inference and 16 exported calculations passed")
  }
}finally{await browser.close()}
