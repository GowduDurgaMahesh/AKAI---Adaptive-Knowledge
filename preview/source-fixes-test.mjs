import {readFileSync} from "node:fs"
import {runInNewContext} from "node:vm"
import {createRequire} from "node:module"
import assert from "node:assert/strict"

const acorn=createRequire(import.meta.url)("./acorn.min.js")
const source=readFileSync(new URL("./integrations.js",import.meta.url),"utf8")
const review=runInNewContext(source+"\nreviewSources",{acorn})
function suggestions(text,files=[],partial=false){
  const edits=[]
  review([{text,path:"src/main.js"}],new Set(files),partial,edits)
  return edits.map(e=>e.after)
}
const sample='import "./HOME.js"'
assert.deepEqual(suggestions(sample,["src/Home.js"]),['"./Home.js"'])
assert.deepEqual(suggestions(sample,["src/Home.js","src/home.js"]),[])
assert.deepEqual(suggestions(sample,["src/Home.js"],true),[])
assert.deepEqual(suggestions(sample,["src/HOME.js","src/home.js"]),[])
assert.deepEqual(suggestions('import "./HOME"',["src/home.js","src/home.ts"]),[])
assert.deepEqual(suggestions('import "./HOME"',["src/home.js"]),['"./home"'])
assert.deepEqual(suggestions('const a="foo.lenght"; // typeof foo==="String"\nobj.lenght; typeof x==="array";'),[])
assert.deepEqual(suggestions('const a = ; typeof x==="String"'),[])
assert.deepEqual(suggestions('"Boolean" !== typeof v'),['"boolean"'])
assert.deepEqual(suggestions('["x"].lenght'),["length"])
assert.equal(suggestions("[]"+".lenght; [].lenght".repeat(70)).length,50)
console.log("Source suggestion rules, ambiguous paths, incomplete trees, syntax fallback and edit limits passed")
