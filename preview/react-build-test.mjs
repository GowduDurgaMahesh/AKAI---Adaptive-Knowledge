import assert from "node:assert/strict"
import {mkdtempSync,readFileSync,writeFileSync,readdirSync,rmSync} from "node:fs"
import {join,resolve} from "node:path"
import {tmpdir} from "node:os"
import {spawnSync} from "node:child_process"
import {createRequire} from "node:module"
const {chromium}=createRequire(import.meta.url)("playwright")
const root=mkdtempSync(join(tmpdir(),"akai-react-"))
const tools=resolve(process.env.AKAI_TOOLS||"preview")
const runner=join(root,"akai-runner.mjs")
import {copyFileSync,symlinkSync} from "node:fs"
copyFileSync("preview/akai-runner.mjs",runner)
symlinkSync(join(tools,"node_modules"),join(root,"node_modules"),"junction")
const fixture={"format":"akai-build-1","entry":"src/App.tsx","files":[{"path":"src/App.tsx","text":"import {useState} from 'react';import './a.css';import {add} from './add';export default function App(){const [n,set]=useState(0);return <button onClick={()=>set(add(n))}>{n}</button>}"},{"path":"src/a.css","text":"button{color:red}"},{"path":"src/add.ts","text":"export function add(n:number){return n+1}"},{"path":"src/add.test.ts","text":"import {add} from './add';Deno.test('add',()=>{if(add(0)!==1)throw Error()})"}]}

const result=(extra=[],entry=fixture.entry)=>{
  const data={...fixture,entry,files:[...fixture.files,...extra]}
  const cwd=mkdtempSync(join(root,"build-"))
  writeFileSync(join(cwd,"test.json"),JSON.stringify(data))
  const run=spawnSync(process.execPath,[runner,"--site","test.json"],{cwd,encoding:"utf8",timeout:40000})
  const name=readdirSync(cwd).find(f=>f.startsWith("AKAI-site-"))
  const report=readdirSync(cwd).find(f=>f.startsWith("AKAI-result-"))
  assert(report,run.stderr)
  return {site:name&&join(cwd,name),report:JSON.parse(readFileSync(join(cwd,report))),status:run.status}
}
try{
  const good=result()
  assert.equal(good.status,0,JSON.stringify(good.report))
  assert.equal(good.report.types,"passed")
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--disable-gpu"]})
  try{
    for(const width of [360,1280]){
      const page=await browser.newPage({viewport:{width,height:800}})
      const external=[],errors=[]
      page.on("pageerror",e=>errors.push(e.message))
      await page.route("**/*",route=>{
        const url=new URL(route.request().url())
        if(url.origin==="https://fixture.invalid"&&["/index.html","/app.js","/app.css"].includes(url.pathname))
          return route.fulfill({path:join(good.site,url.pathname.slice(1))})
        external.push(url.href)
        return route.abort()
      })
      await page.goto("https://fixture.invalid/index.html")
      const button=page.getByRole("button")
      assert.equal(await button.textContent({timeout:5000}),"0")
      await button.click()
      assert.equal(await button.textContent(),"1")
      assert.equal(await button.evaluate(b=>getComputedStyle(b).color),"rgb(255, 0, 0)")
      assert.deepEqual([external,errors],[[],[]])
      await page.close()
    }
  }finally{await browser.close()}
  for(const [text,stage] of [
    ['import x from "unselected";export default function App(){return <div>{x}</div>}',"build"],
    ['export default function App(){throw Error("fixture")}',"startup"]
  ]){
    const bad=result([{path:"Bad.jsx",text}],"Bad.jsx")
    assert.equal(bad.report[stage],"failed")
    assert(!bad.site)
  }
  const broken=result([{path:"extra.test.ts",text:'Deno.test("failure",()=>{throw Error()})'}])
  assert.equal(broken.report.tests,"failed")
  assert(!broken.site)
  console.log("React production bundle, TypeScript, style, interactive counter at two widths and three blocked builds passed")
}finally{rmSync(root,{recursive:true,force:true})}
