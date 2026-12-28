// Each tab follows local time unless the user explicitly chooses a mode.
(()=>{
  const control=document.getElementById("theme")
  const chrome=document.querySelector('meta[name="theme-color"]')
  let wake
  function sync(){
    clearTimeout(wake)
    const now=new Date(),hour=now.getHours()
    const auto=control.value==="auto"
    const dark=auto ? hour<6||hour>=18 : control.value==="night"
    document.body.classList.toggle("dark",dark)
    chrome.content=dark?"#131313":"#fcfcfb"
    if(auto)wake=setTimeout(sync,60000-now.getSeconds()*1000-now.getMilliseconds()+10)
  }
  control.addEventListener("change",sync)
  window.addEventListener("pageshow",sync)
  document.addEventListener("visibilitychange",sync)
  sync()
  document.addEventListener('DOMContentLoaded',initLiquid)
})()

function initLiquid(){
  const card=document.querySelector('#intro'), canvas=card.querySelector('canvas')
  const title=card.querySelector('.greeting'), flip=card.querySelector('#flip')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const clamp=x=>Math.max(0,Math.min(1,x))
  const ease=x=>{x=clamp(x);return x*x*(3-2*x)}
  // Two independently timed surfaces stretch around the destination before settling.
  function paint(el,t,reverse,sweep){
    const w=el.clientWidth,h=el.clientHeight
    if(!w||!h)return
    const vertical=!sweep&&innerWidth<=700, span=vertical?h:w, cross=vertical?w:h
    const share=vertical?.35:.5, scale=Math.min(devicePixelRatio,2,1600/Math.max(w,h))
    if(el.width!==Math.round(w*scale)||el.height!==Math.round(h*scale)){
      el.width=Math.round(w*scale);el.height=Math.round(h*scale)
    }
    const c=el.getContext('2d'), night=document.body.classList.contains('dark')
    c.setTransform(scale,0,0,scale,0,0)
    c.clearRect(0,0,w,h)
    const grad=c.createLinearGradient(0,0,0,h)
    grad.addColorStop(0,night?'#fafafa':'#def535')
    grad.addColorStop(.65,night?'#d4d4d4':'#cfea00')
    grad.addColorStop(1,night?'#929292':'#b4cc00')
    const advance=ease(t/.52), follow=ease((t-.40)/.49)
    const amplitude=Math.sin(Math.PI*t)**2
    const left=sweep?1.24*follow:(1-share)*follow
    const right=sweep?1.24*advance:share+(1-share)*advance
    function front(y,side){
      const wave=Math.sin(y*10-11*t+side*3)+.45*Math.sin(y*17+7*t)
      const ringing=t>.7?Math.sin((t-.7)*34)*(1-t)*.21:0
      const x=(side?right:left)+amplitude*(wave*.098+(side?.048:-.048))+ringing
      return span*(reverse?1-x:x)
    }
    c.save()
    if(vertical)c.transform(0,1,1,0,0,0)
    c.fillStyle=grad
    c.beginPath()
    for(let i=0;i<=80;i++)c.lineTo(front(i/80,0),cross*i/80)
    for(let i=80;i>=0;i--)c.lineTo(front(i/80,1),cross*i/80)
    c.closePath();c.fill()
    for(let i=0;i<18;i++){
      const side=i%2,y=.06+(i*.357% .86)+.055*Math.sin(t*9+i)
      const size=amplitude*Math.min(span,cross)*(.004+i%4*.003)
      const dir=(reverse?-1:1)*(side?1:-1)
      const x=front(y,side)+dir*amplitude*(.025+i%5*.022)*span
      c.beginPath();c.ellipse(x,y*cross,size*1.6,size,.56*Math.sin(i+t*5),0,Math.PI*2);c.fill()
    }
    c.restore()
    const mid=sweep?(left+right)/2:share/2+(1-share)*ease((t-.12)/.74)
    const center=(reverse?1-mid:mid)*span
    const radius=Math.min(w*(vertical?.108:.133),h*.172)*(sweep?amplitude:1)
    if(radius<.1)return
    for(const [dx,dy,k] of [[-1.21,.79,.51],[1.18,.81,.5],[0,0,1]]){
      const r=radius*k,x=(vertical?w-radius*1.73:center)+dx*radius
      const y=(vertical?center:h-radius*.86)+radius*(dy+.23*amplitude*Math.sin(12*t+dx))
      const gloss=c.createRadialGradient(x+r*.29,y-r*.35,0,x,y,r)
      const colors=night?['white','#d2d2d2','#949494','#555']:['#f6ff99','#dff52d','#cbe400','#b0c600']
      colors.forEach((v,i)=>gloss.addColorStop([0,.24,.7,1][i],v))
      c.fillStyle=gloss;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
    }
  }
  let info=false, frame, busy=false
  function show(next){
    info=next
    card.classList.toggle('info',info)
    card.querySelector('#signInPane').hidden=info
    card.querySelector('#accessPane').hidden=!info
    flip.textContent=info?'Back to sign in':'How invitations work'
    flip.setAttribute('aria-expanded',String(info))
    title.querySelector('b').innerHTML=info?'Just for<br>your team.':'Good to<br>see you.'
    title.querySelector('small').textContent=info?'Access by invitation.':'Great work starts here.'
  }
  function animate(next,opening=false){
    cancelAnimationFrame(frame)
    busy=!opening
    card.querySelector("#signInPane").inert=busy
    const start=performance.now(),reverse=!next
    function tick(now){
      const t=reduced.matches||card.hidden?1:clamp((now-start)/1450+(opening?.46:0))
      if(t>=.46&&info!==next)show(next)
      title.style.opacity=String(1-ease((t-.02)/.19)+ease((t-.69)/.26))
      paint(canvas,t,reverse,false)
      if(t<1)frame=requestAnimationFrame(tick)
      else {busy=false;card.querySelector("#signInPane").inert=false}
    }
    tick(start)
  }
  flip.addEventListener('click',()=>{if(!busy)animate(!info)})
  const redraw=()=>{if(!busy)paint(canvas,1,!info,false)}
  new ResizeObserver(redraw).observe(card)
  matchMedia("(max-width:700px)").addEventListener("change",redraw)
  new MutationObserver(redraw).observe(document.body,{attributes:true,attributeFilter:['class']})
  animate(false,true)
  const views=document.querySelector('#views')
  const selected=()=>Array.from(views.querySelectorAll('button')).findIndex(b=>b.getAttribute('aria-pressed')==='true')
  let previous=selected(),sweepFrame
  const glass=document.createElement('canvas')
  glass.className='flow-glass';glass.setAttribute('aria-hidden','true')
  new MutationObserver(()=>{
    const current=selected()
    if(current===previous||current<0)return
    const reverse=current<previous
    previous=current
    cancelAnimationFrame(sweepFrame);glass.remove()
    if(reduced.matches||!card.hidden)return
    document.body.append(glass)
    const start=performance.now()
    function draw(now){
      const t=clamp((now-start)/675)
      if(t===1||reduced.matches||!card.hidden){glass.remove();return}
      paint(glass,t,reverse,true)
      sweepFrame=requestAnimationFrame(draw)
    }
    sweepFrame=requestAnimationFrame(draw)
  }).observe(views,{subtree:true,attributes:true,attributeFilter:['aria-pressed']})
}
