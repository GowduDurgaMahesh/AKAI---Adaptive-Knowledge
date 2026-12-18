"""Run against this trusted source tree only. Never contacts a deployment service."""
import hashlib,json,os,sys,subprocess,tempfile,shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

if not __debug__:raise SystemExit('Run without -O')
out=Path(os.environ['EVIDENCE_DIR']).resolve()
origin='https://studio.example.invalid'
def git(*a):return subprocess.check_output(['git',*a],text=True).strip()
def digest(data):return hashlib.sha256(data).hexdigest()
def pair(root,rev):
    web=root/'apps/web/dist'
    files={p.relative_to(web).as_posix():p.read_bytes() for p in web.rglob('*') if p.is_file()}
    assert 'index.html' in files
    worker=root/'apps/api/dist/worker.js'
    hashes={k:digest(v) for k,v in sorted(files.items())}
    hashes['worker.js']=digest(worker.read_bytes())
    return dict(revision=rev,hashes=hashes),files,worker
def health(worker,rev,access):
    source="""const {default:app}=await import(process.argv[1])
const env={AKAI_STAGE:'preview',AKAI_ACCESS:process.argv[3],COST_MODE:'zero-only',ALLOWED_ORIGIN:'https://studio.example.invalid',AKAI_REVISION:process.argv[2]}
const r=await app.request('/api/v1/health',{headers:{Origin:env.ALLOWED_ORIGIN}},env)
console.log(JSON.stringify([r.status,r.headers.get('X-AKAI-Revision'),(await r.json()).mode]))"""
    return json.loads(subprocess.check_output(['node','--input-type=module','-e',source,worker.resolve().as_uri(),rev,access]))
def drill():
    assert not git('status','--porcelain','--untracked-files=no'),'Commit tracked changes before rehearsal'
    rev=git('rev-parse','HEAD')
    old=git('rev-parse','5e70b60^{commit}')
    current,files,worker=pair(Path.cwd(),rev)
    assert health(worker,rev,'paused')[0]==503
    assert health(worker,rev,'enabled')==[200,rev,'zero-only']
    with tempfile.TemporaryDirectory() as directory:
        root=Path(directory)
        subprocess.run(['git','archive','--format=zip','-o',str(root/'old.zip'),old],check=True)
        shutil.unpack_archive(root/'old.zip',root)
        (root/'node_modules').symlink_to(Path.cwd()/'node_modules',target_is_directory=True)
        env={k:v for k,v in os.environ.items() if not k.startswith('VITE_')}
        subprocess.run(['npm','run','build'],cwd=root,check=True,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        previous,prior,oldWorker=pair(root,old)
        assert previous['hashes']['worker.js']!=current['hashes']['worker.js']
        assert health(oldWorker,old,'enabled')[::2]==[200,'zero-only']
        assert pair(root,old)[0]==previous and pair(Path.cwd(),rev)[0]==current
        active=files
        attempts=[]
        def serve(route):
            url=route.request.url
            if not url.startswith(origin+'/'):
                attempts.append('blocked')
                return route.abort()
            name=url[len(origin)+1:]
            if name=='repo':
                return route.fulfill(content_type='text/html',body='<a href="/">README</a><a href="/">About</a>')
            if name in ('','login','projects'):name='index.html'
            if name not in active:return route.fulfill(status=404)
            return route.fulfill(body=active[name],content_type={'.js':'application/javascript','.css':'text/css','.html':'text/html'}[Path(name).suffix])
        cases=[]
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),chromium_sandbox=True,args=['--disable-background-networking'])
            for width in [390,1440]:
                ctx=browser.new_context(offline=True,service_workers='block',viewport={'width':width,'height':840})
                ctx.route('**/*',serve)
                page=ctx.new_page()
                page.set_default_timeout(4500)
                active=files
                for link in ['README','About']:
                    page.goto(origin+'/repo')
                    page.get_by_text(link,exact=True).click()
                    page.get_by_role('heading',name='Welcome to AKAI').wait_for()
                    assert page.url==origin+'/login'
                    cases.append([width,link,'login'])
                active={'index.html':Path('ops/maintenance/index.html').read_bytes()}
                page.goto(origin+'/projects')
                page.get_by_text('Studio access is paused').wait_for()
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
                page.screenshot(path=out/f'Paused{width}.png')
                active=prior
                page.get_by_text('Check again').click()
                page.get_by_role('heading',name='Welcome to AKAI').wait_for()
                cases.append([width,'prior web','login'])
                ctx.close()
            browser.close()
        assert not attempts
        assert health(worker,rev,'paused')[0]==503
        result=dict(scope='Offline link fixtures, prior build for rehearsal only',candidate=current,baseline=previous,cases=cases,productionLastGood=None,workerPausedHTTP=503,previewHealthHTTP=200,priorHealthHTTP=200,productionWrites=0)
        (out/'Rehearsal.json').write_text(json.dumps(result,indent=2))
        print('Offline link fixtures, maintenance page, built Worker, prior pair and first-launch pause passed')
drill()
