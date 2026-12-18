"""Offline signed checks for two reviewed AKAI record templates. Never a general code runner."""
import base64,hashlib,io,json,os,re,subprocess,sys,zipfile
from pathlib import Path
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

NAMES=('unit','integration','journey','dependencies','privacy','fairness')
HASHES={
 'index.html':{'842047803df08a74b4dc7c08bbf9fd24f917a455c296e1fc3e497f742320bd25'},
 'styles.css':{'c4fd8ece0fa51864114d6adfd4f960add53c67ccdbbb461ada0340a2f5f8818e','5cd70654dc61d0e8c5de8d397d5735d2fb7f8be920df27c18e47d2f589ac4c69'},
 'app.js':{'568b2e56857ddf074be9d3da569a603007d96eb85ca4ccd3154e7f55afab2dfb','b47546cb6e55d69b003fd66225fe0b50ce66e7ac281071349706c13ae09167d2'}}
def require(ok):
    if not ok: raise ValueError("Out of reviewed scope")
def sha(data):return hashlib.sha256(data).hexdigest()
def b64(data):return base64.b64encode(data).decode()
PORTFOLIO={'styles.css': 'f218c67a9051a28221e9891beb2e6ec9a467c18c9ad9d4a06202726c9b26d889', 'index.html': '4ad34dd53a078e552271f468aa4f799b13add073c3f248c3330dfd66bd3a0c9b', 'app.js': '94492c307af82a6415c91464f41fbd8bfeffdea5bee7890f6df208938647a035'}
def is_portfolio(files):
    return sha(files['index.html'])==PORTFOLIO['index.html']
def portfolio_journey(p):
    p.get_by_role('link',name='Work',exact=True).click()
    require(p.url.endswith('#work'))
    for node in p.locator('summary').all():
        node.focus()
        p.keyboard.press('Enter')
    require(p.locator('details[open]').count()==2)
    p.get_by_role('link',name='About').click()
    require(p.url.endswith('#about'))
    p.locator('footer a').click()
    require(p.url.endswith('#top') and p.evaluate('document.documentElement.scrollWidth<=innerWidth'))
def inspect(raw,rev):
    require(len(raw)<=64000)
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        require(sorted(z.namelist())==['README.md','app.js','index.html','styles.css'])
        require(all(x.compress_type==0 and x.file_size<=30000 for x in z.infolist()))
        files={name:z.read(name) for name in HASHES}
    if is_portfolio(files):
        js=files['app.js']
        match=re.match(rb'\nconst portfolio=(\{[^\n]+\});\n',js)
        require(match and sha(files['styles.css'])==PORTFOLIO['styles.css'])
        require(sha(js[:match.start(1)]+b'{}'+js[match.end(1):])==PORTFOLIO['app.js'])
        data=json.loads(match[1])
        require(set(data)=={'brand','labels','copy','revision','accent','screen'} and data['revision']==rev and data['screen']==0 and data['accent'] in ('teal','indigo'))
        require(type(data['copy'])==list and len(data['copy'])==4 and type(data['labels'])==list and len(data['labels'])==3)
        require(all(type(v)==str and 0<len(v)<=240 and not re.search(r'[<>\r\n]',v) for v in [data['brand'],*data['labels'],*data['copy']]))
        require(json.dumps(data,separators=(',',':'),ensure_ascii=False).encode()==match[1])
        return files
    for name,data in files.items():
        if name=='app.js':
            match=re.match(rb'\nconst d=(\{[^\n]+\}), \$=id=>',data)
            require(match)
            payload=json.loads(match[1])
            require(set(payload)=={'brand','labels','inventory','revision','state','screen'})
            require(payload['revision']==rev and payload['state']=='normal' and payload['screen']==0)
            require(type(payload['inventory']) is bool and isinstance(payload['labels'],list) and len(payload['labels'])==3)
            require(all(isinstance(v,str) and 0<len(v)<=26 and not re.search(r'[<>\r\n]',v) for v in [payload['brand'],*payload['labels']]))
            require(json.dumps(payload,separators=(',',':'),ensure_ascii=False).encode()==match[1])
            data=data[:match.start(1)]+b'{}'+data[match.end(1):]
        require(sha(data) in HASHES[name])
    return files

def run(raw,rev):
    files=inspect(raw,rev)
    from playwright.sync_api import sync_playwright
    result=dict.fromkeys(NAMES,'blocked')
    result['dependencies']='passed'
    origin="https://fixture.invalid"
    attempts=[]
    def route(r):
        url=r.request.url
        name=url[len(origin)+1:] if url.startswith(origin+'/') else None
        if name=='' :name='index.html'
        if name not in files or r.request.method!='GET':
            attempts.append(True);return r.abort()
        r.fulfill(body=files[name],content_type={'index.html':'text/html','app.js':'text/javascript','styles.css':'text/css'}[name])
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),chromium_sandbox=True,env={'LANG':'C.UTF-8'},args=['--disable-background-networking'])
        def start(width):
            ctx=browser.new_context(offline=True,service_workers='block',accept_downloads=False,viewport={'width':width,'height':850})
            ctx.route('**/*',route)
            p=ctx.new_page()
            p.set_default_timeout(2300)
            p.goto(origin)
            p.locator('h1' if is_portfolio(files) else '.row').first.wait_for()
            return p
        def add(p,label):
            p.get_by_text('+ Add record').click()
            p.get_by_label('Record name').fill(label)
            p.get_by_label('Quantity').fill('15')
            p.get_by_text('Create record').click()
            p.get_by_text('Saved in this browser.').wait_for()
            p.reload()
            p.get_by_text(label).first.wait_for()
        def check(label,fn):
            try: result[label]='passed' if fn() else 'failed'
            except Exception: result[label]='failed'
        if is_portfolio(files):
            def anchors():
                return start(320).evaluate("Array.from(document.links).every(a=>a.hash&&document.getElementById(a.hash.slice(1)))")
            def content():
                p=start(1280)
                copy=p.locator('h1, h2, p').all_text_contents()
                p.reload()
                return len(copy)==7 and all(copy) and p.locator('h1, h2, p').all_text_contents()==copy
            def navigation():
                portfolio_journey(start(390))
                return True
            def parity():
                p=start(320)
                for title in ['Café','వస్తువు','صنف','Item 42']:
                    p.locator('h1').evaluate('(el,t)=>el.textContent=t',title)
                    require(p.locator('h1').text_content()==title and p.evaluate('document.documentElement.scrollWidth<=innerWidth'))
                return True
            def privacy():
                p=start(390)
                return not attempts and p.evaluate("!localStorage.length&&!sessionStorage.length&&!document.cookie&&!document.forms.length")
            for label,fn in [('unit',anchors),('integration',content),('journey',navigation),('fairness',parity),('privacy',privacy)]:check(label,fn)
            browser.close()
            return result
        def unit():
            p=start(360)
            p.evaluate("(rev)=>localStorage.setItem('akai.records.'+rev,JSON.stringify([['Fixture','F',100000]]))",rev)
            p.reload()
            return 'Storage unavailable' in p.locator('#notice').inner_text()
        def integration():
            p=start(1280)
            add(p,'Sample')
            p.get_by_text('Sample',exact=False).first.click()
            p.get_by_text('Edit record').click()
            p.get_by_label('Quantity').fill('20')
            p.get_by_text('Save changes').click()
            p.reload()
            return p.get_by_text('151',exact=True).count()==1
        def journey():
            p=start(360)
            p.locator('.row').first.focus()
            p.keyboard.press('Enter')
            p.get_by_text('Edit record').click()
            p.get_by_text('← Back').click()
            p.get_by_text('← Back').click()
            return p.locator('.row').count()==4 and p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        def fairness():
            p=start(360)
            for label in ('Café','వస్తువు','صنف','Item 42'):
                add(p,label)
                require(p.locator('.row').last.locator('.count').inner_text()=='15')
            return p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        def privacy():
            p=start(360)
            add(p,'Private fixture')
            clean=start(360)
            return clean.get_by_text('Private fixture').count()==0 and clean.evaluate('localStorage.length===0') and not attempts
        for label,fn in [('unit',unit),('integration',integration),('journey',journey),('fairness',fairness),('privacy',privacy)]: check(label,fn)
        browser.close()
    if attempts: result['privacy']='failed'
    return result

def main():
    if sys.argv[1]=='keygen':
        key=Ed25519PrivateKey.generate()
        with os.fdopen(os.open(sys.argv[2],os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as f:f.write(key.private_bytes_raw())
        print(b64(key.public_key().public_bytes_raw()));return
    if sys.argv[1]=='verify':
        from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
        pub,report,source=map(Path,sys.argv[2:])
        key=Ed25519PublicKey.from_public_bytes(base64.b64decode(pub.read_text().strip(),validate=True))
        envelope=json.loads(report.read_text())
        body=base64.b64decode(envelope['payload'],validate=True)
        key.verify(base64.b64decode(envelope['signature'],validate=True),body)
        require(json.loads(body)['ticket']['sha256']==sha(source.read_bytes()))
        print('Signature and artifact SHA-256 match.')
        return
    if sys.argv[1]=='child':
        print(json.dumps(run(sys.stdin.buffer.read(64001),sys.argv[2])));return
    challenge,archive,keypath,out=sys.argv[1:]
    ticket=json.loads(Path(challenge).read_text())
    require(set(ticket)=={'project','artifact','revision','sha256','nonce','commit','suite'} and ticket['suite']=='records-1')
    require(re.fullmatch('[a-f0-9-]{36}',ticket['revision']))
    require(Path(archive).stat().st_size<=64000)
    raw=Path(archive).read_bytes()
    require(sha(raw)==ticket['sha256'])
    env={k:os.environ[k] for k in ('PATH','CHROMIUM_PATH','PLAYWRIGHT_BROWSERS_PATH','SYSTEMROOT','LANG') if k in os.environ}
    try:
        child=subprocess.run([sys.executable,str(Path(__file__).resolve()),'child',ticket['revision']],input=raw,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,env=env,timeout=45,check=True)
        checks=json.loads(child.stdout)
    except (subprocess.SubprocessError,ValueError):
        checks=dict.fromkeys(NAMES,'blocked')
    body=json.dumps(dict(ticket=ticket,checks=checks),separators=(',',':')).encode()
    key=Ed25519PrivateKey.from_private_bytes(Path(keypath).read_bytes())
    with open(out,'x') as f:json.dump(dict(payload=b64(body),signature=b64(key.sign(body))),f)
    print(json.dumps(checks))
if __name__=='__main__': main()
