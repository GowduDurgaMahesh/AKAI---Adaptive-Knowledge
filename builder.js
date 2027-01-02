// These functions are serialized into the downloaded project, never run by AKAI.
function decide(input) {
  if (input.action === "checkout" && input.active) {
    return {allowed:false, message:"This copy is already checked out."}
  }
  if (input.action === "return" && !input.active) {
    return {allowed:false, message:"This copy is already available."}
  }
  return {allowed:true, message:""}
}

function loanStorage(brand) {
  const key = "akai-demo:" + brand + ":v1"
  return {
    read:()=>JSON.parse(localStorage.getItem(key) || "[]"),
    save:loans=>localStorage.setItem(key,JSON.stringify(loans))
  }
}

function runProject(storageFactory) {
  "use strict"
  const project = JSON.parse(document.getElementById("design-data").textContent)
  const root = document.getElementById("app")
  const live = document.getElementById("status")
  const store = project.library && storageFactory ? storageFactory(project.brand) : null
  const screens = project.screens
  let index = 0, selected = "", selectedId = "", trail = [], loans = [], memoryOnly = false
  const fields = new Map()
  function node(tag, value, kind = "") {
    const e = document.createElement(tag)
    e.textContent = value
    e.className = kind
    return e
  }
  function button(label, click, kind = "") {
    const b = node("button",label,kind)
    b.type = "button"
    b.onclick = click
    return b
  }
  function loadLoans() {
    if (!store || memoryOnly) return
    try {
      const stored = store.read()
      if (!Array.isArray(stored) || stored.some(id => typeof id !== "string")) throw Error()
      loans = stored
    } catch { memoryOnly = true }
  }
  function openScreen(next, message = "") {
    trail = [...trail.slice(-24),index]
    index = next
    render(message)
  }
  function apply(action, next) {
    if (project.library) loadLoans()
    const active = loans.includes(selectedId)
    const s = screens[index]
    const result = decide({action, active, item:selected, screen:s.title, fields:fields.get(index) || []})
    if (!result || result.allowed !== true) {
      live.textContent = result?.message || "Please review your selection."
      return
    }
    if (action === "checkout" || action === "return") {
      if (!selectedId || (action === "checkout") === active) {
        render("Status changed. Review this copy again.")
        return
      }
      loans = active ? loans.filter(id => id !== selectedId) : [...loans,selectedId]
      if (store && !memoryOnly) {
        try {store.save(loans)}
        catch {memoryOnly=true}
      }
    }
    openScreen(next,result.message || "")
  }
  function render(message = "") {
    if (project.library) loadLoans()
    const s = screens[index]
    root.replaceChildren()
    const head = node("div","","bar")
    head.append(node("strong",project.brand),node("span",(index+1)+" / "+screens.length))
    const title = node("h1",s.title)
    title.tabIndex = -1
    root.append(head,title)
    const detail = project.library && s.layout==="detail" && selectedId
    const success = project.library && s.layout==="success" && selectedId
    const active = loans.includes(selectedId)
    const status = active ? "Checked out" : "Available"
    if (selected && s.layout!=="list") root.append(node("strong",selected,"selection"))
    if (detail || success) root.append(node("p",status))
    else if (project.library && s.layout==="list") root.append(node("p","Choose a copy to check out or return."))
    else root.append(node("p",s.description))
    const body = node("div","","rows")
    root.append(body)
    if (!detail && !success) s.items.forEach((item,i)=>{
      if (s.layout === "list") {
        const id = JSON.stringify([index,i,item])
        const label = project.library ? item+" · "+(loans.includes(id)?"Checked out":"Available") : item
        body.append(button(label,()=>{
          selected=item
          selectedId=id
          openScreen(s.next)
        },"item"))
      } else if (s.layout === "form") {
        const input = document.createElement("input")
        const row = node("label",item)
        const values = fields.get(index) || s.items.map(()=>"")
        fields.set(index,values)
        input.value=values[i]
        input.maxLength=200
        input.autocomplete="off"
        input.oninput=()=>{values[i]=input.value}
        row.append(input)
        body.append(row)
      } else body.append(node("div",item,"item"))
    })
    if (s.layout==="success" && !project.library) {
      for (const [k,values] of fields) values.forEach((value,i)=>{
        if (value) body.append(node("p",screens[k].items[i]+" · "+value))
      })
    }
    const actions=node("div","","actions")
    if (trail.length) actions.append(button("Back",()=>{index=trail.pop();render()},"back"))
    if (s.layout!=="list") {
      const action = detail ? (active ? "return" : "checkout") : "continue"
      const label = detail ? (active ? "Return copy" : "Check out") : s.action
      actions.append(button(label,()=>apply(action,s.next),"primary"))
    }
    root.append(actions)
    live.textContent = [message, memoryOnly?"Storage unavailable. Changes reset on reload.":project.library&&!store?"Changes reset on reload.":""].filter(Boolean).join(" ")
    title.focus()
  }
  render()
}

// Compile only declared, bounded behavior. Never use a project name as executable code.
const cartLimit=24
function behaviorPlan(design){
  const screens=design?.screens||[]
  const intent=[design?.direction,...screens.flatMap(s=>[s.title,s.description,s.action])].join(" ")
  const game=/\bludo\b/i.test(intent)||/\broll (?:the |a )?(?:die|dice)\b/i.test(intent)&&/\b(?:pieces?|tokens?|pawns?)\b/i.test(intent)
  const blocked=reason=>({kind:"unsupported",reason})
  if(/^Local workflow\./i.test(design?.direction)){
    if(screens.length<2||screens.length>8||screens.some((s,i)=>s.next!==(i+1)%screens.length||
        (i===screens.length-1?s.layout!=="success":!["list","form"].includes(s.layout))))
      return blocked("Use 1–7 linked list or form steps followed by a summary linked to the start.")
    if(new Set(screens.map(s=>s.title.trim().toLowerCase())).size!==screens.length)return blocked("Give each step a different title. Summary is reserved.")
    for(const s of screens.slice(0,-1)){
      const names=s.items.map(x=>(s.layout==="form"?flowField(x).label:x).trim().toLowerCase())
      if(names.length<2||names.length>4||new Set(names).size!==names.length||names.some(x=>!x||/[\[\]]/.test(x)))
        return blocked("Use 2–4 distinct names per step. Only form fields can end with [email] or [number].")
    }
    const conditions=[]
    for(const [i,s] of screens.entries()){
      if(!/(?:\sif(?:\s|$)|=)/i.test(s.title))continue
      const match=s.title.match(/^(.+?)\s+if\s+([^=]+?)\s*=\s*([^=]+)$/i)
      const error="Step "+(i+1)+" needs an earlier choice and an exact option. Example: Form Address if Method = Delivery: Street, City."
      if(!match||s.layout!=="form"||/\sif\s|=/i.test(match[1]))return blocked(error)
      const source=screens.findIndex(step=>step.title.trim().toLowerCase()===match[2].trim().toLowerCase())
      if(source<0||source>=i||screens[source].layout!=="list")return blocked(error)
      const option=screens[source].items.findIndex(item=>item.trim().toLowerCase()===match[3].trim().toLowerCase())
      if(option<0)return blocked(error)
      conditions.push({step:i,source,option})
    }
    return {kind:"workflow",conditions}
  }
  if(/\b(?:chess|checkers|sudoku|tic[ -]tac[ -]toe|platformer)\b/i.test(intent))
    return blocked("Unsupported game behavior. Verify the requested rules before release.")
  if(game){
    if(!/\bludo\b/i.test(intent)&&!/\b(?:safe squares?|home lane)\b/i.test(intent))
      return blocked("Unknown dice rules. Specify a supported game before generating a release.")
    if(screens.length!==3||!screens.every((s,i)=>s.next===(i+1)%3)||!/(?:roll|dice|die)/i.test(screens[1].action))
      return blocked("Use three linked screens in order: Start, Board with Roll die, and Winner with Restart.")
    if(/\b(?:online|networked|bots?|cpu|solo|computer opponents?|against (?:a |the )?(?:computer|ai)|ai opponents?|vs\.? (?:computer|ai)|multiplayer server|blockades?|teams?)\b/i.test(intent.replace(/\b(?:no|without) (?:online|bots?|teams?|blockades?)\b/gi,"")))
      return blocked("Only local individual players sharing a device are supported.")
    function count(noun,fallback,min){
      const term=intent.match(new RegExp("\\b(\\d+|one|two|three|four|five|six|seven|eight)[ -]+"+noun+"s?\\b","i"))
      if(!term)return fallback
      const n=Number(term[1])||["","one","two","three","four"].indexOf(term[1].toLowerCase())
      return n>=min&&n<=4?n:0
    }
    const players=count("player",2,2),pieces=count("(?:piece|pawn|token)",4,1)
    if(!players||!pieces||/\b(?:\d+|two|three|four)\s*(?:[-–]|to|or)\s*(?:\d+|two|three|four)[ -]+(?:players|pieces)/i.test(intent))return blocked("Specify one fixed player count (2–4) and 1–4 pieces per player.")
    return {kind:"race",players,pieces}
  }
  if(/\b(?:roll (?:the |a )?(?:die|dice)|playable game|start game|play game)\b/i.test(intent))
    return blocked("No verified rules for this game. The screen prototype cannot be released as a game.")
  if(/\b(?:shopping cart|add to cart|view cart|review cart|cart|basket checkout)\b/i.test(intent)){
    if(screens.length!==3||!screens.every((s,i)=>s.next===(i+1)%3&&s.layout===["list","detail","success"][i]))
      return blocked("Link List → Detail → Success → List for a shopping cart.")
    if(/\b(?:stripe|razorpay|upi|paypal|payments?|shipping|tax|gst|discounts?|coupons?|inventory)\b/i.test(intent.replace(/\b(?:no|without) (?:real )?payments?\b/gi,"")))
      return blocked("Only a local demo cart with item totals is supported. Remove payment, stock or pricing extras.")
    const products=[],seen=new Set()
    for(const item of screens[0].items){
      const match=item.match(/^(.+?)\s+₹(\d{1,6})(?:\.(\d{1,2}))?$/u)
      const name=match?.[1].trim(),price=match&&Number(match[2])*100+Number((match[3]||"").padEnd(2,"0"))
      if(!name||name.includes("₹")||!price||seen.has(name.toLowerCase()))
        return blocked("Use distinct product names and positive prices, for example Notebook ₹49.50.")
      seen.add(name.toLowerCase())
      products.push({name,price})
    }
    if(products.length<2||products.length>cartLimit)return blocked("Use 2–24 products.")
    return {kind:"cart",products}
  }
  const loan=screens.length===3&&screens[0].layout==="list"&&screens[0].next===1&&screens[1].layout==="detail"&&screens[1].next===2&&screens[2].layout==="success"&&screens[2].next===0&&/check[ -]?out|borrow/i.test(screens[1].action)
  return {kind:loan?"loan":"navigation"}
}

// Pure state transitions shared by exported games and the isolated test runner.
function raceRules({players,pieces}){
  const seats=players===2?[0,2]:[0,1,2,3].slice(0,players)
  const start=()=>({seat:0,roll:0,sixes:0,winner:null,notice:"Roll a six to enter.",positions:seats.map(()=>Array(pieces).fill(-1))})
  const cell=(seat,distance)=>(distance+13*seats[seat])%52
  const safe=id=>id%13===0||id%13===8
  function options(s){
    if(s.winner!==null||!s.roll)return []
    return s.positions[s.seat].flatMap((pos,i)=>(pos<0?s.roll===6:pos+s.roll<=57)?[i]:[])
  }
  function finish(s,extra){
    s.roll=0
    if(!extra){s.seat=(s.seat+1)%players;s.sixes=0}
  }
  function dispatch(s,action,value){
    if(s.winner!==null||!Number.isInteger(value))return false
    if(action==="roll"){
      if(s.roll||value<1||value>6)return false
      s.roll=value
      s.sixes=value===6?s.sixes+1:0
      if(s.sixes===3){
        s.notice="Third six. Turn passed."
        finish(s,false)
      }else if(!options(s).length){
        s.notice="Rolled "+value+". No legal move."
        finish(s,value===6)
      }else s.notice="Rolled "+value+". Choose a piece."
      return true
    }
    if(action!=="move"||!options(s).includes(value))return false
    const team=s.positions[s.seat],to=team[value]<0?0:team[value]+s.roll
    team[value]=to
    if(team.every(n=>n===57)){
      s.winner=s.seat
      finish(s,true)
      return true
    }
    let captured=false
    const target=cell(s.seat,to)
    if(to<52&&!safe(target))s.positions.forEach((rivals,j)=>{
      if(j!==s.seat)rivals.forEach((n,k)=>{
        if(n>=0&&n<52&&cell(j,n)===target){rivals[k]=-1;captured=true}
      })
    })
    s.notice=captured?"Captured! Roll again.":s.roll===6?"Six! Roll again.":to===57?"Piece home.":"Roll the die."
    finish(s,captured||s.roll===6)
    return true
  }
  return {start,options,cell,safe,dispatch,seats}
}

function playRace(design,engine,die=()=>1+Math.floor(Math.random()*6)){
  const root=document.getElementById("app"),status=document.getElementById("status")
  const names=["Red","Green","Blue","Gold"]
  const player=i=>names[engine.seats[i]]
  let state=engine.start(),started=false,lastRoll=null
  function add(parent,tag,text,cls=""){
    const node=document.createElement(tag)
    node.textContent=text;node.className=cls;parent.append(node)
    return node
  }
  function grid(x,y,turns){
    while(turns-->0)[x,y]=[14-y,x]
    return (y+1)+" / "+(x+1)
  }
  function render(){
    const won=state.winner!==null
    const screen=design.screens[!started?0:won?2:1]
    root.replaceChildren()
    add(root,"strong",design.brand,"brand")
    add(root,"h1",screen.title)
    status.textContent=""
    if(!started||won){
      add(root,"p",won?player(state.winner)+" wins!":screen.description)
      add(root,"p",state.positions.length+" local players · "+state.positions[0].length+" pieces each")
      add(root,"button",screen.action,"primary").onclick=()=>{
        state=engine.start();lastRoll=null;started=!won;render()
      }
      return
    }
    const board=add(root,"div","","board"),cells=[],lanes=[],yards=[]
    function tile(x,y,k,cls){
      const e=add(board,"div","",cls)
      e.style.gridArea=grid(x,y,k)
      return e
    }
    for(let k=0;k<4;k++){
      const base=tile(0,0,k,"yard team"+k)
      base.style.gridArea=["1/1/7/7","1/10/7/16","10/10/16/16","10/1/16/7"][k]
      yards.push(base)
      if(!engine.seats.includes(k))base.classList.add("unused")
      const arc=[[1,6],[2,6],[3,6],[4,6],[5,6],[6,5],[6,4],[6,3],[6,2],[6,1],[6,0],[7,0],[8,0]]
      for(const [x,y] of arc){
        const n=cells.length
        cells.push(tile(x,y,k,"cell"+(engine.safe(n)?" safe":"")+(n%13===0?" team"+k:"")))
      }
      lanes.push(Array.from({length:5},(_,n)=>tile(n+1,7,k,"cell team"+k)))
    }
    add(board,"div","★","center")
    const choices=engine.options(state)
    function act(action,value){
      const seat=state.seat
      if(engine.dispatch(state,action,value)){
        if(action==="roll")lastRoll={seat,value}
        render()
        root.querySelector(".controls button:enabled,.primary")?.focus({preventScroll:true})
      }
    }
    const scores=add(root,"div","","scores")
    state.positions.forEach((tokens,i)=>{
      const k=engine.seats[i]
      const score=add(scores,"span",player(i)+" "+tokens.filter(p=>p===57).length+"/"+tokens.length,"team"+k)
      if(i===state.seat)score.setAttribute("aria-current","true")
      tokens.forEach((p,j)=>{
        if(p===57)return
        const box=p<0?yards[k]:p<52?cells[engine.cell(i,p)]:lanes[k][p-52]
        const b=add(box,"button",String(j+1),"piece team"+k)
        const safe=p>=0&&p<52&&engine.safe(engine.cell(i,p))
        b.setAttribute("aria-label",player(i)+" piece "+(j+1)+(safe?" on safe square":""))
        b.disabled=i!==state.seat||!choices.includes(j)
        b.onclick=()=>act("move",j)
        if(box.children.length>1)box.classList.add("stacked")
      })
    })
    for(const box of cells)if(box.children.length>4){
      const all=[...box.children]
      box.title=all.map(b=>b.getAttribute("aria-label")).join(", ")
      box.replaceChildren(...all.sort((a,b)=>Number(a.disabled)-Number(b.disabled)).slice(0,3))
      add(box,"small","+"+(all.length-3))
    }
    const turn=add(root,"div","","turn")
    const panel=add(turn,"div","","turnText")
    const who=player(state.seat)
    add(panel,"strong",who+(state.roll?" · Choose a piece":" · Roll the die"))
    let detail=state.notice
    if(lastRoll){
      const face=add(turn,"span","","die")
      face.setAttribute("aria-hidden","true")
      for(const dot of [[],[5],[1,9],[1,5,9],[1,3,7,9],[1,3,5,7,9],[1,3,4,6,7,9]][lastRoll.value]){
        const pip=add(face,"i","")
        pip.style.gridArea=Math.ceil(dot/3)+" / "+(1+(dot-1)%3)
      }
      const note=state.roll?"":state.notice.startsWith("Rolled ")?"No legal move.":state.notice==="Roll the die."?"":state.notice
      detail=player(lastRoll.seat)+" rolled "+lastRoll.value+"."+(note?" "+note:"")
    }
    add(panel,"small",detail)
    status.textContent=detail+" "+who+(state.roll?", choose a piece.":", roll the die.")
    const controls=add(root,"div","","controls")
    const roll=add(controls,"button",screen.action,"primary")
    roll.disabled=!!state.roll
    roll.onclick=()=>act("roll",die())
    for(const i of choices)add(controls,"button","Move "+(i+1),"move").onclick=()=>act("move",i)
    const rules=add(root,"details","")
    add(rules,"summary","How to play")
    add(rules,"p","Enter on six. Travel clockwise and finish by exact roll. Stars are safe. Capture all opponents on other squares. Pieces never block. Roll again on a six or capture. Three sixes end the turn. Finish all your pieces to win.")
  }
  render()
}
const raceStyle=`
body{margin:0;background:#101d34;color:#f7f5ed;font:16px system-ui}*{box-sizing:border-box}
main{width:min(95%,550px);margin:16px auto;text-align:center}
h1{margin:4px 0 12px;font-size:26px}.brand{letter-spacing:3px;text-transform:uppercase;color:#ffdc87;font-size:13px}
.board{display:grid;grid-template:repeat(15,1fr)/repeat(15,1fr);container-type:inline-size;aspect-ratio:1;background:#fffbea;color:#182437;border:5px solid #fffbea;border-radius:16px;overflow:hidden}
.cell,.center,.yard{display:grid;place-items:center;position:relative;min-width:0;min-height:0}
.cell{border:1px solid #17233725;font-size:2cqw}
.team0{background:#ff7667}.team1{background:#45d4a0}.team2{background:#78baff}.team3{background:#ffcd58}
.center{grid-area:7/7/10/10;background:conic-gradient(from 45deg,#78baff 25%,#ffcd58 0 50%,#ff7667 0 75%,#45d4a0 0);font-size:7cqw}
.safe:empty:before{content:"★";font-size:4cqw;position:absolute}
.safe:not(:empty):after{content:"★";position:absolute;right:-.35cqw;top:-.55cqw;z-index:1;background:#fffbea;color:#13213a;font:700 2.4cqw/1 system-ui;border-radius:50%;pointer-events:none}
.yard{grid-template:1fr 1fr/1fr 1fr;padding:9%;box-shadow:inset 0 0 0 2cqw #0001}.unused{opacity:.38}
button{font:inherit;font-weight:750;color:#102038;border:0;border-radius:14px;cursor:pointer;padding:12px;background:#ffda88}
button:focus-visible{outline:3px solid #cd8aff;outline-offset:3px}
.piece{width:5.1cqw;padding:0;aspect-ratio:1;border-radius:50%;border:.4cqw solid white;font-size:2.5cqw;box-shadow:0 .5cqw #18243766}
.cell.stacked{grid-template:1fr 1fr/1fr 1fr}.stacked.cell .piece{width:2.85cqw;font-size:1.6cqw;border-width:.15cqw;box-shadow:none}
.yard .piece{width:9cqw;font-size:4cqw;background-image:radial-gradient(at 30% 15%,#fff9,transparent 60%)}
.piece:enabled{outline:.5cqw solid #152035}.piece:disabled{cursor:default}
.controls,.scores{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin:12px 0}
.scores span{padding:5px 8px;border-radius:8px;color:#102038;font-size:14px;font-weight:700}
.controls button:disabled{display:none}
.scores span[aria-current]{outline:2px solid white;outline-offset:1px}
.turn{display:flex;align-items:center;justify-content:center;gap:14px;min-height:52px}
.turnText{display:grid;gap:3px;text-align:left}.turn small{color:#cdd9ef}
.die{order:-1;display:grid;grid-template:repeat(3,1fr)/repeat(3,1fr);width:44px;height:44px;flex:none;padding:6px;border-radius:11px;background:#fffbea;box-shadow:0 3px #acb9cb;place-items:center}
.die i{width:7px;height:7px;background:#102038;border-radius:50%}
@media(max-height:760px) and (min-width:560px){main{width:min(95%,max(330px,calc(100vh - 290px)));margin:8px auto}.scores,.controls{margin:8px 0}}
@media(min-width:560px) and (max-height:820px){
  main:has(.board){display:grid;grid-template-columns:minmax(0,1fr) minmax(190px,32%);grid-template-rows:auto auto auto auto auto 1fr;column-gap:18px;width:min(94%,calc(100dvh + 190px),840px);margin:12px auto}
  .board{grid-column:1;grid-row:1/7;width:100%;max-width:calc(100dvh - 30px);min-width:260px;align-self:start;justify-self:center}
  main:has(.board)>:not(.board){grid-column:2}
  .scores span{font-size:13px}.turnText{min-width:0}.controls button{flex:1 0 42%;padding:10px 4px}
  .brand:has(~.board){margin-top:14px}h1:has(~.board){font-size:22px}
}
@media(max-width:559px){
  main:has(.board){margin:6px auto;width:min(95%,max(264px,calc(100dvh - 216px)))}
  .brand:has(~.board),h1:has(~.board){display:inline-block;vertical-align:middle;margin:0 4px 7px;max-width:95%}
  h1:has(~.board){font-size:19px}.brand:has(~.board){font-size:11px;letter-spacing:1px}
  .scores,.controls{margin:8px 0;gap:5px}.scores span{font-size:12px;padding:5px 3px;letter-spacing:-.25px}
  .controls button{flex:1;padding:10px 3px;font-size:14px}.turn{min-height:44px}.turnText{min-width:0}
}
summary{cursor:pointer;min-height:44px;padding:12px 4px}
main{overflow-wrap:anywhere}button{min-width:0;max-width:100%}.primary,.move{min-height:44px;min-width:44px}
#status{position:absolute;clip-path:inset(100%);width:1px;height:1px;overflow:hidden}
`

const projectFiles = ["index.html","style.css","app.js","rules.js"]
function parseLocalFlow(raw){
  const lines=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
  const brand=lines.shift()?.match(/^app:\s*(.+)$/i)?.[1]
  const records=/^Save:\s*responses$/i.test(lines[0]||"")
  const device=/^Save:\s*device$/i.test(lines[0]||"")
  if(device||records)lines.shift()
  const valid=(s,n)=>s&&s.length<=n&&!/[<>\x00-\x1f]/.test(s)
  const hint="Start with App: Workshop. Add one line per step, such as Choose Topic: Art, Music or Form Details: Name, Seats [number]. A summary is added automatically."
  if(!valid(brand,40)||!lines.length||lines.length>7||raw.length>2000)return {error:hint}
  const screens=[]
  for(const [i,line] of lines.entries()){
    const parts=line.match(/^(choose|form)\s+([^:]+):\s*(.+)$/i)
    if(!parts)return {error:"Check step "+(i+1)+". "+hint}
    const title=parts[2].trim(),items=parts[3].split(",").map(x=>x.trim())
    if(!valid(title,56)||items.some(x=>!valid(x,80)))return {error:"Check the title and fields in step "+(i+1)+"."}
    const list=parts[1].toLowerCase()==="choose"
    screens.push({title,items,layout:list?"list":"form",next:i+1,action:list?"Choose":"Continue",
      description:list?"Choose one option.":"Complete all fields. Your entries stay on this page."})
  }
  screens.push({title:"Summary",layout:"success",description:"Review your answers. Nothing has been submitted.",items:["Back to edit","Start over to clear"],action:"Start over",next:0})
  const design={brand,accent:"indigo",direction:records?"Local workflow. Save: responses. Completed responses in this browser only.":device?"Local workflow. Save: device. Optional local pause and resume.":"Local workflow. Required fields and choices, editable summary, no submission.",screens}
  const plan=behaviorPlan(design)
  return plan.reason?{error:plan.reason}:{design}
}

function flowField(label){
  const type=label.match(/\s+\[(email|number)\]$/i)?.[1]?.toLowerCase()||"text"
  return {type,label:type==="text"?label:label.slice(0,label.lastIndexOf("[")).trim()}
}

// One explicit checkpoint per exported app. No answer is rendered before Resume.
function workflowDraft(project){
  const key="akai:workflow:v1:"+JSON.stringify([location.pathname,project.brand])
  const schema=JSON.stringify([project.screens,project.conditions||[]])
  function get(){
    return localStorage.getItem(key)
  }
  function validate(raw){
    if(!raw||raw.length>100000)throw Error()
    const {version,shape,at,answers}=JSON.parse(raw)
    const screens=project.screens
    if(version!==1||shape!==schema||!Number.isInteger(at)||at<0||at>=screens.length||
       !Array.isArray(answers)||answers.length>=screens.length)throw Error()
    for(let i=0;i<screens.length-1;i++){
      const s=screens[i],row=answers[i],rule=project.conditions?.find(r=>r.step===i)
      const visible=!rule||answers[rule.source]?.[0]===screens[rule.source].items[rule.option]
      if(!visible){
        if(i===at||row!=null)throw Error()
        continue
      }
      if(row==null){
        if(i<at)throw Error()
        continue
      }
      if(!Array.isArray(row))throw Error()
      if(s.layout==="list"){
        if(row.length!==1||!s.items.includes(row[0]))throw Error()
      }else{
        if(row.length!==s.items.length)throw Error()
        row.forEach((value,j)=>{
          if(typeof value!=="string"||value.length>200||/[\r\n]/.test(value))throw Error()
          const field=document.createElement("input")
          field.type=flowField(s.items[j]).type
          if(field.type==="number")field.step="any"
          field.required=true
          field.value=value
          if(field.value!==value||i<at&&(!value.trim()||!field.validity.valid))throw Error()
        })
      }
    }
    return {at,answers}
  }
  function remove(raw){
    if(get()!==raw)throw Error()
    localStorage.removeItem(key)
  }
  function save(at,answers){
    const raw=JSON.stringify({version:1,shape:schema,at,answers})
    validate(raw)
    if(get()!==null)throw Error()
    localStorage.setItem(key,raw)
    return raw
  }
  return {get,validate,remove,save}
}

// Exported only for forms that explicitly request completed responses on this device.
function responseDatabase(project){
  const name="akai.responses.v1:"+JSON.stringify([location.pathname,project.brand,project.screens,project.conditions||[]])
  return (action,value)=>new Promise((resolve,reject)=>{
    const request=indexedDB.open(name,1)
    request.onupgradeneeded=()=>request.result.createObjectStore("responses",{keyPath:"id",autoIncrement:true})
    request.onerror=()=>reject()
    request.onsuccess=()=>{
      const db=request.result
      try{
        const tx=db.transaction("responses",action==="list"?"readonly":"readwrite")
        const store=tx.objectStore("responses")
        let result,full=false
        tx.onabort=()=>reject(full?"full":"storage")
        tx.oncomplete=()=>resolve(result)
        const read=()=>{const all=store.getAll();all.onsuccess=()=>{result=all.result}}
        if(action==="add"){
          const count=store.count()
          count.onsuccess=()=>{
            if(count.result>=100){full=true;tx.abort();return}
            store.add(value);read()
          }
        }else{
          if(action==="delete")store.delete(value)
          read()
        }
      }catch{reject()}
      finally{db.close()}
    }
  })
}

function responsePanel(store){
  let rows=[],serial=0,pending=false
  const memory=async(action,value)=>{
    if(action==="add"){
      if(rows.length>=100)throw "full"
      return [...rows,{...value,id:++serial}]
    }
    return action==="delete"?rows.filter(row=>row.id!==value):rows
  }
  return ({root,live,summary,add,button,reset})=>{
    const panel=add(root,"section","","responses")
    add(panel,"p",store?"Responses stay unencrypted in this browser for this form version. Anyone using this browser profile or site may read them. Use only non-sensitive data.":"Temporary responses only. Closing or reloading clears them.")
    const list=add(panel,"div","","rows")
    async function change(action,value){
      if(pending||!root.contains(panel))return
      pending=true
      const controls=Array.from(root.querySelectorAll("button,input")).filter(x=>!x.disabled)
      controls.forEach(x=>x.disabled=true)
      try{
        rows=await (store||memory)(action,value)
        if(!root.contains(panel))return
        if(action==="add"){
          reset()
          live.textContent=store?"Response saved in this browser.":"Response added temporarily."
          return
        }
        list.replaceChildren()
        add(list,"strong",rows.length+" of 100 responses")
        for(const row of [...rows].reverse()){
          const item=add(list,"details","","item")
          add(item,"summary","Response "+row.id+" · "+new Date(row.time).toLocaleString())
          for(const field of row.fields)add(item,"p",field)
          button(item,"Delete response","removeResponse",()=>{
            if(confirm("Delete this response?"))change("delete",row.id)
          })
        }
        live.textContent=action==="delete"?"Response deleted.":""
      }catch(error){
        live.textContent=error==="full"?"This form has 100 responses. Delete one to make room.":"Could not access responses. Check browser storage. The form has not been cleared."
      }finally{pending=false;controls.forEach(x=>x.disabled=false)}
    }
    if(summary){
      const fields=Array.from(root.querySelectorAll(".rows > strong,.answer"),x=>x.textContent)
      button(panel,store?"Save response on this device":"Add temporary response","addResponse",()=>{
        if(!store||confirm("Save this response unencrypted in this browser?"))change("add",{time:Date.now(),fields})
      })
    }
    button(panel,"View responses","viewResponses",()=>change("list"))
  }
}

function runLocalFlow(project,draft=null,records=null){
  let checkpoint=null,storageFailed=false
  if(draft)try{checkpoint=draft.get()}catch{storageFailed=true;draft=null}
  const root=document.getElementById("app"),live=document.getElementById("status")
  const {screens,brand}=project
  let at=0
  const answers=[]
  const enabled=i=>{
    const rule=project.conditions?.find(r=>r.step===i)
    return !rule||answers[rule.source]?.[0]===screens[rule.source].items[rule.option]
  }
  function move(delta){
    do{at+=delta}while(!enabled(at))
    render()
  }
  function render(){
    const s=screens[at]
    root.replaceChildren()
    live.textContent=""
    function add(parent,tag,text,cls=""){
      const node=document.createElement(tag)
      node.className=cls
      node.textContent=text
      parent.append(node)
      return node
    }
    function button(parent,text,cls,act){
      const b=add(parent,"button",text,cls)
      b.type="button"
      b.onclick=()=>{if(root.contains(b))act()}
      return b
    }
    if(checkpoint!==null){
      add(root,"h1","Paused draft")
      add(root,"p","Resume moves the draft into memory and deletes the saved copy. Save again before closing.")
      const controls=add(root,"div","","actions")
      let saved
      try{saved=draft.validate(checkpoint)}catch{
        live.textContent="Draft damaged or created with a different design. It cannot be resumed here."
      }
      if(saved)button(controls,"Resume","resume",()=>{
        try{draft.remove(checkpoint)}catch{live.textContent="Draft changed or storage unavailable. Reload before resuming.";return}
        checkpoint=null
        at=saved.at
        answers.push(...saved.answers)
        render()
      })
      button(controls,"Delete draft","deleteDraft",()=>{
        if(!confirm("Delete the saved draft from this browser?"))return
        try{draft.remove(checkpoint)}catch{live.textContent="Deletion failed. Reload and check browser storage.";return}
        checkpoint=null
        render()
      })
      button(controls,"Continue without saving","skipDraft",()=>{
        checkpoint=null
        draft=null
        render()
        live.textContent="Existing draft left untouched. This session is memory only."
      })
      return
    }
    const heading=step=>step.title.replace(/\s+if\s+.+?\s*=.+$/i,"")
    const route=screens.map((_,i)=>i).filter(enabled)
    const stepNumber=route.indexOf(at)+1
    const mast=add(root,"strong",brand,"selection mast")
    add(mast,"span","Step "+stepNumber+" / "+route.length)
    const steps=add(root,"div","","steps")
    steps.setAttribute("aria-hidden","true")
    route.forEach((_,i)=>add(steps,"i","",i<stepNumber?"done":""))
    const title=add(root,"h1",heading(s))
    title.tabIndex=-1
    add(root,"p",s.description)
    const rows=add(root,"div","","rows")
    const actions=add(root,"div","","actions")
    if(at)button(actions,"Back","back",()=>move(-1))
    if(s.layout==="list"){
      const slots=s.items.every(x=>/^(morning|afternoon|evening|night|noon|midday|early morning|late evening)$/i.test(x))
      const scores=s.items.every(x=>/^([0-9]|10)$/.test(x))
      for(const item of s.items){
        const b=button(rows,item,"item",()=>{
          answers[at]=[item]
          for(const rule of project.conditions||[]){
            if(rule.source===at&&!enabled(rule.step))delete answers[rule.step]
          }
          move(1)
        })
        if(slots)b.classList.add("slot")
        if(scores)b.classList.add("score")
        if(/^(in person|offline|on campus)$/i.test(item))b.classList.add("person")
        if(/^(online|virtual|remote)$/i.test(item))b.classList.add("screen")
        b.setAttribute("aria-pressed",String(answers[at]?.[0]===item))
      }
    }else if(s.layout==="form"){
      const values=answers[at]??=s.items.map(()=>"")
      const inputs=s.items.map((field,i)=>{
        const {label,type}=flowField(field)
        const input=add(add(rows,"label",label),"input","")
        input.type=type
        if(type==="number")input.step="any"
        input.required=true
        input.maxLength=200
        input.autocomplete="off"
        input.value=values[i]
        input.oninput=()=>{values[i]=input.value;input.removeAttribute("aria-invalid");live.textContent=""}
        return input
      })
      button(actions,s.action,"primary",()=>{
        for(const [i,input] of inputs.entries()){
          if(!input.value.trim()||input.value.length>200||!input.validity.valid){
            live.textContent="Enter a valid value for "+flowField(s.items[i]).label+"."
            input.setAttribute("aria-invalid","true")
            input.focus()
            return
          }
          values[i]=input.value.trim()
        }
        move(1)
      })
    }else{
      for(const [i,values] of answers.entries()){
        if(!values||!enabled(i))continue
        const step=screens[i]
        add(rows,"strong",heading(step))
        button(rows,"Edit "+heading(step),"editStep",()=>{at=i;render()})
        values.forEach((value,j)=>add(rows,"p",step.layout==="list"?value:flowField(step.items[j]).label+" · "+value,"answer"))
      }
      button(actions,s.action,"primary",()=>{answers.length=0;at=0;render()})
    }
    if(records)records({root,live,summary:s.layout==="success",add,button,reset:()=>{answers.length=0;at=0;render()}})
    if(draft){
      const panel=add(root,"div","","draft")
      add(panel,"p","Save unencrypted answers in this browser only. Anyone with access to this browser profile or site may read them. Avoid shared devices and sensitive information.")
      button(panel,"Save and pause","saveDraft",()=>{
        try{checkpoint=draft.save(at,answers)}catch{
          live.textContent="Could not save. Check fields and storage, or check for a draft in another tab. Your answers are still here."
          return
        }
        answers.length=0
        at=0
        render()
        live.textContent="Draft saved in this browser."
      })
    }else if(storageFailed)live.textContent="Device storage unavailable. This session is memory only."
    title.focus()
  }
  render()
}

function cartSample(){
  return {brand:"Corner Café",accent:"teal",direction:"Shopping cart with a local demo receipt.",screens:[
    {title:"Menu",layout:"list",description:"Add items and review your total.",items:["Tea ₹15","Coffee ₹22.50","Toast ₹35"],action:"Review cart",next:1},
    {title:"Your cart",layout:"detail",description:"Adjust quantities or remove items.",items:["Line totals","Cart total"],action:"Confirm demo order",next:2},
    {title:"Receipt",layout:"success",description:"Local example only.",items:["Order summary","No payment taken"],action:"New cart",next:0}
  ]}
}

// Only explicitly delimited catalogue fields enter a generated project.
function cartBrief(raw){
  const input=raw.trim().replace(/\r\n?/g,"\n")
  const hint="Try “Shopping cart for BookNest: Pen ₹10, Notebook ₹49.50”. Use 2–24 products and separate them with commas or new lines."
  if(!/\bcart\b/i.test(input)||input.length>2000)return {error:hint}
  if(/^(?:(?:build|create|make|design)(?: me)? )?(?:a )?(?:local |sample |demo )?(?:shopping )?cart(?: app)?[.!]?$/i.test(input))
    return {design:cartSample(),sample:true}
  const match=input.match(/^(?:(?:build|create|make|design)(?: me)? )?(?:a )?(?:local )?(?:shopping )?cart(?: app)?(?: (?:for|called|named) ([^:\n,;]+?))?(?: *: *| +(?:with|selling) +| *\n)([\s\S]+)$/i)
  if(!match)return {error:hint}
  const brand=match[1]?.trim()||"My shop"
  const label=/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .&'’()+-]*$/u
  if(!label.test(brand)||brand.length>40)return {error:"Use a shop name of up to 40 characters. "+hint}
  const rows=match[2].trim().replace(/\.$/,"").split(/[,;]\s*|\n+/)
  if(rows.length<2||rows.length>cartLimit)return {error:hint}
  const items=[]
  for(const [i,row] of rows.entries()){
    const part=row.trim().replace(/^[-•] +/,"").replace(/^and +/i,"")
    const price=part.match(/^(.+?)\s+(?:₹|INR\b|Rs\.?)\s*(\d{1,6}(?:\.\d{1,2})?)$/i)
    const name=price?.[1].trim()
    if(!name||!label.test(name)||(name+" ₹"+price[2]).length>80)
      return {error:"Check product "+(i+1)+". Enter its name and a rupee price, for example Pen ₹10.50. Local carts support item totals only."}
    items.push(name+" ₹"+price[2])
  }
  const design=cartSample()
  design.brand=brand
  design.screens[0].title="Products"
  design.screens[0].items=items
  const plan=behaviorPlan(design)
  if(plan.kind!=="cart")return {error:plan.reason||hint}
  return {design,sample:false}
}

function cartRules(products){
  const counts=products.map(()=>0)
  function change(i,delta){
    if(!Number.isInteger(i)||i<0||i>=counts.length||![1,-1].includes(delta))return false
    const next=counts[i]+delta
    if(next<0||next>99)return false
    counts[i]=next
    return true
  }
  function summary(){
    const lines=products.flatMap(({name,price},i)=>counts[i]?[{i,name,count:counts[i],amount:price*counts[i]}]:[])
    return {lines,total:lines.reduce((sum,line)=>sum+line.amount,0)}
  }
  return {change,summary,clear:()=>counts.fill(0)}
}

function runCart(project){
  const root=document.getElementById("app"),live=document.getElementById("status")
  const items=project.cart,cart=cartRules(items)
  const money=n=>"₹"+Math.floor(n/100)+"."+String(n%100).padStart(2,"0")
  function add(parent,tag,text,cls=""){
    const node=document.createElement(tag)
    node.textContent=text
    node.className=cls
    parent.append(node)
    return node
  }
  let page=0,query=""
  function render(focus=""){
    const screen=project.screens[page],{lines,total}=cart.summary()
    root.replaceChildren()
    function button(parent,label,cls,click,disabled=false){
      const b=add(parent,"button",label,cls)
      b.disabled=disabled
      b.onclick=()=>{if(root.contains(b)&&!b.disabled)click()}
      return b
    }
    add(root,"strong",project.brand,"selection mast")
    const title=add(root,"h1",screen.title)
    title.tabIndex=-1
    add(root,"p",page===2?"Demo receipt · No order sent or payment taken.":"Local demo · Cart resets on reload.")
    const search=page===0&&items.length>4?add(root,"input",""):null
    const rows=add(root,"div","","rows")
    if(page===0)items.forEach(({name,price},i)=>{
      const row=add(rows,"div","","item bar")
      add(row,"strong",name+" · "+money(price))
      const count=lines.find(line=>line.i===i)?.count||0
      const b=button(row,"Add ("+count+")","add",()=>{cart.change(i,1);render("add"+i)},count===99)
      b.id="add"+i
      b.setAttribute("aria-label","Add "+name+" · "+count+" in cart")
    })
    else for(const {i,name,count,amount} of lines){
      const row=add(rows,"div","","item bar")
      add(row,"strong",name+" × "+count+" · "+money(amount))
      if(page===1)for(const delta of [-1,1]){
        const cls=delta===1?"increase":"decrease"
        const b=button(row,delta===1?"+":count===1?"Remove":"−",cls,()=>{cart.change(i,delta);render(cls+i)},delta===1&&count===99)
        b.id=cls+i
        b.setAttribute("aria-label",(delta===1?"Increase ":count===1?"Remove ":"Decrease ")+name)
      }
    }
    if(search){
      search.type="search"
      search.placeholder="Find a product"
      search.setAttribute("aria-label","Find a product")
      search.value=query
      const results=add(root,"p","","matches")
      results.setAttribute("role","status")
      search.oninput=()=>{
        query=search.value
        const term=query.trim().toLowerCase()
        let found=0
        items.forEach(({name},i)=>{
          const match=name.toLowerCase().includes(term)
          rows.children[i].hidden=!match
          if(match)found++
        })
        results.textContent=found?found+" of "+items.length+" products":"No matches. Clear the search to see all products."
      }
      search.oninput()
    }
    if(page===1&&!lines.length)add(rows,"p","Your cart is empty.")
    add(root,"h2","Total "+money(total),"total")
    const actions=add(root,"div","","actions")
    if(page===1)button(actions,"Keep shopping","back",()=>{page=0;render()})
    button(actions,["Review cart","Confirm demo order","New cart"][page],"primary",()=>{
      if(page===2){cart.clear();query=""}
      page=(page+1)%3
      render()
    },page!==2&&!lines.length)
    const quantity=lines.reduce((n,l)=>n+l.count,0)
    live.textContent=page===2?"Demo complete.":quantity+(quantity===1?" item · ":" items · ")+money(total)
    const target=document.getElementById(focus)
    ;(target&&!target.disabled?target:title).focus()
  }
  render()
}

// Choose only built-in CSS. Never interpolate brief text or field values into selectors.
function purposeStyles(design,kind){
  const {direction,brand,screens}=design
  const headings=screens.map(s=>s.title).join(" ")
  const declared=direction?.match(/\bLayout: (booking|event|feedback)\./i)?.[1].toLowerCase()
  const purpose=declared||(
    /\b(booking|appointment|slot|reservation)s?\b/i.test(brand+" "+headings)?"booking":
    /\b(survey|feedback|rating)\b/i.test(brand+" "+headings)?"feedback":
    /\b(event|workshop|conference|rsvp|attendance|seminar)\b/i.test(brand+" "+headings)?"event":"")
  if(kind==="workflow"&&purpose==="event")return `
/* Event pass */
body { --layout:event }
h1 { background:var(--solid); padding-right:29%; border-radius:14px }
h1:before { inset:0 0 0 74%; background:repeating-radial-gradient(circle at 100% 100%,transparent 0 5px,#ffffff54 6px 8px,transparent 9px 13px); mask-image:none }
h1:after { inset:0 auto 0 74%; border-left:2px dashed #ffffff7a; mask-image:none; background:none }
button.item { position:relative; border-radius:10px; background:var(--tint); border-color:transparent }
button.item:after { border-color:var(--accent) }
.rows:has(>.editStep) { border-top:2px dashed var(--line); padding-top:10px }
`
  if(kind==="workflow"&&purpose==="booking")return `
/* Schedule */
body { --layout:booking }
.mast:before { clip-path:none; border:2px solid var(--accent); border-radius:6px; box-sizing:border-box;
  background:linear-gradient(var(--accent) 0 0) top/100% 6px no-repeat,radial-gradient(circle,var(--accent) 1.5px,transparent 2px) center 8px/7px 7px }
h1 { padding:6px 0; background:none; color:var(--ink); border-radius:0 }
h1:before,h1:after { display:none }
h1+p { margin:2px 0 18px }
.steps { gap:0; border-radius:8px; overflow:hidden }
.steps i { border-radius:0 }
.rows:has(>button.slot[aria-pressed]) { grid-template-columns:repeat(auto-fit,minmax(min(114px,100%),1fr)); gap:9px }
button.item.slot { flex-direction:column; justify-content:center; align-items:center; text-align:center; gap:10px; min-height:100px; padding:12px 6px; font-size:15px }
button.item.slot[aria-pressed]:last-child:nth-child(odd) { grid-column:auto }
button.item.slot:after { display:none }
button.item.slot:before { width:30px; height:30px; background:linear-gradient(var(--accent) 0 0) 50% 5px/2px 9px no-repeat,linear-gradient(var(--accent) 0 0) 13px 12px/7px 2px no-repeat,var(--tint); border:2px solid var(--accent); transform:rotate(var(--hand,0deg)) }
button.item.slot:first-child { --hand:-45deg }
button.item.slot:nth-child(3) { --hand:90deg }
button.item.slot[aria-pressed=true] { box-shadow:inset 0 0 0 1px var(--accent) }
`
  if(kind==="workflow"&&purpose==="feedback")return `
/* Questionnaire */
body { --layout:feedback }
.mast:before { clip-path:polygon(0 8%,100% 8%,100% 78%,50% 78%,20% 100%,20% 78%,0 78%) }
h1 { color:var(--ink); background:var(--tint); font-family:Georgia,serif; font-weight:500; padding:20px 23% 20px 6%; letter-spacing:-.035em }
h1:before { content:"“"; color:var(--accent); font: bold 88px/1 Georgia,serif; inset:10px 6% auto auto; background:none }
h1:after { display:none }
.rows:has(>label) { grid-template-columns:minmax(0,1fr) }
.rows:has(>button.score[aria-pressed]) { grid-template-columns:repeat(auto-fit,minmax(min(46px,100%),1fr)); gap:8px }
button.item.score { justify-content:center; padding:8px 2px; min-height:52px; font-size:18px }
button.item.score[aria-pressed]:last-child:nth-child(odd) { grid-column:auto }
button.item.score:before,button.item.score:after { display:none }
button.item.score[aria-pressed=true] { color:var(--on); background:var(--accent) }
`
  if(kind==="loan")return `
/* Lending desk */
body { --layout:library }
h1 { background:none; color:var(--ink); font-family:Georgia,serif; padding:6px 0 14px; border-bottom:3px double var(--line); border-radius:0 }
h1:before,h1:after { display:none }
button.item { border-left:6px solid var(--accent); border-radius:3px 12px 12px 3px }
button.item:before { border-radius:2px; background:linear-gradient(90deg,var(--accent) 45%,transparent 45% 55%,var(--accent) 55%); height:16px; border:none }
`
  if(kind==="cart"&&(/caf[eé]|bakery|bistro|kitchen|restaurant/i.test(brand)||screens[0].items.every(x=>/\b(tea|coffee|toast|latte|cake|juice|pizza|burger|sandwich|bread|chai)\b/i.test(x))))return `
/* Café menu */
body { --layout:menu }
.mast { justify-content:center; font-family:Georgia,serif; font-size:21px; letter-spacing:-.02em }
.mast:before { display:none }
h1 { border-radius:0; text-align:center; font:italic 700 32px/1.2 Georgia,serif; padding:10px; background:none; color:var(--accent); border-block:3px double var(--accent) }
h1:before { display:none }
h1+p { text-align:center; font-size:13px }
.item.bar strong { font-family:Georgia,serif; font-size:18px; flex-basis:130px }
.item.bar .add { border-radius:30px }
@media(max-height:550px){
  main{padding-block:12px} .mast{margin-bottom:8px} h1{font-size:27px;padding:5px} h1+p{margin:8px 0} .rows{gap:4px} .item.bar{padding:4px 0 8px} .total{padding-top:6px;margin:8px 0} .actions:not(:empty){margin-top:8px}
}
`
  return ""
}

function projectSource(design, temporary=false) {
  const {brand,screens,accent}=design
  const colors={teal:"#00685e",blue:"#155398",indigo:"#5038ad",rust:"#933a20"}
  const plan=behaviorPlan(design)
  const library=plan.kind==="loan"
  const persist=library&&!temporary
  const data={brand,library,...(plan.conditions?.length?{conditions:plan.conditions}:{}),...(plan.kind==="cart"?{cart:plan.products}:{}),...(plan.kind==="race"?{race:plan}:{}),screens:screens.map(({title,layout,description,items,action,next})=>({title,layout,description,items,action,next}))}
  const json=JSON.stringify(data,null,2).replaceAll("<","\\u003c")
  const name=brand.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")
  const files={
    "index.html":`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; form-action 'none'; base-uri 'none'">
  <title>${name}</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <main id="app"></main>
  <p id="status" role="status"></p>
  <script type="application/json" id="design-data">${json}</script>
  <script src="rules.js" defer></script>
  <script src="app.js" defer></script>
</body>
</html>
`,
    "style.css":`* { box-sizing:border-box }
body {
  --accent:${colors[accent]}; --ink:#191b29; --quiet:#565c70; --sheet:white; --sky:#ffdb93;
  --tint:color-mix(in srgb,var(--accent) 7%,var(--sheet));
  --line:color-mix(in srgb,var(--ink) 16%,var(--sheet));
  --solid:var(--accent); --on:white; --error:#ae243a;
  margin:0; min-height:100vh; padding:clamp(12px,4vh,56px) 3vw;
  color:var(--ink); background:linear-gradient(155deg,var(--tint),transparent 80%),var(--sheet);
  font:16px/1.48 system-ui,sans-serif;
}
@media(prefers-color-scheme:dark){
  :root:not([data-akai-mode]) body { color-scheme:dark; --sheet:#1d1d1c; --ink:#f7f6f2; --quiet:#c1c0bb; --accent:#ededea; --solid:#313130; --sky:#f6f5ef; --on:#171716; --error:#ffacac }
}
:root[data-akai-mode=night] body { color-scheme:dark; --sheet:#1d1d1c; --ink:#f7f6f2; --quiet:#c1c0bb; --accent:#ededea; --solid:#313130; --sky:#f6f5ef; --on:#171716; --error:#ffacac }
main,body>[role=status] { width:min(100%,610px); margin:auto; overflow-wrap:anywhere }
main { background:var(--sheet); padding:clamp(16px,4vw,30px); border:1px solid var(--line); border-radius:24px; box-shadow:0 14px 42px #16162d0d,0 2px 5px #16162d06 }
body>[role=status]:not(:empty),main>[role=status]:not(:empty) { margin-top:12px; color:var(--accent); font-weight:600; font-size:14px }
body:has([aria-invalid=true]) #status { color:var(--error) }
.bar,.actions,.mast { display:flex; align-items:center; gap:10px; flex-wrap:wrap; justify-content:space-between }
.mast,#app>.bar:first-child { flex-wrap:nowrap; font-size:16px; letter-spacing:-.025em; margin-bottom:16px }
.mast:before,#app>.bar:first-child:before { content:""; width:26px; height:26px; flex:none; background:var(--accent); clip-path:polygon(50% 0,62% 30%,90% 10%,70% 38%,100% 50%,70% 62%,90% 90%,62% 70%,50% 100%,38% 70%,10% 90%,30% 62%,0 50%,30% 38%,10% 10%,38% 30%) }
.mast span,#app>.bar span { margin-left:auto; white-space:nowrap; color:var(--quiet); font-size:13px; font-variant-numeric:tabular-nums }
.steps { display:flex; gap:4px; margin:0 0 16px }
.steps i { height:4px; flex:1; background:var(--line); border-radius:4px }
.steps .done { background:var(--accent) }
h1 {
  isolation:isolate; position:relative; overflow:hidden; margin:0; padding:24px 26% 24px 5%;
  border-radius:16px; font-size:clamp(26px,5.4vw,38px); letter-spacing:-.05em;
  line-height:1.12; background:linear-gradient(115deg,var(--solid) 26%,color-mix(in srgb,var(--solid),white 36%)); color:white;
}
h1:before,h1:after { content:""; position:absolute; inset:0; z-index:-1 }
h1:before { background:radial-gradient(circle at 85% 48%,var(--sky) 0 21px,#ffffff20 22px 31px,#ffffff12 32px 43px,transparent 44px) }
h1:after { background:radial-gradient(ellipse 36% 80% at 104% 120%,var(--solid) 99%,transparent 100%),radial-gradient(ellipse 29% 52% at 76% 119%,#ffffff42 99%,transparent 100%); mask-image:linear-gradient(90deg,transparent 51%,black 83%) }
h1:focus { outline:none }
p { color:var(--quiet); font-size:15px; margin:14px 0 }
.rows { display:grid; gap:12px; grid-template-columns:minmax(0,1fr) }
button,input,.item { font:inherit; min-width:0; min-height:46px; border-radius:13px; color:inherit; background:var(--sheet); border:1px solid var(--line); padding:11px 16px }
button { cursor:pointer; font-weight:600; overflow-wrap:anywhere; transition:box-shadow .16s }
label { font-size:14px; font-weight:600 }
input { display:block; width:100%; font-size:16px; font-weight:400; margin-top:6px }
input[type=search] { margin-bottom:12px }
button.item { display:flex; align-items:center; gap:14px; text-align:left; padding:16px; box-shadow:0 2px 3px #13132d06 }
button.item:before { content:""; flex:none; width:20px; height:20px; background:var(--sheet); border:2px solid var(--line); box-sizing:border-box; border-radius:50% }
button.item.person:before,button.item.screen:before {
  width:38px; height:38px; border:0; border-radius:12px; background-color:var(--tint);
  background-image:radial-gradient(circle at 50% 36%,var(--accent) 4px,transparent 5px),radial-gradient(ellipse 9px 7px at 50% 76%,var(--accent) 98%,transparent 100%);
  background-repeat:no-repeat; background-size:100% 76%; background-position:center 44%;
}
button.item.screen:before {
  background-image:linear-gradient(var(--tint) 0 0),linear-gradient(var(--accent) 0 0),linear-gradient(var(--accent) 0 0),linear-gradient(var(--accent) 0 0);
  background-size:16px 10px,20px 14px,2px 4px,10px 2px; background-position:center 10px,center 8px,center 21px,center 25px;
}
button.item:after { content:""; width:7px; height:7px; flex:none; border:solid var(--quiet); border-width:2px 2px 0 0; transform:rotate(45deg); margin:0 4px 0 auto }
button.item[aria-pressed=true]:before { border:6px solid var(--accent) }
button:enabled:hover,button.item[aria-pressed=true] { background:var(--tint); border-color:var(--accent) }
button:focus-visible,input:focus-visible { outline:3px solid var(--accent); outline-offset:3px }
.primary,.resume,.add,.increase { background:var(--accent); color:var(--on); border-color:transparent }
.primary { flex:1 1 auto }
button:is(.primary,.resume,.add,.increase):enabled:hover { background:color-mix(in srgb,var(--accent),var(--ink) 20%); box-shadow:0 3px 12px var(--line) }
.actions:not(:empty) { margin-top:18px }
.total { font-size:21px; letter-spacing:-.03em; text-align:right; border-top:1px solid var(--line); padding-top:14px }
.rows:has(>.editStep) { grid-template-columns:minmax(0,1fr) minmax(0,48%); align-items:center; gap:5px 10px }
.rows>.answer { grid-column:1/-1; margin:0; padding:8px 12px; border-radius:9px; background:var(--tint); color:var(--ink) }
.rows>.editStep { justify-self:end; font-size:13px; padding:6px 10px; min-height:44px; color:var(--accent); border-color:transparent }
@media(min-width:560px) {
  .rows:has(>label),.rows:has(>button.item[aria-pressed]) { grid-template-columns:repeat(2,minmax(0,1fr)) }
  .rows>label:last-child:nth-child(odd),button.item[aria-pressed]:last-child:nth-child(odd) { grid-column:1/-1 }
  button.item[aria-pressed] { min-height:82px }
}
@media(max-width:440px) {
  body { padding:0; background:var(--sheet) }
  main { border:none; border-radius:0; box-shadow:none }
  body>#status { padding:0 16px 14px }
  .item.bar { padding:10px }
  .actions button { padding-inline:12px }
}
`,
    "app.js":(persist?loanStorage.toString()+"\n":"")+runProject.toString()+"\nrunProject("+(persist?"loanStorage":"null")+")\n",
    "rules.js":decide.toString()+"\n"
  }
  if(plan.kind==="workflow"){
    files["rules.js"]=flowField.toString()+"\n"
    const allowDraft=!temporary&&/^Local workflow\. Save: device\./i.test(design.direction)
    files["app.js"]=allowDraft?workflowDraft.toString()+"\n"+runLocalFlow.toString()+'\nconst project=JSON.parse(document.getElementById("design-data").textContent)\nrunLocalFlow(project,workflowDraft(project))\n':runLocalFlow.toString()+'\nrunLocalFlow(JSON.parse(document.getElementById("design-data").textContent))\n'
    if(/^Local workflow\. Save: responses\./i.test(design.direction)){
      files["app.js"]=[temporary?"":responseDatabase.toString(),responsePanel.toString(),runLocalFlow.toString(),
        'const project=JSON.parse(document.getElementById("design-data").textContent)',
        'runLocalFlow(project,null,responsePanel('+(temporary?'null':'responseDatabase(project)')+'))',''].join("\n")
      files["style.css"]+=".responses{margin-top:16px;border-top:1px solid #ccd}.responses button{margin:6px 6px 0 0}.responses summary{cursor:pointer}.responses .rows{max-height:45vh;overflow:auto}"
    }
    files["style.css"]+='[aria-pressed="true"]{border:2px solid var(--accent);color:var(--accent)}[aria-invalid="true"]{border:2px solid var(--error)}.rows>*{min-width:0}.answer{margin:0 0 8px}'
  }
  if(plan.kind==="cart"){
    files["rules.js"]=cartRules.toString()+"\n"
    files["app.js"]=runCart.toString()+'\nrunCart(JSON.parse(document.getElementById("design-data").textContent))\n'
    files["style.css"]+="h1{background:var(--solid)}h1:before{inset:0 0 0 70%;background:repeating-linear-gradient(115deg,transparent 0 11px,#ffffff30 11px 22px);mask-image:linear-gradient(90deg,transparent,black)}h1:after{display:none}.item.bar{border:0;border-bottom:1px dashed var(--line);border-radius:0;padding:8px 0 14px}.item.bar button{min-width:44px}.item.bar .add{background:var(--tint);color:var(--accent);border:1px solid var(--line)}.item.bar .add:hover{background:var(--accent);color:var(--on)}.mast{justify-content:flex-start}.item.bar:last-child{border:0;padding-bottom:0}@media(min-width:441px) and (max-height:600px){body{padding-block:10px}main{padding-block:16px}h1{padding-block:14px}.total{margin:10px 0;padding-top:8px}.actions:not(:empty){margin-top:10px}.rows{gap:6px}.item.bar{padding-block:4px}}.item[hidden]{display:none}.rows{min-width:0}button:disabled{opacity:.55;cursor:default}.item strong{min-width:0;flex:1 1 160px}.bar button{max-width:100%}"
  }
  if(plan.kind==="race"){
    files["style.css"]=raceStyle
    files["rules.js"]=raceRules.toString()+"\n"
    files["app.js"]=playRace.toString()+'\nconst design=JSON.parse(document.getElementById("design-data").textContent)\nplayRace(design,raceRules(design.race))\n'
  }
  files["style.css"]+=purposeStyles(design,plan.kind)
  return files
}

// Store fixed UTF-8 project files in a ZIP without compression or remote libraries.
function projectArchive(files,site=false) {
  const names=site?[...projectFiles,".nojekyll"]:projectFiles
  const enc=new TextEncoder(),records=[],directory=[]
  let offset=0
  function header(size){
    const data=new Uint8Array(size),view=new DataView(data.buffer)
    return {data,u16:(i,n)=>view.setUint16(i,n,true),u32:(i,n)=>view.setUint32(i,n,true)}
  }
  for(const name of names){
    const path=enc.encode(name),bytes=enc.encode(name===".nojekyll"?"":files[name])
    let crc=0xffffffff
    for(const b of bytes){
      crc^=b
      for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)
    }
    const local=header(30),central=header(46)
    local.u32(0,0x04034b50);central.u32(0,0x02014b50);central.u16(4,20)
    for(const [h,k] of [[local,0],[central,2]]){
      h.u16(k+4,20);h.u16(k+6,0x800);h.u16(k+12,33)
      h.u32(k+14,~crc);h.u32(k+18,bytes.length);h.u32(k+22,bytes.length);h.u16(k+26,path.length)
    }
    central.u32(42,offset);offset+=30+path.length+bytes.length
    records.push(local.data,path,bytes);directory.push(central.data,path)
  }
  const end=header(22)
  end.u32(0,0x06054b50);end.u16(8,names.length);end.u16(10,names.length)
  end.u32(12,directory.reduce((n,b)=>n+b.length,0));end.u32(16,offset)
  return new Blob([...records,...directory,end.data],{type:"application/zip"})
}

function createCoder(el, designer, busy, ask, review, onSync, onApplied) {
  const source=el("fileSource"), prompt=el("codePrompt"), consent=el("codeConsent")
  const candidate=el("candidate"), mode=el("buildMode")
  let temporary=false,version=0,files={}, revision=null, path=projectFiles[0]
  let afterApply=null,awaitingPreview=""
  const allowedFile=()=>{
    const kind=behaviorPlan(designer.value).kind
    return path!=="index.html"&&kind!=="race"&&(path==="style.css"||!["cart","workflow"].includes(kind))
  }
  function draftStyle(){
    if(busy()||!designer.approved||stale()||candidate.value||behaviorPlan(designer.value).kind==="race")return false
    if(prompt.value.trim()&&!confirm("Replace your unsent instruction with a design draft?"))return false
    const kind=behaviorPlan(designer.value).kind
    const target={
      workflow:"a multi-step form. Style .mast with its step count, .steps i and .done progress, .rows containing button.item choices or labels and inputs, .editStep and .answer review rows, and .responses",
      cart:"a shop. Style .mast, search, .rows containing .item.bar product rows with strong labels, .add, .increase, .decrease and .total",
      loan:"a lending library with .bar, .rows, button.item and .selection",
      navigation:"a linked screen prototype with .bar, .rows, .item and .selection"
    }[kind]
    if(!target)return false
    path="style.css"
    consent.checked=false
    prompt.value="Create a distinctive mobile-first design for "+target+". Use an editorial layout with expressive typography, intentional spacing and a clear primary action. Return complete CSS only. Include body, main#app, h1, p, .actions, .back, .primary, #status and button:focus-visible. Support 280px through desktop, long text, 44px controls, disabled, aria-pressed and aria-invalid states. Include @media for wider layouts and monochrome dark mode. Keep all content visible and honor [hidden]. Use system fonts. No external assets, URLs, markup, angle brackets, escapes or imports."
    show()
    return true
  }
  el("styleDraft").onclick=()=>{if(draftStyle())prompt.focus()}
  const stale=()=>revision!==null&&revision!==designer.revision
  const tabs=projectFiles.map(name=>{
    const b=document.createElement("button")
    b.onclick=()=>{
      if(busy()||candidate.value)return
      consent.checked=false
      path=name
      show()
    }
    el("fileTabs").append(b)
    return b
  })
  function sync(){
    const locked=busy()||!designer.approved
    if(!candidate.value||!designer.approved){afterApply=null;awaitingPreview=""}
    const count=projectFiles.filter(name=>files[name]?.trim()).length
    el("code").disabled=busy()
    el("toDesign").disabled=busy()
    el("codeLock").hidden=designer.approved
    el("workbench").hidden=!designer.approved
    if(!designer.approved){
      candidate.value=""
      consent.checked=false
    }
    el("fileStatus").textContent=stale()?"Design changed. Save any old edits as text before rebuilding.":(designer.value?.brand||"Project")+" · v"+designer.revision+" · "+count+" of 4 files ready"
    if(designer.approved){
      const plan=behaviorPlan(designer.value)
      el("fileStatus").textContent+=" · "+(plan.reason||({workflow:"Local workflow · No submission",cart:"Local demo cart · No payments",loan:"Lending",navigation:"Screen navigation only",race:"Local dice race · "+plan.players+" players · "+plan.pieces+" pieces each"})[plan.kind])
    }
    tabs.forEach((b,i)=>{
      const name=projectFiles[i]
      b.textContent=name+(files[name]?.trim()?" ✓":"")
      b.setAttribute("aria-pressed",String(path===name))
      b.disabled=locked||!!candidate.value
    })
    mode.disabled=locked||!!candidate.value
    const auto=mode.value==="auto"
    el("generate").textContent=stale()?"Rebuild all files":auto?"Generate missing files":files[path]?"Regenerate file":"Generate file"
    el("generate").disabled=locked||!!candidate.value||(!stale()&&auto&&count===4)
    el("zip").disabled=locked||stale()||count!==4||!!candidate.value
    el("saveFile").disabled=locked||!files[path]
    source.readOnly=locked||stale()||!!candidate.value
    el("fileLabel").textContent=path
    el("aiFile").hidden=!allowedFile()||stale()
    el("styleDraft").hidden=el("styleHint").hidden=path!=="style.css"
    el("styleDraft").disabled=locked||!!candidate.value
    el("styleReview").hidden=!awaitingPreview
    el("styleReview").textContent=awaitingPreview?"Preview this AI design first. Check text, contrast and buttons on both screen sizes.":""
    el("targetFile").textContent="Request a replacement for "+path
    el("proposal").hidden=!candidate.value
    prompt.disabled=consent.disabled=locked||!!candidate.value
    el("askCode").disabled=locked||!!candidate.value||stale()||!allowedFile()||prompt.value.length>1500||!consent.checked||!prompt.value.trim()
    el("acceptFile").disabled=el("rejectFile").disabled=locked||!candidate.value||stale()
    if(awaitingPreview)el("acceptFile").disabled=true
    onSync()
  }
  function show(){source.value=files[path]||"";sync()}
  function write(value){
    files[path]=value
    version++;revision=designer.revision
    candidate.value=""
    consent.checked=false
    show()
  }
  function download(blob,name){
    const url=URL.createObjectURL(blob), link=document.createElement("a")
    link.href=url;link.download=name;link.click()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
  el("toDesign").onclick=review
  mode.onchange=sync
  source.oninput=()=>{
    if(source.readOnly)return
    files[path]=source.value
    version++;revision=designer.revision
    sync()
  }
  el("generate").onclick=()=>{
    if(el("generate").disabled)return
    const defaults=projectSource(designer.value,temporary)
    if(stale()){
      if(!confirm("Replace all four files and any local edits with the new design?"))return
      files=defaults
    }else if(mode.value==="auto"){
      for(const name of projectFiles)if(!files[name]?.trim())files[name]=defaults[name]
    }else{
      if(files[path]&&!confirm("Replace "+path+" and discard its edits?"))return
      files[path]=defaults[path]
    }
    version++;revision=designer.revision
    show()
  }
  el("saveFile").onclick=()=>{
    if(!el("saveFile").disabled)download(new Blob([files[path]],{type:"text/plain"}),path+".txt")
  }
  el("zip").onclick=()=>{
    if(!el("zip").disabled)download(projectArchive(files),"AKAI-source.zip")
  }
  prompt.oninput=()=>{consent.checked=false;sync()}
  consent.onchange=sync
  el("askCode").onclick=()=>{
    if(el("askCode").disabled||!consent.checked||!allowedFile())return
    if(path==="style.css"&&!files["index.html"]?.trim())api.fillMissing()
    consent.checked=false
    return ask({action:"code",path,goal:prompt.value.trim(),publicConsent:true})
  }
  el("acceptFile").onclick=()=>{
    if(el("acceptFile").disabled||files[path]&&!confirm("Replace your current "+path+" with this proposal?"))return
    const previous=files[path]||"",memory=temporary
    if(path==="app.js"){
      if(candidate.value===projectSource(designer.value,true)[path])temporary=true
      else if(candidate.value===projectSource(designer.value,false)[path])temporary=false
    }
    const retest=afterApply
    write(candidate.value)
    onApplied?.(path,previous,memory)
    retest?.()
  }
  el("rejectFile").onclick=()=>{candidate.value="";sync()}
  const api={sync,draftStyle,
    reviewedStyle(value){
      if(awaitingPreview&&awaitingPreview===value&&candidate.value===value&&!stale()&&designer.approved){
        awaitingPreview=""
        sync()
      }
    },
    snapshot:()=>({...files}),
    get selected(){return path},
    get memoryOnly(){return temporary},
    proposal:()=>({path,value:candidate.value}),
    preview(name,value,onAccept=null){
      if(busy()||!designer.approved||stale()||candidate.value||!projectFiles.includes(name))return
      afterApply=onAccept
      path=name;consent.checked=false;candidate.value=value;show()
      el("proposal").scrollIntoView?.({block:"center"})
    },
    replace(name,value,memory){
      if(busy()||!designer.approved||stale()||candidate.value||!projectFiles.includes(name))return
      path=name;temporary=memory;write(value)
    },
    fillMissing(){
      if(busy()||!designer.approved||stale()||candidate.value)throw Error()
      const missing=projectFiles.filter(name=>!files[name]?.trim())
      if(!missing.length)return
      const defaults=projectSource(designer.value,temporary)
      for(const name of missing)files[name]=defaults[name]
      revision=designer.revision;version++;show()
    },
    restore(source){
      files={...source}
      revision=designer.revision
      temporary=files["app.js"]===projectSource(designer.value,true)["app.js"]&&files["app.js"]!==projectSource(designer.value)["app.js"]
      version++;show()
    },
    storageMode(){
      if(!designer.approved||stale()||candidate.value||!files["app.js"])return null
      const normal=projectSource(designer.value)["app.js"]
      const ephemeral=projectSource(designer.value,true)["app.js"]
      if(normal===ephemeral)return null
      if(files["app.js"]===normal)return "device"
      if(files["app.js"]===ephemeral)return "memory"
      return null
    },
    switchStorage(){
      const mode=this.storageMode()
      if(busy()||!mode)return
      temporary=mode==="device"
      files["app.js"]=projectSource(designer.value,temporary)["app.js"]
      version++;show()
    },
    get version(){return version},
    get stale(){return stale()},
    get pending(){return !!candidate.value},
    jump(name,line){
      if(busy()||candidate.value||!projectFiles.includes(name))return
      path=name;consent.checked=false;show()
      const lines=source.value.split("\n")
      const start=line===1?0:lines.slice(0,line-1).join("\n").length+1
      source.focus()
      source.setSelectionRange(start,start+(lines[line-1]?.length||0))
      source.scrollTop=Math.max(0,(line-3)*parseFloat(getComputedStyle(source).lineHeight))
    },
    receive(data){
      if(data.path!==path||typeof data.content!=="string"||!data.content.trim()||stale()||!designer.approved)throw Error()
      if(candidate.value||!allowedFile())throw Error()
      if(path==="style.css"){
        const css=data.content.replace(/\/\*[\s\S]*?\*\//g,"")
        if(data.content.length>20000||/[<>\\]|@import|(?:url|image-set|src)\s*\(|https?:/i.test(css)||cssBalance(css)||!/:focus(?:-visible)?\b/.test(css)||!/(?:@media|clamp\(|flex-wrap)/.test(css))throw Error("style")
        const sheet=new CSSStyleSheet()
        sheet.replaceSync(css)
        if(!Array.from(sheet.cssRules).some(rule=>rule.selectorText&&rule.style.length))throw Error("style")
        awaitingPreview=data.content
      }
      candidate.value=data.content
      consent.checked=false
      prompt.value=""
    },
    get dirty(){return !!(revision!==null||candidate.value||prompt.value)},
    clear(){
      temporary=false;revision=null;files={};path=projectFiles[0];mode.value="manual"
      candidate.value=prompt.value="";consent.checked=false;show()
    }
  }
  return api
}
