import test from "node:test"
import assert from "node:assert/strict"

let calls=0
globalThis.fetch=async()=>{calls++;throw Error("Network disabled")}
const {session}=await import("./graph.mjs")
const workspaces=["coordinator","design","coding","testing","privacy","delivery"]
async function exercise(scenario,decisions,expected,restore=false){
  const run=session(scenario)
  let ticket=await run.start()
  for(const [action,decision] of decisions){
    assert.equal(ticket.action,action)
    assert.equal(await run.hasCheckpoint(),true)
    if(restore)assert.deepEqual(await run.recover(),ticket)
    ticket=await run.resume(ticket,decision)
  }
  assert.equal(ticket.outcome,expected)
  assert.equal(await run.hasCheckpoint(),false)
  assert.throws(()=>run.start(),/closed/)
  return ticket
}
const standard=[["documents",true],["design",true]]
test("six workspaces with in-memory recovery at every pause",async()=>{
  const result=await exercise("clean",[...standard,["delivery",true]],"ready",true)
  assert.deepEqual(result.trail,workspaces)
  assert.equal(result.steps,27)
  assert.equal(result.issues,0)
})
test("one approved repair rebuilds and retests the revision",async()=>{
  const result=await exercise("broken",[...standard,["repair",true],["delivery",true]],"ready",true)
  assert.deepEqual(result.trail,[...workspaces.slice(0,4),"correction",...workspaces.slice(2)])
  assert.equal(result.revision,2)
  assert.equal(result.steps,27)
})
test("repeated failure stops after one correction",async()=>{
  const result=await exercise("repeat",[...standard,["repair",true]],"blocked")
  assert.equal(result.trail.at(-1),"testing")
  assert.equal(result.revision,2)
})
test("privacy finding blocks the delivery prompt",async()=>{
  const result=await exercise("privacy",standard,"blocked")
  assert.equal(result.issues,1)
  assert.equal(result.trail.at(-1),"privacy")
})
for(const [action,prefix] of [["documents",[]],["design",standard.slice(0,1)],["repair",standard],["delivery",standard]]){
  test("declining "+action+" stops and removes the checkpoint",async()=>{
    const result=await exercise(action==="repair"?"broken":"clean",[...prefix,[action,false]],"declined")
    assert.equal(result.trail.at(-1),({documents:"coordinator",repair:"correction"})[action]??action)
  })
}
test("parallel runs reject foreign, stale, mutated and duplicate decisions",async()=>{
  const a=session(),b=session()
  const [first,other]=await Promise.all([a.start(),b.start()])
  for(const invalid of [other,{...first,revision:2},{...first,action:"delivery"},null])
    assert.throws(()=>a.resume(invalid,true),/Invalid/)
  assert.throws(()=>a.resume(first,"yes"),/Invalid/)
  const running=a.resume(first,true)
  assert.throws(()=>a.resume(first,true),/busy/)
  const next=await running
  assert.throws(()=>a.resume(first,true),/Invalid/)
  assert.equal(next.action,"design")
  await a.cancel()
  assert.equal(await a.hasCheckpoint(),false)
  assert.deepEqual(await b.recover(),other)
  await b.cancel()
  assert.equal(await b.hasCheckpoint(),false)
})
test("only known samples can run and no fetch was attempted",()=>{
  assert.throws(()=>session("private"),/Unknown/)
  assert.equal(calls,0)
})
