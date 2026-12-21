import {readFileSync} from "node:fs"
import vm from "node:vm"
import assert from "node:assert/strict"
const read=name=>readFileSync(new URL(name,import.meta.url),"utf8")
const source=read("akai-core.js")+"\n;akaiCore"
const core=vm.runInNewContext(source)
assert(core)
assert.equal(vm.runInNewContext(source,{WebAssembly:undefined}),null)
function combinations(n,verify){
  for(let mask=0;mask<2**n;mask++)verify(...Array.from({length:n},(_,i)=>!!(mask&(1<<i))))
}
combinations(12,(empty,review,design,approved,stale,proposal,current,brief,outdated,accepted,docs,plan)=>{
  const expected=empty?"incomplete":review?"review":design?
    (!approved?"approve":stale||proposal?"resolve":current?"results":"local"):
    !brief?"brief":outdated&&!accepted?"changed":docs?"design":plan?"documents":"plan"
  assert.equal(core.stage(empty,review,design,approved,stale,proposal,current,brief,outdated,accepted,docs,plan),expected)
})
combinations(6,(locked,checked,blocks,running,passed,consent)=>{
  const actions=core.releaseActions(locked,checked,blocks,running,passed,consent)
  const ok=!locked&&checked&&!blocks
  assert.equal(!!(actions&1),ok&&!running)
  assert.equal(!!(actions&2),ok&&!running&&passed)
  assert.equal(!!(actions&4),ok&&!running&&passed&&consent)
  assert.equal(!!(actions&8),ok)
})
combinations(4,(active,locked,ai,consent)=>assert.equal(!!core.canAdvance(active,locked,ai,consent),active&&!locked&&(!ai||consent)))
combinations(5,(active,auto,current,blocks,running)=>assert.equal(!!core.canTest(active,auto,current,blocks,running),active&&auto&&current&&!blocks&&!running))
combinations(3,(approved,stale,pending)=>assert.equal(core.releaseReason(approved,stale,pending),!approved?1:stale?2:pending?3:0))
for(let n=0;n<=7;n++)for(let r=0;r<=7;r++)for(const blank of [true,false])
  assert.equal(core.reviewBlocked(n,r,blank),n!==0&&(n!==6||r!==6||blank))
console.log("Rust/Wasm: 4096 stage combinations, release controls, review, automation and consent passed")
for(let limit=1;limit<=99;limit++){
  const trial=core.quantityTrial(limit,100)
  assert.equal(trial.stock,limit+1)
  assert.equal(trial.quantity,limit+1)
  assert.equal(trial.passed,10302-(100-limit)*(101-limit)/2)
  assert.equal(core.quantityTrial(limit,limit).passed,10302)
}
for(const schedule of [3,5,6,9,10,12]){
  assert.deepEqual(Array.from(core.reservation(1,schedule,false,true)),[1,0,2])
  assert.deepEqual(Array.from(core.reservation(1,schedule,true,true)),[2,0,1])
}
assert.throws(()=>core.reservation(1,0,false,true))
const elements={start:{},theme:{},message:{}}
await vm.runInNewContext(read("check.js"),{
  WebAssembly:undefined,window:{},document:{getElementById:id=>elements[id]},
  location:{origin:"http://localhost:5173",pathname:"/auth/callback",search:""},
  URLSearchParams,sessionStorage:{removeItem(){}},history:{replaceState(){}}
})
assert.equal(elements.start.disabled,true)
assert.match(elements.message.textContent,/WebAssembly/)
