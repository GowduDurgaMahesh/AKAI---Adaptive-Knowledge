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
      const plan=behaviorPlan(design)
      if(!["teal","rust","indigo","blue"].includes(design.accent))throw Error()
      const project={brand:design.brand,screens:design.screens,conditions:plan.conditions,cart:plan.products,library:plan.kind==="loan"}
      document.getElementById("appearance").textContent=typeof css==="string"?css:projectSource(design,true)["style.css"]+
        " body{margin:0;padding:8px}main{margin:0 auto;padding:14px;max-width:100%;box-sizing:border-box}h1{font-size:1.35rem;margin:8px 0}input{min-width:0}#status{margin:8px;overflow-wrap:anywhere} @media(max-width:420px){main p{margin:6px 0 12px}.actions:not(:empty){margin-top:12px;gap:6px}.actions button{width:auto;padding:8px 10px}.rows input{padding:8px 10px;margin-top:2px}}"
      if(plan.kind==="workflow")runLocalFlow(project,null,/^Local workflow\. Save: responses\./i.test(design.direction)?responsePanel(null):null)
      else if(plan.kind==="cart")runCart(project)
      else if(plan.kind==="race")playRace(project,raceRules(plan))
      else if(["loan","navigation"].includes(plan.kind)){
        document.getElementById("design-data").textContent=JSON.stringify(project)
        runProject(null)
      }else throw Error()
      port.postMessage(true)
    }catch{port.postMessage(false)}
    finally{port.close()}
  }
  window.addEventListener("message",start)
}
