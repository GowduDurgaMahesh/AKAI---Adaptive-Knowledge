(async()=>{
 const origin='https://gogrmssfeppezytujztb.supabase.co', callback=location.origin+location.pathname
 const userMessage=document.getElementById('message'),start=document.getElementById('start')
 const storage='akai-preview-verifier'
 const params=new URLSearchParams(location.search),code=params.get('code')
 history.replaceState(null,'',location.pathname)
 if(window.top!==window.self||!['http://localhost:5173/auth/callback','https://gowdudurgamahesh.github.io/AKAI---Adaptive-Knowledge/'].includes(callback)){
  userMessage.textContent='Open this test at the registered callback address.';return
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
  userMessage.textContent=code||params.has('error')?'Sign-in did not finish. Please restart in this tab.':'Use your GitHub account to test AKAI authentication.'
  start.hidden=false;return
 }
 const headers={apikey:'sb_publishable_TxCBzlOAswuxz-Bhr6qPTA_QSGGzkvq','Content-Type':'application/json'}
 try{
  const result=await fetch(origin+'/auth/v1/token?grant_type=pkce',{method:'POST',headers,body:JSON.stringify({auth_code:code,code_verifier:verifier}),redirect:'error',cache:'no-store'})
  if(!result.ok)throw Error()
  const {access_token}=await result.json()
  if(!access_token)throw Error()
  headers.Authorization='Bearer '+access_token
  try{
   const verified=await fetch(origin+'/auth/v1/user',{headers,redirect:'error',cache:'no-store'})
   if(!verified.ok||(await verified.json()).app_metadata?.provider!=='github')throw Error()
   userMessage.textContent='GitHub sign-in verified. This test grants no project access.'
  }finally{
   const end=await fetch(origin+'/auth/v1/logout?scope=local',{method:'POST',headers,redirect:'error'}).catch(()=>null)
   userMessage.textContent+=end?.ok?' Test session closed.':' Sign-out could not be verified.'
  }
 }catch{userMessage.textContent='Sign-in could not be verified. Retry from this page.';start.hidden=false}
})()
