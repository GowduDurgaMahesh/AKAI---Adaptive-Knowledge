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
function measureOpeningScreen(){
  const root=document.documentElement
  const result={width:innerWidth,overflow:root.scrollWidth>root.clientWidth+1,hidden:false,small:false}
  for(const node of document.querySelectorAll("#app h1,#app button,#app input,#app select,#app textarea")){
    if(node.closest("[hidden],details:not([open])")||node.type==="hidden")continue
    const rect=node.getBoundingClientRect()
    if(rect.left < -1||rect.right>root.clientWidth+1)result.overflow=true
    if(rect.width<1||rect.height<1||rect.bottom<=0||getComputedStyle(node).visibility!=="visible")result.hidden=true
    for(let parent=node;parent;parent=parent.parentElement){
      if(Number(getComputedStyle(parent).opacity)===0)result.hidden=true
    }
    if(rect.width>0&&rect.height>0&&!node.matches("h1")&&(rect.width<43.9||rect.height<43.9))result.small=true
  }
  return result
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
      if(plan.kind==="workflow")runLocalFlow(project,null,/^Local workflow\. Save: responses\./i.test(design.direction)?responsePanel(null):null)
      else if(plan.kind==="cart")runCart(project)
      else if(plan.kind==="race")playRace(project,raceRules(plan))
      else if(["loan","navigation"].includes(plan.kind)){
        document.getElementById("design-data").textContent=JSON.stringify(project)
        runProject(null)
      }else throw Error()
      port.postMessage(event.data.measure?measureOpeningScreen():true)
    }catch{port.postMessage(false)}
    finally{port.close()}
  }
  window.addEventListener("message",start)
}
