import assert from "node:assert/strict"
import vm from "node:vm"
import {readFileSync} from "node:fs"
const src=readFileSync("preview/learning.js","utf8")
assert(!/\b(fetch\s*\(|localStorage|sessionStorage|innerHTML|eval\s*\(|indexedDB)/.test(src))
const train=vm.runInNewContext(src+"\ntrainGuideRouter")
const sql={id:"isolation",title:"SQLite transaction isolation",topic:"Concurrent reservations",question:"Can two customers reserve one unit?",excerpt:"SQLite serializes writes. Only one writer can run at a time. Multiple writers must take turns."}
const py={id:"unittest-3.12",title:"Python tests",topic:"Regression testing",question:"Which cases are needed?",excerpt:"A TestCase can be added to a test suite."}
const model=train([sql,py])
assert(model.enabled)
assert.equal(model.results.length,5)
assert(model.after>model.before)
assert.equal(model.route("writers"),sql)
assert.equal(model.route("TestCase"),py)
assert.equal(model.route("guitar"),null)
assert.equal(model.route(""),null)
assert.equal(train([]),null)
assert.equal(train([{...sql,id:"unknown"}]),null)
assert.equal(train([{...sql,excerpt:""}]),null)
assert.equal(train([sql]).route("TestCase"),null)
const weak=train([sql,py].map(row=>({...row,excerpt:"unrelated"})))
assert(!weak.enabled)
assert.equal(weak.rounds,3)
assert.equal(weak.route("unrelated"),null)
const tie=train([sql,py].map(row=>({...row,title:"Same",topic:"Same",question:"Same",excerpt:"Same"})))
assert.equal(tie.route("same"),null)
assert.equal(train([py,sql]).after,model.after)
console.log("Routing gain, adaptation, scope, ties, fallback and rejection passed")
