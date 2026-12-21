// The guide compiler never receives the target API or scoring cases.
function compileInventory(text){
  const lines=text.trim().split(/\r?\n/)
  if(text.length>500||lines.length!==4||!/^Shelf v[1-9]\d?$/.test(lines[0]))throw Error("Use the four-line Shelf guide format.")
  const rules=new Map()
  for(const line of lines.slice(1)){
    const match=/^(Reserved|Shortage|Duplicate) (returns (true|false|[A-Z][A-Z_]{1,23})|throws ([A-Z][A-Za-z]{1,23}))\.$/.exec(line)
    if(!match||rules.has(match[1]))throw Error("Use one rule per outcome. Check spelling and punctuation.")
    const key=match[4]?"throw:"+match[4]:"return:"+match[3]
    if([...rules.values()].includes(key))throw Error("Conflicting guide. Two outcomes share the same signal.")
    rules.set(match[1],key)
  }
  return {version:lines[0],source:inventorySource(rules)}
}

function inventorySource(rules){
  const tests=[...rules].map(([label,key],i)=>(i?'    ':'  return ')+'data === '+JSON.stringify(key)+' ? '+JSON.stringify(label)+' :')
  return ['function solve(data) {',...tests,'    "Unknown"','}'].join("\n")
}

// Independent mock of an atomic service. The draft only interprets its signals.
function shelfFixture(version,initial){
  let left=initial
  const done=new Set()
  return {get left(){return left},take(q,id){
    if(done.has(id))return version===1?"EXISTS":"REPLAY"
    if(q>left){
      if(version===1)return false
      const error=new Error()
      error.name="NoCopies"
      throw error
    }
    left-=q;done.add(id)
    return true
  }}
}

function shelfCases(version){
  const cases=[]
  function record(label,stock,q,id,expected){
    let input
    try{input="return:"+String(stock.take(q,id))}catch(e){input="throw:"+e.name}
    cases.push({label,input,expected})
  }
  const stock=shelfFixture(version,4)
  record("Two copies",stock,2,"a","Reserved")
  record("Same request again",stock,2,"a","Duplicate")
  record("Too many",stock,3,"b","Shortage")
  record("Exactly enough",stock,2,"c","Reserved")
  record("Empty shelf",stock,1,"d","Shortage")
  record("Replay after depletion",stock,2,"c","Duplicate")
  cases.push({label:"Unexpected exception",input:"throw:Offline",expected:"Unknown"},
    {label:"Unrecognized reply",input:"return:OTHER",expected:"Unknown"})
  return cases
}

function createAdaptation(el){
  const guide=el("adaptGuide"),target=el("adaptTarget"),status=el("adaptStatus"),code=el("adaptCode"),rows=el("adaptRows")
  const run=el("adaptRun")
  const citations=el("adaptEvidence")
  function forgetEvidence(){citations.hidden=true;citations.textContent=""}
  let worker,timeout,expiry
  function clearResult(){
    clearTimeout(timeout);worker?.terminate();worker=null
    status.textContent=code.value=rows.textContent=""
    code.hidden=rows.hidden=true
    run.disabled=!guide.value.trim()
  }
  function reset(){
    forgetEvidence();clearTimeout(expiry);guide.value="";target.value="2";clearResult()
  }
  function edit(){
    forgetEvidence();clearResult();clearTimeout(expiry)
    if(guide.value)expiry=setTimeout(()=>{reset();status.textContent="Guide and results expired."},900000)
  }
  guide.oninput=target.onchange=edit
  el("adaptClear").onclick=reset
  for(const v of [1,2])el("adaptLoad"+v).onclick=()=>{
    if(guide.value&&!confirm("Replace this temporary guide and clear its results?"))return
    target.value=String(v)
    guide.value="Shelf v"+v+"\nReserved returns true.\n"+(v===1?"Shortage returns false.\nDuplicate returns EXISTS.":"Shortage throws NoCopies.\nDuplicate returns REPLAY.")
    edit()
  }
  el("adaptResearch").onclick=()=>{
    if(guide.value&&!confirm("Replace this temporary guide and clear its results?"))return
    guide.value="";edit()
    try{
      const result=researchShelf(Number(target.value))
      guide.value=result.guide;edit()
      citations.textContent=result.evidence;citations.hidden=false
      run.onclick()
    }catch(e){status.textContent=e.message}
  }
  run.onclick=()=>{
    clearResult()
    let draft
    try{draft=compileInventory(guide.value)}catch(e){status.textContent=e.message;return}
    const version=Number(target.value),cases=shelfCases(version)
    const baseline=inventorySource(new Map([["Reserved","return:true"]]))
    try{
      const current=worker=new Worker("./solve-worker.js?v=1")
      const fail=()=>{if(worker===current){clearResult();status.textContent="Worker unavailable or draft unsupported. No score."}}
      timeout=setTimeout(fail,5000)
      current.onerror=fail
      let before
      const send=source=>current.postMessage({source,cases:JSON.stringify(cases)})
      current.onmessage=({data})=>{
        if(worker!==current)return
        if(!data.rows||data.rows.some(r=>r.error))return fail()
        if(!before){before=data.rows;send(draft.source);return}
        const after=data.rows,count=rs=>rs.filter(r=>r.ok).length
        clearResult()
        status.textContent=draft.version+" → API v"+version+" · Before "+count(before)+"/8 → After "+count(after)+"/8 · "+
          (after.every(r=>r.ok)?"All sample cases passed.":"Mismatch. Review the guide and API.")
        code.hidden=rows.hidden=false;code.value=draft.source
        rows.textContent=cases.map((c,i)=>(after[i].ok?"Pass":"Fail")+" · "+c.label+" · "+c.input+" · expected "+c.expected+" · "+before[i].actual+" → "+after[i].actual).join("\n")
      }
      run.disabled=true;status.textContent="Comparing both drafts…";send(baseline)
    }catch{clearResult();status.textContent="Worker unavailable. No score."}
  }
  reset()
  return {reset,get dirty(){return !!guide.value}}
}

// Local reference shelf. Retrieval has no access to the simulator or test cases.
const shelfManuals=[
  {api:1,method:"take",title:"Reservations",body:"A successful reservation returns true. If stock is insufficient, the service returns false."},
  {api:2,method:"take",title:"Retrying a request",body:"When a request ID is reused, the service replies with REPLAY. Keep the original receipt."},
  {api:2,method:"release",title:"Cancellations",body:"A repeated request returns CANCELLED."},
  {api:1,method:"take",title:"Request IDs",body:"A repeated request returns EXISTS. Use a new ID for each purchase."},
  {api:2,method:"take",title:"Stock limits",body:"If there are too few copies, the service raises NoCopies."},
  {api:2,method:"take",title:"Confirmation",body:"On success, the service returns true."}
]
function researchShelf(api,docs=shelfManuals){
  const known=new Map([["Reserved","returns true"]])
  const topics=[
    ["Reserved",/^(?:A successful reservation|On success, the service) /],
    ["Shortage",/^If (?:stock is insufficient|there are too few copies), the service /],
    ["Duplicate",/^(?:A repeated request|When a request ID is reused, the service) /]
  ]
  const missing=topics.filter(([name])=>!known.has(name)).map(([name])=>name)
  const evidence=["Missing from baseline · "+missing.join(", ")]
  const found=new Set()
  for(const doc of docs){
    if(doc.api!==api||doc.method!=="take")continue
    for(const sentence of doc.body.split(/(?<=\.)\s+/)){
      for(const [name,prefix] of topics){
        if(!prefix.test(sentence))continue
        const signal=/^(returns|replies with|raises|throws) (true|false|[A-Z][A-Za-z_]{1,23})\.$/.exec(sentence.replace(prefix,""))
        if(!signal)throw Error("Unsupported wording in "+doc.title+". No draft generated.")
        const rule=(["raises","throws"].includes(signal[1])?"throws ":"returns ")+signal[2]
        if(known.has(name)&&known.get(name)!==rule)throw Error("Conflicting evidence for "+name+". No draft generated.")
        known.set(name,rule);found.add(name)
        evidence.push(name+" · Shelf v"+api+" / take / "+doc.title+" — "+sentence)
      }
    }
  }
  const absent=topics.filter(([name])=>!found.has(name)).map(([name])=>name)
  if(absent.length)throw Error("Missing documentation for "+absent.join(", ")+". No draft generated.")
  const guide=["Shelf v"+api,...topics.map(([name])=>name+" "+known.get(name)+".")].join("\n")
  compileInventory(guide)
  return {guide,evidence:evidence.join("\n")}
}
