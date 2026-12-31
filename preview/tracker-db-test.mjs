// Exercise actual downloads and the generated database with temporary fictional rows.
import {createRequire} from "node:module"
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {spawnSync} from "node:child_process"
import {DatabaseSync} from "node:sqlite"
import assert from "node:assert/strict"
const {chromium}=createRequire(import.meta.url)("playwright")
const folder=mkdtempSync(join(tmpdir(),"akai-version-"))
const read=f=>readFileSync(new URL(f,import.meta.url),"utf8")
const html=read("index.html")
const panel=html.slice(html.indexOf('<details class="taskCard" id="trackerPanel"'),html.indexOf('<details class="taskCard"><summary>Interpret a rulebook'))
const css=html.split('<style id="trackerStyles">')[1].split('</style>')[0]
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--disable-gpu"]})
try{
  const page=await browser.newPage({offline:true,viewport:{width:360,height:780}})
  page.setDefaultTimeout(4000)
  const errors=[]
  page.on("pageerror",e=>errors.push(e.message))
  await page.setContent('<style id="trackerStyles">'+css+'</style>'+panel)
  await page.addScriptTag({content:read("tracker.js")})
  await page.evaluate(()=>{createTracker(id=>document.getElementById(id))})
  await page.click("#trackerPanel > summary")
  await page.fill("#trackerBrief","Build a tracker called Print Desk with fields: Order:text, Copies:count, Charge:money, Due:date, Paid:check")
  await page.click("#trackerPlan")
  await page.click("#trackerBuild")
  const click=name=>page.getByRole("button",{name,exact:true}).click()
  const download=async label=>{
    const [d]=await Promise.all([page.waitForEvent("download"),click(label)])
    await d.saveAs(join(folder,d.suggestedFilename()))
  }
  await click("New record")
  const inputs=page.locator("#trackerRoot form input")
  for(const [i,v] of ["Fictional Ω 台","12","17.35","2028-02-29"].entries())await inputs.nth(i).fill(v)
  await inputs.nth(4).check()
  await click("Add record")
  await page.getByText("Import and export",{exact:true}).click()
  await click("Export JSON")
  await download("Download file")
  await page.getByText("Save and restore versions with SQLite",{exact:true}).click()
  await download("Download tracker-db.mjs")
  const source=readFileSync(join(folder,"tracker-db.mjs"),"utf8")
  assert(!source.includes("Fictional"))
  const load=f=>JSON.parse(readFileSync(join(folder,f),"utf8"))
  const sample=load("tracker.json")
  assert.deepEqual(sample.rows,[["Fictional Ω 台",12,1735,"2028-02-29",true]])
  const run=(ok,...args)=>{
    const p=spawnSync(process.execPath,["tracker-db.mjs",...args],{cwd:folder,encoding:"utf8",timeout:5000})
    assert.equal(p.status,ok?0:1,p.stderr)
    return ok?p.stdout:p.stderr
  }
  const save=(ok,data)=>{
    writeFileSync(join(folder,"next.json"),JSON.stringify(data))
    return run(ok,"save","next.json")
  }
  run(true,"init")
  run(true,"save","tracker.json")
  run(false,"init")
  assert.match(save(true,sample),/Unchanged/)
  const changed={...sample,rows:[...sample.rows,["Sample B",0,0,"",false]]}
  save(true,changed)
  save(false,{...sample,spec:{...sample.spec,name:"Other"}})
  save(false,{...sample,rows:[["Bad",1,250,"2026-02-29",true]]})
  save(false,{...sample,rows:Array(501).fill(sample.rows[0])})
  run(false,"restore","3","new.json")
  run(false,"restore","2","tracker.json")
  assert.deepEqual(load("tracker.json"),sample)
  const db=new DatabaseSync(join(folder,"tracker.sqlite"))
  db.exec("CREATE TRIGGER stop_insert BEFORE INSERT ON records WHEN NEW.position=1 BEGIN SELECT RAISE(ABORT,'fixture rollback'); END")
  assert.match(save(false,{...sample,rows:changed.rows.slice().reverse()}),/fixture rollback/)
  assert.equal(db.prepare("SELECT count(*) AS n FROM records").get().n,3)
  assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check,"ok")
  db.close()
  assert.deepEqual(JSON.parse(run(true,"list")).map(v=>v.id),[2,1])
  run(true,"restore","2","second.json")
  assert.deepEqual(load("second.json"),changed)
  run(true,"restore","1","first.json")
  assert.deepEqual(load("first.json"),sample)
  await page.getByLabel("Local CSV or JSON file").setInputFiles(join(folder,"first.json"))
  await page.getByText(/Incoming 1/).waitFor()
  page.once("dialog",d=>d.accept())
  await click("Replace records")
  await page.getByText(/Import complete/).waitFor()
  assert.deepEqual(errors,[])
  console.log("Browser JSON → SQLite → tracker passed. History, duplicate, rollback, integrity and overwrite checks passed.")
}finally{await browser.close();rmSync(folder,{recursive:true,force:true})}
