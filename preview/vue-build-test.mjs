import assert from "node:assert/strict"
import {mkdtempSync,readFileSync,writeFileSync,readdirSync,rmSync} from "node:fs"
import {join,resolve} from "node:path"
import {tmpdir} from "node:os"
import {spawnSync} from "node:child_process"
import {createRequire} from "node:module"
const {chromium}=createRequire(import.meta.url)("playwright")
const root=mkdtempSync(join(tmpdir(),"akai-vue-"))
const tools=resolve(process.env.AKAI_TOOLS||"preview")
const runner=join(root,"akai-runner.mjs")
import {copyFileSync,symlinkSync} from "node:fs"
copyFileSync("preview/akai-runner.mjs",runner)
symlinkSync(join(tools,"node_modules"),join(root,"node_modules"),"junction")
const fixture={format:"akai-build-1",entry:"src/App.vue",files:[
  {path:"src/App.vue",text:'<script setup>import Counter from "./Counter.vue"</script><template><main><Counter/></main></template>'},
  {path:"src/Counter.vue",text:'<script setup>import {ref} from "vue";import "./a.css";import {add} from "./add.js";const n=ref(0)</script><template><button @click="n=add(n)">{{n}}</button></template>'},
  {path:"src/add.js",text:"export function add(n){return n+1}"},
  {path:"src/a.css",text:"button{color:red}"},
  {path:"src/add.test.js",text:'import {add} from "./add.js";Deno.test("increment",()=>{if(add(0)!==1)throw Error()})'}
]}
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
  assert.equal(good.report.types,"skipped")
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
    ['<script setup>import x from "unselected"</script><template>{{x}}</template>',"build"],
    ['<script setup>throw Error("fixture")</script><template><main>Fixture</main></template>',"startup"]
  ]){
    const bad=result([{path:"Bad.vue",text}],"Bad.vue")
    assert.equal(bad.report[stage],"failed")
    assert(!bad.site)
  }
  const broken=result([{path:"extra.test.js",text:'Deno.test("failure",()=>{throw Error()})'}])
  assert.equal(broken.report.tests,"failed")
  assert(!broken.site)
  console.log("Vue production bundle, nested component, style, interactive counter at two widths and three blocked builds passed")
}finally{rmSync(root,{recursive:true,force:true})}
