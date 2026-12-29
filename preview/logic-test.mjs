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
const swap=compile(`Start a = 8
Start b = 3
On swap: a = b, b = a
Show left = a
Show right = b
Test - | swap -> 3,8
Test - | swap swap -> 8,3`)
assert(logicTrials(swap).every(t=>t.pass))
const dispatch=`Inputs: qty, price
Start stock = 10
Start revenue = 0
On sell if (qty > 0) * (qty <= stock): stock = stock-qty, revenue = revenue+max(0,price)*qty
Show remaining = stock
Show total = revenue
Test 2,3 | sell sell(4, 5) -> 4,26
Test 7,4 | sell !sell(4,2) sell(3,1) -> 0,31`
assert(logicTrials(compile(dispatch)).every(t=>t.pass))
assert.throws(()=>compile(dispatch.replace("revenue = revenue","stock = revenue")),/only once/)
assert.throws(()=>compile(dispatch.replace("!sell","sell")),/refused case/)
assert.throws(()=>compile(dispatch.replace("!sell(4,2)","!sell(4)")),/every input/)
assert(!logicTrials(compile(dispatch.replace("!sell(4,2)","!sell(1,2)")))[1].pass)
const rollback=compile(`Inputs: x
Start count = 0
Start last = 1
On save: count = count+1, last = x
Show records = count
Show inverse = 1/last
Test 2 | save -> 1,0.5
Test 4 | save save -> 2,0.25`)
const run=ctx.logicEngine(rollback.plan)
run([2],"save")
assert.throws(()=>run([0],"save"),/zero/)
assert.deepEqual([...run([1])],[1,0.5])
const correction=logicRepair(compile(dispatch.replace("revenue+max","revenue-max")))
assert(correction.proposal?.change.includes("revenue"))
console.log("Snapshot, rollback, validation, conditional branches and multi-field repair passed")
const architecture=s=>ctx.logicArchitecture(compileLogic("Demo\n"+s,"",true))
const staged=`Inputs: units
Start waiting = 0
Start sent = 0
On stage: waiting = waiting+units
On ship if waiting > 0: sent = sent+waiting, waiting = 0
Show doubled = total*2
Show total = sent`
const plan=architecture(staged)
assert.equal(plan.issues.length,0)
assert.match(plan.text,/total → doubled/)
assert.match(plan.text,/stage → ship/)
assert.match(plan.text,/!ship/)
assert.match(plan.text,/ship reads waiting, sent/)
const covered=architecture(staged+"\nTest 2 | stage ship -> 4,2\nTest 1 | !ship -> 0,0")
assert(!covered.tips.join(" ").includes("stage → ship"))
assert(!covered.tips.join(" ").includes("!ship"))
assert.match(covered.text,/stage reads waiting, units .*feeds stage, ship/)
assert.throws(()=>compile(staged),/2–24/)
assert.throws(()=>architecture("Inputs: x\nShow y = x\nRequire cloud sync"),/connected app/)
assert.throws(()=>architecture("Inputs: x\nShow y = x\nSave after reload"),/persistent storage/)
assert.throws(()=>architecture("Inputs: x\nShow y = ?"),/three examples/)
const dormant=architecture("Inputs: qty, cost\nStart n = 0\nOn add: n = n+qty\nShow amount = cost")
assert.equal(dormant.issues.length,2)
const linked=architecture("Inputs: qty\nStart a = 0\nStart b = 0\nStart c = 0\nOn push: a = qty\nOn forward: b = a\nOn finish: c = b\nShow result = c")
assert.equal(linked.issues.length,0)
assert.match(linked.text,/forward → finish/)
console.log("Architecture, dependencies, missing coverage and scope checks passed")
const guide=`# Beacon V1
overhead = 17
Formula frame = payload + overhead
Formula blocks = ceil(frame / 8)
# Beacon V2
The frame overhead is fixed.
overhead = 6
Formula frame = payload + overhead
Formula blocks = ceil(frame / 8)
unused = 314159
Formula unusedCode = window.alert(1)
# Appendix
other = 19`
const packet=`Packet planner
Use section Beacon V2
Inputs: payload
Show count = blocks
Test 2 -> 1
Test 3 -> 2`
const packetBuild=compileLogic(packet,guide)
assert(logicTrials(packetBuild).every(t=>t.pass))
assert.equal(ctx.logicEngine(packetBuild.plan)([43])[0],7)
assert.deepEqual(Array.from(packetBuild.sources,([,s])=>s.line),[7,8,9])
assert.match(ctx.describeLogic(packetBuild),/Reference line 9 · Beacon V2/)
assert.doesNotMatch(logicHTML(packetBuild.plan),/314159|Beacon V2|unusedCode|frame overhead/)
assert.equal(ctx.searchLocalGuide(guide,"frame overhead","Beacon V2")[0].line,8)
assert.equal(ctx.searchLocalGuide(guide,"unrelated xyz","Beacon V2").length,0)
assert.equal(ctx.searchLocalGuide(guide,"overhead","Beacon V2").some(x=>x.line<6),false)
assert.throws(()=>compileLogic(packet.replace("V2","V3"),guide),/Missing guide heading/)
assert.throws(()=>compileLogic(packet,guide+"\n# Beacon V2"),/Ambiguous guide heading/)
assert.throws(()=>compileLogic(packet.replace("Use section Beacon V2\n",""),guide),/Ambiguous reference/)
assert.throws(()=>compileLogic(packet,guide.replace("overhead = 6","overhead = 6\noverhead = 9")),/Ambiguous reference/)
assert.throws(()=>compileLogic(packet,guide.replace("overhead = 6","")),e=>e.message.includes("Missing value for overhead")&&e.message.includes("Line 6 · The frame overhead")&&!e.message.includes("overhead = 17"))
assert.throws(()=>compileLogic(packet,guide.replace("overhead = 6","Formula overhead = blocks")),/Circular guide/)
assert.throws(()=>compileLogic(packet,guide.replace("overhead = 6","Formula overhead = window.value")),/Unsupported/)
assert.throws(()=>compileLogic(packet,guide.replace("overhead = 6","Formula overhead = other")),/Missing value for other/)
assert.throws(()=>compileLogic(packet,guide.replace("overhead = 6","overhead = 6\npayload = 9")),/Conflicting field/)
assert(!logicRepair(compileLogic(packet,guide.replace("overhead = 6","overhead = 9"))).proposal)
const metric=compileLogic("Signal\nInputs: raw\nShow reading = calibrated\nTest 3 -> 5\nTest 6 -> 11",
  "Formula calibrated = raw * gain - offset\n- gain = 2\noffset is 1")
assert(logicTrials(metric).every(t=>t.pass))
assert.equal(ctx.logicEngine(metric.plan)([17])[0],33)
const transfer=compileLogic("Transfer\nInputs: units\nStart balance = 12\nOn pay if enough: balance = balance - fee\nShow left = balance\nTest 2 | pay -> 6\nTest 5 | !pay -> 12",
  "Formula enough = fee <= balance\nFormula fee = units * rate\nrate = 3")
assert(logicTrials(transfer).every(t=>t.pass))
assert.equal(ctx.logicArchitecture(transfer).issues.length,0)
assert.throws(()=>compileLogic(packet),/Missing guide heading/)
console.log("Guide search, version scope, provenance, conditional actions, isolated exports and rejection cases passed")
const curve=compile("Inputs: x\nvalue = ?\nTest 5 -> -30\nTest 0 -> 5\nTest -2 -> -9\nTest 1 -> 6\nTest 3 -> -4")
assert(logicTrials(curve).every(r=>r.pass))
for(const x of [-10,-1,0.5,4,12])assert.equal(ctx.logicEngine(curve.plan)([x])[0],-2*x*x+3*x+5)
assert.throws(()=>compile("Inputs: x\nvalue = ?\nTest 0 -> 0\nTest 1 -> 1\nTest 2 -> 4\nTest 3 -> 10"),/quadratic/)
assert.throws(()=>compile("Inputs: x\nvalue = ?\nTest 1 -> 1\nTest 2 -> 4\nTest 3 -> 9"),/four distinct/)
const labels=compile('Inputs: code\nText label = code | collapse | lowercase\nTest " HELLO   J " -> "hello j"\nTest "   " -> ""')
assert(logicTrials(labels).every(r=>r.pass))
const clean=ctx.logicEngine(labels.plan)
assert.equal(clean(["   ÉLoDIE\t  MAI "])[0],"élodie mai")
assert.equal(clean(["0012"])[0],"0012")
assert.throws(()=>clean(["a".repeat(513)]),/512/)
assert.throws(()=>compile("Inputs: code\nText label = code | trim | reverse\nTest a -> a\nTest b -> b"),/operations/)
assert.throws(()=>compile("Inputs: code\nText label = other | trim\nTest a -> a\nTest b -> b"),/named input/)
assert(!logicTrials(compile("Inputs: code\nText label = code | trim\nTest 001 -> 1\nTest a -> a"))[0].pass)
assert(logicTrials(compile('Inputs: text\nText out = text | trim\nTest " Dr. Li; Jo -> A " -> "Dr. Li; Jo -> A"\nTest "B" -> "B"')).every(t=>t.pass))
console.log("Quadratic extrapolation, inconsistent examples, exact text, punctuation and length limits passed")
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
