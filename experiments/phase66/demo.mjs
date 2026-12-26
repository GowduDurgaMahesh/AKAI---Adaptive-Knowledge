import {session} from "./graph.mjs"
const run=session("broken")
let ticket=await run.start()
while(ticket.token){
  console.log("Fictional approval",ticket.action,ticket.revision)
  if(ticket.action==="repair")ticket=await run.recover()
  ticket=await run.resume(ticket,true)
}
console.log(ticket)
console.log("Checkpoint remaining",await run.hasCheckpoint())
