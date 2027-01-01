// The key stays in memory until Lock, sign-out or pagehide. No key goes into storage.
function setupSavedChats(el,{owner,allowed,snapshot,restore}){
  const dialog=el("chatLibrary"),pass=el("chatPassword"),status=el("chatNotice")
  const storageKey="akai.savedChats.v1."+owner
  const encoder=new TextEncoder(),aad=encoder.encode(storageKey)
  const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
  function encode(data){
    let out=""
    for(let i=0;i<data.length;i+=8192)out+=String.fromCharCode(...data.subarray(i,i+8192))
    return btoa(out)
  }
  const str=(s,n)=>typeof s==="string"&&s.length<=n
  function valid(c){
    return c&&Number.isSafeInteger(c.time)&&str(c.brief,2000)&&c.brief.trim()&&
      Array.isArray(c.turns)&&c.turns.length<=200&&c.turns.every(t=>t&&str(t.user,2000)&&
      str(t.prompt,1200)&&str(t.reply,100000)&&t.reply.trim()&&str(t.shown,2000))
  }
  const badge=el("autoHistory")
  let linked=null
  function signal(text,detail=text){badge.textContent=text;badge.title=detail}
  let generation=0,key=null,salt=null,original=null,entries=[],working=false
  function reset(){
    linked=null;signal("History off","Unlock to save chats automatically")
    generation++;key=null;salt=null;original=null;entries=[];working=false
    pass.value=el("chatConfirm").value=status.textContent=""
    el("chatCopies").replaceChildren()
    el("chatUnlock").hidden=false;el("chatShelf").hidden=true
    el("unlockChats").disabled=false
  }
  function close(){reset();dialog.close()}
  function dismiss(){
    if(!key){close();return}
    el("chatCopies").replaceChildren();dialog.close()
  }
  el("lockHistory").onclick=close
  el("closeChats").onclick=dismiss
  dialog.addEventListener("cancel",event=>{event.preventDefault();dismiss()})
  badge.onclick=()=>el("savedChats").click()
  window.addEventListener("pagehide",close)
  el("savedChats").onclick=()=>{
    if(!allowed())return
    if(key){
      dialog.showModal();draw()
      status.textContent=badge.title
      return
    }
    reset();dialog.showModal()
    try{
      if(!owner||!crypto.subtle||!navigator.locks)throw Error()
      original=localStorage.getItem(storageKey)
      el("confirmRow").hidden=original!==null
      el("unlockChats").textContent=original===null?"Enable auto-save":"Unlock & auto-save"
      pass.focus()
    }catch{el("chatUnlock").hidden=true;status.textContent="Local history is unavailable in this browser. Your chat stays in this tab."}
  }
  function matches(entry,now){
    return !!entry&&entry.brief===now.brief&&JSON.stringify(entry.turns)===JSON.stringify(now.turns)
  }
  function draw(){
    const list=el("chatCopies")
    list.replaceChildren()
    if(!entries.length)list.textContent="No saved chats yet."
    entries.forEach((entry,i)=>{
      const row=document.createElement("div"),open=document.createElement("button"),remove=document.createElement("button")
      row.className="chatSnapshot"
      open.textContent=entry.brief.split("\n")[0].slice(0,70)+" · "+new Date(entry.time).toLocaleString()
      open.onclick=()=>{
        if(!working&&allowed()&&restore(entry,status,matches(linked,snapshot()))){linked=entry;signal("Auto-save on");dismiss()}
      }
      remove.textContent="Delete"
      remove.onclick=()=>{
        if(!working&&allowed()&&confirm("Delete this saved copy from this browser?"))write(entries.filter((_,j)=>j!==i),"Copy deleted.")
      }
      row.append(open,remove);list.append(row)
    })
  }
  function current(id){return id===generation&&(key!==null||dialog.open&&allowed())}
  el("chatUnlock").onsubmit=async event=>{
    event.preventDefault()
    if(working||!allowed())return
    if(pass.value.length<12||!pass.value.trim()){status.textContent="Use at least 12 characters.";return}
    if(original===null&&pass.value!==el("chatConfirm").value){status.textContent="The passphrases differ.";return}
    const id=generation
    working=true;el("unlockChats").disabled=true;status.textContent="Unlocking…"
    try{
      if(original?.length>1600000)throw Error()
      const record=original===null?null:JSON.parse(original)
      if(original!==null&&(!record||record.v!==1))throw Error()
      const seed=record?bytes(record.salt):crypto.getRandomValues(new Uint8Array(16))
      if(seed.length!==16)throw Error()
      const material=await crypto.subtle.importKey("raw",encoder.encode(pass.value),"PBKDF2",false,["deriveKey"])
      if(!current(id))return
      pass.value=el("chatConfirm").value=""
      const cipher=await crypto.subtle.deriveKey({name:"PBKDF2",hash:"SHA-256",salt:seed,iterations:600000},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"])
      const data=record?JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt(
        {name:"AES-GCM",iv:bytes(record.iv),additionalData:aad},cipher,bytes(record.data)))):[]
      if(!Array.isArray(data)||data.length>20||!data.every(valid))throw Error()
      if(!current(id))return
      key=cipher;salt=seed;entries=data
      el("chatUnlock").hidden=true;el("chatShelf").hidden=false
      const now=snapshot()
      linked=entries.find(item=>matches(item,now))||null
      signal("Auto-save on","Saving automatically after each AI reply.")
      draw();status.textContent=badge.title
      if(!record&&now.turns.length){
        working=false
        await close.auto()
        if(current(id))status.textContent=badge.title
      }
    }catch{if(current(id))status.textContent="Cannot unlock. Check your passphrase or browser data."}
    finally{if(id===generation){working=false;el("unlockChats").disabled=false;pass.value=el("chatConfirm").value=""}}
  }
  async function write(next,notice,auto=false){
    if(working||!key||(!auto&&!allowed()))return
    const id=generation
    working=true
    try{
      const plain=encoder.encode(JSON.stringify(next))
      if(next.length>20||plain.length>1048576){status.textContent="History is full (20 copies or 1 MiB). Delete a copy before saving.";return}
      const iv=crypto.getRandomValues(new Uint8Array(12))
      const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:aad},key,plain)
      const value=JSON.stringify({v:1,salt:encode(salt),iv:encode(iv),data:encode(new Uint8Array(encrypted))})
      return await navigator.locks.request(storageKey,()=>{
        if(!current(id))return
        if(localStorage.getItem(storageKey)!==original){status.textContent="History changed in another tab. Lock and unlock to refresh.";return}
        if(next.length)localStorage.setItem(storageKey,value)
        else localStorage.removeItem(storageKey)
        if(!next.length){close();return}
        original=value;entries=next
        if(auto)linked=entries[0]
        else if(!entries.includes(linked))linked=null
        if(dialog.open)draw()
        status.textContent=notice
        signal(auto?"Saved":"Auto-save on",notice)
        return true
      })
    }catch{if(current(id))status.textContent="Could not update browser storage. Check available space."}
    finally{if(id===generation)working=false}
  }
  el("saveConversation").onclick=()=>{
    if(working||!key||!allowed())return
    const entry=snapshot()
    if(!valid(entry)){status.textContent="Enter a brief first. Up to 200 exchanges fit in a copy.";return}
    if(/akai_r_[a-f0-9]{64}/i.test(JSON.stringify(entry))){status.textContent="Remove the private revision key before saving.";return}
    return write([entry,...entries],"Saved in this browser.")
  }
  close.newChat=()=>{linked=null;if(key)signal("Auto-save on")}
  close.auto=async()=>{
    if(!key)return
    const entry=snapshot(),id=generation
    if(!valid(entry)||/akai_r_[a-f0-9]{64}/i.test(JSON.stringify(entry))){
      signal("Not saved","Check the brief, private revision keys and 200 exchange limit.")
      return
    }
    signal("Saving…")
    const saved=await write([entry,...entries.filter(item=>item!==linked)],"Saved automatically in this browser.",true)
    if(!saved&&id===generation)signal("Not saved",status.textContent||"Open history to check storage.")
  }
  return close
}
