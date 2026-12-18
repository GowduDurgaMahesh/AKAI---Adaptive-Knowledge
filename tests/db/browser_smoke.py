from accessibility import scan
"""Local test server only. Mock identity and data calls, never open real OAuth."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import subprocess, os, json, time, urllib.request
base='http://127.0.0.1:5183'
def run():
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
        page=browser.new_page(viewport={'width':390,'height':820})
        page.set_default_timeout(6000)
        errors=[]
        page.on('pageerror',lambda err:errors.append(str(err)))
        state={'signed':False,'allowed':True,'pending':False}
        pid='00000000-0000-4000-8000-000000000001'
        def mock(route):
            req=route.request
            data={}
            if req.method=='OPTIONS':
                pass
            elif '/token?' in req.url:
                state['signed']=True
                data={'access_token':'test.token.only','token_type':'bearer','expires_in':3600,'refresh_token':'fake','user':{'id':pid}}
            elif '/rpc/akai_stock' in req.url:
                payload=req.post_data_json
                assert payload['pid']==pid
                if 'op' in payload:
                    if not state.get('pending_stock'):
                        state['pending_stock']=payload
                        return route.abort()
                    if payload==state['pending_stock']:
                        state['saved']=True
                        data=dict(status='saved',replay=True)
                    else:
                        assert payload['expected']==1
                        data=dict(status='conflict')
                else:
                    data=dict(status='ok',editable=not state.get('viewer'),items=[dict(sku='USB-64',quantity=7,version=1)] if state.get('saved') else [])
            elif '/rpc/akai_activity' in req.url:
                data={'items':[dict(id=pid,actor="You",kind="Task",stamp="2026-12-18T08:09:00Z",outcome="complete"),dict(id="10000000-0000-4000-8000-000000000001",actor="System",kind="Release",stamp="2026-12-17T10:05:00Z",outcome="verified")]}
            elif '/rpc/akai_access' in req.url:
                cmd=req.post_data_json['cmd']
                if cmd=='session':
                    data={'status':'active','role':'owner','subject':'101','create':True,
                        'projects':[{'id':pid,'name':'Inventory','access':'owner'}] if state['allowed'] else []}
                elif cmd=='members':data={'status':'ok','items':[]}
                elif cmd=='invite':data={'status':'issued','token':'d'*64}
                elif cmd=='inspect':data={'status':'pending','subject':'101','inviter':'Owner','role':'editor','project':'Inventory','expires':'2030-01-01'}
                elif cmd=='accept':data={'status':'accepted','id':pid}
                else:raise ValueError(cmd)
            elif '/logout' in req.url:state['signed']=False
            elif '/authorize?' in req.url:
                return route.fulfill(status=302,headers={'Location':base+'/auth/callback?code=fake'})
            else:raise ValueError(req.url)
            route.fulfill(json=data,headers={'Access-Control-Allow-Origin':base,'Access-Control-Allow-Headers':req.headers.get('access-control-request-headers','*'),'Access-Control-Allow-Methods':'GET, POST, OPTIONS'})
        brief={'data':{'goal':'Inventory','facts':'','limits':'','answers':'','sources':[]},'version':1,'history':[],'draft':None}
        original="## Success metrics\nSave one item and reload."
        edition=dict(base=pid,revision=pid,brief=2,current=True,ready=True,conflicts=0,issues=[],history=[],docs=[dict(version=1,body=original) for i in range(6)])
        studio=dict(ready=True,base=pid,name="Stockroom",goal="Inventory",history=[],design=None,configured=False)
        code=dict(ready=True,base=pid,items=[],repos=[])
        quality=dict(ready=False,eligible=True,owner=True,configured=True,results={},findings=[],state=None,fresh=False)
        def jobs(route):
            req=route.request
            details={'id':pid,'provider':'groq','model':'sample','slot':'primary','eligible':True,'privacy':'private','charged':0,'limit':1}
            if '/providers' in req.url:
                result={'id':pid} if req.method=='POST' else {'routes':[details]}
            elif req.url.endswith('/access'):
                if req.method=='POST':
                    state['connected']=req.post_data_json['action']=='connect'
                    result={'key':'akai_c_'+'c'*64} if req.post_data_json['action']=='issueKey' else {'ok':True}
                else:
                    result=dict(keys=[],fresh=True,links=[dict(kind='rest',id=pid,verified_at='2026-12-18T00:00:00Z',binding='a'*64,state='connected',affected=0)] if state.get('connected') else [],options=[dict(kind='rest',label='https://gateway.invalid',binding='a'*64)])
            elif req.url.endswith('/deploy'):
                target=dict(origin='https://site.invalid',visibility='private')
                scope=dict(**target,artifact=pid,sha256='a'*64,revision=pid,session=pid,requestedBy=pid,rollback='Take site offline',cost=0)
                result=dict(owner=True,target=target,eligible=[scope],passages=0,releases=[],decisions=[dict(id=pid,state='pending',hash='b'*64,scope=scope,expires_at='2099-01-01T00:00:00Z')])
            elif req.url.endswith('/memory'):
                result=dict(id=pid,version=1,body='# Sample snapshot',sha256='a'*64,checked='2026-12-18T00:00:00Z')
            elif '/quality' in req.url:
                if req.method=='POST':
                    op=req.post_data_json['action']
                    if op=='start':quality.update(state='queued',session=pid,ticket={'artifact':pid},fresh=True)
                    if op=='report':quality.update(state='complete',results={'unit':'failed'},findings=[dict(id=pid,label='unit',state='open',assigned=False,revision=pid,artifact=pid,session=pid,severity='critical')])
                    if op=='refer':quality['findings'][0]['assigned']=True
                result=quality
            elif req.url.endswith('/code'):
                if req.method=='POST':
                    assert req.post_data_json['action']=='build'
                    code['items']=[dict(id=pid,revision=pid,sha256='a'*64,files={'index.html':'Sample source','app.js':'const x=42'},checks=['Paths checked'],created='2026-12-18',manualOnly=False)]
                    code['items'].append(dict(code['items'][0],id='10000000-0000-4000-8000-000000000002',sha256='b'*64,files={'app.js':'const x=41','index.html':'Sample source'}))
                    result={'id':pid}
                else:result=code
            elif req.url.endswith('/design'):
                if req.method=='POST':
                    command=req.post_data_json
                    if command['action']=='save':
                        studio['design']=dict(layout=command['layout'],status='draft',source=pid)
                    else:studio['design']['status']=command['action']
                result=studio
            elif req.url.endswith('/documents'):
                if req.method=='POST':
                    data=req.post_data_json
                    if state.pop('conflict',False):
                        edition['base']='20000000-0000-4000-8000-000000000001'
                        edition['docs'][0]['body']='Updated by another editor'
                        return route.fulfill(status=409,json={})
                    if data['action']=='edit':
                        edition['docs'][0]['body']=data['body']
                        edition.update(issues=[] if data['body']==original else ['01_PRD.md · Success metrics'],ready=False)
                    else:edition['ready']=True
                result=edition
            elif '/knowledge' in req.url:
                result={'items':[]}
            elif req.url.endswith('/brief'):
                if req.method=='POST':
                    if state.pop('fail',False):return route.fulfill(status=503,json={})
                    brief.update(data=req.post_data_json['data'],version=2)
                result=brief
            elif req.url.endswith('/chat'):
                assert req.post_data_json['briefVersion']==2
                analysis=dict(summary="Shared stock",feasibility="Check access",assumptions=[],questions=["Who edits?"],roadmap=["Scope","Test"],alternatives=[dict(name=name,tradeoff="Review capacity",source=None) for name in ['A','B']])
                brief['history']=[dict(id=pid,version=2,state="complete",message="Plan",analysis=analysis,created_at='2026-01-02')]
                result={'id':pid}
            elif '/projects/' in req.url:
                result={'id':pid} if req.method=='POST' else {'tasks':[]}
            else:
                result={'id':pid,'state':'complete','checkpoint':{'reason':'response_received'},'output':'Simulated response'}
                if state.get('quota'):result.update(state='paused',checkpoint={'reason':'quota'})
            route.fulfill(json=result)
        page.route(base+'/api/v1/**',jobs)
        page.route('https://akai-test.supabase.co/**',mock)
        def see(text):page.locator('main:visible').get_by_text(text,exact=True).first.wait_for()
        def menu(text):
            if page.viewport_size['width']<1200:
                page.get_by_role('button',name='Open workspace menu').click()
                page.locator('dialog[open]').get_by_text(text,exact=True).click()
            else: page.locator('aside').get_by_text(text,exact=True).click()
        def click(text):
            if text in ['Overview','Chat','Research','Tasks','Documents','Knowledge','Design','Code','Tests','Security','Deploy','Memory','Activity','Approvals']:
                return menu(text)
            if text=='Sign out':return page.get_by_role('button',name=text,exact=True).click()
            page.locator('main:visible').get_by_text(text,exact=True).first.click()
        page.goto(base+'/projects')
        see('Continue with GitHub')
        scan(page,'login')
        click('Continue with GitHub')
        see('Manage members')
        scan(page,'projects')
        click('API keys')
        click('Create client key')
        see('Save this key now')
        scan(page,'key display')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        click('Close and hide')
        assert 'akai_c_' not in page.locator('body').inner_text()
        click('Integrations')
        see('Connect and test')
        page.locator('input[type=checkbox]').check()
        click('Connect and test')
        see('Connected')
        page.once('dialog',lambda d:d.accept())
        click('Disconnect')
        see('Disconnected')
        click('Return to workspace')
        see('Project brief')
        scan(page,'brief')
        if os.environ.get('AKAI_STOCK'):
            click('Shared stock preview')
            click('Reload stock')
            see('Add the first item.')
            page.get_by_label('Item code').fill('usb-64')
            page.get_by_label('New quantity').fill('7')
            click('Add item')
            see('Save status unknown. Retry this same request.')
            click('Retry same save')
            see('7 in stock')
            assert state['saved']
            scan(page,'stock')
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            page.get_by_role('button',name='Edit USB-64').click()
            page.get_by_label('New quantity').fill('6')
            click('Update quantity')
            see('Another person changed this item. Reload and review the new quantity before editing.')
            state['viewer']=True
            click('Reload stock')
            see('Read only.')
            assert not page.get_by_label('New quantity').count()
            click('Shared stock preview')
            print('Mobile stock creation, same operation retry, conflict and viewer checks passed')

        click('← Projects')
        print('Phase 11 mobile one-time display, consent, test, disconnect and return passed with mock services')
        click('AI providers')
        page.fill('[name=key]','example-key-only')
        click('Use free Nemotron')
        assert page.input_value('[name=key]')==''
        assert page.input_value('[name=provider]')=='openrouter'
        assert page.input_value('[name=model]')=='nvidia/nemotron-3.5-lightning:free'
        assert page.input_value('[name=privacy]')=='public'
        page.select_option('[name=provider]','groq')
        page.select_option('[name=slot]','workspace')
        assert page.locator('[name=workspace] option').count()==6
        page.fill('[name=model]','sample')
        page.fill('[name=key]','test-value')
        click('Save encrypted credential')
        page.wait_for_function("document.querySelector('[name=key]').value===''")
        click('← Projects')
        click('Manage members')
        page.fill('[name=subject]','905')
        click('Generate private link')
        page.locator('input[readonly]').wait_for()
        assert page.locator('input[readonly]').input_value().endswith('#'+'d'*64)
        page.goto(base+'/invite/accept#'+'d'*64)
        see('Accept invitation')
        assert '#' not in page.url
        click('Accept invitation')
        see('Project brief')
        page.fill('[name=answers]','Shared by two staff')
        click('Save brief')
        see('Send to coordinator')
        page.reload()
        click('Overview')
        see('Project brief')
        assert page.locator('[name=answers]').input_value()=='Shared by two staff'
        click('Chat')
        page.check('[name=approved]')
        click('Send to coordinator')
        see('Who edits?')
        see('Unsupported claim · verify before use')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        click('Task 00000000 →')
        see('Simulated response')
        print('Mobile brief correction, refresh, consent, research question, unsupported label and task deep link passed')
        page.fill('textarea','Sample request')
        page.check('[name=route]')
        click('Submit task')
        see('Simulated response')
        print('Provider form, six workspaces, credential clearing, consent and result display passed with mocked API')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        click('Documents')
        click('Edit document')
        page.fill('.editor','## Removed')
        click('Save revision')
        see('01_PRD.md · Success metrics')
        assert page.get_by_text('Validate reviewed set').is_disabled()
        click('Tasks')
        see('Task requests')
        page.locator('select').first.select_option('2')
        see('Review documents before starting this workspace')
        assert page.get_by_text('Submit task').is_disabled()
        click('Documents')
        click('Edit document')
        page.fill('.editor',original)
        click('Save revision')
        click('Validate reviewed set')
        see('Ready for design')
        scan(page,'documents')
        click('Tasks')
        see('Task requests')
        page.locator('select').first.select_option('2')
        page.check('[name=route]')
        assert page.get_by_text('Submit task').is_enabled()
        click('Knowledge')
        see('No matching passages.')
        click('Import a source')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        print('Mobile document edit, missing section block, validation, workspace recovery and knowledge form passed')
        click('Design')
        see('Design studio')
        frame=page.frame_locator('iframe')
        frame.get_by_text("Canvas tote").click()
        frame.get_by_text('Edit record').click()
        frame.get_by_label('Quantity').fill('48')
        frame.get_by_text('Save changes').click()
        frame.get_by_text('Saved in this preview.').wait_for()
        frame.get_by_text('← Back').click()
        frame.get_by_text('137',exact=True).wait_for()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.get_by_label('Viewport').select_option('desktop')
        page.get_by_label('State',exact=False).first.select_option('error')
        frame.get_by_text('Retry').click()
        frame.get_by_text('Canvas tote').wait_for()
        assert page.locator('iframe').bounding_box()['width']==1040
        page.get_by_label('Review notes for Inventory').fill('Check inventory labels')
        click('Save design draft')
        click('Editable Figma design')
        page.get_by_text('Verification unavailable.',exact=False).wait_for()
        page.once('dialog',lambda d:d.accept())
        click('Approve direct design')
        see('Handoff · direct')
        print('W2 linked screens, edit, recovery, responsive preview, Figma blocker and direct approval passed')
        click('Code')
        click('Build source')
        see('Source ready. No repository changes.')
        scan(page,'code')
        click('app.js')
        see('const x=42')
        click('Download ZIP')
        see('Hash mismatch. Download stopped.')
        page.locator('.source select').last.select_option('auto')
        page.get_by_text('Automatic mode needs',exact=False).wait_for()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        print('W3 file tree, manual build, corrupt download refusal and missing repository blocker passed')
        click('Open tests →')
        see('Release blocked')
        click('Start checks')
        see('Download ticket')
        click('Security →')
        see('Owner review')
        page.locator('[name=report]').set_input_files({'name':'sample.json','mimeType':'application/json','buffer':b'{}'})
        page.select_option('[name=permissions]','passed')
        page.select_option('[name=assumptions]','passed')
        click('Verify report and record review')
        click('Assign to me and return to W3')
        see('Assigned to development →')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        click('Assigned to development →')
        see('Source files')
        print('W4/W5 mobile checks, ticket, owner review, blocked release and W3 correction link passed with mock services')
        click('Deploy')
        see('Request approval')
        click('Review requests →')
        see('Approve and queue')
        scan(page,'approvals')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        click('Memory')
        see('Download PROJECT_KNOWLEDGE.md')
        scan(page,'memory')
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        print('W6 mobile destination, approval and project memory navigation passed with mock services')
        if os.environ.get('AKAI_RESPONSIVE'):
            from responsive import exercise
            exercise(page,click,see,state,pid,base)
        state['allowed']=False
        page.evaluate("window.dispatchEvent(new Event('focus'))")
        see('Project unavailable')
        click('Sign out')
        see('Continue with GitHub')
        assert not state['signed']
        assert not errors,errors
        print('Mock OAuth, invitation display, acceptance, revoked project access and sign-out passed')
        browser.close()
env=dict(os.environ,VITE_SUPABASE_URL='https://akai-test.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY='test-only')
if os.environ.get('AKAI_STOCK'):env['VITE_SHARED_STOCK_PROJECT_ID']='00000000-0000-4000-8000-000000000001'
server=subprocess.Popen(['node','node_modules/vite/bin/vite.js','apps/web','--host','127.0.0.1','--port','5183','--strictPort'],env=env)
try:
    time.sleep(2)
    assert server.poll() is None
    run()
finally:
    server.terminate()
    server.wait()
