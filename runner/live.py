"""Verify a reviewed site before signing one fixed-format journey result."""
from quality import is_portfolio,portfolio_journey,inspect,require,sha,b64,Ed25519PrivateKey
import json,sys,os,re,subprocess
from pathlib import Path
from urllib.parse import urlsplit

def journey(ticket,raw):
    from playwright.sync_api import sync_playwright
    files=inspect(raw,ticket['revision'])
    origin=ticket['origin']
    seen=set()
    failed=[]
    def intercept(route):
        url=route.request.url
        name=url[len(origin)+1:] if url.startswith(origin+'/') else None
        if name=='':name='index.html'
        if name not in files or route.request.method!='GET':
            failed.append(True);return route.abort()
        try:
            headers={}
            if ticket['visibility']=='private':
                pw=os.environ['AKAI_VIEW_PASSWORD']
                require(re.fullmatch('[a-f0-9]{64}',pw))
                headers['Authorization']='Basic '+b64(('viewer:'+pw).encode())
            res=route.fetch(max_redirects=0,headers=headers,timeout=6000)
            require(res.status==200 and res.headers.get('x-akai-release')==ticket['release'])
            require(res.headers.get('x-akai-sha256')==ticket['sha256'] and res.body()==files[name])
            seen.add(name)
            route.fulfill(response=res)
        except Exception:
            failed.append(True);route.abort()
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),chromium_sandbox=True,env={'LANG':'C.UTF-8'},args=['--disable-background-networking'])
        ctx=b.new_context(service_workers='block',accept_downloads=False,viewport={'width':390,'height':820})
        ctx.route('**/*',intercept)
        p=ctx.new_page()
        p.set_default_timeout(6500)
        p.goto(origin)
        if is_portfolio(files):
            portfolio_journey(p)
            require(seen==set(files) and not failed)
            b.close()
            return
        p.get_by_text('+ Add record').click()
        p.get_by_label('Record name').fill('Live journey fixture')
        p.get_by_label('Quantity').fill('15')
        p.get_by_text('Create record').click()
        p.reload()
        p.locator('.row').last.click()
        p.get_by_text('Edit record').click()
        p.get_by_label('Quantity').fill('20')
        p.get_by_text('Save changes').click()
        p.reload()
        require(p.get_by_text('151',exact=True).count()==1)
        require(p.locator('.row').last.locator('.count').inner_text()=='20')
        require(seen==set(files) and not failed)
        b.close()

def main():
    if sys.argv[1]=='child':
        journey(json.loads(sys.argv[2]),sys.stdin.buffer.read(64001));return
    ticketpath,source,expected,keyfile,result=sys.argv[1:]
    t=json.loads(Path(ticketpath).read_text())
    require(set(t)=={'origin','revision','release','sha256','visibility'})
    u=urlsplit(expected)
    require(expected==t['origin'] and expected==u.scheme+'://'+u.netloc and u.hostname and not u.username and not u.password)
    require(u.scheme=='https' or (u.scheme=='http' and u.hostname=='127.0.0.1'))
    require(t['visibility'] in ('public','private') and Path(source).stat().st_size<=64000)
    raw=Path(source).read_bytes()
    require(sha(raw)==t['sha256'])
    inspect(raw,t['revision'])
    env={k:os.environ[k] for k in ('PATH','CHROMIUM_PATH','PLAYWRIGHT_BROWSERS_PATH','SYSTEMROOT','LANG','AKAI_VIEW_PASSWORD') if k in os.environ}
    ok=False
    try:
        subprocess.run([sys.executable,str(Path(__file__).resolve()),'child',json.dumps(t)],input=raw,env=env,timeout=60,check=True,stderr=subprocess.DEVNULL)
        ok=True
    except subprocess.SubprocessError: pass
    body=json.dumps(dict(suite='live-1',origin=expected,release=t['release'],sha256=t['sha256'],passed=ok),separators=(',',':')).encode()
    key=Ed25519PrivateKey.from_private_bytes(Path(keyfile).read_bytes())
    with open(result,'x') as f:json.dump(dict(payload=b64(body),signature=b64(key.sign(body))),f)
    print('Live checks passed' if ok else 'Live checks failed. Return this receipt to trigger fallback.')
if __name__=='__main__':main()
