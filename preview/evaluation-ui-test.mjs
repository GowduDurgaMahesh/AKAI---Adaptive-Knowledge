import {createRequire} from "node:module"
import {readFile} from "node:fs/promises"
import assert from "node:assert/strict"
const {chromium}=createRequire(import.meta.url)("playwright")
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--disable-gpu"]})
const base="https://gowdudurgamahesh.github.io/AKAI---Adaptive-Knowledge/"
try{
  for(const width of [360,1280]){
    const page=await browser.newPage({viewport:{width,height:800},reducedMotion:"reduce"})
    const errors=[],external=[],requests=[]
    let reply=""
    page.on("dialog",d=>d.accept())
    page.setDefaultTimeout(7000)
    page.on("pageerror",e=>errors.push(e.message))
    await page.addInitScript(()=>{if(window===top)sessionStorage.setItem("akai-preview-verifier","fixture")})
    await page.route("**/*",async route=>{
      const req=route.request(),url=new URL(req.url())
      if(url.href.startsWith(base))return route.fulfill({path:"preview/"+(url.pathname.split("/").pop()||"index.html")})
      const data=req.postDataJSON()
      if(url.pathname.endsWith("/token"))return route.fulfill({json:{access_token:"fictional"}})
      if(data.action==="session")return route.fulfill({json:{message:"",catalog:[]}})
      if(data.cmd==="list")return route.fulfill({json:{status:"ok",projects:[],items:[]}})
      if(data.action==="code"){
        requests.push(data)
        return route.fulfill({json:{path:"solution.js",content:reply}})
      }
      external.push(url.pathname)
      await route.abort()
    })
    await page.goto(base+"?code=test")
    await page.waitForSelector("#studio")
    await page.evaluate(()=>document.querySelector("#code").click())
    await page.click("#soloPanel summary")
    // Deliberately mocked drafts verify the evaluator, never a model score.
    const fixtures=[
      [0,"return Array.isArray(data)?data.filter(x=>Number.isInteger(x)&&x>=3&&x<=9).length:0","10/10"],
      [0,"return Array.isArray(data)?data.filter(x=>typeof x==='number'&&x>=3&&x<=9).length:0","9/10"],
      [1,"return !Number.isInteger(data)||data<=0?'invalid':data<=250?'small':data<=900?'medium':'large'","10/10"],
      [2,"return !Number.isInteger(data)||data<0?-1:data<=2?data*7:14+(data-2)*4","10/10"],
      [2,"return Date.now()","Unsupported draft"]
    ]
    for(const [id,body,score] of fixtures){
      const count=requests.length
      await page.selectOption("#evalTask",String(id))
      await page.click("#evalLoad")
      const goal=await page.inputValue("#soloGoal")
      assert(await page.isDisabled("#soloSend"))
      assert(!goal.includes("expected")&&!goal.includes("tests"))
      assert.equal(requests.length,count)
      reply="function solve(data){"+body+"}"
      await page.check("#soloConsent")
      await page.click("#soloSend")
      await page.waitForFunction(s=>document.querySelector("#evalStatus").textContent.includes(s),score)
      assert.equal(requests.length,count+1)
      assert.deepEqual(requests.at(-1),{action:"code",path:"solution.js",goal,publicConsent:true})
      assert.equal(await page.inputValue("#soloResult"),reply)
      assert(await page.isDisabled("#soloSend"))
    }
    assert.match(await page.textContent("#evalSummary"),/30\/30 cases passed/)
    await page.fill("#soloGoal","Edited text")
    assert.equal(await page.textContent("#evalStatus"),"")
    await page.click("#soloClear")
    assert.equal(await page.inputValue("#soloResult"),"")
    assert.equal(await page.textContent("#evalSummary"),"")
    await page.selectOption("#evalTask","0")
    await page.click("#evalLoad")
    await page.check("#soloConsent")
    await page.click("#soloSend")
    await page.waitForFunction(()=>document.querySelector("#evalSummary").textContent.includes("unscored"))
    assert.match(await page.textContent("#evalSummary"),/no overall score/)
    assert.deepEqual(errors,[])
    assert.deepEqual(external,[])
    console.log(width,"mocked drafts, correct and incorrect results, unsupported code, consent and clearing passed")
    await page.close()
  }
}finally{await browser.close()}
