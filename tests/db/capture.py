"""Capture the two reviewed demo archives offline after the acceptance run."""
import os,json,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'runner'))
from quality import inspect
from accessibility import scan

out=Path(os.environ['EVIDENCE_DIR'])
origin='https://fixture.invalid/'
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),chromium_sandbox=True,env={'LANG':'C.UTF-8'},args=['--disable-background-networking'])
    for title,name,meta in [('Portfolio','Portfolio','Portfolio_checks'),('Stockroom','Checked_Stockroom','Branch')]:
        rev=json.loads((out/(meta+'.json')).read_text())['revision']
        files=inspect((out/('AKAI_'+name+'.zip')).read_bytes(),rev)
        def route(r):
            url=r.request.url
            key=(url[len(origin):] or 'index.html') if url.startswith(origin) else None
            if key not in files or r.request.method!='GET':
                return r.abort()
            r.fulfill(body=files[key],content_type={'index.html':'text/html','app.js':'text/javascript','styles.css':'text/css'}[key])
        for width in [390,1280]:
            ctx=browser.new_context(offline=True,service_workers='block',accept_downloads=False,viewport={'width':width,'height':850})
            ctx.route('**/*',route)
            page=ctx.new_page()
            page.goto(origin)
            page.locator('h1' if title=='Portfolio' else '.row').first.wait_for(timeout=4000)
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            label=title+str(width)
            page.screenshot(path=out/(label+'.png'))
            scan(page,label)
            ctx.close()
    browser.close()
