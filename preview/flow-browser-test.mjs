import {createRequire} from "node:module"
import {readFileSync} from "node:fs"
import {runInNewContext} from "node:vm"
import assert from "node:assert/strict"
const {chromium}=createRequire(import.meta.url)("playwright")
const read=name=>readFileSync("preview/"+name,"utf8")
const api=runInNewContext(["acorn.min.js","builder.js","testing.js","runtime.js"].map(read).join("\n;")+"\n;({runtimePlan,projectSource,expectedFlow,flowHint,inspectProject,cartRules,cartSample,cartBrief})")
const designs=[
  ["list","form","form","success"],
  ["list","detail","success"],
  Array(8).fill("list"),
  ["form","success","detail"]
].map((layouts,k)=>({brand:"Sample",accent:"teal",screens:layouts.map((layout,i)=>({
  title:"Page "+i,layout,items:["A","B","C","D"],action:k===1&&i===1?"Check out":"Next",description:"Sample",next:(i+1)%layouts.length
}))}))
const cart={...designs[1],direction:"Shopping cart",screens:structuredClone(designs[1].screens)}
cart.screens[0].items=["Tea ₹0.10","Coffee ₹0.20","Biscuits ₹12.05","Lime ₹1"]
const files=api.projectSource(cart)
const report=api.inspectProject(files,cart)
assert(!report.some(row=>row.state==="Fail"),JSON.stringify(report))
assert(!JSON.stringify(api.runtimePlan(files,cart)).includes("Coffee"))
for(const item of ["Tea ₹1.123","Milk ₹-5","Milk ₹0","Milk","coffee ₹10"]){
  const bad=structuredClone(cart)
  bad.screens[0].items[0]=item
  assert.throws(()=>api.runtimePlan(api.projectSource(bad),bad),/positive prices/)
}
assert.throws(()=>api.runtimePlan({...files,"rules.js":files["rules.js"]+" "},cart),/Cart files changed/)
const limits=api.cartRules([{name:"Demo",price:10}])
assert(!limits.change(0,-1))
for(let n=0;n<99;n++)assert(limits.change(0,1))
assert(!limits.change(0,1))
assert.equal(limits.summary().total,990)
const named=api.cartBrief("Build a shopping cart for BookNest: Pen ₹10, Notebook ₹49.50")
assert.equal(named.design.brand,"BookNest")
assert.deepEqual([...named.design.screens[0].items],["Pen ₹10","Notebook ₹49.50"])
assert.equal(api.cartBrief("Build a shopping cart").sample,true)
const multilingual=api.cartBrief("Cart for విశాఖ\n- టీ Rs. 10\n- Coffee INR 25.25")
assert.equal(multilingual.design.brand,"విశాఖ")
assert.deepEqual([...multilingual.design.screens[0].items],["టీ ₹10","Coffee ₹25.25"])
assert.equal(api.cartBrief("Create a cart with Milk ₹5, and Tea ₹10").design.brand,"My shop")
for(const bad of ["Cart: Pen ₹10","Cart: Pen ₹1, pen ₹3","Cart: Pen ₹0, Book ₹2","Cart: Pen ₹2.567, Book ₹1",
  "Cart: Pen ₹2, Book","Cart: Pen ₹2, Book ₹5, GST 18%","Cart: Pen ₹1, Book ₹2, C ₹3, D ₹4, E ₹5",
  "Cart: Pen ₹2, Book ₹5 with online payments","Cart for <script>: Pen ₹2, Book ₹3","Cart: A ₹2, B ₹5\nprivate note"]){
  const rejected=api.cartBrief(bad)
  assert(rejected.error&&!rejected.design,bad)
}
const namedFiles=api.projectSource(named.design)
assert(!JSON.stringify(namedFiles).includes("Corner Café"))
assert(!JSON.stringify(api.runtimePlan(namedFiles,named.design)).includes("BookNest"))
console.log("Cart brief parsing, catalogue isolation and invalid input checks passed")
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--disable-gpu"]})
try{
 for(const width of [360,1280]){
  const page=await browser.newPage({viewport:{width,height:800}})
  const errors=[]
  let exportFiles=files
  let fixture=read("builder.js")
  page.on("pageerror",err=>errors.push(err.message))
  await page.route("**/*",async route=>{
    const url=new URL(route.request().url()),name=url.pathname.slice(1)
    if(url.origin!=="https://cart.invalid"&&(url.origin!=="https://fixture.invalid"||!["test","runtime.html","builder.js","runner.js"].includes(name))){
      errors.push("unexpected request");return route.abort()
    }
    if(url.origin==="https://cart.invalid"&&Object.hasOwn(exportFiles,name))return route.fulfill({body:exportFiles[name],contentType:name.endsWith(".js")?"text/javascript":name.endsWith(".css")?"text/css":"text/html"})
    if(name==="test")return route.fulfill({body:'<iframe sandbox="allow-scripts" src="runtime.html"></iframe>',contentType:"text/html"})
    if(name==="builder.js")return route.fulfill({body:fixture,contentType:"text/javascript"})
    return route.fulfill({path:"preview/"+name})
  })
  async function exercise(design,mutation,failure){
    fixture=read("builder.js")
    if(mutation){assert(fixture.includes(mutation[0]));fixture=fixture.replace(...mutation)}
    const plan=api.runtimePlan(api.projectSource(design),design)
    await page.goto("https://fixture.invalid/test")
    const result=await page.evaluate(input=>new Promise((resolve,reject)=>{
      const channel=new MessageChannel()
      const timeout=setTimeout(()=>reject(Error("missing report")),8000)
      channel.port1.onmessage=e=>{clearTimeout(timeout);channel.port1.close();resolve(e.data)}
      document.querySelector("iframe").contentWindow.postMessage(input,"*",[channel.port2])
    }),plan)
    assert.equal(result.failure,failure||"")
    if(!failure)assert.deepEqual(result.steps,[...api.expectedFlow(plan.project)])
    return result
  }
  for(const design of designs)await exercise(design)
  await exercise(designs[0],['+" · "+value','+" · "+value.slice(0,5)'],"summary after screen 3")
  await exercise(designs[0],["index=trail.pop()","index=trail.length>=4?0:trail.pop()"],"reverse to screen 4")
  await exercise(designs[1],["store.save(loans)","void loans"],"checkout write")
  await exercise(designs[1],["catch {memoryOnly=true}","catch {memoryOnly=false}"],"write fallback")
  assert.match(api.flowHint("checkout write"),/storage/)
  assert.match(api.flowHint("summary after screen 3"),/submitted/)
  await exercise(named.design)
  await exercise(api.cartSample())
  await exercise(cart)
  await exercise(cart,["sum+line.amount","sum+line.amount*2"],"cart quantities")
  await page.goto("https://cart.invalid/index.html")
  const click=selector=>page.locator(selector).click({timeout:3000})
  await click("#add0");await click("#add1");await click(".primary")
  assert.equal(await page.locator(".total").textContent(),"Total ₹0.30")
  await click(".back");await click("#add2");await click("#add3");await click(".primary")
  assert.equal(await page.locator(".total").textContent(),"Total ₹13.35")
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await click(".primary")
  assert.equal(await page.locator(".item").count(),4)
  assert.equal(await page.locator(".total").textContent(),"Total ₹13.35")
  await click(".primary")
  assert(await page.locator(".primary").isDisabled())
  await click("#add2");await page.reload()
  assert(await page.locator(".primary").isDisabled())
  console.log(width,"cart, injected total error, exported receipt and reset passed")
  exportFiles=namedFiles
  await page.goto("https://cart.invalid/index.html")
  assert.equal(await page.title(),"BookNest")
  await click("#add0");await click("#add1");await click(".primary");await click("#increase1");await click(".primary")
  assert.equal(await page.locator(".total").textContent(),"Total ₹109.00")
  assert.match(await page.locator(".item").nth(1).textContent(),/Notebook × 2 · ₹99.00/)
  assert.deepEqual(errors,[])
  console.log(width,"named brief to exported receipt passed")
  console.log(width,"four generated routes passed, four injected failures located")
  await page.close()
 }
}finally{await browser.close()}
