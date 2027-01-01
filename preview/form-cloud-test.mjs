// Node 24, Playwright, Chromium, @electric-sql/pglite. No external requests.
import {createRequire} from "node:module"
import {readFileSync} from "node:fs"
import assert from "node:assert/strict"
const require=createRequire(import.meta.url)
const {chromium}=require("playwright"),{PGlite}=require("@electric-sql/pglite")
const read=f=>readFileSync(new URL(f,import.meta.url),"utf8")
const html=read("index.html")
const db=new PGlite()
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--disable-gpu"]})
try{
  const page=await browser.newPage({offline:true})
  page.setDefaultTimeout(4000)
  await page.setContent(html.slice(html.indexOf('<details id="formCloud"'),html.indexOf('<details><summary>Build a local workflow')))
  for(const file of ["builder.js","tracker.js","form-cloud.js"])await page.addScriptTag({content:read(file)})
  const check=read("check.js")
  await page.addScriptTag({content:check.slice(check.indexOf("  function chatFlow("),check.indexOf("  function flowOutline("))})
  await page.evaluate(()=>{
    const value=chatFlow("Create a feedback form with name and rating. Sync responses with Supabase.").design
    if(!value.direction.includes("Supabase export requested."))throw Error("brief")
    value.screens[0].note="private note"
    window.d={value,approved:false,validate:()=>""}
    document.querySelector("#formCloud").hidden=false
    setupCloudForm(id=>document.getElementById(id),d,()=>false)
  })
  await page.click("#formCloud summary")
  const ref="abcdefghijklmnopqrst",key="sb_publishable_fictional_sample_only"
  await page.fill("#formSlug","desk")
  await page.fill("#formRef",ref)
  await page.fill("#formKey","invalid")
  await page.click("#formHTML")
  assert.equal(await page.innerText("#formExportStatus"),"")
  await page.evaluate(()=>d.approved=true)
  await page.click("#formHTML")
  assert.match(await page.innerText("#formExportStatus"),/publishable/)
  await page.fill("#formKey",key)
  async function download(id){
    const [d]=await Promise.all([page.waitForEvent("download"),page.click(id)])
    return readFileSync(await d.path(),"utf8")
  }
  const sql=await download("#formSQL"),app=await download("#formHTML")
  assert(!app.includes("private note"))
  assert(!app.includes("indexedDB"))
  assert.match(sql,/jsonb_array_length\(records\)<=100/)
  let patches=0
  const ids=[1,2,3].map(n=>"00000000-0000-4000-8000-00000000000"+n)
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$select current_setting('app.uid')::uuid$$;
    grant usage on schema auth to authenticated;
    grant usage on schema public to anon,authenticated;`)
  await db.exec(sql)
  for(const id of ids)await db.query("insert into auth.users values($1)",[id])
  for(const id of ids.slice(0,2))await db.query("insert into akai_form_desk(owner_id) values($1)",[id])
  const asUser=(id,text,params=[])=>db.transaction(async tx=>{
    await tx.exec("set local role "+(id?"authenticated":"anon"))
    if(id)await tx.query("select set_config('app.uid',$1,true)",[id])
    return (await tx.query(text,params)).rows
  })
  await assert.rejects(asUser(null,"select * from akai_form_desk"),/permission denied/)
  await assert.rejects(asUser(ids[2],"insert into akai_form_desk(owner_id) values($1)",[ids[2]]),/permission denied/)
  await assert.rejects(asUser(ids[0],"update akai_form_desk set enabled=false"),/permission denied/)
  assert.deepEqual(await asUser(ids[0],"update akai_form_desk set records='[]' where owner_id=$1 returning version",[ids[1]]),[])
  const errors=[],origin="https://tracker.invalid"
  async function open(width){
    const p=await browser.newPage({viewport:{width,height:800},serviceWorkers:"block"})
    p.setDefaultTimeout(4000)
    p.on("pageerror",e=>errors.push(e.message))
    p.on("dialog",d=>d.accept())
    await p.route("**/*",async route=>{
      const req=route.request(),url=new URL(req.url())
      if(url.origin===origin&&url.pathname==="/")return route.fulfill({contentType:"text/html",body:app})
      const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"apikey,authorization,content-type,prefer","Access-Control-Allow-Methods":"GET,POST,PATCH,OPTIONS"}
      const send=(json,status=200)=>route.fulfill({headers,json,status})
      try{
        assert.equal(url.origin,"https://"+ref+".supabase.co")
        if(req.method()==="OPTIONS")return route.fulfill({headers,status:204})
        assert.equal(req.headers().apikey,key)
        if(url.pathname==="/auth/v1/token"){
          assert.equal(url.search,"?grant_type=password")
          const {email,password}=req.postDataJSON()
          const id=ids[Number(email[0])]
          if(!id||password!=="fictional")return send({},400)
          return send({access_token:id,expires_in:3600})
        }
        const id=req.headers().authorization?.slice(7)
        assert(ids.includes(id))
        if(url.pathname==="/auth/v1/logout")return send({})
        assert.equal(url.pathname,"/rest/v1/akai_form_desk")
        if(req.method()==="GET")return send(await asUser(id,"select version,records from akai_form_desk"))
        assert.equal(req.method(),"PATCH")
        patches++
        assert.equal(req.headers().prefer,"return=representation")
        const version=url.searchParams.get("version")
        assert.match(version,/^eq\.\d+$/)
        return send(await asUser(id,"update akai_form_desk set records=$1 where version=$2 returning version",[JSON.stringify(req.postDataJSON().records),Number(version.slice(3))]))
      }catch(e){errors.push(e.message);return send({},500)}
    })
    await p.goto(origin)
    return p
  }
  async function login(p,i,pass="fictional",allowed=true){
    await p.fill("#email",i+"@example.invalid")
    await p.fill("#password",pass)
    await p.click("#enter")
    if(allowed)await p.locator("#exit").waitFor()
    else await p.getByText(/No active invitation|Check your sign-in/).waitFor()
    assert.equal(await p.isVisible("#exit"),allowed)
  }
  const one=await open(360),two=await open(1280),other=await open(360)
  await login(one,2,"fictional",false)
  await login(one,0);await login(two,0);await login(other,1)
  async function submit(p,label){
    await p.getByLabel("Name").fill(label);await p.getByLabel("Rating").fill("4")
    await p.click("#app .primary");await p.click(".submitResponse")
  }
  await submit(one,"First")
  await one.getByText("Saved to your account.").waitFor()
  await submit(two,"Second")
  await two.getByText(/unconfirmed/).waitFor()
  assert.match(await two.innerText("#app"),/Second/)
  await two.click(".viewResponses")
  await two.getByText("1 of 100 responses").waitFor()
  await two.click(".submitResponse")
  await two.getByText("Saved to your account.").waitFor()
  await one.click(".viewResponses")
  await one.getByText("2 of 100 responses").waitFor()
  assert.match(await one.textContent(".responses"),/Second/)
  await other.click(".viewResponses")
  await other.getByText("0 of 100 responses").waitFor()
  await one.locator(".responses summary").first().click()
  await one.locator(".removeResponse").first().click()
  await one.getByText("Response deleted.").waitFor()
  assert.equal(patches,4) // Two adds, one rejected stale write, one deletion.
  await two.click("#exit")
  assert.equal(await two.textContent("#app"),"")
  await login(two,0)
  await two.click(".viewResponses")
  await two.getByText("1 of 100 responses").waitFor()
  await db.query("update akai_form_desk set enabled=false where owner_id=$1",[ids[0]])
  await two.click(".viewResponses")
  await two.getByText(/No active invitation/).waitFor()
  assert.equal(await two.textContent("#app"),"")
  assert.deepEqual(errors,[])
  console.log("Form export, local PostgreSQL access policies, invitation, two-device conflict, refresh, delete and suspension passed")
}finally{await browser.close();await db.close()}
