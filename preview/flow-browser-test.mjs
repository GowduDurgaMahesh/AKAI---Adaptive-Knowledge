import {createRequire} from "node:module"
import {readFileSync} from "node:fs"
import {runInNewContext} from "node:vm"
import assert from "node:assert/strict"
const {chromium}=createRequire(import.meta.url)("playwright")
const read=name=>readFileSync("preview/"+name,"utf8")
const api=runInNewContext(["acorn.min.js","builder.js","testing.js","runtime.js"].map(read).join("\n;")+"\n;({runtimePlan,projectSource,expectedFlow,flowHint})")
const designs=[
  ["list","form","form","success"],
  ["list","detail","success"],
  Array(8).fill("list"),
  ["form","success","detail"]
].map((layouts,k)=>({brand:"Sample",accent:"teal",screens:layouts.map((layout,i)=>({
  title:"Page "+i,layout,items:["A","B","C","D"],action:k===1&&i===1?"Check out":"Next",description:"Sample",next:(i+1)%layouts.length
}))}))
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--disable-gpu"]})
try{
 for(const width of [360,1280]){
  const page=await browser.newPage({viewport:{width,height:800}})
  const errors=[]
  let fixture=read("builder.js")
  page.on("pageerror",err=>errors.push(err.message))
  await page.route("**/*",async route=>{
    const url=new URL(route.request().url()),name=url.pathname.slice(1)
    if(url.origin!=="https://fixture.invalid"||!["test","runtime.html","builder.js","runner.js"].includes(name)){
      errors.push("unexpected request");return route.abort()
    }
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
  assert.deepEqual(errors,[])
  console.log(width,"four generated routes passed, four injected failures located")
  await page.close()
 }
}finally{await browser.close()}
