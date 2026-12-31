// Run from the repository root with Playwright and Chromium. All routes stay local.
import {createRequire} from "node:module"
import {readFileSync} from "node:fs"
import vm from "node:vm"
import assert from "node:assert/strict"
const {chromium}=createRequire(import.meta.url)("playwright")
const api=vm.createContext({Blob},{codeGeneration:{strings:false,wasm:false}})
for(const name of ["acorn.min","builder","testing","privacy","delivery","repair"])
  vm.runInContext(readFileSync("preview/"+name+".js","utf8"),api)
const design={brand:"BookNest",accent:"teal",screens:["list","detail","success"].map((layout,i)=>({
  layout,title:["Shelf","Book details","Receipt"][i],items:["Moon Orchard","River Clock"],description:"Fictional library",
  action:["Open","Check out","Shelf"][i],next:(i+1)%3
}))}
const files=api.projectSource(design),html=files["index.html"]
const brief={brief:"Three screens for library checkout",docs:[]}
const broken=html.replace('href="style.css"','href="styles.css"').replace('src="rules.js"','src="rule.js"').replace('src="app.js"','src="ap.js"')
const bad={...files,"index.html":broken}
const report=api.deliveryChecks(bad,design,brief)
assert(report.blocks>0)
const restore=value=>api.projectLinks({...files,"index.html":value},design).patches.get("index.html")
const fixed=restore(broken)
assert.equal(fixed,html,"all three local references should be recoverable")
assert.equal(bad["index.html"],broken)
for(const name of ["style.css","rules.js","app.js"]){
  const typo=html.replace('"'+name+'"','"x'+name+'"')
  assert.equal(restore(typo),html)
  assert(api.deliveryChecks({...files,"index.html":typo},design,brief).issues.some(i=>i.block&&i.title==="Asset link · "+name))
}
assert(api.compareRepair(bad,design,brief,"index.html",fixed).allowed)
assert(!api.compareRepair(files,design,brief,"index.html",broken).allowed)
assert.equal(api.deliveryChecks(files,design,brief).blocks,0)
for(const value of [html,broken+"<!-- custom -->",broken.replace("ap.js","../ap.js"),broken.replace("ap.js","https://example.invalid/ap.js"),broken.replace("ap.js","rules.js"),broken.replace("ap.js","ap.js?v=1"),broken.replace("Shelf","Updated")])
  assert.equal(restore(value),undefined)
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--disable-gpu"]})
try{
  for(const width of [360,1280]){
    const page=await browser.newPage({viewport:{width,height:800},serviceWorkers:"block"})
    const missing=[],errors=[]
    let markup=broken
    page.on("pageerror",e=>errors.push(e.message))
    await page.route("**/*",route=>{
      const url=new URL(route.request().url()),p=url.pathname.slice(1)
      if(url.origin!=="https://booknest.invalid"||!Object.hasOwn(files,p)){
        missing.push(p)
        return route.fulfill({status:404,body:""})
      }
      return route.fulfill({body:p==="index.html"?markup:files[p],contentType:p==="index.html"?"text/html":p==="style.css"?"text/css":"text/javascript"})
    })
    await page.goto("https://booknest.invalid/index.html")
    assert.deepEqual(missing.sort(),["ap.js","rule.js","styles.css"])
    assert.equal(await page.locator("h1").count(),0)
    missing.length=0
    markup=fixed
    await page.reload()
    page.setDefaultTimeout(2500)
    const button=name=>page.getByRole("button",{name,exact:true})
    await button("Moon Orchard · Available").click()
    await button("Check out").click()
    assert.equal(await page.locator("h1").innerText(),"Receipt")
    await page.reload()
    assert(await button("River Clock · Available").isVisible())
    await button("Moon Orchard · Checked out").click()
    await button("Return copy").click()
    await button("Shelf").click()
    await page.reload()
    assert(await button("Moon Orchard · Available").isVisible())
    assert.deepEqual(missing,[])
    assert.deepEqual(errors,[])
    console.log(width,"three missing assets, repair, checkout, reload, return and isolation passed")
    await page.close()
  }
}finally{await browser.close()}
