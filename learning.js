// These short probes are never added to the feature vectors. First column
// calibrates the passage weight. The remaining columns are reporting only.
const routingProbes=new Map(Object.entries({
  isolation:["Serialize competing writes","Can multiple writers change a record together?","Check transaction isolation for a reservation"],
  unittest:["Organize a TestCase","Group examples into a test suite","Choose a Python regression testing strategy"],
  sqlite:["Use placeholders for values","Pass parameters to execute a query","Check SQLite parameter binding"],
  storage:["Keep settings across browser sessions","Do saved values survive closing the window?","Review browser storage scope"],
  fetch:["Verify response.ok","Handle a 404 status code","Check fetch errors"],
  text:["Show raw HTML as plain characters","Set textContent for a node","Review safe text rendering"],
  layout:["Start with a single column","How do media queries work on screens?","Review responsive layouts"],
  labels:["Explicitly associate the label","Connect an input element with its id","Check accessible forms"],
  rls:["Create policies","Allow rows for authenticated users","Review Supabase row access"],
  node:["Match a test name pattern","Filter subtests by name","Run Node.js tests"]
}))
function trainGuideRouter(passages){
  const rows=passages.filter(p=>p.excerpt&&routingProbes.has(p.id.split("-")[0]))
  if(!rows.length)return null
  const ignore=new Set("a an and as at by can do for from how in into is it of on or should the this to we what when which will with are be has its you that use check review".split(" "))
  function vector(text){
    const words=new Set((text.toLowerCase().match(/[a-z]{2,}/g)||[]).filter(w=>!ignore.has(w)))
    return new Map([...words].map(w=>[w,1/Math.sqrt(words.size)]))
  }
  // Nearest centroid with cosine similarity. One metadata example per
  // class, then one labeled passage per class. Ties and weak matches abstain.
  function fit(weight){
    const classes=rows.map(row=>{
      const center=vector([row.title,row.topic,row.question].join(" "))
      if(weight)for(const [word,n] of vector(row.excerpt))center.set(word,(center.get(word)||0)+weight*n)
      return {row,center,norm:Math.hypot(...center.values())||1}
    })
    return text=>{
      const query=vector(text)
      const ranked=classes.map(({row,center,norm})=>{
        let dot=0
        for(const [word,n] of query)dot+=n*(center.get(word)||0)
        return {row,score:dot/norm}
      }).sort((a,b)=>b.score-a.score)
      const best=ranked[0]
      return best.score>=0.055&&best.score-(ranked[1]?.score||0)>0.025?best.row:null
    }
  }
  const calibration=[],tests=[]
  for(const row of rows){
    const [first,...rest]=routingProbes.get(row.id.split("-")[0])
    calibration.push({input:first,target:row})
    for(const input of rest)tests.push({input,target:row})
  }
  tests.push({input:"Tune guitar strings",target:null})
  const score=(route,cases)=>cases.filter(t=>route(t.input)===t.target).length
  const baseline=fit(0)
  const candidates=[1]
  if(score(fit(1),calibration)<calibration.length)candidates.push(2,0.5)
  const trained=candidates.map(weight=>fit(weight)).sort((a,b)=>score(b,calibration)-score(a,calibration))[0]
  const enabled=score(trained,calibration)>score(baseline,calibration)
  const results=tests.map(({input,target})=>({input,target,before:baseline(input),after:trained(input)}))
  return {results,rounds:candidates.length,enabled,route:enabled?trained:baseline,
    before:score(baseline,tests),after:score(trained,tests),classes:rows.length}
}

function createLearningPanel(el){
  const box=el("learningPanel"),examples=el("routingExamples"),summary=el("routingScore")
  const decision=el("routingDecision"),suggestion=el("routingSuggestion")
  const execution=createExecution(el),synthesis=createSynthesis(el)
  let current=null
  function reset(){
    synthesis.reset()
    execution.reset()
    current=null
    box.hidden=true;examples.replaceChildren()
    summary.textContent=decision.textContent=suggestion.textContent=""
  }
  function render(passages,query,task){
    reset()
    const model=trainGuideRouter(passages)
    if(!model)return
    execution.render(passages,model.route)
    synthesis.render(task,passages,model.route)
    current=model
    box.hidden=false
    const {before,after,results,rounds,classes}=model
    summary.textContent="Before "+before+"/"+results.length+" → After "+after+"/"+results.length+" · "+classes+(classes===1?" guide":" guides")+" · "+rounds+(rounds===1?" training round":" training rounds")
    const missed=results.filter(r=>r.target!==r.after)
    decision.textContent=(model.enabled?"Using passage training.":"Using the baseline because calibration did not improve.")+
      (missed.length?" Missed "+missed.length+(missed.length===1?" check.":" checks.")+" Review the examples before relying on this suggestion.":" All sample checks matched.")+
      (classes===1?" Only one guide available. This checks recognition and rejection only.":"")
    const label=r=>r?.title||"No match"
    for(const r of results){
      const line=document.createElement("p")
      line.textContent=(r.target===r.after?"Matched":"Missed")+" · "+r.input+" — Expected "+label(r.target)+" · Before "+label(r.before)+" · After "+label(r.after)
      examples.append(line)
    }
    suggest(query)
  }
  function suggest(query){
    suggestion.textContent=""
    if(current&&query.trim()){
      const hit=current.route(query)
      suggestion.textContent=hit?"Suggested guide · "+hit.title+" — "+hit.proof:"No clear guide for this question. Try a more specific term."
    }
  }
  return {render,reset,suggest}
}
