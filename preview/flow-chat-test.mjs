import {createRequire} from "node:module"
import {readFileSync} from "node:fs"
import assert from "node:assert/strict"
const {chromium}=createRequire(import.meta.url)("playwright")
const read=file=>readFileSync("preview/"+file,"utf8")
const html=read("index.html"),code=read("check.js")
const ids=Array.from(html.matchAll(/ id="([^"]+)"/g),m=>m[1])
assert.equal(new Set(ids).size,ids.length,"Duplicate control IDs")
function section(start,end){
  const a=code.indexOf(start),b=code.indexOf(end,a+1)
  assert(a>=0&&b>a,start)
  return code.slice(a,b)
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--disable-gpu"]})
try{
  for(const width of [360,1280]){
    const page=await browser.newPage({viewport:{width,height:800}})
    const errors=[];page.on("pageerror",e=>errors.push(e.message))

    const requests=[]
    let fixtureScript=""
    await page.route("**/*",route=>{
      const url=new URL(route.request().url()),name=url.pathname.slice(1)
      if(url.origin==="https://chat.invalid"){
        if(name==="fixture.js")return route.fulfill({contentType:"text/javascript",body:fixtureScript})
        if(!name)return route.fulfill({contentType:"text/html",body:html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"")})
        if(["chat-preview.js","chat-preview.html","builder.js","chat-shell.js"].includes(name))return route.fulfill({contentType:name.endsWith(".js")?"text/javascript":"text/html",body:read(name)})
      }
      requests.push(url.href);return route.abort()
    })
    await page.goto("https://chat.invalid/")
    fixtureScript=read("builder.js")+"\n;"+read("designer.js")+"\n;"+`
      const el=id=>document.getElementById(id),goal=el("goal"),turn=el("turn"),send=el("send"),consent=el("consent"),historyBox=el("history"),userMessage=el("message")
      const runtime={running:false},workflow={active:false,invalidate(){}},locked=()=>busy||closed,designer=createDesigner(el,()=>{},changed,()=>{},locked),coder={dirty:false,snapshot:()=>({...window.fixtureFiles})},lockChats={auto(){window.saves++}},actions={chat:"Send to coordinator"},documents=[],coordination={}
      let view="chat",busy=false,closed=false
      el("studio").hidden=false
      el("studio").classList.add("chatting","hasBrief")
      el("firstBrief").append(el("briefField"))
      el("intro").hidden=true
      el("side").hidden=el("projects").hidden=true
      function changed(){consent.checked=false;render()}
      function switchView(v){view=window.mode=v;el("designPane").hidden=el("canvas").hidden=false}
      const sync=render,notes={value:""},attachment={value:""},selectedNotes=()=>[],messages=[]
      ${section("  let activeChat=","  function flowFacts(")}
      ${section("  function flowFacts(","  function sync(){")}
      function render(){
        editControls();replyControls()
        const flowReady=syncFlowChoice(),text=context().text
        el("review").textContent=text
        goal.disabled=turn.disabled=consent.disabled=busy
        ${section('    send.textContent=busy?', '    for(const field of [goal,notes,turn,consent')}
      }
      goal.oninput=turn.oninput=()=>{retrying=false;changed()}
      consent.onchange=render
      ${section('  el("localFlow").onclick=', '  el("newChat").onclick=')}
      const expire=()=>false,reviewBrief={clear(){}},acquisition={clear(){}},gaps={render(){}},facts=[],headers={}
      let source="",planSource=""
      coordination.selection=()=>null;coordination.receipt=()=>{}
      function discard(){}
      function dropAttachment(){attachment.value=""}
      window.calls=[];window.saves=0
      window.fetch=async(url,options)=>{
        calls.push(JSON.parse(options.body))
        if(window.abortTest)return new Promise((resolve,reject)=>options.signal.addEventListener("abort",()=>reject(options.signal.reason)))
        if(window.delay)return new Promise(resolve=>{window.late=()=>resolve({ok:true,json:async()=>({message:"Too late"})});window.signal=options.signal})
        return {ok:true,json:async()=>({message:"Answer "+calls.length})}
      }
      ${section('  function bubble(', '  memory=createMemory(')}
    `
    await page.addScriptTag({url:"/fixture.js"})
    page.setDefaultTimeout(3000)
    await page.addScriptTag({url:"/chat-shell.js"})
    assert(await page.locator("#side").isHidden())
    assert.equal(await page.locator("#projects").isHidden(),width<=1000)
    assert(await page.locator("#chatActions").isHidden())
    await page.click("#chatTools")
    assert(await page.locator("#quickPlan").isVisible())
    await page.click("#chatTools")
    await page.click("#startEvent")
    assert.match(await page.innerText("#flowInfo"),/Workshop, Seminar/)
    assert(await page.locator("#consent").isHidden())
    await page.fill("#goal","Build an event registration app with payments")
    assert(await page.locator("#localFlow").isHidden())
    await page.fill("#goal","")
    await page.click("#startShop")
    assert.match(await page.inputValue("#goal"),/Shopping cart/)
    await page.fill("#goal","")
    await page.click("#startGame")
    assert.match(await page.inputValue("#goal"),/Ludo/)
    const build=page.locator("#localFlow"),send=page.locator("#send")
    await page.fill("#goal","App: Demo\nChoose Topic: Art")
    assert.match(await page.innerText("#flowInfo"),/distinct/)
    await page.fill("#goal","App: Club Signup\nSave: device\nChoose Club: Art, Music\nForm Member: Alias, Contact [email]")
    assert.equal(await build.innerText(),"Preview app")
    assert.match(await page.innerText("#previewBriefTitle"),/Club Signup.*3 screens/)
    assert(await send.isHidden())
    assert(await page.locator("#consent").isHidden())
    assert.match(await page.evaluate(()=>context().text),/Email format is checked/)
    assert((await build.boundingBox()).y>(await page.locator("#goal").boundingBox()).y)
    await page.click("#previewAdvice")
    assert.match(await page.innerText("#flowInfo"),/Email format is checked.*one unencrypted draft/)
    assert(await send.isDisabled())
    assert.equal(await send.innerText(),"Ask AI for advice only")
    const rect=await build.boundingBox()
    assert(rect.x>=0&&rect.x+rect.width<=width&&rect.height>=44)
    assert((await send.boundingBox()).y>(await page.locator("#consent").boundingBox()).y)
    await page.check("#consent")
    assert(await send.isEnabled())
    await page.click("#previewAdvice")
    assert(await send.isDisabled())
    assert(!(await page.isChecked("#consent")))
    await page.evaluate(()=>bubble("AKAI","1. **Validation:** <img src=x>"))
    assert.equal(await page.innerText("#history strong"),"Validation:")
    assert.equal(await page.locator("#history img").count(),0)
    await page.evaluate(()=>{
      Object.defineProperty(navigator,"clipboard",{value:{writeText:async s=>window.copied=s}})
      bubble("AKAI","**Example**\n```html\n<img src=x>\n```")
      bubble("You","Change the heading")
    })
    assert.equal(await page.locator("#history img").count(),0)
    await page.getByText("Copy code",{exact:true}).click()
    assert.equal(await page.evaluate(()=>window.copied),"<img src=x>\n")
    await page.evaluate(()=>bubble("AKAI","```html\n<style>h2{color:rgb(12, 34, 56)}</style><h2>Garden books</h2><form><input></form><script>document.title='wrong'</script>\n```"))
    const files=page.frameLocator("#viewBody iframe")
    await page.locator(".codeBlock").last().getByText("Preview",{exact:true}).click()
    await files.locator("h2").waitFor()
    assert.equal(await files.locator("h2").evaluate(x=>getComputedStyle(x).color),"rgb(12, 34, 56)")
    assert.equal(await files.locator("body script,body form").count(),0)
    assert(await files.locator("input").isDisabled())
    assert.equal(await files.locator("body").evaluate(x=>x.ownerDocument.title),"AKAI temporary app preview")
    await page.click("#viewSize")
    assert((await page.locator("#viewBody iframe").boundingBox()).width<=390)
    await page.keyboard.press("Escape")
    assert.equal(await page.locator("#viewBody iframe").count(),0)
    await page.getByText("Use again",{exact:true}).click()
    assert.equal(await page.inputValue("#turn"),"Change the heading")
    assert(await send.isDisabled())
    await build.click({timeout:3000})
    assert.equal(await page.evaluate(()=>view),"chat")
    assert.equal(await page.locator("#saveConversation").count(),0)
    const app=page.frameLocator("#appFrame iframe")
    await app.getByText("Art",{exact:true}).click()
    await app.locator("input").first().fill("Test user")
    await app.locator("input").last().fill("wrong")
    await app.locator(".primary").click()
    assert.match(await app.locator("#status").innerText(),/valid/)
    await app.locator("input").last().fill("test@example.invalid")
    await app.locator(".primary").click()
    assert.match(await app.locator("#app").innerText(),/test@example.invalid/)
    assert.equal(await app.locator(".saveDraft").count(),0)
    assert.equal(await page.evaluate(()=>designer.approved),false)
    await page.click("#restartApp")
    await app.getByText("Art",{exact:true}).waitFor()
    assert.doesNotMatch(await app.locator("#app").innerText(),/Test user/)
    await page.click("#toggleApp")
    assert.equal(await page.locator("#appFrame iframe").count(),0)
    await page.click("#toggleApp")
    await app.getByText("Art",{exact:true}).waitFor()
    assert(await build.isHidden())
    assert(!(await page.isChecked("#consent")))
    await page.evaluate(()=>{
      view="chat";turn.value="";changed()
    })
    await page.click("#editPrompt")
    for(const [command,result] of [["Change button color to teal","teal"],["Rename app to Lantern","Lantern"],["Add a phone field to screen 2","phone"],["Rename button on screen 2 to Check","Check"]]){
      const before=await page.evaluate(()=>JSON.stringify(designer.value))
      await page.fill("#turn",command)
      assert.equal(await page.evaluate(()=>JSON.stringify(designer.value)),before)
      await page.click("#applyChatEdit")
      assert((await page.evaluate(()=>JSON.stringify(designer.value))).includes(result))
      if(result==="Lantern")await app.getByText(/Lantern/).waitFor()
      await page.click("#undoChatEdit")
      assert.equal(await page.evaluate(()=>JSON.stringify(designer.value)),before)
    }
    await page.evaluate(()=>{
      for(const b of [...el("strip").children])b.click()
      el("approveDesign").click();el("confirmDesign").click()
      window.fixtureFiles=projectSource(designer.value)
      fixtureFiles["style.css"]+="\nh1{color:rgb(44, 55, 66)}"
      changed()
    })
    await page.click("#chatFiles")
    await files.locator("h1").waitFor()
    assert.equal(await files.locator("h1").evaluate(x=>getComputedStyle(x).color),"rgb(44, 55, 66)")
    await files.getByText("Art",{exact:true}).click()
    assert.equal(await files.locator("input").count(),2)
    assert.match(await page.innerText("#viewStatus"),/Temporary app/)
    await page.click("#viewClose")
    await page.evaluate(()=>{
      coder.pending=true;coder.selected="style.css";coder.proposal=()=>({path:coder.selected,value:"h1{color:rgb(22, 45, 78)}"})
      filePreviewButtons();el("previewProposal").click()
    })
    await files.locator("h1").waitFor()
    assert.equal(await files.locator("h1").evaluate(x=>getComputedStyle(x).color),"rgb(22, 45, 78)")
    assert.match(await page.innerText("#viewStatus"),/Nothing applied/)
    await page.click("#viewClose")
    assert.equal(await page.evaluate(()=>fixtureFiles["style.css"].includes("22, 45, 78")),false)
    await page.evaluate(()=>{coder.pending=false;fixtureFiles["app.js"]="document.title='wrong'"})
    await page.click("#chatFiles")
    await files.locator("h1").waitFor()
    assert.match(await page.innerText("#viewStatus"),/fallback/)
    assert.equal(await files.locator("body").evaluate(x=>x.ownerDocument.title),"AKAI temporary app preview")
    await page.click("#viewClose")
    await page.evaluate(()=>{fixtureFiles["index.html"]="<main><h1>Custom project</h1></main>"})
    await page.click("#chatFiles")
    await files.getByText("Custom project").waitFor()
    assert.match(await page.innerText("#viewStatus"),/layout only/)
    assert.equal(await files.locator("h1").evaluate(x=>getComputedStyle(x).color),"rgb(44, 55, 66)")
    await page.click("#viewClose")
    await page.evaluate(()=>{coder.stale=true;changed()})
    assert(await page.locator("#chatFiles").isHidden())
    await page.evaluate(()=>{coder.stale=false})
    console.log(width,"HTML reply, edited files, fallback, viewport, cleanup and stale files passed")
    await page.fill("#turn","Add a phone field to screen 8")
    assert(await page.locator("#applyChatEdit").isHidden())
    assert.equal(await page.evaluate(()=>calls.length),0)
    await page.evaluate(()=>{
      view="chat";designer.clear();historyBox.replaceChildren()
      turn.value="";goal.value="Plan a fictional library";attachment.value="Temporary excerpt";changed()
    })
    await page.evaluate(()=>{goal.value="Shopping cart for BookNest: Pen ₹10, Notebook ₹49.50";el("localCart").onclick()})
    await app.locator(".add").first().click()
    await app.locator(".primary").click()
    assert.match(await app.locator("#app").innerText(),/₹10/)
    await page.evaluate(()=>{designer.clear();goal.value="Ludo for 2 players";el("localGame").onclick()})
    await app.locator(".primary").click()
    await app.locator(".board").waitFor()
    await page.click("#reviewApp")
    assert.equal(await page.evaluate(()=>view),"design")
    assert.equal(await page.evaluate(()=>designer.approved),false)
    await page.evaluate(()=>{view="chat";designer.clear();goal.value="Plan a fictional library";changed()})
    console.log(width,"inline form validation, isolation, edit refresh, cart, game and design review passed")
    const submit=async()=>{await page.check("#consent");await send.click()}
    await submit()
    const retry=page.locator("[data-retry]")
    await retry.click()
    assert.equal(await page.evaluate(()=>calls.length),1)
    assert(await send.isDisabled())
    assert.doesNotMatch(await page.innerText("#review"),/Answer 1|Temporary excerpt/)
    await page.click("#replyCancel")
    assert(await page.locator("#replyState").isHidden())
    await page.fill("#turn","Add a reading list")
    await retry.click()
    assert.equal(await page.inputValue("#turn"),"Add a reading list")
    await submit()
    await retry.click()
    assert.match(await page.innerText("#review"),/Answer 1/)
    assert.doesNotMatch(await page.innerText("#review"),/Answer 2/)
    await submit()
    assert.equal(await page.evaluate(()=>messages.length),2)
    assert.equal(await page.evaluate(()=>calls[2].goal),await page.evaluate(()=>calls[1].goal))
    assert.equal(await page.locator("[data-retry]").count(),1)
    await page.fill("#turn","Keep my draft")
    await page.evaluate(()=>window.delay=true)
    await submit()
    await page.getByRole("button",{name:"Stop",exact:true}).click()
    assert(await page.evaluate(()=>window.signal.aborted))
    await page.evaluate(()=>window.late())
    await page.locator("#replyState").waitFor({state:"hidden"})
    assert.equal(await page.inputValue("#turn"),"Keep my draft")
    assert.equal(await page.evaluate(()=>calls.length),4)
    assert(!(await page.isChecked("#consent")))
    assert.doesNotMatch(await page.innerText("#history"),/Too late/)
    console.log(width,"retry review, temporary context removal, stop and late response passed")
    await page.evaluate(()=>window.abortTest=true)
    await submit()
    await page.click("#replyCancel")
    await page.locator("#replyState").waitFor({state:"hidden"})
    assert.match(await page.textContent("#message"),/Stopped waiting/)
    assert.equal(await page.evaluate(()=>calls.length),5)
    assert.equal(await page.inputValue("#turn"),"Keep my draft")
    assert.equal(await page.evaluate(()=>window.saves),3)
    assert.deepEqual(requests,[])
    assert.deepEqual(errors,[])
    console.log(width,"local build, AI consent, layout and reply formatting passed")
    await page.close()
  }
}finally{await browser.close()}
