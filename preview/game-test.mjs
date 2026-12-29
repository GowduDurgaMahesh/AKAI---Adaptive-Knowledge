import assert from "node:assert/strict"
import vm from "node:vm"
import {readFileSync} from "node:fs"
import {createRequire} from "node:module"
const {chromium}=createRequire(import.meta.url)("playwright")
const ctx=vm.createContext({},{codeGeneration:{strings:false,wasm:false}})
for(const file of ["acorn.min","builder","testing","runtime","privacy","repair","delivery"])
  vm.runInContext(readFileSync("preview/"+file+".js","utf8"),ctx)
const design={brand:"Ludo",accent:"indigo",direction:"Offline two-player Ludo. Four pieces per player. Roll a six to enter, capture, use safe squares and reach home exactly. Only declare a winner after all four finish.",screens:[
  {title:"Ludo",layout:"detail",description:"Play on one device.",items:["Red","Blue"],action:"Start game",next:1},
  {title:"Game board",layout:"detail",description:"Roll the die and select a legal piece.",items:["Red pieces","Blue pieces"],action:"Roll die",next:2},
  {title:"Winner",layout:"success",description:"Four pieces reached home.",items:["Game complete","Play again"],action:"Restart",next:0}]}
const files=ctx.projectSource(design)
const gate=(d,brief)=>ctx.deliveryChecks(ctx.projectSource(d),d,{brief,docs:[]})
assert.equal(gate(design,design.direction).blocks,0)
assert(gate(design,"Four player Ludo").blocks)
for(const direction of ["Ludo online","Ludo 7 players","Ludo with 8 pieces","Ludo solo"]){
  const d={...design,direction}
  assert(gate(d,direction).blocks)
  assert.throws(()=>ctx.runtimePlan(ctx.projectSource(d),d))
}
const unrelated={...design,brand:"Demo",direction:"Welcome",screens:design.screens.map((s,i)=>({...s,title:"Step "+i,action:"Next",description:"Welcome"}))}
assert(gate(unrelated,design.direction).blocks)
assert(gate(unrelated,"Build a playable game").blocks)
assert(gate(design,"Build a chess game").blocks)
assert(gate({...design,direction:"Ludo 4 players"},"Ludo").blocks===0)
assert(gate(design,"Ludo 2 to 4 players").blocks)
assert(gate(unrelated,"Screen mockup").issues.some(i=>i.title==="Screen prototype only"))
assert(ctx.deliveryChecks(ctx.projectSource(unrelated),design,{brief:design.direction}).blocks)
for(const name of Object.keys(files)){
  const altered={...files,[name]:files[name]+" "}
  assert.throws(()=>ctx.runtimePlan(altered,design))
}
const c=vm.createContext({})
vm.runInContext(files["rules.js"],c)
let seed=59,rolls=0
function pick(n){seed=seed*16807%2147483647;return seed%n}
for(const players of [2,3,4])for(let game=0;game<400;game++){
  const pieces=1+game%4
  const e=c.raceRules({players,pieces}),s=e.start()
  for(let round=0;round<5000&&s.winner===null;round++){
    const player=s.seat,n=pick(6)+1
    assert(e.dispatch(s,"roll",n));rolls++
    const moves=e.options(s)
    if(moves.length){
      const j=moves[pick(moves.length)],old=s.positions[player][j]
      assert(e.dispatch(s,"move",j))
      assert.equal(s.positions[player][j],old<0?0:old+n)
    }
    assert.equal(s.roll,0)
    assert(s.positions.every(row=>row.every(x=>x>=-1&&x<=57)))
    assert.equal(s.winner,s.positions[player].every(x=>x===57)?player:null)
  }
  assert.notEqual(s.winner,null)
  assert(!e.dispatch(s,"roll",6))
}
console.log("1,200 games passed",rolls,"rolls")
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--disable-gpu"]})
try{
  const page=await browser.newPage({viewport:{width:360,height:800}})
  const errors=[]
  page.on("pageerror",e=>errors.push(e.message))
  await page.route("**/*",async r=>{
    const url=new URL(r.request().url()),name=url.pathname.slice(1)
    assert.equal(url.origin,"https://fixture.invalid")
    if(Object.hasOwn(files,name))return r.fulfill({body:files[name],contentType:name.endsWith(".js")?"text/javascript":name.endsWith(".css")?"text/css":"text/html"})
    if(name==="test")return r.fulfill({body:'<iframe sandbox="allow-scripts" src="runtime.html"></iframe>',contentType:"text/html"})
    assert(["runtime.html","builder.js","runner.js"].includes(name))
    await r.fulfill({path:"preview/"+name})
  })
  await page.goto("https://fixture.invalid/index.html")
  await page.getByText("Start game",{exact:true}).click()
  await page.evaluate(()=>Math.random=()=>0)
  await page.getByText("Roll die",{exact:true}).click()
  assert.equal(await page.textContent("h1"),"Game board")
  assert.match(await page.textContent(".turn strong"),/Blue/)
  assert.match(await page.textContent(".turn small"),/Red rolled 1. No legal move/)
  assert.equal(await page.locator(".die i").count(),1)
  assert.equal(await page.textContent(".scores [aria-current]"),"Blue 0/4")
  await page.evaluate(()=>Math.random=()=>.95)
  await page.click(".primary");await page.click(".move")
  assert.equal(await page.locator(".cell .piece").count(),1)
  assert.equal(await page.locator(".die i").count(),6)
  assert.match(await page.getAttribute(".cell .piece","aria-label"),/on safe square/)
  assert(await page.locator(".safe:not(:empty)").first().evaluate(el=>getComputedStyle(el,"::after").content.includes("★")))
  for(const width of [320,360,1280]){
    await page.setViewportSize({width,height:800})
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&new Set([...document.querySelectorAll(".cell")].map(t=>t.style.gridArea)).size===72))
  }
  for(const direction of [design.direction,"Ludo 3 players 1 piece","Ludo 4 players 4 pieces"]){
    const d={...design,direction},plan=ctx.runtimePlan(ctx.projectSource(d),d)
    assert(!JSON.stringify(plan).includes("Ludo"))
    await page.goto("https://fixture.invalid/test")
    const result=await page.evaluate(plan=>new Promise(resolve=>{
      const {port1,port2}=new MessageChannel()
      port1.onmessage=e=>resolve(e.data)
      setTimeout(()=>resolve({failure:"timeout"}),7500)
      document.querySelector("iframe").contentWindow.postMessage(plan,"*",[port2])
    }),plan)
    assert.equal(result.failure,"",JSON.stringify(result))
    assert.deepEqual(result.steps,[...ctx.expectedFlow(plan.project)])
    assert.equal(result.steps.at(-1),"fresh session")
    console.log(plan.project.race,result.steps.length,"sandbox checks passed")
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
