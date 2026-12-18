"""Verify the offline Phase 13 evidence. A local run cannot authorise hosting."""
import base64,csv,datetime,hashlib,json,sys
from pathlib import Path
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
if not __debug__:
    raise SystemExit('Run without -O')
root=Path(sys.argv[1])
def read(f):return json.loads((root/(f+'.json')).read_text())
def sha(f):return hashlib.sha256((root/f).read_bytes()).hexdigest()
def verify(sig,key):
    raw=base64.b64decode(sig['payload'],validate=True)
    Ed25519PublicKey.from_public_bytes(base64.b64decode((root/(key+'_public_key.txt')).read_text())).verify(base64.b64decode(sig['signature']),raw)
    return json.loads(raw)
a,b,c,q,ar,br,client,axe,views=map(read,['Portfolio_checks','Branch','Return','Quality_evidence','Portfolio_release','Local_release','Client_journey','Accessibility','Responsive_checks'])
for key,record,receipt,archive,signed,checks in [
 ('Portfolio',a,ar,'AKAI_Portfolio.zip','Portfolio.signed',a['checks']),
 ('Runner',b,br,'AKAI_Checked_Stockroom.zip','After.signed',q['after']['checks'])]:
    proof=verify(read(signed),key)
    live=verify(receipt['report'],key)
    assert proof['ticket']['sha256']==sha(archive)==record['sha256']==live['sha256']
    assert proof['ticket']['revision']==record['revision']
    assert live['passed'] and live['release']==receipt['release']
    assert len(checks)==8 and set(checks.values())=={'passed'}
    assert len(proof['checks'])==6 and all(checks[k]==v for k,v in proof['checks'].items())
    if key=='Runner':assert proof['ticket']['commit']==b['commit']
assert a['automaticWrites']==0 and len(a['documents'])==6 and ar['publications']==1 and ar['lostResponses']==['decide','activate']
assert b['lockedFrameRejected'] and b['frames']==6 and b['commits']==b['pullRequests']==1
before=verify(read('Before.signed'),'Runner')
assert before['checks']['unit']=='failed' and before['ticket']['sha256']==sha('Stockroom_before.zip')
assert not verify(br['bad'],'Runner')['passed']
restored=verify(br['restoredReceipt'],'Runner')
assert restored['passed'] and restored['release']==br['release'] and restored['sha256']==b['sha256']
assert c['memory']==br['memory']==sha('PROJECT_KNOWLEDGE.md')
assert c['oldRevision']==b['revision'] and c['gitCommit']==b['commit'] and c['cleaned']
assert c['repositoryFilesMatched']==4 and c['resumeDispatches']==1 and c['newReleaseCount']==0
assert len(c['documents'])==6 and all(x['changed'] for x in c['documents']) and c['reviewRequired']
assert client['revokedHTTP']==401 and client['resumed']=='complete'
assert len(views)==41 and len(axe)==16
assert not any(r['violations'] for r in axe.values())
log=(root.parent/'Local_checks.txt').read_text()
assert all(t in log for t in ['69 passed','second_build invite expiry','Mock OAuth','Worker + PostgreSQL bridge passed','C post-cleanup','B editable','A corrected'])
stamp=datetime.datetime.now(datetime.timezone.utc).isoformat()
rows=[]
def row(project,w,action,expected,observed,f,status='Local pass',req=None):
    assert (root/f).is_file()
    rows.append(dict(requirement=req or project+'-'+w,project=project,workspace=w,revision=dict(A=a,B=b,C=c).get(project,{}).get('revision',sys.argv[2]),action=action,expected=expected,observed=observed,evidence=f,status=status,reviewedUTC=stamp,spendINR=0))
row('A','W1','Correct audience and remove a PRD heading','Block incomplete plan','Rejected until repaired. Six documents validated','Portfolio_docs.json')
row('A','W2','Approve direct layout','Two projects and profile','Rendered at 390 and 1280 px','Portfolio390.png')
row('A','W3','Export manual ZIP','No automatic write or review note','Four files and zero automatic writes','Portfolio_checks.json')
row('A','W4','Navigate and expand projects','Keyboard interaction works','Offline Chromium passed','Portfolio.signed.json')
row('A','W5','Review scope and privacy','All eight checks pass','Six signed results and two simulated decisions','Portfolio_checks.json')
row('A','W6','Deny then approve and retry','Publish once','One loopback activation after two lost replies','Portfolio_release.json','Partial')
row('B','W1','Accept invitation and later revoke','Deny stale access','Separate SQL and browser fixtures passed. No live collaborator','../Local_checks.txt','Partial')
row('B','W2','Inspect editable design','Reject locked frame','Six frames in simulated Figma response','Branch.json','Partial')
row('B','W3','Retry branch write','Single commit and PR','Real local Git commit and simulated PR','Branch.json','Partial')
row('B','W4','Add item and reload. Retest quantity limit','Preserve valid item and reject overflow','Failure reproduced then corrected','Quality_evidence.json')
row('B','W5','Check permissions and privacy','Eight green checks','Owner decisions simulated','After.signed.json','Partial')
row('B','W6','Break and restore local site','Recover checked build','Signed rollback confirmed on loopback','Local_release.json','Partial')
row('C','W1','Resume exhausted task twice','One dispatch after cleanup','One call and four matching Git files','Return.json')
row('C','W2','Request shared stock','Reopen permissions and states','Six changed drafts await review','Shared_stock_review.json')
for w,goal in [('W3','Build shared storage'),('W4','Test concurrent edits'),('W5','Test staff isolation'),('W6','Verify revised deployment')]:
    row('C',w,goal,'Verified shared revision','Backend missing. No new release','Return.json','Blocked')
for i,(ws,action,expected,result,f) in enumerate([
 ('W6','Open both GitHub launch links','Hosted preview opens','Preview unavailable','../Local_checks.txt'),
 ('W1','Test wrong identity and revocation','Member-only access','Local identity fixtures only','../Local_checks.txt'),
 ('W1','Dispute a source','Require review','Fixture passed. Live provenance pending','../Local_checks.txt'),
 ('W1','Disable workspace credential','Stop future use','Encrypted fixture and disable path tested locally','../Local_checks.txt'),
 ('W1','Revoke API key','Reject subsequent calls','Local HTTP 401','Client_journey.json'),
 ('W2/W3','Reconnect integrations','Real service receipts','Simulated remote services only','Branch.json'),
 ('W5','Review fairness and accessibility','Automated and human checks','Manual screen-reader review pending','Accessibility.json'),
 ('W6','Recover from lost response','No duplicate release','Loopback only','Portfolio_release.json')],1):
    row('AKAI',ws,action,expected,result,f,'Blocked' if i==1 else 'Partial','R'+str(i))
with (root/'Acceptance_matrix.csv').open('w',newline='') as file:
    writer=csv.DictWriter(file,fieldnames=rows[0].keys())
    writer.writeheader()
    writer.writerows(rows)
summary=dict(decision='HOLD',candidate=sys.argv[2],reviewedUTC=stamp,scope='Local only',rows=len(rows),axeScreens=len(axe),responsive=len(views),serviceSpendINR=0,counts={s:sum(r['status']==s for r in rows) for s in ['Local pass','Partial','Blocked']})
(root/'Acceptance.json').write_text(json.dumps(summary,indent=2))
print(summary)
sys.exit(0 if '--report-only' in sys.argv else 2)
