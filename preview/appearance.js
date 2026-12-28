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
  document.addEventListener("click",event=>{
    if(!event.target.closest("#views button"))return
    const side=document.getElementById("side")
    side.classList.remove("ripple")
    void side.offsetWidth
    side.classList.add("ripple")
  })
  sync()
})()
