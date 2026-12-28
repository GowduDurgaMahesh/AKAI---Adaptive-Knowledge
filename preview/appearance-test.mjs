// Run from the repo root with Playwright. Serve only local static assets, never the live API.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
const {chromium}=createRequire(import.meta.url)('playwright')
import {readFile} from 'node:fs/promises'
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--disable-gpu']})
try{
for(const mobile of [false,true]){
 const page=await browser.newPage({viewport:mobile?{width:360,height:800}:{width:1280,height:800},hasTouch:mobile,timezoneId:'Asia/Kolkata'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 const base='https://gowdudurgamahesh.github.io/AKAI---Adaptive-Knowledge/'
 await page.route('**/*',async route=>{
   const url=new URL(route.request().url())
   if(!url.href.startsWith(base))return route.abort()
   const file=url.pathname.split('/').at(-1)||'index.html'
   const mime={html:'text/html',js:'text/javascript',svg:'image/svg+xml',webmanifest:'application/manifest+json'}
   await route.fulfill({body:await readFile(new URL(file,import.meta.url)),contentType:mime[file.split('.').at(-1)]})
 })
 const cdp=await page.context().newCDPSession(page)
 await page.clock.install({time:new Date('2026-12-28T17:59:30+05:30')})
 await page.goto(base)
 const night=()=>page.evaluate(()=>document.body.classList.contains('dark'))
 const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)
 assert.equal(await night(),false)
 assert(await fits())
 const manifest=await cdp.send('Page.getAppManifest')
 assert.deepEqual((await cdp.send("Page.getInstallabilityErrors")).installabilityErrors,[])
 assert.equal(manifest.errors.length,0)
 assert.equal(JSON.parse(manifest.data).display,'standalone')
 assert.equal(await page.evaluate(async()=>{const img=new Image();img.src='./akai.svg';await img.decode();return img.naturalWidth}),512)
 await page.clock.fastForward(31000)
 assert(await night())
 assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(19, 19, 19)')
 await page.selectOption('#theme','day')
 assert.equal(await night(),false)
 await page.clock.fastForward(61000)
 assert.equal(await night(),false)
 await page.selectOption('#theme','auto')
 assert(await night())
 await page.clock.fastForward(12*3600000)
 assert.equal(await night(),false)
 await page.selectOption('#theme','night')
 assert(await night())
 // Measure the moving surface along the direction of travel.
 await page.clock.pauseAt(new Date((await page.evaluate(()=>Date.now()))+2000))
 const coverage=()=>page.locator('#intro canvas').evaluate((c,vertical)=>{
   const {width:w,height:h}=c
   const pixels=c.getContext('2d').getImageData(0,0,w,h).data
   const filled=(x,y)=>pixels[4*(Math.floor(y*h)*w+Math.floor(x*w))+3]>127
   return [.12,.5,.88].map(x=>vertical?filled(.5,x):filled(x,.5))
 },mobile)
 await page.clock.fastForward(2000)
 assert.equal((await coverage())[0],true)
 assert.equal((await coverage())[2],false)
 await page.locator('#flip').evaluate(b=>b.click())
 await page.clock.runFor(735)
 assert.deepEqual(await coverage(),[true,true,true])
 await page.clock.runFor(900)
 assert.equal((await coverage())[0],false)
 assert.equal((await coverage())[2],true)
 assert(await page.locator('#accessPane').isVisible())
 assert(await page.locator('#start').isHidden())
 assert(await fits())
 await page.locator('#flip').press('Enter')
 await page.clock.runFor(1550)
 assert(await page.locator('#start').isVisible())
 await page.emulateMedia({reducedMotion:'reduce'})
 await page.locator('#flip').evaluate(b=>b.click())
 assert.equal((await coverage())[0],false)
 await page.locator('#flip').evaluate(b=>b.click())
 assert.equal((await coverage())[0],true)
 await page.emulateMedia({reducedMotion:'no-preference'})
 // Replace the sign-in handler with a counter. Never start an OAuth request.
 const start=page.locator('#start')
 await start.evaluate(b=>{b.onclick=()=>b.dataset.count=String(Number(b.dataset.count||0)+1)})
 if(mobile)await start.tap()
 else{
   await start.hover()
   await page.mouse.down()
   assert.equal(await start.evaluate(b=>getComputedStyle(b,'::after').animationName),'akai-wave')
   await page.mouse.up()
 }
 assert.equal(await start.getAttribute('data-count'),'1')
 await start.focus()
 await page.keyboard.press('Enter')
 assert.equal(await start.getAttribute('data-count'),'2')
 assert.equal(await start.evaluate(b=>getComputedStyle(b,'::after').animationName),'akai-wave')
 await page.emulateMedia({reducedMotion:'reduce'})
 await start.press('Space')
 assert.equal(await start.getAttribute('data-count'),'3')
 assert.equal(await start.evaluate(b=>getComputedStyle(b,'::after').animationName),'none')
 await start.evaluate(b=>{b.disabled=true;b.removeAttribute('data-wave');b.click()})
 assert.equal(await start.getAttribute('data-count'),'3')
 await page.emulateMedia({reducedMotion:'no-preference'})
 // Exercise static layout with fictitious state, without creating a session.
 await page.evaluate(()=>{
   document.querySelector('#intro').hidden=true
   document.querySelector('#studio').hidden=false
   document.querySelector('#exit').hidden=false
   document.querySelector('#message').textContent=''
 })
 await page.waitForTimeout(100)
 if(mobile)await page.locator('#menuToggle').click()
 assert(await fits())
 for(const mode of ['night','day']){
   await page.selectOption('#theme',mode)
   if(process.env.SNAPSHOTS)await page.screenshot({path:process.env.SNAPSHOTS+'/'+mode+mobile+'.png'})
   assert(await fits())
 }
 await page.evaluate(()=>{
   document.querySelector('#chat').setAttribute('aria-pressed','false')
   document.querySelector('#research').setAttribute('aria-pressed','true')
 })
 await page.clock.runFor(330)
 assert.equal(await page.locator('.flow-glass').count(),1)
 await page.clock.runFor(400)
 assert.equal(await page.locator('.flow-glass').count(),0)
 const html=await page.evaluate(()=>trackerHTML(trackerSpec('Example','Task:text, Done:check')))
 await page.route(base+'example.html',route=>route.fulfill({body:html,contentType:'text/html'}))
 await page.goto(base+'example.html')
 assert.equal(await night(),false)
 await page.clock.fastForward(12*3600000)
 assert(await night())
 assert(await fits())
 assert.deepEqual(errors,[])
 console.log(mobile?'Mobile browser':'Desktop browser','passed')
 await page.close()
}
}finally{await browser.close()}
