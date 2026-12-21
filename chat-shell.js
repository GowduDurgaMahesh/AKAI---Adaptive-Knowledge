(()=>{
  const byId=id=>document.getElementById(id)
  const studio=byId('studio'),menu=byId('menuToggle'),side=byId('side')
  const mobile=matchMedia('(max-width: 800px)')
  const chat=byId('chatPane'),history=byId('history'),goal=byId('goal')
  const follow=byId('follow'),turn=byId('turn'),brief=byId('briefField')
  function toggle(open){
    side.hidden=!open
    studio.classList.toggle('menuOpen',open)
    menu.setAttribute('aria-expanded',String(open))
  }
  menu.onclick=()=>toggle(side.hidden)
  mobile.addEventListener('change',()=>toggle(!mobile.matches))
  side.addEventListener('click',event=>{
    if(mobile.matches&&event.target.closest('#views button')){
      toggle(false);menu.focus();window.scrollTo(0,0)
    }
  })
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&mobile.matches&&!side.hidden&&!studio.hidden){
      toggle(false);menu.focus()
    }
  })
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
    menu.hidden=studio.hidden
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
  toggle(!mobile.matches);layout()
})()
