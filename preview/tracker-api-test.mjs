// Run with Node 24, Playwright and Chromium. All public responses are simulated.
import {createRequire} from "node:module"
import {readFileSync} from "node:fs"
import assert from "node:assert/strict"
import vm from "node:vm"
const {chromium}=createRequire(import.meta.url)("playwright")
const read=f=>readFileSync(new URL(f,import.meta.url),"utf8")
const html=read("index.html"),css=html.split('<style id="trackerStyles">')[1].split('</style>')[0]
const panel=html.slice(html.indexOf('<details class="taskCard" id="trackerPanel"'),html.indexOf('<details class="taskCard"><summary>Interpret a rulebook'))
const endpoint="https://catalog.example.org/products"
const api=vm.runInNewContext(read("tracker.js")+"\n;({trackerEndpoint,trackerReadAPI})",{URL,TextDecoder,fetch:async()=>Response.json([{title:"A"}])})
for(const url of ["http://example.org","https://user@example.org","https://localhost","https://127.0.0.1","https://example.org/?key=x","https://example.org/#token","https://example.org:8000/"])
  assert.throws(()=>api.trackerEndpoint(url,"",["title"]))
for(const keys of [["a","a"],["__proto__"],["bad.key"]])assert.throws(()=>api.trackerEndpoint(endpoint,"",keys))
assert.equal((await api.trackerReadAPI(api.trackerEndpoint(endpoint,"",["title"]),[{type:"text"}]))[0][0],"A")
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--disable-gpu"]})
try{
  const studio=await browser.newPage({offline:true})
  studio.setDefaultTimeout(5000)
  await studio.setContent('<style id="trackerStyles">'+css+'</style>'+panel)
  await studio.addScriptTag({content:read("tracker.js")})
  await studio.evaluate(()=>{createTracker(id=>document.getElementById(id))})
  await studio.click("#trackerPanel > summary")
  await studio.fill("#trackerBrief","Build a tracker called Supplies with fields: Item:text, Units:count, Price:money, Ready:check, Day:date")
  for(const id of ["#trackerPlan","#trackerBuild","#trackerAPI > summary"])await studio.click(id)
  await studio.fill("#trackerEndpoint",endpoint)
  await studio.fill("#trackerCollection","items")
  await studio.locator("#trackerMappings input").first().fill("title")
  const [d]=await Promise.all([studio.waitForEvent("download"),studio.click("#trackerAPIExport")])
  const app=readFileSync(await d.path(),"utf8")
  assert.match(app,/connect-src https:\/\/catalog.example.org;/)
  assert(!(await studio.inputValue("#trackerSource")).includes(endpoint))
  const item={title:"Paper",units:4,price:25.75,ready:true,day:"2028-02-29",ignored:"omit me"}
  for(const width of [360,1280]){
    const p=await browser.newPage({viewport:{width,height:800},serviceWorkers:"block"})
    p.setDefaultTimeout(4000)
    const errors=[],requests=[]
    p.on("pageerror",e=>errors.push(e.message))
    let reply={json:{items:[item]}},delay,accept=true
    p.on("dialog",d=>accept?d.accept():d.dismiss())
    await p.route("**/*",async route=>{
      const r=route.request()
      if(r.url()==="https://app.invalid/")return route.fulfill({contentType:"text/html",body:app})
      requests.push(r)
      if(r.url()!==endpoint)return route.abort()
      if(delay)await delay
      await route.fulfill({...reply,headers:{"access-control-allow-origin":"*",...reply.headers}})
    })
    await p.goto("https://app.invalid/")
    assert.equal(requests.length,0)
    const click=name=>p.getByRole("button",{name,exact:true}).click()
    await p.getByText("Import and export",{exact:true}).click()
    const load=()=>click("Fetch and preview")
    const wait=pattern=>p.getByText(pattern).first().waitFor()
    await load()
    await wait(/Incoming 1/)
    const data=p.getByLabel("CSV or JSON data")
    assert.deepEqual(JSON.parse(await data.inputValue()).rows,[["Paper",4,2575,true,"2028-02-29"]])
    assert(!(await data.inputValue()).includes("omit me"))
    accept=false
    await click("Append records")
    assert(await p.getByText(/Choose New record/).first().isVisible())
    accept=true
    await click("Append records")
    await wait(/Import complete/)
    await wait(/Price · ₹25.75/)
    for(const failure of [
      {json:{items:[item,{...item,units:"5"}]}},{json:{items:[{...item,day:"2027-02-29"}]}},
      {json:{items:[{...item,price:3.141}]}},{json:{items:[{}]}},{json:{items:Array(501).fill(item)}},
      {json:{other:[item]}},{contentType:"text/html",body:"wrong type"},{status:429,body:"limited"},
      {status:302,headers:{location:"https://other.invalid/"},body:""},
      {body:"{",contentType:"application/json"},{body:" ".repeat(2500001),contentType:"application/json"}
    ]){
      reply=failure
      await load();await wait(/Records unchanged/)
      assert(!await p.getByRole("button",{name:"Append records"}).isVisible())
      assert(await p.getByText("Paper",{exact:true}).first().isVisible())
    }
    let release
    delay=new Promise(r=>{release=r})
    reply={json:{items:[item]}}
    const received=p.waitForRequest(endpoint)
    await load();await received
    await click("Clear transfer");release()
    await p.waitForFunction(()=>!Array.from(document.querySelectorAll("button")).find(b=>b.textContent==="Fetch and preview").disabled)
    assert.equal(await data.inputValue(),"")
    assert.equal(requests.length,13)
    for(const r of requests){
      assert.equal(r.url(),endpoint);assert.equal(r.method(),"GET");assert.equal(r.postData(),null)
      for(const k of ["cookie","authorization","referer"])assert.equal((await r.allHeaders())[k],undefined)
    }
    assert.deepEqual(errors,[])
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    console.log(width,"preview, cancellation, typed import, eleven failure modes, stale response and request checks passed")
    await p.close()
  }
}finally{await browser.close()}
