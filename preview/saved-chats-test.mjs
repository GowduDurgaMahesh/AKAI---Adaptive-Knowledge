import {createRequire} from "node:module"
import {readFileSync} from "node:fs"
import assert from "node:assert/strict"
const {chromium}=createRequire(import.meta.url)("playwright")
const read=name=>readFileSync("preview/"+name,"utf8")
const html=read("index.html").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"")
const code=read("check.js")
const slice=(a,b)=>code.slice(code.indexOf(a),code.indexOf(b,code.indexOf(a)+1))
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--disable-gpu"]})
const requests=[]
try{
 for(const width of [360,1280]){
  const ctx=await browser.newContext({viewport:{width,height:800},bypassCSP:true})
  await ctx.route("**/*",route=>{
    if(route.request().url()==="https://chat.invalid/")return route.fulfill({contentType:"text/html",body:html})
    requests.push(route.request().url());return route.abort()
  })
  const errors=[]
  const create=async(p,owner="fixture")=>{
    p.setDefaultTimeout(4000)
    p.on("pageerror",e=>errors.push(e.message))
    await p.goto("https://chat.invalid/")
    await p.addScriptTag({content:read("saved-chats.js")+"\n;"+read("builder.js")+"\n;"+`
      const el=id=>document.getElementById(id),studio=el("studio"),account={id:${JSON.stringify(owner)}},invited=true,locked=()=>false
      const goal=el("goal"),turn=el("turn"),historyBox=el("history"),userMessage=el("message"),consent=el("consent")
      const view="chat",busy=false,closed=false,workflow={},designer={},memory={},notes={value:""},attachment={value:""},selectedNotes=()=>[]
      const hasWork=(saved=false)=>!!turn.value||!!attachment.value||(!saved&&(!!goal.value||!!messages.length)),panels=()=>{},dropAttachment=()=>{attachment.value=""}
      let messages=[],lockChats
      studio.hidden=el("intro").hidden=false;el("intro").hidden=true
      function changed(){consent.checked=false;el("review").textContent=context().text}
      ${slice("  let activeChat=","  function sync(){")}
      ${slice("  function bubble(","  async function ask(")}
      ${slice("  lockChats=setupSavedChats(","  if(await ask({action:\"session\"})")}
    `})
    await p.addScriptTag({content:read("chat-shell.js")})
    await p.click("#chatTools");await p.click("#savedChats")
  }
  const unlock=async(p,first=false,password="fictional phrase for test")=>{
    await p.fill("#chatPassword",password)
    if(first)await p.fill("#chatConfirm",password)
    await p.click("#unlockChats")
    await p.waitForFunction(()=>!document.querySelector("#unlockChats").disabled)
  }
  const page=await ctx.newPage()
  await create(page)
  assert.equal(await page.locator("#saveConversation").count(),0)
  await unlock(page,true)
  await page.evaluate(()=>{
    goal.value="Fictional library"
    turn.value="Unsent draft"
    attachment.value="Temporary attachment"
    messages.push({user:"Show titles",shown:"Show titles",prompt:"Show titles",reply:"Read <img src=x> safely"})
  })
  await page.click("#closeChats")
  await page.evaluate(()=>lockChats.auto())
  await page.evaluate(()=>lockChats.auto())
  await page.click("#autoHistory")
  assert.equal(await page.locator(".chatSnapshot").count(),1)
  await page.waitForSelector(".chatSnapshot")
  assert(await page.evaluate(()=>document.querySelector("dialog").scrollWidth<=document.querySelector("dialog").clientWidth))
  assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(localStorage)),/Fictional library|Show titles|fictional phrase|Unsent draft|Temporary attachment/)
  await page.click(".chatSnapshot button")
  assert.match(await page.innerText("#chatNotice"),/unfinished work/)
  await page.click("#closeChats")
  assert.equal(await page.locator(".chatSnapshot").count(),0)
  const other=await ctx.newPage()
  await create(other,"another")
  assert(await other.locator("#confirmRow").isVisible())
  await create(page)
  await unlock(page,false,"wrong passphrase here")
  assert.match(await page.innerText("#chatNotice"),/Cannot unlock/)
  await unlock(page)
  await create(other);await unlock(other)
  await page.click(".chatSnapshot button")
  assert.equal(await page.inputValue("#goal"),"Fictional library")
  assert.equal(await page.inputValue("#turn"),"")
  assert.equal(await page.locator("#history img").count(),0)
  assert.equal(await page.locator("#history .bubble").count(),2)
  assert.equal(await page.locator("[data-retry]").count(),1)
  assert(!(await page.isChecked("#consent")))
  assert.match(await page.textContent("#review"),/Show titles/)
  assert.doesNotMatch(await page.textContent("#review"),/Unsent draft|Temporary attachment/)
  await page.evaluate(()=>lockChats.auto())
  await page.click("#autoHistory")
  assert.equal(await page.locator(".chatSnapshot").count(),1)
  await page.click("#closeChats")
  await page.evaluate(()=>{lockChats.newChat();goal.value="Another example";return lockChats.auto()})
  await page.click("#autoHistory")
  await page.locator(".chatSnapshot button:first-child").last().click()
  assert.equal(await page.inputValue("#goal"),"Fictional library")
  assert.equal(await page.locator("#history .bubble").count(),2)
  await page.click("#autoHistory")
  await page.click("#lockHistory")
  const before=await page.evaluate(()=>JSON.stringify(localStorage))
  await page.evaluate(()=>lockChats.auto())
  assert.equal(await page.evaluate(()=>JSON.stringify(localStorage)),before)
  await page.click("#autoHistory");await unlock(page)
  await page.waitForSelector(".chatSnapshot:nth-child(2)")
  other.once("dialog",d=>d.accept())
  await other.click(".chatSnapshot button:last-child")
  await other.waitForFunction(()=>document.querySelector("#chatNotice").textContent.includes("another tab"))
  page.on("dialog",d=>d.accept())
  await page.locator(".chatSnapshot button:last-child").first().click()
  await page.waitForFunction(()=>document.querySelectorAll(".chatSnapshot").length===1)
  await page.click(".chatSnapshot button:last-child")
  await page.waitForSelector("dialog",{state:"hidden"})
  assert.equal(await page.evaluate(()=>localStorage.length),0)
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[])
  console.log(width,"save, reload, account isolation, wrong passphrase, restore, stale tab and deletion passed")
  await ctx.close()
 }
}finally{await browser.close()}
