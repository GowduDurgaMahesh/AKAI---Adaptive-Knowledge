"""Summarise a local exercise. Never contacts a provider or permits deployment."""
from pathlib import Path
from datetime import datetime,timezone
import hashlib,json,sys
if not __debug__:raise SystemExit('Run without -O')
root=Path(sys.argv[1])
def read(name):return json.loads((root/name).read_text())
pair=read('Rehearsal.json')
recovery=read('Recovery.json')
prior=read('Phase13.json')
log=(root.parent/'Local_checks.txt').read_text()
rev=pair['candidate']['revision']
assert pair['workerPausedHTTP']==503 and pair['previewHealthHTTP']==200
assert pair['productionWrites']==0 and len(pair['cases'])==6
assert recovery['coldRestore'] and recovery['tamperRejected'] and recovery['unassignedDocumentReadDenied']
assert len(recovery['databases'])==2 and all(d['matched'] and d['verifiedMemoryRows']>=2 for d in recovery['databases'])
assert log.count('incident pause, owner and external denial')==2
assert '78 passed' in log and 'Encrypted cold restore' in log
assert read('Return.json')['newReleaseCount']==0
assert len(read('Responsive_checks.json'))==41
assert all(not d['violations'] for d in read('Accessibility.json').values())
files={p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(root.iterdir()) if p.is_file() and p.name!='Launch_record.json'}
report=dict(reviewTimeUTC=datetime.now(timezone.utc).isoformat(),candidate=rev,scope='Local exercise only',
 decision='HOLD',productionOperationId=None,productionDestination=None,ownerApproval=None,
 productionLastGood=None,serviceSpendINR=0,priorDecision=prior['decision'],
 localChecks=['Web and Worker pair','Maintenance and denial','Encrypted restore','Data and memory comparison'],
 blockers=['Phase 13 incomplete for this revision','No approved destination or owner sign-off',
 'Hosted capacity, spending stops and private restore unverified','No hosted identity, provider or GitHub link proof',
 'Shared stock, human accessibility and real integrations pending'],evidenceSHA256=files)
(root/'Launch_record.json').write_text(json.dumps(report,indent=2))
print('HOLD — rehearsal recorded. No production operation.')
sys.exit(0 if '--report-only' in sys.argv else 2)
