import {createRequire} from "node:module"
import {readFileSync} from "node:fs"
import {runInNewContext} from "node:vm"
import assert from "node:assert/strict"
const {chromium}=createRequire(import.meta.url)("playwright")
const read=name=>readFileSync("preview/"+name,"utf8")
const api=runInNewContext(["acorn.min.js","builder.js","designer.js","privacy.js","testing.js","runtime.js"].map(read).join("\n;")+"\n;({runtimePlan,projectSource,expectedFlow,flowHint,inspectProject,cartRules,cartSample,cartBrief,parseLocalFlow,privacyReview,createDesigner})")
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
  "Cart: Pen ₹2, Book","Cart: Pen ₹2, Book ₹5, GST 18%","Cart: Pen ₹1, Book ₹2, C ₹3, D ₹4, E ₹0",
  "Cart: Pen ₹2, Book ₹5 with online payments","Cart for <script>: Pen ₹2, Book ₹3","Cart: A ₹2, B ₹5\nprivate note"]){
  const rejected=api.cartBrief(bad)
  assert(rejected.error&&!rejected.design,bad)
}
const namedFiles=api.projectSource(named.design)
assert(!JSON.stringify(namedFiles).includes("Corner Café"))
assert(!JSON.stringify(api.runtimePlan(namedFiles,named.design)).includes("BookNest"))
console.log("Cart brief parsing, catalogue isolation and invalid input checks passed")
const catalogue=n=>"Shopping cart for Sample: "+Array.from({length:n},(_,i)=>"Product "+(i+1)+" ₹"+(i+1)+".25").join(", ")
const large=api.cartBrief(catalogue(24)).design
const validate=api.createDesigner(()=>({})).validate
assert.equal(validate(large),"")
assert.equal(api.cartBrief(catalogue(5)).design.screens[0].items.length,5)
assert(api.cartBrief(catalogue(25)).error)
const other=structuredClone(large)
other.direction="Ordinary catalogue"
other.screens[1].title="Details"
other.screens[1].action="Next"
other.screens[2].action="Restart"
other.screens[0].action="Continue"
assert(validate(other))
assert.throws(()=>api.runtimePlan(api.projectSource(other),other),/larger catalogues/)
const oversized=structuredClone(large)
oversized.screens[0].items.push("More ₹1")
assert(validate(oversized))
const largeFiles=api.projectSource(large)
assert(!api.inspectProject(largeFiles,large).some(row=>row.state==="Fail"))
const custom=api.parseLocalFlow(`App: Workshop
Choose Topic: Drawing, Music
Choose Slot: Morning, Evening
Form Details: Name, Seats [number], Contact [email]`).design
assert.equal(validate(custom),"")
const customFiles=api.projectSource(custom)
assert(!api.inspectProject(customFiles,custom).some(row=>row.state==="Fail"))
const synthetic=JSON.stringify(api.runtimePlan(customFiles,custom))
assert(!/Workshop|Drawing|Seats|Contact|Music/.test(synthetic))
assert.throws(()=>api.runtimePlan({...customFiles,"app.js":customFiles["app.js"]+" "},custom),/Custom HTML or app/)
const maxFlow=api.parseLocalFlow("App: Survey\n"+Array.from({length:7},(_,i)=>"Form Step "+i+": One, Two").join("\n")).design
assert.equal(maxFlow.screens.length,8)
for(const step of ["Form A: Only","Choose A: Blue, blue","Form A: Name, Name [email]","Form A: Name, Age [date]","Send: Person, Address","Choose Summary: X, Y","Form X: A, B\nForm X: C, D",Array(8).fill("Choose A: B, C").join("\n")])
  assert(api.parseLocalFlow("App: Demo\n"+step).error,step)
const conditional=api.parseLocalFlow(`App: Fulfilment
Choose Method: Delivery, Pickup, Locker, Digital
Form Address if Method = Delivery: Street, City
Form Pickup if Method = Pickup: Store, Time
Form Code if Method = Locker: Location, Box [number]
Form Email if Method = Digital: Recipient, Email [email]
Form Contact: Name, Phone`).design
assert.equal(validate(conditional),"")
const branchFiles=api.projectSource(conditional)
assert(!api.inspectProject(branchFiles,conditional).some(r=>r.state==="Fail"))
const branchPlan=api.runtimePlan(branchFiles,conditional)
assert.equal(branchPlan.project.conditions.length,4)
assert(!/Fulfilment|Delivery|Street|Phone|Pickup/.test(JSON.stringify(branchPlan)))
const renamed=structuredClone(conditional)
renamed.screens[0].items[0]="Post"
assert.match(validate(renamed),/earlier choice/)
for(const bad of ["Form City if Method = Missing: A, B","Form City if Future = Pickup: A, B","Choose Town if Method = Pickup: A, B","Form Town if Method: A, B","Form Town if Method == Pickup: A, B"]){
  assert(api.parseLocalFlow("App: Example\nChoose Method: Pickup, Delivery\n"+bad+"\nChoose Future: Pickup, Other").error,bad)
}
const mixed=api.parseLocalFlow(`App: Survey
Choose Colour: Blue, Green
Choose Size: S, M, L
Form Extra if Colour = Green: One, Two
Form More if Size = L: Colour, Pattern`).design
const resumable=api.parseLocalFlow(`App: Fictional shop
Save: device
Choose Method: Delivery, Pickup
Form Address if Method = Delivery: Street, City
Form Contact: Name, Phone`).design
const registrations=api.parseLocalFlow("App: Art day\nSave: responses\nChoose Event: Art, Music\nForm Extra if Event = Art: Material, Quantity [number]\nForm Details: Name, Email [email]").design
const storedFiles=api.projectSource(registrations)
const memoryFiles=api.projectSource(registrations,true)
for(const output of [storedFiles,memoryFiles]){
  api.runtimePlan(output,registrations)
  assert(!api.inspectProject(output,registrations).some(r=>r.state==="Fail"))
  const review=api.privacyReview(output)
  assert(!review.rows.some(r=>r.kind==="Action"))
  assert.equal(review.rows.some(r=>r.title==="Persistent device storage"),output===storedFiles)
}
const draftFiles=api.projectSource(resumable)
const ephemeral=api.projectSource(resumable,true)
for(const output of [draftFiles,ephemeral]){
  api.runtimePlan(output,resumable)
  assert(!api.inspectProject(output,resumable).some(r=>r.state==="Fail"))
  const review=api.privacyReview(output)
  assert(!review.rows.some(row=>row.kind==="Action"))
  assert.equal(review.rows.some(row=>row.title==="Persistent device storage"),output===draftFiles)
}
assert(!branchFiles["app.js"].includes("localStorage"))
assert(!ephemeral["app.js"].includes("localStorage"))
assert(api.parseLocalFlow("App: Shop\nSave: cloud\nForm Info: One, Two").error)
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
  await exercise(resumable)
  await exercise(conditional)
  await exercise(mixed)
  await exercise(conditional,["delete answers[rule.step]","void 0"],"branch 5")
  await exercise(custom)
  await exercise(maxFlow)
  await exercise(custom,['answers.entries()','answers.slice(1).entries()'],"workflow summary")
  await exercise(large)
  await exercise(large,["cart.change(i,1)","cart.change(i===23?0:i,1)"],"all catalogue items")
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
  exportFiles=largeFiles
  await page.goto("https://cart.invalid/index.html")
  const search=page.getByRole("searchbox")
  assert.equal(await page.locator(".add:visible").count(),24)
  await click("#add0")
  await search.fill("PRODUCT 24")
  assert.equal(await page.locator(".add:visible").count(),1)
  await click("#add23")
  await search.fill("missing")
  assert.equal(await page.locator(".add:visible").count(),0)
  assert.match(await page.locator(".matches").textContent(),/No matches/)
  await click(".primary")
  assert.equal(await page.locator(".total").textContent(),"Total ₹25.50")
  await click(".back")
  assert.equal(await search.inputValue(),"missing")
  await search.fill("")
  assert.equal(await page.locator(".add:visible").count(),24)
  await search.fill("Product 24")
  await click(".primary");await click(".primary")
  assert.equal(await page.locator(".item").count(),2)
  assert.equal(await page.locator(".total").textContent(),"Total ₹25.50")
  await click(".primary")
  assert.equal(await search.inputValue(),"")
  assert(await page.locator(".primary").isDisabled())
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  console.log(width,"24 products, search, checkout and reset passed")
  exportFiles=customFiles
  await page.goto("https://cart.invalid/index.html")
  await click(".item:last-child");await click(".item:first-child")
  const inputs=page.locator("input")
  await inputs.nth(0).fill("A <fictional> name")
  await inputs.nth(1).fill("2")
  await inputs.nth(2).fill("invalid")
  await click(".primary")
  assert.equal(await inputs.nth(2).getAttribute("aria-invalid"),"true")
  await inputs.nth(2).fill("guest@example.invalid")
  await click(".primary")
  assert.deepEqual(await page.locator(".answer").allTextContents(),["Music","Morning","Name · A <fictional> name","Seats · 2","Contact · guest@example.invalid"])
  assert.equal(await page.locator("fictional").count(),0)
  await click(".back");await click(".back");await click(".item:last-child")
  assert.equal(await inputs.nth(1).inputValue(),"2")
  await inputs.nth(1).fill("3")
  await click(".primary")
  assert.equal(await page.locator(".answer").nth(1).textContent(),"Evening")
  assert.equal(await page.locator(".answer").nth(3).textContent(),"Seats · 3")
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await click(".primary")
  assert.equal(await page.locator('[aria-pressed="true"]').count(),0)
  await click(".item:first-child");await click(".item:first-child")
  assert.deepEqual(await inputs.evaluateAll(fs=>fs.map(f=>f.value)),["","",""])
  console.log(width,"custom workflow, required fields, corrections, summary and reset passed")
  const src=read("check.js")
  const journey=runInNewContext(read("builder.js")+"\n"+src.slice(src.indexOf("  function chatFlow("),src.indexOf("  function flowFacts("))+"\nchatFlow")(read("chat-shell.js").match(/startJourney:"([^"]+)"/)[1]).design
  await exercise(journey)
  exportFiles=api.projectSource(journey)
  await page.goto("https://cart.invalid/index.html")
  await page.getByText("Online",{exact:true}).click()
  await inputs.first().fill("Sample")
  await inputs.last().fill("sample@example.invalid")
  await click(".primary");await page.getByText("Morning",{exact:true}).click()
  await page.getByText("Edit Profile",{exact:true}).click()
  await inputs.first().fill("Revised")
  await click(".primary")
  assert.equal(await page.getByText("Morning",{exact:true}).getAttribute("aria-pressed"),"true")
  await page.getByText("Morning",{exact:true}).click()
  assert.match(await page.locator("#app").textContent(),/Revised/)
  assert.equal(await page.locator(".editStep").count(),3)
  console.log(width,"exported named workflow and summary edits passed")
  exportFiles=branchFiles
  await page.goto("https://cart.invalid/index.html")
  const choose=label=>page.getByRole("button",{name:label,exact:true}).click({timeout:2500})
  async function enter(a,b){
    await inputs.nth(0).fill(a);await inputs.nth(1).fill(b);await click(".primary")
  }
  await choose("Delivery")
  await enter("Sample Ave","Example Town")
  await enter("Test","000")
  await click(".back");await click(".back")
  assert.equal(await inputs.nth(0).inputValue(),"Sample Ave")
  await click(".back");await choose("Pickup")
  await enter("West","Noon")
  assert.equal(await inputs.nth(0).inputValue(),"Test")
  await click(".primary")
  assert.deepEqual(await page.locator(".answer").allTextContents(),["Pickup","Store · West","Time · Noon","Name · Test","Phone · 000"])
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await click(".back");await click(".back");await click(".back");await choose("Delivery")
  assert.deepEqual(await inputs.evaluateAll(fs=>fs.map(f=>f.value)),["",""])
  exportFiles=storedFiles
  await page.goto("https://cart.invalid/index.html")
  await choose("Art");await enter("Paper","5")
  await click(".back");await click(".back");await choose("Music")
  await enter("A <fictional> user","test@example.invalid")
  page.once("dialog",d=>d.dismiss());await click(".addResponse")
  assert.equal(await page.locator("h1").textContent(),"Summary")
  page.once("dialog",d=>d.accept());await click(".addResponse")
  await page.getByText("Response saved in this browser.").waitFor({timeout:2500})
  await choose("Art");await enter("Paint","2");await enter("Guest","b@example.invalid")
  page.once("dialog",d=>d.accept());await click(".addResponse")
  await page.getByText("Response saved in this browser.").waitFor({timeout:2500})
  await page.reload();await click(".viewResponses")
  await page.getByText("2 of 100 responses").waitFor({timeout:2500})
  const records=page.locator(".responses details")
  assert.match(await records.first().textContent(),/Paint/)
  assert.doesNotMatch(await records.last().textContent(),/Paper|Quantity/)
  assert.match(await records.last().textContent(),/A <fictional> user/)
  assert.equal(await page.locator("fictional").count(),0)
  await click(".responses details:first-of-type summary")
  page.once("dialog",d=>d.accept());await click(".responses details:first-of-type button")
  await page.getByText("1 of 100 responses").waitFor({timeout:2500})
  await page.reload();await click(".viewResponses")
  await page.getByText("1 of 100 responses").waitFor({timeout:2500})
  const revised=structuredClone(registrations)
  revised.screens[2].items[0]="Full name"
  exportFiles=api.projectSource(revised)
  await page.reload();await click(".viewResponses")
  await page.getByText("0 of 100 responses").waitFor({timeout:2500})
  exportFiles=storedFiles
  await page.reload()
  const cap=await page.evaluate(async()=>{
    const change=responseDatabase(project)
    const fictional={time:1,fields:["Sample"]}
    for(let i=0;i<98;i++)await change("add",fictional)
    const writes=await Promise.allSettled([change("add",fictional),change("add",fictional)])
    const rows=await change("list")
    return [rows.length,writes.filter(r=>r.status==="fulfilled").length,writes.find(r=>r.status==="rejected")?.reason]
  })
  assert.deepEqual(cap,[100,1,"full"])
  await choose("Music");await enter("Still here","guest@example.invalid")
  page.once("dialog",d=>d.accept());await click(".addResponse")
  await page.getByText(/Delete one to make room/).waitFor({timeout:2500})
  assert.match(await page.locator("#app").textContent(),/Still here/)
  await page.reload()
  console.log(width,"changed schema, concurrent writes and capacity passed")
  await page.evaluate(()=>Object.defineProperty(window,"indexedDB",{get(){throw Error("unavailable")}}))
  await choose("Music");await enter("Keep this","guest@example.invalid")
  page.once("dialog",d=>d.accept());await click(".addResponse")
  await page.getByText(/Could not access responses/).waitFor({timeout:2500})
  assert.match(await page.locator("#app").textContent(),/Keep this/)
  exportFiles=memoryFiles
  await page.reload();await choose("Music");await enter("Test","test@example.invalid");await click(".addResponse");await click(".viewResponses")
  await page.getByText("1 of 100 responses").waitFor({timeout:2500})
  await page.reload();await click(".viewResponses")
  await page.getByText("0 of 100 responses").waitFor({timeout:2500})
  console.log(width,"response storage, reload, cancel, deletion, storage failure and memory reset passed")
  console.log(width,"branch switching, hidden field deletion and shared answers passed")
  assert.equal(await page.locator(".saveDraft").count(),0)
  exportFiles=draftFiles
  await page.goto("https://cart.invalid/index.html")
  const savedDraft=()=>page.evaluate(()=>localStorage.getItem(localStorage.key(0)))
  await choose("Delivery")
  await enter("Sample Ave","Example Town")
  await inputs.first().fill("Demo")
  assert.equal(await savedDraft(),null)
  await click(".saveDraft")
  assert((await savedDraft()).includes("Sample Ave"))
  await page.reload()
  assert(!(await page.locator("body").innerText()).includes("Sample Ave"))
  await click(".resume")
  assert.equal(await savedDraft(),null)
  assert.equal(await inputs.first().inputValue(),"Demo")
  await click(".back");await click(".back");await choose("Pickup")
  await click(".saveDraft")
  const snapshot=await savedDraft()
  assert(!snapshot.includes("Sample Ave")&&!snapshot.includes("Example Town"))
  await page.reload();await click(".resume")
  await inputs.nth(1).fill("000");await click(".primary")
  assert.deepEqual(await page.locator(".answer").allTextContents(),["Pickup","Name · Demo","Phone · 000"])
  await click(".saveDraft");await page.reload()
  await page.evaluate(()=>localStorage.setItem(localStorage.key(0),"corrupt"))
  await click(".resume")
  assert.match(await page.locator("#status").innerText(),/changed/)
  await page.reload()
  assert.equal(await page.locator(".resume").count(),0)
  page.once("dialog",d=>d.accept())
  await click(".deleteDraft")
  assert.equal(await savedDraft(),null)
  await choose("Delivery")
  await inputs.first().fill("Keep this")
  await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw Error("storage full")}})
  await click(".saveDraft")
  assert.equal(await inputs.first().inputValue(),"Keep this")
  assert.match(await page.locator("#status").innerText(),/Could not save/)
  await page.addInitScript(()=>{Storage.prototype.getItem=()=>{throw Error("blocked")}})
  await page.reload()
  assert.equal(await page.locator(".saveDraft").count(),0)
  await choose("Pickup")
  await enter("Guest","111")
  assert.equal(await page.locator(".answer").count(),3)
  console.log(width,"explicit pause, reload, resume, branch cleanup, stale draft, deletion and storage failures passed")
  assert.deepEqual(errors,[])
  console.log(width,"named brief to exported receipt passed")
  console.log(width,"four generated routes passed, four injected failures located")
  await page.close()
 }
}finally{await browser.close()}
