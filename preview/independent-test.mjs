// Test first-pass exported apps. The generator receives only the brief and guide.
// A passing test runner means measurement completed, not that every task worked.
import {readFileSync,writeFileSync} from "node:fs"
import {createRequire} from "node:module"
import vm from "node:vm"
import assert from "node:assert/strict"
const {chromium}=createRequire(import.meta.url)("playwright")
const read=f=>readFileSync(new URL(f,import.meta.url),"utf8")
const fixtures=JSON.parse(read("independent-cases.json"))
assert.equal(fixtures.length,8)
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--disable-gpu"]})
const report=[]
try{
  for(const {task,brief,guide,checks} of fixtures){
    assert.equal(checks.length,4)
    const ctx=vm.createContext({},{codeGeneration:{strings:false,wasm:false}})
    for(const f of ["acorn.min.js","logic.js"])vm.runInContext(read(f),ctx)
    const row={task,status:"unbuilt",passed:0,total:checks.length,checks:[]}
    report.push(row)
    let html
    try{
      const draft=ctx.compileLogic(brief,guide)
      if(ctx.logicArchitecture(draft).issues.length||!ctx.logicTrials(draft).every(t=>t.pass))throw Error("Draft failed initial checks")
      html=ctx.logicHTML(draft.plan)
    }catch(e){row.reason=e.message;continue}
    const page=await browser.newPage({offline:true,viewport:{width:360,height:800}})
    page.setDefaultTimeout(2500)
    const errors=[]
    page.on("pageerror",e=>errors.push(e.message))
    try{
      await page.setContent(html)
      for(const [values,expected,actions=[]] of checks){
        const click=name=>page.getByRole("button",{name,exact:true}).click()
        await click("Reset")
        for(const [i,value] of values.entries())await page.locator("input").nth(i).fill(String(value))
        for(const action of actions.length?actions:["Calculate"])await click(action)
        const actual=await page.locator("output").evaluateAll(nodes=>nodes.map(n=>n.value))
        const pass=actual.length===expected.length&&expected.every((v,i)=>actual[i]===String(v))&&!errors.length
        if(pass)row.passed++
        row.checks.push({values,actions,expected,actual,pass})
      }
      row.status=row.passed===checks.length?"passed":"failed"
    }catch(e){row.status="error";row.reason=e.name}
    finally{await page.close()}
  }
}finally{await browser.close()}
console.table(report.map(({task,status,passed,total,reason})=>({task,status,passed,total,reason})))
const result={tasks:report.length,complete:report.filter(r=>r.status==="passed").length,
  passed:report.reduce((n,r)=>n+r.passed,0),total:report.reduce((n,r)=>n+r.total,0),report}
if(process.env.AKAI_EVAL_REPORT)writeFileSync(process.env.AKAI_EVAL_REPORT,JSON.stringify(result,null,2))
assert.equal(result.total,32)
assert(!report.some(r=>r.status==="error"||r.status==="failed"),"Review execution failures")
assert(result.complete>=6,"Generator coverage regressed")
