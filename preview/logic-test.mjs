// The independent cases are read only here. They are not passed to the compiler or repair loop.
import {readFileSync,writeFileSync} from "node:fs"
import {createRequire} from "node:module"
import vm from "node:vm"
import assert from "node:assert/strict"
const {chromium}=createRequire(import.meta.url)("playwright")
const read=file=>readFileSync(new URL(file,import.meta.url),"utf8")
const ctx=vm.createContext({},{codeGeneration:{strings:false,wasm:false}})
for(const file of ["acorn.min.js","logic.js"])vm.runInContext(read(file),ctx)
const cases=JSON.parse(read("logic-cases.json"))
const specs=[
`Inputs: units
Show cartons = ceil(units/capacity)
Show spare = cartons*capacity-units
Test 12 -> 1,0
Test 14 -> 2,10`,
`Inputs: hours, rate, discount
Show total = max(hours * rate,minimum) * (100 - discount) / 100
Test 2,20,10 -> 54
Test 5,20,0 -> 100`,
`Start count = 0
On enter: count = min(limit,count+1)
On leave: count = max(0,count-1)
Show people = count
Show remaining = limit - count
Test - | enter -> 1,2
Test - | enter leave -> 0,3`,
`Inputs: degrees
Show converted = ?
Test 0 -> 32
Test 10 -> 50
Test 20 -> 68`,
`Start a = 0
Start b = 0
On red: a = a+1
On blue: b = b+1
On undoRed: a = max(0,a-1)
On undoBlue: b = max(0,b-1)
Show first = a
Show second = b
Show lead = a-b
Test - | blue red undoRed -> 0,1,-1
Test - | red red undoBlue -> 2,0,2`]
const {compileLogic,logicRepair,logicTrials,logicHTML}=ctx
const compile=s=>compileLogic("Demo\n"+s)
for(const expr of ["document.cookie","eval(1)","x=2","x++","x.constructor","[1]","({})","new Date()","x;alert(1)","constructor","x.toString()","</script>"])
  assert.throws(()=>compile("Inputs: x\ny = "+expr+"\nTest 1 -> 2\nTest 2 -> 3"))
assert.throws(()=>compile("Inputs: x\na = b\nb = a\nTest 1 -> 2,2\nTest 2 -> 3,3"),/Circular/)
assert.throws(()=>compile("Inputs: x\na = ?\nTest 1 -> 2\nTest 2 -> 3\nTest 3 -> 7"),/linear/)
assert.throws(()=>compile("Inputs: x\na = x\nTest 1 -> 1\nTest 1 -> 2"),/Duplicate/)
const brief="Demo\nInputs: x\ny = x*rate\nTest 1 -> 5\nTest 2 -> 10"
assert.throws(()=>compileLogic(brief),/Missing/)
assert.throws(()=>compileLogic(brief,"rate=5\nrate: 7"),/Ambiguous/)
assert(logicTrials(compileLogic(brief,"irrelevant = 4\nrate is 5")).every(r=>r.pass))
const fix=compile("Inputs: x, y\nanswer = x - y\nTest 4,2 -> 6\nTest 5,3 -> 8")
const {proposal}=logicRepair(fix)
assert(proposal&&logicTrials({...fix,plan:proposal.plan}).every(x=>x.pass))
assert(!logicTrials(fix).some(x=>x.pass))
assert(!logicRepair(compile("Inputs: x\ny = x/0\nTest 1 -> 5\nTest 2 -> 8")).proposal)
assert.throws(()=>compile("Inputs: a,b\ny = ?\nTest 1,1 -> 1\nTest 2,2 -> 2\nTest 3,3 -> 3"),/Several/)
assert.throws(()=>compile("Start n = 0\nOn Reset: n = 1\ny = n\nTest - -> 0\nTest - | Reset -> 1"),/built-in/)
assert.throws(()=>compile("Inputs: a\nfoo = a\nSend emails\nTest 1 -> 1\nTest 2 -> 2"),/Unrecognized/)
const forward=compile("Inputs: n\nresult = capped > 2 ? 1 : 0\ncapped = min(n,5)\nTest 6 -> 1,5\nTest 1 -> 0,1")
assert(logicTrials(forward).every(r=>r.pass))
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--disable-gpu"]})
let checked=0
try{
  for(const [i,task] of cases.entries()){
    const draft=compileLogic(task.goal+"\n"+specs[i],task.guide)
    assert(logicTrials(draft).every(r=>r.pass),task.goal)
    const html=logicHTML(draft.plan)
    assert(!html.includes("915")&&!html.includes("Test ")&&!html.includes("unused"))
    if(process.env.LOGIC_EXPORT)writeFileSync(process.env.LOGIC_EXPORT+"/"+task.goal.replaceAll(" ","-")+".html",html)
    const page=await browser.newPage({viewport:{width:i%2?1280:360,height:800},offline:true})
    const errors=[]
    page.on("pageerror",e=>errors.push(e.message))
    await page.setContent(html)
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    for(const [data,expected] of task.holdout){
      await page.getByRole("button",{name:"Reset",exact:true}).click()
      if(Array.isArray(data)){
        for(const [j,x] of data.entries())await page.locator("input").nth(j).fill(String(x))
        await page.getByRole("button",{name:"Calculate",exact:true}).click()
      }else for(const event of data.split(" "))await page.getByRole("button",{name:event,exact:true}).click()
      const actual=await page.locator("output").evaluateAll(ns=>ns.map(n=>n.value===""?null:Number(n.value)))
      assert(actual.length===expected.length&&actual.every((n,i)=>Number.isFinite(n)&&Math.abs(n-expected[i])<1e-9),JSON.stringify({data,actual,expected}))
      checked++
    }
    console.log(task.goal,task.holdout.length,"held-out examples passed")
    assert.deepEqual(errors,[])
    await page.close()
  }
  console.log(checked,"held-out browser scenarios passed")
}finally{await browser.close()}
