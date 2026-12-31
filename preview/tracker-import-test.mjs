// Node 24 and Chromium. All API calls are intercepted in the child process.
import {createRequire} from "node:module"
import {readFileSync,writeFileSync,mkdtempSync,rmSync,existsSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {spawnSync} from "node:child_process"
import assert from "node:assert/strict"
const {chromium}=createRequire(import.meta.url)("playwright")
const read=f=>readFileSync(new URL(f,import.meta.url),"utf8")
const html=read("index.html"),css=html.split('<style id="trackerStyles">')[1].split('</style>')[0]
const panel=html.slice(html.indexOf('<details class="taskCard" id="trackerPanel"'),html.indexOf('<details class="taskCard"><summary>Interpret a rulebook'))
const folder=mkdtempSync(join(tmpdir(),"akai-import-"))
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--disable-gpu"]})
try{
  const page=await browser.newPage({offline:true,viewport:{width:360,height:800}})
  page.setDefaultTimeout(4000)
  await page.setContent('<style id="trackerStyles">'+css+'</style>'+panel)
  await page.addScriptTag({content:read("tracker.js")})
  await page.evaluate(()=>{createTracker(id=>document.getElementById(id))})
  await page.click("#trackerPanel > summary")
  await page.fill("#trackerBrief","Build a tracker called Orders with fields: Item:text, Price:money")
  for(const id of ["#trackerPlan","#trackerBuild","#trackerAPI > summary"])await page.click(id)
  await page.fill("#trackerEndpoint","https://shop.example.org/catalog")
  await page.fill("#trackerCollection","items")
  const token="demo-credential-only"
  writeFileSync(join(folder,"fixture.mjs"),`
    import assert from "node:assert/strict"
    const token=process.env.AKAI_IMPORT_TOKEN
    let calls=0
    process.on("exit",()=>{if(calls!==Number(process.env.CALLS))process.exitCode=9})
    globalThis.fetch=async(url,opts)=>{
      calls++
      try{
        assert.equal(process.env.AKAI_IMPORT_TOKEN,undefined)
        assert.equal(url,"https://shop.example.org/catalog")
        assert.equal(opts.method,"GET")
        assert.equal(opts.body,undefined)
        assert.equal(opts.credentials,"omit")
        assert.equal(opts.redirect,"error")
        assert.deepEqual(opts.headers,process.env.MODE==="api-key"?{"X-API-Key":token}:{Authorization:"Bearer "+token})
      }catch{process.exitCode=9;calls+=100;throw Error()}
      const type=process.env.CASE
      if(type==="network")throw Error(token)
      if(type==="refused")return new Response(token,{status:401})
      if(type==="limited")return new Response(token,{status:429})
      return Response.json({items:[{item:type==="echo"?token:"Sample",price:type==="invalid"?-1:12.34,ignored:token}]})
    }
  `)
  for(const mode of ["bearer","api-key"]){
    await page.selectOption("#trackerAuthMode",mode)
    const [download]=await Promise.all([page.waitForEvent("download"),page.click("#trackerPrivateExport")])
    const code=readFileSync(await download.path(),"utf8")
    assert(!code.includes(token))
    writeFileSync(join(folder,"tracker-import.mjs"),code)
    const test=(name,calls=1,host="shop.example.org",secret=token)=>{
      const filename=mode+"-"+name+".json"
      const result=spawnSync(process.execPath,["--import","./fixture.mjs","tracker-import.mjs",host,filename],
        {cwd:folder,timeout:5000,encoding:"utf8",env:{MODE:mode,CASE:name,CALLS:String(calls),AKAI_IMPORT_TOKEN:secret}})
      assert(![result.stdout,result.stderr].join("").includes(token))
      assert.equal(result.status,name==="ok"?0:1,result.stderr)
      if(name!=="ok"&&name!=="exists")assert(!existsSync(join(folder,filename)))
      return join(folder,filename)
    }
    test("mismatch",0,"other.example.org")
    test("missing",0,"shop.example.org","")
    for(const name of ["network","echo","refused","limited","invalid"])test(name)
    const prior=join(folder,mode+"-exists.json")
    writeFileSync(prior,"original")
    test("exists",0)
    assert.equal(readFileSync(prior,"utf8"),"original")
    const output=test("ok")
    const text=readFileSync(output,"utf8")
    assert(!text.includes(token))
    assert.deepEqual(JSON.parse(text).rows,[["Sample",1234]])
    await page.getByText("Import and export",{exact:true}).click()
    await page.getByLabel("Local CSV or JSON file").setInputFiles(output)
    await page.getByText(/Incoming 1/).waitFor()
    await page.getByText("Import and export",{exact:true}).click()
    console.log(mode,"credential scope, failures, mapping and preview passed")
  }
}finally{await browser.close();rmSync(folder,{recursive:true,force:true})}
