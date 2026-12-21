import assert from "node:assert/strict"
import vm from "node:vm"
import {readFileSync} from "node:fs"
const code=["acorn.min","tasks","learning","execution","synthesis","handoff"].map(n=>readFileSync("preview/"+n+".js","utf8")).join("\n;")
const {taskPlan,taskStates,coordinateRules,verifyHandoff,inspectRule,invalidateTasks}=vm.runInNewContext(readFileSync("preview/akai-core.js","utf8")+"\n;"+code+"\n;({taskPlan,taskStates,coordinateRules,verifyHandoff,inspectRule,invalidateTasks})")
const text="BookNest SQLite reservations via HTTP API [limit 3] [accept 200,201,204] [retry 429,503]"
const tasks=taskPlan("R1: "+text+"\nR2: HTTP API [accept 200] [after R1]\nR3: HTTP API [accept 204]")
const expires=Date.now()+900000
const sqlite={id:"isolation",title:"SQLite transaction isolation",topic:"Concurrent reservations",excerpt:"serializing the writes",expires}
const http={id:"fetch",title:"Fetch errors",topic:"Service contract",excerpt:"response.ok",expires}
const all=()=>[sqlite,http]
assert(coordinateRules(taskStates(tasks),()=>{throw Error()}).every(r=>r.pause.startsWith("Waiting")))
for(const t of tasks)if(/\.(spec|data)$/.test(t.id))t.evidence="Fictional"
const rows=taskStates(tasks)
const reports=coordinateRules(rows,all)
assert.equal(reports[0].items.length,2)
assert.match(reports[1].pause,/R1.test/)
assert.equal(reports[2].items.length,1)
assert(!tasks.find(t=>t.id==="R1.build").evidence)
const partial=coordinateRules(rows,()=>[http])
assert(partial[0].research&&!partial[0].items.length&&partial[2].items.length)
assert(coordinateRules(rows,()=>[{...http,expires:0},sqlite])[0].research)
const [stock,api]=reports[0].items
assert.throws(()=>verifyHandoff("fetch",text,api.source.replace("204","205")))
assert.throws(()=>verifyHandoff("isolation",text,stock.source.replace("<= 3","<= 4")))
assert.throws(()=>inspectRule("fetch",api.source+"\nextra()"))
assert.throws(()=>inspectRule("fetch",api.source.replace("Number.isInteger","other.check")))
assert.throws(()=>inspectRule("isolation",stock.source.replace("quantity > 0","false")))
invalidateTasks(tasks,new Set(["R1.spec"]))
assert(!coordinateRules(taskStates(tasks),all)[0].items.length)
assert(coordinateRules(taskStates(taskPlan("R1: "+text+" [after R1]")),all)[0].pause.includes("Cycle"))
console.log("Verified dependency, isolation, expiry, changed drafts, restricted syntax and reopening",stock.count,api.count)
