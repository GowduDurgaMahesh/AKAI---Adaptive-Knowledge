import vm from "node:vm"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
const create=vm.runInNewContext(readFileSync(new URL("./workflow.js",import.meta.url),"utf8")+"\ncreateWorkflow")
function fixture(auto=true,blocks=0){
  const nodes={}
  const el=id=>nodes[id]??={value:"",checked:false,click(){if(!this.disabled)this.onclick?.()},focus(){}}
  const state={reviewPending:true,docs:true,view:"documents"}
  const designer={value:{},approved:false,revision:1}
  const calls=[]
  const coder={version:1,fillMissing(){calls.push("build")}}
  const runtime={running:false,passed:false,run(){calls.push("run");wf.onRuntime();this.running=true;wf.onRuntime()}}
  const finish=pass=>{runtime.running=false;runtime.passed=pass;wf.onRuntime()}
  el("runtimeStop").onclick=()=>finish(false)
  const wf=create(el,{state:()=>state,designer,coder,runtime,
    tester:{run(){calls.push("static");return [{state:"Pass"}]}},
    privacy:{run(){calls.push("privacy");return {rows:[],checked:4}}},
    delivery:{run(){calls.push("delivery");return {blocks,issues:Array(blocks),passed:22,total:22}}},
    open(view){state.view=view;wf.sync()},refresh(){wf.sync()},sendBrief(){assert.fail("unexpected AI request")}})
  el("flowAuto").checked=auto
  wf.sync();el("flowStart").click()
  wf.onApproval();assert.deepEqual(calls,[])
  const review=()=>{state.reviewPending=false;wf.onReviewed()}
  const approve=()=>{designer.approved=true;wf.onApproval()}
  return {el,wf,coder,state,designer,review,approve,finish,calls,runtime}
}
for(const mode of ["pass","fail","pause","stale","leave","reset","unsupported"]){
  const f=fixture()
  f.review();assert.equal(f.state.view,"design");assert.equal(f.calls.length,0)
  if(mode==="unsupported")f.runtime.run=()=>{f.calls.push("run");f.finish(false)}
  f.approve()
  assert.deepEqual(f.calls,["build","static","privacy","delivery","run"])
  assert.equal(f.state.view,"testing")
  if(mode==="pause"){
    f.el("flowPause").click();assert.equal(f.runtime.running,false)
    assert.equal(f.wf.active,false);f.el("flowStart").click();assert.equal(f.runtime.running,true)
  }
  if(mode==="reset"){f.wf.reset();assert.equal(f.el("flowAuto").checked,false)}
  if(mode==="stale"){f.coder.version++;f.wf.sync();assert.equal(f.runtime.running,false)}
  if(mode==="leave")f.state.view="code"
  f.finish(!["fail","unsupported"].includes(mode))
  assert.equal(f.state.view,["pass","pause"].includes(mode)?"delivery":mode==="leave"?"code":"testing")
  if(["fail","unsupported"].includes(mode))assert.equal(f.el("flowTitle").textContent,"Flow needs attention")
}
for(const mode of ["manual","blocked","proposal","AI"]){
  const f=fixture(mode!=="manual",Number(mode==="blocked"))
  if(mode==="AI"){
    f.designer.value=null;f.el("goal").value="Sample";f.review();f.wf.sync()
    assert.equal(f.el("flowNext").disabled,true);assert.equal(f.calls.length,0);continue
  }
  f.review()
  if(mode==="manual")assert.equal(f.state.view,"documents")
  if(mode==="proposal")f.coder.pending=true
  f.approve()
  assert.equal(f.calls.includes("run"),false)
  assert.equal(f.calls.length,mode==="proposal"?0:4)
}
console.log("11 workflow scenarios passed")
{
  const f=fixture()
  const log=()=>f.el("flowEvents").textContent
  f.el("goal").value="PRIVATE_FIXTURE"
  f.review();f.approve();f.finish(true)
  assert.match(log().split("\n")[0],/Local test passed/)
  assert.match(log(),/Design approved/)
  assert.doesNotMatch(log(),/PRIVATE_FIXTURE/)
  for(let i=0;i<8;i++){f.el("flowPause").click();f.el("flowStart").click()}
  assert.equal(log().split("\n").length,12)
  f.el("flowClear").click()
  assert.equal(log(),"");assert.equal(f.wf.active,true)
  f.el("flowPause").click()
  assert.match(log(),/paused/)
  f.wf.reset()
  assert.equal(log(),"");assert.equal(f.el("flowHistory").hidden,true)
}
for(const blocked of [0,1]){
  const f=fixture(true,blocked)
  f.review();f.approve()
  if(!blocked)f.finish(false)
  assert.match(f.el("flowEvents").textContent,blocked?/Delivery blocked/:/did not pass/)
}
console.log("Workflow history ordering, privacy, limit, clearing, reset and failure checks passed")
for(const [issue,target] of Object.entries({custom:"code",files:"code",rules:"code",design:"design",coverage:"design",proposal:"testing",interaction:"testing",unavailable:"testing",timeout:"retry",incomplete:"retry",stopped:"retry"})){
  const f=fixture()
  f.review();f.approve();f.runtime.issue=issue;f.finish(false)
  assert.equal(f.el("flowGuide").hidden,false)
  f.state.busy=true;f.wf.sync();f.el("flowRecover").click()
  assert.equal(f.calls.length,5)
  f.state.busy=false;f.wf.sync();f.el("flowRecover").click()
  if(target==="retry"){
    f.el("flowRecover").click()
    assert.equal(f.calls.length,6)
    assert.equal(f.runtime.running,true)
    f.runtime.issue="";f.finish(true)
    assert.equal(f.state.view,"delivery")
    assert.equal(f.el("flowGuide").hidden,true)
  }else{
    assert.equal(f.calls.length,5)
    assert.equal(f.state.view,target)
  }
  f.coder.version++;f.wf.sync()
  assert.equal(f.el("flowGuide").hidden,true)
  assert.equal(f.el("flowAdvice").textContent,"")
}
const blocked=fixture(true,1)
blocked.review();blocked.approve()
assert.match(blocked.el("flowRecover").textContent,/blockers/)
assert(!blocked.calls.includes("run"))
const loadRuntime=vm.runInNewContext(readFileSync(new URL("./runtime.js",import.meta.url),"utf8")+"\ncreateRuntime")
const nodes={},node=id=>nodes[id]??={replaceChildren(){}}
const coder={version:1,snapshot(){return {}}}
const runtime=loadRuntime(node,{approved:true,value:{screens:[]}},coder,()=>false,()=>{})
runtime.run()
assert.equal(runtime.issue,"design")
coder.version++;runtime.sync()
assert.equal(runtime.issue,"")
console.log("Recovery routing, busy guard, single retry, stale guidance, blockers and runtime reset passed")
