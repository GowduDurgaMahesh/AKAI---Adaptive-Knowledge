(()=>{
  const byId=id=>document.getElementById(id)
  const studio=byId('studio'),menu=byId('menuToggle'),side=byId('side')
  const mobile=matchMedia('(max-width: 1000px)')
  const chat=byId('chatPane'),history=byId('history'),goal=byId('goal')
  const follow=byId('follow'),turn=byId('turn'),brief=byId('briefField')
  const projects=byId('projects'), tools=byId('toolToggle')
  function panel(node,button,css,label,open){
    node.inert=!open
    node.hidden=!open
    studio.classList.toggle(css,open)
    button.setAttribute('aria-expanded',String(open))
    button.title=(open?'Close ':'Open ')+label
    button.setAttribute('aria-label',button.title)
  }
  function recent(open){panel(projects,menu,'projectsOpen','recent projects',open)}
  function toggle(open){panel(side,tools,'menuOpen','workspace',open)}
  function closeDrawers(){if(mobile.matches){toggle(false);recent(false)}}
  menu.onclick=()=>{if(mobile.matches)toggle(false);recent(projects.hidden)}
  tools.onclick=()=>{if(mobile.matches)recent(false);toggle(side.hidden)}
  mobile.addEventListener('change',()=>{toggle(false);recent(!mobile.matches)})
  side.addEventListener('click',event=>{
    if(mobile.matches&&event.target.closest('#views button')){
      closeDrawers();tools.focus();window.scrollTo(0,0)
    }
  })
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&mobile.matches&&!studio.hidden&&(!projects.hidden||!side.hidden)){
      const trigger=side.hidden?menu:tools
      closeDrawers();trigger.focus()
    }
  })
  byId('desk').addEventListener('pointerdown',closeDrawers)
  byId('backChat').onclick=()=>byId('chat').click()
  function actions(open){
    byId("chatActions").hidden=!open
    byId("chatTools").setAttribute("aria-expanded",String(open))
    studio.classList.toggle("toolsVisible",open)
    if(!open&&byId("flowBody").hidden)byId("flowMenu").open=false
  }
  byId("chatTools").onclick=()=>actions(byId("chatActions").hidden)
  for(const id of ["projectToggle","linksToggle","findToggle","quickPlan","quickExport","quickModel"])
    byId(id).addEventListener("click",()=>actions(false))
  byId("findToggle").addEventListener("click",()=>byId("historyQuery").focus())
  for(const [id,prompt] of Object.entries({
    startJourney:"Build a 5-screen app called Campus Day. On Attendance, choose between In person and Online. On Travel, collect city and address for In person. On Profile, collect name and email. On Session, choose between Morning and Afternoon. Finish with a summary.",
    startEvent:"Build an event registration app",
    startShop:"Shopping cart for BookNest: Pen ₹10, Notebook ₹49.50",
    startGame:"Build a Ludo game for 2 players with 4 pieces each"
  }))byId(id).onclick=()=>{
    if(goal.disabled||goal.value.trim()||history.childElementCount)return
    goal.value=prompt
    goal.dispatchEvent(new Event("input",{bubbles:true}))
    goal.focus()
  }
  function focusChat(){
    actions(false)
    closeDrawers()
    layout()
    window.scrollTo(0,0)
    goal.focus()
  }
  byId('newChat').addEventListener('akai-ready',focusChat)
  projects.addEventListener('akai-open',focusChat)
  // Use the same view switches and approval gates as the sidebar.
  for(const [shortcut,target] of Object.entries({
    quickPlan:'plan',quickExport:'delivery',openDesign:'design',openTracker:'code',openSecurity:'security'
  })){
    byId(shortcut).onclick=()=>{
      if(byId(target).disabled)return
      byId(target).click()
      const dest=byId(target==='code'?'trackerPanel':target+'Pane')
      if(target==='code')dest.open=true
      dest.setAttribute('tabindex','-1')
      dest.focus()
    }
  }
  byId('quickModel').onclick=()=>{
    toggle(true)
    const panel=byId('modelPanel')
    panel.open=true
    panel.querySelector('summary').focus()
  }
  function layout(){
    tools.hidden=menu.hidden=studio.hidden
    byId("backChat").hidden=!chat.hidden
    if(chat.hidden)actions(false)
    const started=!!history.childElementCount
    const first=!started&&!chat.hidden
    const slot=byId(first?'firstBrief':'briefSlot')
    if(brief.parentElement!==slot)slot.append(brief)
    studio.classList.toggle('conversation',started)
    studio.classList.toggle('chatting',!chat.hidden)
    if(started||turn.value)follow.open=true
    else if(!goal.value)follow.open=false
    if(!byId('flowBody').hidden)byId('flowMenu').open=true
    studio.classList.toggle('hasBrief',!!goal.value.trim())
  }
  const watcher=new MutationObserver(layout)
  for(const node of [studio,chat,byId('flowBody'),byId('controls')])
    watcher.observe(node,{attributes:true,attributeFilter:['hidden']})
  watcher.observe(history,{childList:true})
  watcher.observe(byId('review'),{childList:true})
  goal.addEventListener('input',layout)
  recent(!mobile.matches);toggle(false);layout()
})()
