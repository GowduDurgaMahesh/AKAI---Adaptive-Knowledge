import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import vm from "node:vm"
const read=n=>readFileSync("preview/"+n+".js","utf8")
assert(!/\b(fetch\s*\(|localStorage\.|sessionStorage|innerHTML|eval\s*\()/.test(read("gaps")))
const {taskPlan,assessTask}=vm.runInNewContext(read("tasks")+"\n"+read("gaps")+"\n;({taskPlan,assessTask})")
function analyse(brief,part,info={}){
  const task=taskPlan(brief).find(t=>t.id==="R1."+part)
  task.evidence="I say it passed"
  return assessTask(task,info)
}
const reservation=analyse("Reserve one copy using Python 3.12 with SQLite","test")
assert(reservation.some(i=>i.question.includes("3.12")))
assert(reservation.some(i=>i.proof.includes("one confirmed reservation")))
assert(reservation.some(i=>i.guide==="unittest"))
assert(reservation.every(i=>i.state!=="Checked"))
assert(analyse("Deploy Python 3.10 with Python 3.12","build").some(i=>i.question.includes("3.10, 3.12")))
assert(analyse("Use Python with DemoLib v7.2","build").some(i=>i.question.includes("DemoLib 7.2")))
assert(analyse("Render using SampleLib","build").some(i=>i.question.includes("SampleLib")))
assert(analyse("Test a Node.js API","test").some(i=>i.guide==="node"))
const mock={facts:[{ref:{id:"sqlite",title:"SQL"}},{ref:{id:"storage",title:"Browser storage"}}]}
assert.equal(analyse("Save Python records to SQLite","data",mock).find(i=>i.guide==="sqlite").state,"Guide matched")
assert(!analyse("Login form","privacy",mock).some(i=>i.state==="Guide matched"))
const checks=[{name:"Screen navigation",state:"Pass"},{name:"Page wiring",state:"Fail"}]
const browser=analyse("Browser page","build",{checks})
assert.equal(browser.filter(i=>i.state==="Checked").length,1)
assert.equal(browser.find(i=>i.check==="Page wiring").state,"Failed check")
assert(!analyse("Browser page","build").some(i=>i.state==="Checked"))
assert(!analyse("Python API","test",{checks,flow:true}).some(i=>i.state==="Checked"))
const flow=analyse("Reserve stock on a web page","test",{flow:true})
assert.equal(flow.find(i=>i.check==="flow").state,"Checked")
assert.equal(flow.find(i=>i.topic==="Concurrent reservations").state,"Evidence needed")
for(const task of taskPlan("R1: Login form with Supabase\nR2: Save Python records to SQLite [after R1]")){
 assert(assessTask(task).length>0)
 assert(assessTask(task).every(i=>i.question&&i.proof))
}
console.log("All workspaces, version gaps, unknown libraries, guide boundaries, failed checks and concurrent booking cases passed")
