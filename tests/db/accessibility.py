"""Local, simulated screens only. Store selectors and rule IDs without page text."""
import os,json
from pathlib import Path
def scan(page,label):
    if not os.environ.get('AKAI_ACCEPTANCE'):return
    script=Path('node_modules/axe-core/axe.min.js').read_text()
    if not page.evaluate("!!window.axe"):page.evaluate(script+'\n;void 0')
    report=page.evaluate("""async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']},iframes:false});
    return {version:axe.version,passes:r.passes.length,incomplete:r.incomplete.map(x=>x.id),violations:r.violations.map(x=>({id:x.id,impact:x.impact,targets:x.nodes.map(n=>n.target)}))}}""")
    path=Path(os.environ['EVIDENCE_DIR'])/'Accessibility.json'
    results=json.loads(path.read_text()) if path.exists() else {}
    results[label]=report
    path.write_text(json.dumps(results,indent=2))
    print('axe',label,[v['id'] for v in report['violations']])
