// Parse into inert template content, then recreate a bounded subset of ordinary
// HTML. No links, browsing contexts, embedded content or executable attributes.
function renderLayout(html,css){
  if(typeof html!=="string"||html.length>100000||typeof css!=="string"||css.length>100000)throw Error()
  const template=document.createElement("template")
  template.innerHTML=html
  const allowed=new Set(("main article section aside footer header nav div span p pre code samp kbd strong b i em u s small time mark sub sup abbr address blockquote q cite br hr h1 h2 h3 h4 h5 h6 ol ul li dl dt dd table caption thead tbody tfoot tr th td figure figcaption a button label input select option textarea progress meter details summary fieldset legend").split(" "))
  const drop=new Set(["script","iframe","object","embed","noscript","template","title","base","meta","link","audio","video"])
  const attrs=new Set(["id","class","style","role","aria-label","title","dir","lang","placeholder","checked","disabled","selected","open","hidden","colspan","rowspan","rows","cols","value","min","max"])
  const fragment=document.createDocumentFragment(),styles=[css]
  let count=0
  function visit(node,parent,depth){
    if(++count>3500||depth>60)throw Error()
    if(node.nodeType===3){parent.append(node.data);return}
    if(node.nodeType!==1||node.namespaceURI!=="http://www.w3.org/1999/xhtml")return
    const tag=node.localName
    if(drop.has(tag))return
    if(tag==="style"){styles.push(node.textContent);return}
    let target=parent
    if(allowed.has(tag)){
      target=document.createElement(tag)
      for(const attr of node.attributes)if(attrs.has(attr.name))target.setAttribute(attr.name,attr.value)
      if(tag==="input"&&["checkbox","radio","range","number","hidden"].includes(node.type))target.type=node.type
      if(["button","input","textarea","select"].includes(tag))target.disabled=true
      parent.append(target)
    }
    for(const child of node.childNodes)visit(child,target,depth+1)
  }
  for(const child of template.content.childNodes)visit(child,fragment,0)
  if(!fragment.childElementCount&&!fragment.textContent.trim())throw Error()
  document.getElementById("appearance").textContent=styles.join("\n")
  document.body.replaceChildren(fragment)
}
// Only send layout flags. No screen labels, inputs or other content leave this frame.
// Programmatic clicks bypass overlays. Probe only disposable test frames.
// A nested icon or text span is a valid hit. Allow off-centre taps too.
function canTap(node){
  if(getComputedStyle(node).pointerEvents==="none")return false
  node.scrollIntoView({behavior:"instant",block:"center",inline:"nearest"})
  const box=node.getBoundingClientRect()
  if(box.width<1||box.height<1)return false
  return [[.5,.5],[.2,.5],[.8,.5],[.5,.2],[.5,.8]].some(([x,y])=>{
    const hit=document.elementFromPoint(box.left+x*box.width,box.top+y*box.height)
    return hit!==null&&node.contains(hit)
  })
}
// Match literal labels on AKAI's built-in controls. Never evaluate a selector or code from a step.
function trySteps(steps){
  const root=document.getElementById("app")
  if(!Array.isArray(steps)||steps.length<2||steps.length>16||steps.at(-1).action!=="expect")throw Error()
  const visible=node=>{
    if(!node.getClientRects().length||getComputedStyle(node).visibility!=="visible")return false
    for(let n=node;n;n=n.parentElement)if(Number(getComputedStyle(n).opacity)===0)return false
    return true
  }
  const clean=s=>s.trim().replace(/\s+/g," ")
  for(const [index,{action,label,value}] of steps.entries()){
    const fail=reason=>({width:innerWidth,step:index+1,ok:false,reason})
    const target=clean(label)
    if(action==="expect"){
      const texts=[...root.querySelectorAll("h1,h2,p,strong,button,.item,small,span"),document.getElementById("status")]
      if(!texts.some(n=>visible(n)&&clean(n.textContent)===target))return fail("missing")
      continue
    }
    if(!["click","fill"].includes(action))throw Error()
    const matches=[...root.querySelectorAll(action==="click"?"button":"input")].filter(n=>visible(n)&&
      [n.getAttribute("aria-label"),action==="click"?n.textContent:n.labels?.[0]?.textContent].some(s=>s&&clean(s)===target))
    if(matches.length!==1)return fail(matches.length?"ambiguous":"missing")
    const control=matches[0]
    if(control.disabled||control.readOnly||getComputedStyle(control).pointerEvents==="none")return fail("disabled")
    if(!canTap(control))return fail("covered")
    if(action==="click")control.click()
    else{
      control.value=value
      control.dispatchEvent(new Event("input",{bubbles:true}))
      if(!control.validity.valid||control.value!==value)return fail("invalid")
    }
  }
  return {width:innerWidth,step:steps.length,ok:true}
}
// Only compare directly rendered text over a known flat background.
function lowContrast(node){
  if(node.matches(":disabled")||!Array.from(node.childNodes).some(n=>n.nodeType===3&&n.data.trim()))return false
  function luminance(color){
    const rgb=/^rgb\((\d+), (\d+), (\d+)\)$/.exec(color)
    if(!rgb)return null
    const [r,g,b]=rgb.slice(1).map(value=>{
      const v=Number(value)/255
      return v<=.04045?v/12.92:((v+.055)/1.055)**2.4
    })
    return .2126*r+.7152*g+.0722*b
  }
  const text=getComputedStyle(node)
  const foreground=luminance(text.color)
  if(foreground===null||text.textShadow!=="none")return false
  for(let layer=node;layer;layer=layer.parentElement){
    const style=getComputedStyle(layer)
    if(style.backgroundImage!=="none"||style.opacity!=="1"||style.mixBlendMode!=="normal")return false
    if(style.backgroundColor==="rgba(0, 0, 0, 0)")continue
    const background=luminance(style.backgroundColor)
    if(background===null)return false
    const size=parseFloat(text.fontSize)
    const large=size>=24||(size>=18.67&&Number(text.fontWeight)>=700)
    return (Math.max(foreground,background)+.05)/(Math.min(foreground,background)+.05)<(large?3:4.5)
  }
  return false
}
function measureScreen(mode){
  const root=document.documentElement
  const result={width:innerWidth,overflow:root.scrollWidth>root.clientWidth+1,hidden:false,small:false}
  const race=mode==="race"
  const controls=[]
  const selector=mode==="static"?"body :is(h1,h2,button,input,select,textarea,summary)":
    "#app h1,#app .answer,#app .total,#app button,#app input,#app select,#app textarea"+
    (race?",#app p,#app .board,#app .turnText,#app .scores span,#app .die,#app .die i,#app summary":"")
  for(const node of document.querySelectorAll(selector)){
    if(node.closest("[hidden]")||node.type==="hidden")continue
    if(node.closest("details:not([open])")&&!node.matches("summary"))continue
    // During piece selection the disabled roll button is intentionally replaced by Move buttons.
    if(race&&node.matches(".controls .primary:disabled")&&document.querySelector(".controls .move"))continue
    const rect=node.getBoundingClientRect()
    if(rect.left < -1||rect.right>root.clientWidth+1)result.overflow=true
    if(rect.width<1||rect.height<1||rect.bottom<=0||getComputedStyle(node).visibility!=="visible")result.hidden=true
    for(let parent=node;parent;parent=parent.parentElement){
      if(Number(getComputedStyle(parent).opacity)===0)result.hidden=true
    }
    if(mode!=="static"&&node.matches("button:enabled,input:enabled,select:enabled,textarea:enabled"))controls.push(node)
    if(race&&node.matches(".board")&&(rect.width<Math.min(260,innerWidth*.85)||Math.abs(rect.width-rect.height)>2))result.board=true
    // Tokens also have a dedicated, full-size control for every legal move.
    if(race&&node.matches(".piece"))continue
    if(rect.width>0&&rect.height>0&&node.matches("button,input,select,textarea,summary")&&(rect.width<43.9||rect.height<43.9))result.small=true
  }
  // Scroll after collecting geometry so earlier controls stay measurable.
  if(controls.some(node=>!canTap(node)))result.untappable=true
  window.scrollTo({top:0,left:0,behavior:"instant"})
  if(mode!=="static"&&mode!=="race"){
    for(const node of document.querySelectorAll("#app :is(h1,h2,p,label,button,strong,span,.answer,.total)")){
      if(!node.closest("[hidden],details:not([open])")&&node.getClientRects().length&&lowContrast(node)){
        result.contrast=true
        break
      }
    }
  }
  return result
}
// Drive only the bundled in-memory renderers in the disposable measurement frame.
// A condition has exactly one list source. Cycling each list covers every conditional
// form in at most four runs without enumerating all combinations of answers.
function measureRoutes(project,plan,render){

  const root=document.getElementById("app"),screens=project.screens
  const seen=new Set(),issues={hidden:new Set(),overflow:new Set(),small:new Set(),board:new Set(),untappable:new Set(),contrast:new Set()}
  const workflow=plan.kind==="workflow",cart=plan.kind==="cart"
  if(!screens.length||screens.length>8)throw Error()
  function check(i){
    const title=root.querySelector("h1")
    const expected=workflow?screens[i].title.replace(/\s+if\s+.+?\s*=.+$/i,""):screens[i].title
    if(!title||title.textContent!==expected)throw Error()
    const flags=measureScreen(plan.kind)
    seen.add(i)
    for(const key of Object.keys(issues))if(flags[key])issues[key].add(i+1)
  }
  function advance(selector,index=0){
    const control=root.querySelectorAll(selector)[index]
    if(!control||control.disabled)throw Error()
    const old=root.querySelector("h1")
    control.click()
    if(root.contains(old))throw Error()
  }
  function fill(){
    for(const field of root.querySelectorAll(".rows input")){
      field.value=field.type==="email"?"sample@example.invalid":field.type==="number"?"2":"Sample entry"
      field.dispatchEvent(new Event("input",{bubbles:true}))
    }
  }
  if(plan.kind==="race"){
    check(0)
    advance(".primary");check(1)
    root.querySelector("details").open=true
    check(1)
    advance(".controls .primary");check(1)
    if(root.querySelectorAll(".move").length!==plan.pieces)throw Error()
    advance(".move");check(1)
    advance(".controls .primary");check(1)
    // Use a separate one-move-to-win fixture to avoid playing a full match on a phone.
    const engine=raceRules(plan)
    playRace(project,{...engine,start(){
      const state=engine.start()
      state.positions[0].fill(57)
      state.positions[0][0]=56
      return state
    }},()=>1)
    advance(".primary")
    advance(".controls .primary");check(1)
    advance(".move");check(2)
    advance(".primary");check(0)
  }else if(workflow){
    const passes=Math.max(1,...screens.filter(s=>s.layout==="list").map(s=>s.items.length))
    for(let pass=0;pass<passes;pass++){
      if(pass)render()
      const choice=i=>pass%screens[i].items.length
      for(const [i,screen] of screens.entries()){
        const rule=plan.conditions.find(c=>c.step===i)
        if(rule&&choice(rule.source)!==rule.option)continue
        check(i)
        if(screen.layout==="list")advance("button.item",choice(i))
        if(screen.layout==="form"){fill();advance("button.primary")}
      }
    }
  }else if(cart){
    check(0)
    for(let i=0;i<project.cart.length;i++)advance("button.add",i)
    check(0)
    advance("button.primary");check(1)
    advance("button.primary");check(2)
    advance("button.primary");advance("button.add");advance("button.primary")
    advance("button.decrease");check(1)
  }else{
    let i=0
    while(screens[i]&&!seen.has(i)){
      check(i)
      const screen=screens[i]
      if(seen.has(screen.next))break
      fill()
      advance(screen.layout==="list"?"button.item":"button.primary")
      i=screen.next
    }
  }
  return {width:innerWidth,count:seen.size,hidden:[...issues.hidden],overflow:[...issues.overflow],small:[...issues.small],board:[...issues.board],untappable:[...issues.untappable],contrast:[...issues.contrast]}
}
// Render only the bundled templates in a unique-origin sandbox. Never evaluate project files.
if(parent!==window&&self.origin==="null"){
  function start(event){
    if(event.source!==parent||event.origin!==location.origin||!event.ports[0])return
    window.removeEventListener("message",start)
    const port=event.ports[0]
    try{
      const {html,css,design}=event.data
      if(typeof html==="string"){
        renderLayout(html,css)
        if(event.data.measure){
          const flags=measureScreen("static")
          port.postMessage({width:innerWidth,count:1,hidden:flags.hidden?[1]:[],overflow:flags.overflow?[1]:[],small:flags.small?[1]:[],board:[],untappable:[],contrast:[]})
        }else port.postMessage(true)
        return
      }
      function syncMode(message){
        if(message.source!==parent||message.origin!==location.origin)return
        const mode=message.data?.akaiMode
        if(mode==="day"||mode==="night")document.documentElement.dataset.akaiMode=mode
      }
      syncMode(event)
      window.addEventListener("message",syncMode)
      const plan=behaviorPlan(design)
      if(!["teal","rust","indigo","blue"].includes(design.accent))throw Error()
      const project={brand:design.brand,screens:design.screens,conditions:plan.conditions,cart:plan.products,library:plan.kind==="loan"}
      const appearance=document.getElementById("appearance")
      appearance.textContent=typeof css==="string"?css:projectSource(design,true)["style.css"]
      const {original,scenario}=event.data
      const compare=typeof original==="string"&&original.length<=100000&&typeof css==="string"
      if(compare&&!event.data.measure){
        window.addEventListener("message",message=>{
          if(message.source!==parent||message.origin!==location.origin)return
          const side=message.data?.styleSide
          if(side==="current"||side==="proposed")appearance.textContent=side==="current"?original:css
        })
      }
      function render(){
        if(plan.kind==="workflow")runLocalFlow(project,null,/^Local workflow\. Save: responses\./i.test(design.direction)?responsePanel(null):null)
        else if(plan.kind==="cart")runCart(project)
        else if(plan.kind==="race")playRace(project,raceRules(plan),event.data.measure?()=>6:undefined)
        else if(["loan","navigation"].includes(plan.kind)){
          document.getElementById("design-data").textContent=JSON.stringify(project)
          runProject(null)
        }else throw Error()
      }
      // Keep initial title focus out of the parent chat. Subsequent navigation still focuses headings.
      const container=document.getElementById("app")
      container.inert=true
      try{render()}finally{container.inert=false}
      if(compare&&event.data.measure){
        // Use identical fictional steps and reset all template state between samples.
        const inspect=()=>{
          const result=measureRoutes(project,plan,render)
          if(scenario){render();result.interaction=trySteps(scenario)}
          return result
        }
        const proposed=inspect()
        appearance.textContent=original
        render()
        proposed.baseline=inspect()
        port.postMessage(proposed)
      }else port.postMessage(event.data.steps?trySteps(event.data.steps):event.data.measure?measureRoutes(project,plan,render):true)
    }catch{port.postMessage(false)}
    finally{port.close()}
  }
  window.addEventListener("message",start)
}
