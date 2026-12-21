import assert from "node:assert/strict"
import vm from "node:vm"
import {readFileSync} from "node:fs"
const src=readFileSync("preview/synthesis.js","utf8")
assert(!/\b(fetch\s*\(|localStorage|sessionStorage|innerHTML|eval\s*\(|indexedDB|Function\s*\()/.test(src))
const solve=vm.runInNewContext(readFileSync("preview/akai-core.js","utf8")+"\n;"+src+"\nsynthesizeRule")
for(const [kind,bad] of [
 ["fetch",""],["fetch","[accept 200,200]"],["fetch","[accept 200] [retry 200]"],
 ["fetch","[accept 200] [retry 600]"],["fetch","[accept 200] [accept 201]"],
 ["fetch","[accept 200,301]"],["fetch","[accept 200] [retry 429,]"],
 ["isolation","[limit 0]"],["isolation","[limit 1,2]"],["isolation","[limit 2] [limit 4]"],
 ["isolation","[limit 100]"],["isolation","[limit 3.5]"],["isolation","[limit 3] [other]"],
 ["isolation","[limit 3] [limit"],["isolation","[limit 3);alert(1)]"]
])assert.throws(()=>solve(kind,bad))
for(const cap of [1,3,7,25,99]){
 const result=solve("isolation","BookNest [limit "+cap+"]")
 assert.equal(result.steps.length,2)
 const run=vm.runInNewContext(result.source+"\ncanReserve")
 for(let stock=0;stock<=102;stock++)for(let n=0;n<=105;n++)
   assert.equal(run(stock,n),n>0&&n<=cap&&n<=stock)
 for(const x of [-1,1.5,null,"3",NaN,Infinity,Number.MAX_SAFE_INTEGER+1]){
   assert.equal(run(x,1),false);assert.equal(run(10,x),false)
 }
}
for(const [accept,retry] of [[[200,201,204],[429,503]],[[299],[]],[[202,203,204,299],[400,401,599]]]){
 const policy="HTTP [accept "+accept+"]"+(retry.length?" [retry "+retry+"]":"")
 const result=solve("fetch",policy)
 assert.equal(result.steps.length,retry.length?3:2)
 for(let i=1;i<result.steps.length;i++)assert(result.steps[i].passed>result.steps[i-1].passed)
 const run=vm.runInNewContext(result.source+"\nclassifyStatus")
 for(let n=0;n<=700;n++)
   assert.equal(run(n),accept.includes(n)?"accept":retry.includes(n)?"retry":"reject")
 for(const x of [200.5,null,"200",NaN,Infinity])assert.equal(run(x),"reject")
}
for(const kind of ["isolation","fetch"]){
 const r=solve(kind,"BookNest [limit 3] [accept 200,201,204] [retry 429,503]")
 console.log(kind,r.steps.map(s=>s.passed+"/"+s.total).join(" → "))
}
