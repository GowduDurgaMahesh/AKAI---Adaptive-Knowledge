import { portfolio } from "./portfolio";
import type { Layout } from "@akai/contracts";
export function prototype(
  layout: Layout,
  screen = 0,
  state = "normal",
  revision = "sample",
  app = false,
) {
  if (layout.portfolio) return portfolio(layout, revision, screen);
  const { brand, labels, inventory, accent } = layout;
  const payload = JSON.stringify({
    brand,
    labels,
    inventory,
    screen,
    state,
    revision,
  }).replace(/</g, "\\u003c");
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';script-src 'unsafe-inline';form-action 'none';base-uri 'none'">
<title>AKAI design preview</title>
<style>
*{box-sizing:border-box}body{--ink:#142e48;--muted:#52677c;--base:#f3f6f9;--paper:#fff;--accent:${accent === "teal" ? "#006d66" : "#464bb3"};--soft:${accent === "teal" ? "#def3ef" : "#ebebff"};margin:0;background:var(--base);color:var(--ink);font:16px/1.45 system-ui,sans-serif;overflow-wrap:anywhere}
body.dark{--base:#101e30;--paper:#1c324b;--ink:#f2f8ff;--muted:#bfd1e3;--soft:#233f52;--accent:#79e1cb}
header{background:#142e48;color:white}.bar,main{max-width:1040px;margin:auto;padding:0 48px}.bar,.line,.row{display:flex;align-items:center;justify-content:space-between;gap:12px}
.bar{min-height:76px}.bar strong{font-size:22px;letter-spacing:-.5px}.bar button{background:#def3ef;color:#006059;border-radius:32px;font-size:14px;padding:10px 16px}
button,input{font:inherit;min-height:44px;border:none;border-radius:10px;color:inherit}button{cursor:pointer;font-weight:650;background:transparent;padding:0}button:hover{text-decoration:underline}button:focus-visible,input:focus-visible{outline:3px solid #c76620;outline-offset:3px}
main{padding-top:26px}.over{font-size:12px;color:var(--accent);font-weight:700;letter-spacing:1.2px;min-height:36px;display:flex;align-items:center}
h1{font-size:36px;letter-spacing:-1px;margin:0 0 26px;line-height:1.2}h2{font-size:18px;margin:0}.metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:30px}
.tile,article,.row{background:var(--paper);border-radius:14px}.tile{padding:18px;font-size:14px;font-weight:600}.tile b{display:block;font-size:30px;margin-top:8px}.tile:first-child,.primary{background:var(--accent);color:var(--paper)}
.row{padding:16px;width:100%;text-align:left;margin:8px 0;min-height:78px}.row:hover{box-shadow:inset 0 0 0 2px var(--accent)}.code{padding:12px 0;text-align:center;min-width:44px;background:var(--soft);color:var(--accent);border-radius:10px;font-size:13px}.name{flex:1;min-width:0}.line{margin-bottom:14px}
small,footer{display:block;font-size:13px;color:var(--muted);font-weight:450}.status{width:30%;color:var(--accent);font-size:14px}.low{color:#904600}.dark .low{color:#ffd89c}.count{text-align:right;min-width:36px}.arrow{color:var(--accent);font-size:20px}
article{padding:26px;max-width:650px}article h2{font-size:24px;margin:8px 0 18px}label{font-size:14px;font-weight:600}input{width:100%;padding:14px;background:var(--base);border:1px solid #899ba8;margin:6px 0 18px;font-size:16px}
.primary{width:100%;padding:14px 18px}footer{margin:26px 0 32px} [hidden]{display:none!important}
@media(max-width:620px){main,.bar{padding-left:18px;padding-right:18px}.status,.crumb{display:none}.tile{padding:15px 10px;font-size:12px}.metrics{gap:8px}.row{padding:12px;gap:10px;font-size:15px}h1{font-size:28px}.bar strong{font-size:20px}article{padding:18px}}
</style>
<header><div class="bar"><strong id="brand"></strong><span class="crumb" id="crumb"></span><button id="theme">Dark mode</button></div></header>
<main><div class="over"><span id="over">WORKSPACE　/　OVERVIEW</span><button hidden id="back">← Back</button></div><h1 tabindex="-1" id="title"></h1>
<div id="notice" role="status"></div><section id="panel"></section><footer id="foot"></footer></main>
<script>
const d=${payload}, $=id=>document.getElementById(id), panel=$('panel');
const seed=d.inventory?[['Canvas tote','CT-104',42],['Copper bottle','CB-308',8],['Desk notebook','DN-072',63],['Oak tray','OT-115',18]]:[['Launch plan','LP-104',42],['Client review','CR-308',8],['Design notes','DN-072',63],['Team requests','TR-115',18]]
let active=0, rows=seed
${
  app
    ? `const key='akai.records.'+d.revision
let last=null, locked=false
try{
 last=localStorage.getItem(key)
 if(last!==null){
 const data=JSON.parse(last)
 if(!Array.isArray(data)||!data.length||!data.every(r=>Array.isArray(r)&&typeof r[0]==='string'&&typeof r[1]==='string'&&Number.isSafeInteger(r[2])&&r[2]>=0&&r[2]<=99999))throw Error()
 rows=data
 }
}catch{locked=true}
function save(copy){
 try{
 if(locked||localStorage.getItem(key)!==last)throw Error()
 const next=JSON.stringify(copy)
 localStorage.setItem(key,next)
 last=next;rows=copy;return true
 }catch{$('notice').textContent='Not saved. Storage is unavailable or another tab changed the records. Reload before retrying.';return false}
}`
    : ""
}
$('brand').textContent=d.brand;document.title=d.brand+' · Preview';$('crumb').textContent='Workspace   /   '+d.labels[0];$('foot').textContent=${app ? "'Local records · Saved in this browser · '" : "'Interactive sample · Changes reset on reload · '"}+d.revision.slice(0,8);
$('theme').onclick=()=>{$('theme').textContent=document.body.classList.toggle('dark')?'Light mode':'Dark mode'}
function add(parent,tag,text,cls=''){const el=document.createElement(tag);el.textContent=text;el.className=cls;parent.append(el);return el}
function show(i,state='normal',focus=true){
 panel.replaceChildren();$('notice').textContent='';$('title').textContent=d.labels[i];$('over').hidden=i!==0;$('back').hidden=i===0;$('back').onclick=()=>show(active===rows.length?0:i-1)
 if(focus)$('title').focus()
 if(state!=='normal'){
 const msg={loading:'Loading records…',empty:'There are no records here yet.',error:'Could not load this view.'}
 $('notice').textContent=msg[state];add(panel,'button',state==='error'?'Retry':'Show sample data','primary').onclick=()=>show(i);return}
 if(i===0){
 const group=add(panel,'div','','metrics')
 ;[d.inventory?'Products':'Records','Units',d.inventory?'Low stock':'Low count'].forEach((name,n)=>{const t=add(group,'div',name,'tile');add(t,'b',[rows.length,rows.reduce((sum,r)=>sum+r[2],0),rows.filter(r=>r[2]<10).length][n])})
 const line=add(panel,'div','','line');add(line,'h2','All records');add(line,'small',rows.length+' results')
 ${app ? `add(line,'button','+ Add record','code').onclick=()=>{active=rows.length;show(2)}` : ""}
 rows.forEach(([name,code,n],idx)=>{const row=add(panel,'button','','row');row.onclick=()=>{active=idx;show(1)}
 add(row,'span',code.slice(0,2),'code');const label=add(row,'span',name,'name');add(label,'small',code);add(row,'span',n<10?'Low count':'Available',n<10?'status low':'status');add(row,'span',n,'count');add(row,'span','→','arrow')})
 }else{
 const entry=rows[active]||['','ID-'+(rows.length+1),0],card=add(panel,'article','');add(card,'small',entry[1]);add(card,'h2',entry[0]||'New record')
 const form=add(card,'form',''),inputs=['Record name','Quantity'].map((label,n)=>{const wrapper=add(form,'label',label),field=add(wrapper,'input','');field.type=n?'number':'text';field.value=entry[n*2];field.readOnly=i===1;field.required=true;field.min='0';field.max='99999';field.maxLength=48;return field})
 add(form,'button',i===1?'Edit record':active===rows.length?'Create record':'Save changes','primary')
 form.onsubmit=e=>{e.preventDefault();if(i===1){show(2);return}
 if(!inputs[0].value.trim()){$('notice').textContent='Enter a record name.';inputs[0].focus();return}
 ${
   app
     ? `const copy=rows.slice();copy[active]=[inputs[0].value.trim(),entry[1],Number(inputs[1].value)]
 if(!save(copy))return;show(1);$('notice').textContent='Saved in this browser.'`
     : `entry[0]=inputs[0].value.trim();entry[2]=Number(inputs[1].value);show(1);$('notice').textContent='Saved in this preview.'`
 }}
 }}
show(d.screen,d.state,false)
${app ? `if(locked)$('notice').textContent='Storage unavailable. Sample data shown. Saving is disabled.'` : ""}
</script></html>`;
}
