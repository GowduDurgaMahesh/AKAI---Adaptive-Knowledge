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
  let worker,timeout,expiry
  function clearResult(){
    clearTimeout(timeout);worker?.terminate();worker=null
    status.textContent=code.value=rows.textContent=""
    code.hidden=rows.hidden=true
    run.disabled=!guide.value.trim()
  }
  function reset(){
    clearTimeout(expiry);guide.value="";target.value="2";clearResult()
  }
  function edit(){
    clearResult();clearTimeout(expiry)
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
