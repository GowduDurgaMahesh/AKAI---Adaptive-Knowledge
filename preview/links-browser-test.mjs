// Run only the fixed fictional fixture built here, never user project code.
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {createRequire} from "node:module"
import vm from "node:vm"
const {chromium}=createRequire(import.meta.url)("playwright")
const ctx=vm.createContext({}, {codeGeneration:{strings:false,wasm:false}})
for(const name of ["acorn.min","builder","testing"])
  vm.runInContext(readFileSync("preview/"+name+".js","utf8"),ctx)
const design={brand:"Example books",accent:"teal",screens:["list","detail","success"].map((layout,i)=>({
  layout,title:layout,description:"Demo",action:i===1?"Check out":"Next",items:["A","B"],next:(i+1)%3
}))}
const files=ctx.projectSource(design,true)
const broken={...files,
  "app.js":files["app.js"].replace('getElementById("status")','getElementById("stats")').replace("result.allowed","result.allow"),
  "style.css":files["style.css"].replaceAll("#status","#stats")
}
const fixes=ctx.projectLinks(broken,design).patches
const candidate={...broken,...Object.fromEntries(fixes)}
for(const file of Object.keys(files))assert.equal(candidate[file],files[file])
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--disable-gpu"]})
try{
  for(const width of [360,1280]){
    for(const test of [broken,candidate]){
      const page=await browser.newPage({viewport:{width,height:800},serviceWorkers:"block"})
      page.setDefaultTimeout(4000)
      const errors=[],unexpected=[]
      page.on("pageerror",e=>errors.push(e.message))
      await page.route("**/*",async route=>{
        const u=new URL(route.request().url()),file=u.pathname.slice(1)
        const types={"index.html":"text/html","app.js":"text/javascript","rules.js":"text/javascript","style.css":"text/css"}
        if(u.origin==="https://demo.invalid"&&Object.hasOwn(types,file))
          return route.fulfill({contentType:types[file],body:test[file]})
        unexpected.push(file)
        return route.abort()
      })
      await page.goto("https://demo.invalid/index.html")
      const weight=await page.locator("#status").evaluate(el=>getComputedStyle(el).fontWeight)
      if(test===broken){
        assert(errors.length>0)
        assert.notEqual(weight,"600")
      }else{
        assert.equal(weight,"600")
        await page.locator(".item").first().click()
        await page.getByRole("button",{name:"Check out",exact:true}).click()
        assert.equal(await page.textContent("h1"),"success")
        assert.match(await page.textContent("main"),/Checked out/)
        await page.getByRole("button",{name:"Back",exact:true}).click()
        await page.getByRole("button",{name:"Return copy",exact:true}).click()
        assert.match(await page.textContent("main"),/Available/)
        assert.deepEqual(errors,[])
      }
      assert.deepEqual(unexpected,[])
      await page.close()
    }
    console.log(width,"reproduced broken page, restored styling, checkout and return passed")
  }
}finally{await browser.close()}
