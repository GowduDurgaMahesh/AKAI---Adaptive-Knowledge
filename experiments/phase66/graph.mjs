import {randomUUID} from "node:crypto"
import {core,design,build,testFixture,findings,releasable} from "./booknest.mjs"

// This standalone experiment never uses hosted tracing or an inference API.
for(const key of ["LANGSMITH_TRACING","LANGCHAIN_TRACING_V2","LANGCHAIN_TRACING","LANGSMITH_TRACING_V2"])
  process.env[key]="false"
const {StateGraph,Annotation,START,END,MemorySaver,Command,interrupt}=await import("@langchain/langgraph")

const State=Annotation.Root({
  scenario:Annotation(), revision:Annotation(), approved:Annotation(), checks:Annotation(),
  issues:Annotation(), outcome:Annotation(), route:Annotation(),
  trail:Annotation({reducer:(a,b)=>a.concat(b),default:()=>[]})
})
const documents=["Requirements","Technical constraints","Navigation","Design","Storage","Implementation"]
function gate(state,action,review){
  const decision=interrupt({action,revision:state.revision,review})
  return decision===true
}
const visit=(name,changes={})=>({trail:[name],...changes})
const stop=(name,outcome)=>visit(name,{outcome,route:END})

function compile(saver){
  const graph=new StateGraph(State)
    .addNode("coordinator",s=>{
      const approved=gate(s,"documents",documents)
      if(core.reviewBlocked(documents.length,approved?6:0,false))return stop("coordinator","declined")
      return visit("coordinator",{route:"design"})
    })
    .addNode("design",s=>{
      const approved=gate(s,"design",design)
      if(!approved)return stop("design","declined")
      return visit("design",{approved,route:"coding"})
    })
    .addNode("coding",s=>{
      if(core.stage(false,false,true,s.approved,false,false,false,true,false,false,true,true)!=="local")
        return stop("coding","blocked")
      if(Object.keys(build(s)).length!==4)throw Error("Incomplete fixture")
      return visit("coding",{route:"testing"})
    })
    .addNode("testing",s=>{
      if(!core.canTest(true,true,s.approved,false,false))return stop("testing","blocked")
      const checks=testFixture(s)
      if(checks.passed)return visit("testing",{checks,route:"privacy"})
      if(checks.repair&&s.revision===1)return visit("testing",{checks,route:"correction"})
      return visit("testing",{checks,outcome:"blocked",route:END})
    })
    .addNode("correction",s=>{
      if(!gate(s,"repair",s.checks.repair))return stop("correction","declined")
      return visit("correction",{revision:s.revision+1,checks:null,route:"coding"})
    })
    .addNode("privacy",s=>{
      const issues=findings(s)
      return visit("privacy",{issues,route:issues?END:"delivery",outcome:issues?"blocked":"pending"})
    })
    .addNode("delivery",s=>{
      const blocked=!!s.issues||!releasable(s)
      const locked=!!core.releaseReason(s.approved,false,false)
      const allowed=consent=>core.releaseActions(locked,true,blocked,false,s.checks.passed,consent)
      if(!(allowed(false)&2))return stop("delivery","blocked")
      const answer=gate(s,"delivery",{steps:s.checks.steps,issues:s.issues,operation:"Dry run only"})
      return stop("delivery",allowed(answer)&4?"ready":"declined")
    })
    .addEdge(START,"coordinator")
  for(const id of ["coordinator","design","coding","testing","correction","privacy","delivery"])
    graph.addConditionalEdges(id,s=>s.route)
  return graph.compile({checkpointer:saver})
}

// A run owns its saver and thread. Rebuilding the graph never reuses a decision.
export function session(scenario="clean"){
  if(!["clean","broken","repeat","privacy"].includes(scenario))throw Error("Unknown fixture")
  const saver=new MemorySaver(),id=randomUUID()
  const config={configurable:{thread_id:id},recursionLimit:16}
  let graph=compile(saver),busy=false,started=false,closed=false,pending=null
  async function clear(){
    closed=true
    pending=null
    await saver.deleteThread(id)
    if(await saver.getTuple(config))throw Error("Thread cleanup failed")
  }
  async function invoke(input){
    busy=true
    try{
      const result=await graph.invoke(input,config)
      const pause=result.__interrupt__?.[0]
      if(pause){
        pending={...pause.value,token:pause.id}
        return structuredClone(pending)
      }
      if(!["declined","ready","blocked"].includes(result.outcome))throw Error("Incomplete run")
      const summary={outcome:result.outcome,trail:result.trail,revision:result.revision,
        steps:result.checks?.steps??0,issues:result.issues??null}
      await clear()
      return summary
    }catch(error){
      await clear()
      throw error
    }finally{busy=false}
  }
  function available(){
    if(closed||busy)throw Error("Run closed or busy")
  }
  return {
    start(){
      available()
      if(started)throw Error("Run already started")
      started=true
      return invoke({scenario,revision:1,approved:false,outcome:"pending"})
    },
    resume(ticket,decision){
      available()
      if(!pending||ticket?.token!==pending.token||ticket.action!==pending.action||
        ticket.revision!==pending.revision||typeof decision!=="boolean")throw Error("Invalid approval")
      pending=null
      return invoke(new Command({resume:decision}))
    },
    async recover(){
      available()
      if(!pending)throw Error("No paused run")
      busy=true
      try{
        graph=compile(saver)
        const snapshot=await graph.getState(config)
        const pause=snapshot.tasks.flatMap(t=>t.interrupts)[0]
        if(!pause||pause.id!==pending.token)throw Error("Missing checkpoint")
        pending={...pause.value,token:pause.id}
        return structuredClone(pending)
      }catch(error){await clear();throw error}
      finally{busy=false}
    },
    async hasCheckpoint(){return !!await saver.getTuple(config)},
    cancel(){available();return clear()}
  }
}
