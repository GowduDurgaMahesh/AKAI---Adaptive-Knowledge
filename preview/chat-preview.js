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
function measureScreen(){
  const root=document.documentElement
  const result={width:innerWidth,overflow:root.scrollWidth>root.clientWidth+1,hidden:false,small:false}
  for(const node of document.querySelectorAll("#app h1,#app .answer,#app .total,#app button,#app input,#app select,#app textarea")){
    if(node.closest("[hidden],details:not([open])")||node.type==="hidden")continue
    const rect=node.getBoundingClientRect()
    if(rect.left < -1||rect.right>root.clientWidth+1)result.overflow=true
    if(rect.width<1||rect.height<1||rect.bottom<=0||getComputedStyle(node).visibility!=="visible")result.hidden=true
    for(let parent=node;parent;parent=parent.parentElement){
      if(Number(getComputedStyle(parent).opacity)===0)result.hidden=true
    }
    if(rect.width>0&&rect.height>0&&node.matches("button,input,select,textarea")&&(rect.width<43.9||rect.height<43.9))result.small=true
  }
  return result
}
// Drive only the bundled in-memory renderers in the disposable measurement frame.
// A condition has exactly one list source. Cycling each list covers every conditional
// form in at most four runs without enumerating all combinations of answers.
function measureRoutes(project,plan,render){
  const root=document.getElementById("app"),screens=project.screens
  const seen=new Set(),issues={hidden:new Set(),overflow:new Set(),small:new Set()}
  const workflow=plan.kind==="workflow",cart=plan.kind==="cart"
  if(!screens.length||screens.length>8)throw Error()
  function check(i){
    const title=root.querySelector("h1")
    const expected=workflow?screens[i].title.replace(/\s+if\s+.+?\s*=.+$/i,""):screens[i].title
    if(!title||title.textContent!==expected)throw Error()
    const flags=measureScreen()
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
  if(workflow){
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
  return {width:innerWidth,count:seen.size,hidden:[...issues.hidden],overflow:[...issues.overflow],small:[...issues.small]}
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
        port.postMessage(true);return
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
      document.getElementById("appearance").textContent=typeof css==="string"?css:projectSource(design,true)["style.css"]
      function render(){
        if(plan.kind==="workflow")runLocalFlow(project,null,/^Local workflow\. Save: responses\./i.test(design.direction)?responsePanel(null):null)
        else if(plan.kind==="cart")runCart(project)
        else if(plan.kind==="race")playRace(project,raceRules(plan))
        else if(["loan","navigation"].includes(plan.kind)){
          document.getElementById("design-data").textContent=JSON.stringify(project)
          runProject(null)
        }else throw Error()
      }
      render()
      port.postMessage(event.data.measure?measureRoutes(project,plan,render):true)
    }catch{port.postMessage(false)}
    finally{port.close()}
  }
  window.addEventListener("message",start)
}
