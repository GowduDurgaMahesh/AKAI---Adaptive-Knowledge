// Trusted fictional examples only. No customer input or storage access.
function runSample(index,width){
  const projects=[
    ["Portfolio",["Work","Project details","Contact"],["Selected projects","Design process","Contact information"],["list","detail","detail"],["Mobile timetable","Accessible campus map"],["View work","Contact","All projects"]],
    ["Inventory",["Supplies","Record stock","Review count"],["Select an item","Enter a count","Review the entered values"],["list","form","success"],["USB adapter","Notebook"],["Open","Review","All supplies"]],
    ["BookNest",["Catalogue","Book details","Loan status"],["Choose a title","Check availability","Review the loan"],["list","detail","success"],["Ocean currents","Night sky"],["Open","Borrow","Catalogue"]]
  ]
  const [brand,titles,descriptions,layouts,choices,actions]=projects[index]
  const project={brand,library:index===2,screens:titles.map((title,i)=>({
    title,layout:layouts[i],description:descriptions[i],next:(i+1)%3,action:actions[i],
    items:!i?choices:layouts[i]==="form"?["Quantity","Shelf"]:["Example A","Example B"]
  }))}
  document.getElementById("design-data").textContent=JSON.stringify(project)
  const root=document.getElementById("app")
  const one=q=>root.querySelector(q)
  const all=q=>Array.from(root.querySelectorAll(q))
  function expect(value,step){if(!value)throw Error(step)}
  function screen(i){
    expect(one("h1")?.textContent===titles[i],"navigation")
    expect(document.activeElement===one("h1"),"heading focus")
    expect(window.innerWidth===width&&document.documentElement.scrollWidth<=width,"viewport overflow")
    for(const elem of all("button,input")){
      const box=elem.getBoundingClientRect()
      expect(box.left>=0&&box.right<=width+1&&box.width>=44&&box.height>=44,"control size or clipping")
      expect(elem.tabIndex>=0&&(!elem.disabled),"keyboard access")
      expect(elem.tagName==="INPUT"?elem.labels?.[0]?.textContent.trim():elem.textContent.trim(),"control label")
    }
  }
  function next(i){one(".primary").click();screen(i)}
  runProject(null)
  screen(0)
  all("button.item")[1].click();screen(1)
  expect(one(".selection").textContent===choices[1],"selection")
  one(".back").click();screen(0)
  all("button.item")[0].click();screen(1)
  if(index===1){
    expect(all("input").length===2,"inventory fields")
    all("input").forEach((field,i)=>{
      field.value=["12","B7"][i]
      field.dispatchEvent(new Event("input"))
    })
  }
  next(2)
  if(index===1){
    expect(root.textContent.includes("Quantity · 12")&&root.textContent.includes("Shelf · B7"),"inventory summary")
    one(".back").click();screen(1)
    expect(one("input").value==="12","inventory retention")
    next(2)
  }
  if(index===2){
    expect(one("p").textContent==="Checked out","checkout")
    next(0)
    expect(all(".item")[1].textContent.endsWith("Available"),"second copy")
    one(".item").click();screen(1)
    expect(one(".primary").textContent==="Return copy","return action")
    next(2)
    expect(one("p").textContent==="Available","return")
  }
  next(0)
}
if(parent!==window&&self.origin==="null"){
  window.addEventListener("message",event=>{
    if(event.origin!==location.origin||event.source!==parent||!event.ports[0])return
    const port=event.ports[0],width=event.data
    if(![360,1280].includes(width))return
    const results=[0,1,2].map(index=>{
      try{runSample(index,width);return "pass"}
      catch(error){return error.message.slice(0,70)}
    })
    port.postMessage({width,results})
    port.close()
  },{once:true})
}
