import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import vm from "node:vm"
const ctx=vm.createContext({Blob},{codeGeneration:{strings:false,wasm:false}})
for(const name of ["acorn.min","builder","testing","privacy","delivery","repair"])
  vm.runInContext(readFileSync("preview/"+name+".js","utf8"),ctx)
const design={brand:"Fictional library",accent:"teal",screens:["list","detail","success"].map((layout,i)=>({layout,title:layout,action:i===1?"Check out":"Next",items:["A","B"],next:(i+1)%3}))}
const device=ctx.projectSource(design)
const memory=ctx.projectSource(design,true)
const brief="A three screen library. Three screens. Keep loans in memory until reload. No external services."
const req={brief,docs:["Private draft text. Database: localStorage. Use script.js."]}
const check=ctx.deliveryChecks(device,design,req)
assert.equal(check.blocks,1)
assert(check.issues.some(i=>i.title==="Document filenames differ"))
assert(check.issues.some(i=>i.title==="Storage description differs"))
const prompt=ctx.repairInstruction("app.js",brief,check.issues)
assert(prompt.includes("Reset state on reload")&&!prompt.includes("Private draft text")&&!prompt.includes("script.js"))
assert.equal(ctx.repairInstruction("index.html",brief),"")
assert(ctx.repairInstruction("rules.js","x".repeat(2000)).length<=1500)
const fix=ctx.compareRepair(device,design,req,"app.js",memory["app.js"])
assert(fix.allowed&&fix.text.includes("1 → 0"))
assert(!ctx.compareRepair(memory,design,req,"app.js",device["app.js"]).allowed)
assert(!ctx.compareRepair(memory,design,req,"app.js",memory["app.js"]).allowed)
const blocked=(file,value)=>assert(!ctx.compareRepair(memory,design,req,file,value).allowed)
blocked("app.js","const invalid = ;")
blocked("style.css","body{")
blocked("rules.js","function decide(input){return {allowed:true,message:''}}")
blocked("app.js",memory["app.js"]+"\nfetch('https://example.invalid/')")
blocked("app.js",memory["app.js"]+"\nconst apiKey='fake_demo_only'")
const wrong=ctx.deliveryChecks(memory,design,{brief:"Four screens"})
assert(wrong.issues.some(i=>i.title==="Screen count differs"))
const broken={...memory,"style.css":"body{"}
assert(ctx.compareRepair(broken,design,req,"style.css",memory["style.css"]).allowed)
assert(!ctx.compareRepair(broken,design,req,"style.css","still{").allowed)
assert(!ctx.unexpected)
console.log("Requirements, redaction, single-file repair comparisons and regression blocking passed")
const documented={brief:"BookNest",docs:["Memory-only. No external services."]}
assert(ctx.deliveryChecks(device,design,documented).issues.some(i=>i.block&&i.title==="Memory-only requirement"))
const online={...memory,"app.js":memory["app.js"]+"\nfetch('https://example.invalid/')"}
assert(ctx.deliveryChecks(online,design,documented).issues.some(i=>i.block&&i.title==="Offline requirement"))
