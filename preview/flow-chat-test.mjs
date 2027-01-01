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
    const page=await browser.newPage({bypassCSP:true,viewport:{width,height:800}})
    const errors=[];page.on("pageerror",e=>errors.push(e.message))
    await page.setContent(html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,""))
    const requests=[]
    await page.route("**/*",route=>{requests.push(route.request().url());return route.abort()})
    await page.addScriptTag({content:read("builder.js")+"\n;"+`
      const el=id=>document.getElementById(id),goal=el("goal"),turn=el("turn"),send=el("send"),consent=el("consent"),historyBox=el("history"),userMessage=el("message")
      const workflow={active:false},designer={mount(x){this.value=x}},actions={chat:"Send to coordinator"},documents=[],coordination={}
      let view="chat",busy=false,closed=false
      el("studio").hidden=false
      el("studio").classList.add("chatting","hasBrief")
      el("firstBrief").append(el("briefField"))
      el("intro").hidden=true
      el("side").hidden=el("projects").hidden=true
      function changed(){consent.checked=false;render()}
      function switchView(v){view=window.mode=v;el("designPane").hidden=el("canvas").hidden=false}
      const sync=render,notes={value:""},attachment={value:""},selectedNotes=()=>[],messages=[]
      ${section("  function context()","  function flowFacts(")}
      ${section("  function flowFacts(","  function sync(){")}
      function render(){
        const flowReady=syncFlowChoice(),text=goal.value
        ${section('    send.textContent=busy?', '    for(const field of [goal,notes,turn,consent')}
      }
      goal.oninput=turn.oninput=changed
      consent.onchange=render
      ${section('  el("localFlow").onclick=', '  el("localCart").onclick=')}
      ${section('  function bubble(', '  async function ask(')}
    `})
    page.setDefaultTimeout(3000)
    await page.addScriptTag({content:read("chat-shell.js")})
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
    await page.getByText("Use again",{exact:true}).click()
    assert.equal(await page.inputValue("#turn"),"Change the heading")
    assert(await send.isDisabled())
    await build.click({timeout:3000})
    assert.equal(await page.evaluate(()=>window.mode),"design")
    assert(await build.isHidden())
    assert(!(await page.isChecked("#consent")))
    assert.deepEqual(requests,[])
    assert.deepEqual(errors,[])
    console.log(width,"local build, AI consent, layout and reply formatting passed")
    await page.close()
  }
}finally{await browser.close()}
