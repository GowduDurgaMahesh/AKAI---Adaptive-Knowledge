// Fixed, local exercises only. Never interpret a passage or project as code.
const reservationPython=`import sqlite3
from contextlib import closing

SCHEMA = """
CREATE TABLE inventory (item TEXT PRIMARY KEY NOT NULL,
    units INTEGER NOT NULL CHECK (units >= 0));
CREATE TABLE decisions (item TEXT NOT NULL, request_id TEXT NOT NULL,
    confirmed INTEGER NOT NULL CHECK (confirmed IN (0,1)),
    PRIMARY KEY (item, request_id));
"""

def reserve(path, item, request_id):
    # One request ID per logical attempt, unique within the item.
    if not all(isinstance(x, str) and x.strip() for x in (item, request_id)):
        raise ValueError("Expected item and request ID")
    with closing(sqlite3.connect(path, timeout=5, isolation_level=None)) as db:
        db.execute("BEGIN IMMEDIATE")
        try:
            args = (item, request_id)
            prior = db.execute(
                "SELECT confirmed FROM decisions WHERE item=? AND request_id=?",
                args).fetchone()
            if prior is None:
                updated = db.execute(
                    "UPDATE inventory SET units=units-1 WHERE item=? AND units>0",
                    (item,))
                confirmed = updated.rowcount == 1
                db.execute("INSERT INTO decisions VALUES (?,?,?)", (*args, confirmed))
            else:
                confirmed = bool(prior[0])
            db.execute("COMMIT")
            return confirmed
        except Exception:
            if db.in_transaction:
                db.execute("ROLLBACK")
            raise`

// Each letter is the next step of one request. Enumerate both serial
// orders and all four overlapping read/write schedules for two requests.
function reservationTrial(units,ids,order,atomic){
  const reads=new Map(),decisions=new Map(),responses=[]
  for(const actor of order){
    const key=ids[actor==="A"?0:1]
    if(!reads.has(actor)){reads.set(actor,units);continue}
    if(atomic&&decisions.has(key)){responses.push(decisions.get(key));continue}
    const stock=atomic?units:reads.get(actor)
    const ok=stock>0
    if(ok)units=stock-1
    decisions.set(key,ok)
    responses.push(ok)
  }
  return [responses.filter(Boolean).length,units,decisions.size]
}
function reservationCases(atomic){
  const cases=[]
  function run(label,units,keys,order,expected){
    const actual=reservationTrial(units,keys,order,atomic)
    const describe=a=>a[0]+" positive replies, "+a[1]+" left, "+a[2]+" decisions"
    cases.push({label,ok:actual.join()===expected.join(),detail:describe(actual)+" · expected "+describe(expected)})
  }
  for(const order of ["AABB","ABAB","ABBA","BAAB","BABA","BBAA"])
    run("Last copy · "+order,1,["a","b"],order,[1,0,2])
  run("No copies",0,["a","b"],"ABAB",[0,0,2])
  run("Two copies",2,["a","b"],"ABAB",[2,0,2])
  run("Replay a success",1,["a","a"],"AABB",[2,0,1])
  run("Replay a rejection",0,["a","a"],"AABB",[0,0,1])
  return cases
}
function acceptResponse(response){
  return response.ok
}
function responseCases(guided){
  return [200,201,204,299,300,404,429,500].map(status=>{
    const response=new Response(null,{status})
    const actual=guided?acceptResponse(response):Boolean(response)
    const expected=status>=200&&status<300
    return {label:"HTTP "+status,ok:actual===expected,detail:(actual?"Accepted":"Rejected")+" · expected "+(expected?"accept":"reject")}
  })
}
function executionPlans(passages,route){
  const plans=[]
  for(const p of passages){
    if(p.expires<=Date.now()||!Number.isFinite(p.expires)||!p.excerpt)continue
    if(p.id==="isolation"&&p.topic==="Concurrent reservations"&&/serializing the writes/i.test(p.excerpt)&&route("transaction isolation")===p)
      plans.push({source:p,title:"Last-copy reservation",run:reservationCases,code:reservationPython,
        scope:"Browser simulation · A and B each read then write. The Python example requires SQLite and a new test database.",
        fix:"Replace stale reads with one serialized stock check and update. Replay the stored decision for the same request ID."})
    if(p.id==="fetch"&&p.topic==="Service contract"&&/response\.ok/i.test(p.excerpt)&&route("fetch errors")===p)
      plans.push({source:p,title:"HTTP response handling",run:responseCases,code:acceptResponse.toString(),
        scope:"Local Response objects only. No requests to your service or tests of network failures.",
        fix:"Check response.ok before accepting a resolved response. Reject statuses outside 200–299."})
  }
  return plans
}
function createExecution(el){
  const box=el("exerciseBox"),list=el("exerciseList")
  function reset(){list.replaceChildren();box.hidden=true}
  function render(passages,route){
    reset()
    for(const plan of executionPlans(passages,route)){
      const card=document.createElement("article");card.className="taskCard stack"
      function add(parent,tag,text){
        const n=document.createElement(tag);n.textContent=text;parent.append(n);return n
      }
      add(card,"h3",plan.title)
      add(card,"small",plan.scope)
      add(card,"small","Guide · "+plan.source.title)
      try{
        const before=plan.run(false),after=plan.run(true)
        const count=rows=>rows.filter(r=>r.ok).length
        const complete=after.length&&after.length===before.length&&after.every((r,i)=>r.label===before[i].label&&r.ok)
        add(card,"strong","Passed before "+count(before)+"/"+before.length+" → after "+count(after)+"/"+after.length)
        add(card,"p",plan.fix)
        const details=add(card,"details","")
        add(details,"summary","Inspect each result")
        after.forEach((r,i)=>add(details,"p",r.label+" · "+(r.ok?"Pass":"Fail")+"\nBefore · "+before[i].detail+"\nAfter · "+r.detail).className="output")
        if(complete){
          const code=add(card,"details","")
          add(code,"summary",plan.source.id==="isolation"?"Review Python example · separate runtime":"Review tested JavaScript")
          add(code,"pre",plan.code).className="output"
        }else add(card,"p","Unresolved checks. Inspect the failures before using this approach.")
      }catch{add(card,"p","Could not run this exercise. No result verified.")}
      list.append(card);box.hidden=false
    }
  }
  return {reset,render}
}
