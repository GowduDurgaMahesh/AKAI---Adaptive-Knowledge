(async()=>{
 const el=id=>document.getElementById(id)
 el('theme').onclick=()=>{el('theme').textContent=document.body.classList.toggle('dark')?'Light mode':'Dark mode'}
 const origin='https://gogrmssfeppezytujztb.supabase.co', callback=location.origin+location.pathname
 const userMessage=document.getElementById('message'),start=document.getElementById('start')
 const storage='akai-preview-verifier'
 const params=new URLSearchParams(location.search),code=params.get('code')
 history.replaceState(null,'',location.pathname)
 if(window.top!==window.self||!['http://localhost:5173/auth/callback','https://gowdudurgamahesh.github.io/AKAI---Adaptive-Knowledge/'].includes(callback)){
  userMessage.textContent='Open AKAI at the registered callback address.';return
 }
 const encode=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
 start.onclick=async()=>{
  start.disabled=true
  const verifier=encode(crypto.getRandomValues(new Uint8Array(48)))
  sessionStorage.setItem(storage,verifier)
  const challenge=encode(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)))
  const query=new URLSearchParams({provider:'github',scopes:'read:user user:email',redirect_to:callback,code_challenge:challenge,code_challenge_method:'s256'})
  location.assign(origin+'/auth/v1/authorize?'+query)
 }
 const verifier=sessionStorage.getItem(storage)
 sessionStorage.removeItem(storage)
 if(!code||!verifier){
  userMessage.textContent=code||params.has('error')?'Sign-in did not finish. Please restart in this tab.':'Sign in with your invited GitHub account.'
  start.hidden=false;return
 }
 const headers={apikey:'sb_publishable_TxCBzlOAswuxz-Bhr6qPTA_QSGGzkvq','Content-Type':'application/json'}
 try{
  const tokenResponse=await fetch(origin+'/auth/v1/token?grant_type=pkce',{method:'POST',headers,body:JSON.stringify({auth_code:code,code_verifier:verifier}),redirect:'error',cache:'no-store'})
  if(!tokenResponse.ok)throw Error()
  const {access_token}=await tokenResponse.json()
  if(!access_token)throw Error()
  headers.Authorization='Bearer '+access_token

  const studio=el("studio"),exit=el("exit"),goal=el("goal"),consent=el("consent"),send=el("send"),answer=el("answer"),result=el("result")
  let busy=false,closed=false
  const sync=()=>{send.disabled=busy||!consent.checked||!goal.value.trim(); goal.disabled=busy;consent.disabled=busy;el("clear").disabled=busy}
  const clear=()=>{goal.value="";consent.checked=false;answer.textContent="";result.hidden=true;sync()}
  el("clear").onclick=()=>{clear();userMessage.textContent="Draft cleared."}
  goal.oninput=()=>{consent.checked=false;sync()}
  consent.onchange=sync
  exit.hidden=false
  exit.onclick=async()=>{
    closed=true;clear();studio.hidden=true;exit.hidden=true
    userMessage.textContent="Signing out…"
    const end=await fetch(origin+'/auth/v1/logout?scope=local',{method:'POST',headers,redirect:'error'}).catch(()=>null)
    delete headers.Authorization
    userMessage.textContent=end?.ok?"Signed out.":"Draft cleared. Server sign-out could not be verified."
    start.hidden=false
  }
  const ask=async body=>{
   busy=true;sync()
   userMessage.textContent=body.action==="plan"?"Checking free access and preparing your roadmap…":"Verifying your invitation…"
   try{
    const res=await fetch(origin+"/functions/v1/coordinator",{method:"POST",headers,redirect:"error",cache:"no-store",body:JSON.stringify(body),signal:AbortSignal.timeout(60000)})
    const data=await res.json()
    if(closed)return
    if(!res.ok){
      if([401,403].includes(res.status)){clear();studio.hidden=true}
      userMessage.textContent=data.message||"Access unavailable. Sign out and try again."
      return
    }
    if(body.action==="session"){studio.hidden=false;userMessage.textContent=data.message}
    else{answer.textContent=data.message;result.hidden=false;userMessage.textContent="Roadmap ready. Review the suggestions before using them.";result.scrollIntoView()}
   }catch{if(!closed)userMessage.textContent="Connection interrupted. The request was not retried."}
   finally{busy=false;consent.checked=false;sync()}
  }
  send.onclick=()=>{
    if(busy||closed||!consent.checked||!goal.value.trim())return
    result.hidden=true;answer.textContent=""
    ask({action:"plan",goal:goal.value,publicConsent:true})
  }
  await ask({action:"session"})
 }catch{userMessage.textContent='Sign-in could not be verified. Retry from this page.';start.hidden=false}
})()
