// Node 24, Playwright, Chromium, @electric-sql/pglite. No external requests.
import {createRequire} from "node:module"
import {readFileSync} from "node:fs"
import assert from "node:assert/strict"
const require=createRequire(import.meta.url)
const {chromium}=require("playwright"),{PGlite}=require("@electric-sql/pglite")
const read=f=>readFileSync(new URL(f,import.meta.url),"utf8")
const html=read("index.html"),css=html.split('<style id="trackerStyles">')[1].split('</style>')[0]
const panel=html.slice(html.indexOf('<details class="taskCard" id="trackerPanel"'),html.indexOf('<details class="taskCard"><summary>Interpret a rulebook'))
const db=new PGlite()
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--disable-gpu"]})
try{
  const page=await browser.newPage({offline:true})
  page.setDefaultTimeout(4000)
  await page.setContent('<style id="trackerStyles">'+css+'</style>'+panel)
  await page.addScriptTag({content:read("tracker.js")})
  await page.evaluate(()=>{createTracker(id=>document.getElementById(id))})
  await page.click("#trackerPanel > summary")
  await page.fill("#trackerBrief","Build a tracker called Desk with fields: Order:text, Copies:count")
  for(const selector of ["#trackerPlan","#trackerBuild","#trackerCloud > summary"])await page.click(selector)
  const ref="abcdefghijklmnopqrst",key="sb_publishable_fictional_sample_only"
  await page.fill("#trackerSlug","desk")
  await page.fill("#trackerRef",ref)
  await page.fill("#trackerKey","invalid")
  await page.click("#trackerAuth")
  assert.match(await page.innerText("#trackerMessage"),/publishable/)
  await page.fill("#trackerKey",key)
  async function download(id){
    const [d]=await Promise.all([page.waitForEvent("download"),page.click(id)])
    return readFileSync(await d.path(),"utf8")
  }
  const sql=await download("#trackerSQL"),app=await download("#trackerAuth")
  const ids=[1,2,3].map(n=>"00000000-0000-4000-8000-00000000000"+n)
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$select current_setting('app.uid')::uuid$$;
    grant usage on schema auth to authenticated;
    grant usage on schema public to anon,authenticated;`)
  await db.exec(sql)
  for(const id of ids)await db.query("insert into auth.users values($1)",[id])
  for(const id of ids.slice(0,2))await db.query("insert into akai_desk(owner_id) values($1)",[id])
  const asUser=(id,text,params=[])=>db.transaction(async tx=>{
    await tx.exec("set local role "+(id?"authenticated":"anon"))
    if(id)await tx.query("select set_config('app.uid',$1,true)",[id])
    return (await tx.query(text,params)).rows
  })
  await assert.rejects(asUser(null,"select * from akai_desk"),/permission denied/)
  await assert.rejects(asUser(ids[2],"insert into akai_desk(owner_id) values($1)",[ids[2]]),/permission denied/)
  await assert.rejects(asUser(ids[0],"update akai_desk set enabled=false"),/permission denied/)
  assert.deepEqual(await asUser(ids[0],"update akai_desk set records='[]' where owner_id=$1 returning version",[ids[1]]),[])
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
        assert.equal(url.pathname,"/rest/v1/akai_desk")
        if(req.method()==="GET")return send(await asUser(id,"select version,records from akai_desk"))
        assert.equal(req.method(),"PATCH")
        assert.equal(req.headers().prefer,"return=representation")
        const version=url.searchParams.get("version")
        assert.match(version,/^eq\.\d+$/)
        return send(await asUser(id,"update akai_desk set records=$1 where version=$2 returning version",[JSON.stringify(req.postDataJSON().records),Number(version.slice(3))]))
      }catch(e){errors.push(e.message);return send({},500)}
    })
    await p.goto(origin)
    return p
  }
  async function login(p,i,pass="fictional",allowed=true){
    await p.fill("#email",i+"@example.invalid")
    await p.fill("#password",pass)
    await p.click("#enter")
    await p.getByText(allowed?/Signed in as/:/Could not open/).waitFor()
    assert.equal(await p.isVisible("#records"),allowed)
  }
  const a=await open(360),b=await open(1280)
  await login(a,2,"fictional",false)
  await login(a,0,"wrong",false)
  await login(a,0)
  await login(b,0)
  const save=async(p,name,ok)=>{
    await p.getByRole("button",{name:"New record",exact:true}).click()
    await p.getByLabel("Order",{exact:true}).fill(name)
    await p.getByLabel("Copies",{exact:true}).fill("3")
    await p.getByRole("button",{name:"Add record"}).click()
    await p.click("#save")
    await p.getByText(ok?/Saved to your account/:/Save unconfirmed/).waitFor()
  }
  await save(a,"Sample A",true)
  await save(b,"Stale",false)
  await a.click("#exit")
  assert.equal(await a.innerText("#records"),"")
  await login(a,1)
  assert(!((await a.innerText("#records")).includes("Sample A")))
  await save(a,"Sample B",true)
  await a.click("#exit")
  await login(a,0)
  assert.match(await a.innerText("#records"),/Sample A/)
  assert.doesNotMatch(await a.innerText("#records"),/Sample B|Stale/)
  await db.query("update akai_desk set enabled=false where owner_id=$1",[ids[0]])
  await save(a,"Suspended",false)
  await a.click("#exit")
  await login(a,0,"fictional",false)
  assert.deepEqual(errors,[])
  console.log("Simulated sign-in and REST, real local PostgreSQL policies, isolation, stale writes, sign-out and suspension passed.")
}finally{await browser.close();await db.close()}
