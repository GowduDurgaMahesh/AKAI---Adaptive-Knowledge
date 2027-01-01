import {createRequire} from "node:module"
import {readFileSync} from "node:fs"
import assert from "node:assert/strict"
const {chromium}=createRequire(import.meta.url)("playwright")
const read=file=>readFileSync("preview/"+file,"utf8")
const html=read("index.html"),code=read("check.js")
function section(start,end){
  const a=code.indexOf(start),b=code.indexOf(end,a+1)
  assert(a>=0&&b>a,start)
  return code.slice(a,b)
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--disable-gpu"]})
try{
  for(const width of [360,1280]){
    const page=await browser.newPage({bypassCSP:true,viewport:{width,height:800}})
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
      function switchView(v){window.mode=v}
      ${section("  function syncFlowChoice()","  function sync(){")}
      function render(){
        const flowReady=syncFlowChoice(),text=goal.value
        ${section('    send.textContent=busy?', '    for(const field of [goal,notes,turn,consent')}
      }
      goal.oninput=turn.oninput=changed
      consent.onchange=render
      ${section('  el("localFlow").onclick=', '  el("localCart").onclick=')}
      ${section('  function bubble(', '  async function ask(')}
    `})
    const build=page.locator("#localFlow"),send=page.locator("#send")
    await page.fill("#goal","App: Demo\nChoose Topic: Art")
    assert.match(await page.innerText("#flowInfo"),/distinct/)
    await page.fill("#goal","App: Club Signup\nSave: device\nChoose Club: Art, Music\nForm Member: Alias, Contact [email]")
    assert.equal(await build.innerText(),"Build Club Signup locally")
    assert.match(await page.innerText("#flowInfo"),/3 screens.*one draft/)
    assert(await send.isDisabled())
    assert.equal(await send.innerText(),"Ask AI for advice only")
    const rect=await build.boundingBox()
    assert(rect.x>=0&&rect.x+rect.width<=width&&rect.height>=44)
    assert((await send.boundingBox()).y>(await page.locator("#consent").boundingBox()).y)
    await page.check("#consent")
    assert(await send.isEnabled())
    await page.evaluate(()=>bubble("AKAI","1. **Validation:** <img src=x>"))
    assert.equal(await page.innerText("#history strong"),"Validation:")
    assert.equal(await page.locator("#history img").count(),0)
    await build.click({timeout:3000})
    assert.equal(await page.evaluate(()=>window.mode),"design")
    assert(await build.isHidden())
    assert(!(await page.isChecked("#consent")))
    assert.deepEqual(requests,[])
    console.log(width,"local build, AI consent, layout and reply formatting passed")
    await page.close()
  }
}finally{await browser.close()}
