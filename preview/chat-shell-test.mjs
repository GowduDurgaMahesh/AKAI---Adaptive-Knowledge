import assert from 'node:assert/strict'
import vm from 'node:vm'
import fs from 'node:fs'
for(const small of [true,false]){
 const table={},classes=new Set()
 const elem=id=>table[id]??={id,hidden:false,value:'',childElementCount:0,append(child){child.parentElement=this},classList:{toggle(c,b){if(b)classes.add(c);else classes.delete(c)}},addEventListener(type,fn){this[type]=fn},setAttribute(k,v){this[k]=v},focus(){}}
 const doc={getElementById:elem,addEventListener(){}}
 let change
 elem('studio').hidden=elem('flowBody').hidden=true
 vm.runInNewContext(fs.readFileSync('preview/chat-shell.js','utf8'),{document:doc,matchMedia:()=>({matches:small,addEventListener(){}}),MutationObserver:class{constructor(fn){change=fn}observe(){}},window:{scrollTo(){}}})
 assert(elem('menuToggle').hidden)
 elem('studio').hidden=false;change()
 assert.equal(elem('side').hidden,small)
 for(const [id,panel] of [['menuToggle','projects'],['toolToggle','side']]){
   const button=elem(id),node=elem(panel)
   for(let i=0;i<2;i++){
     const before=node.hidden
     button.onclick()
     assert.equal(node.hidden,!before)
     assert.equal(node.inert,node.hidden)
     assert.equal(button['aria-expanded'],String(!node.hidden))
     assert(button['aria-label'].startsWith(node.hidden?'Open ':'Close '))
     if(!small)assert(!elem(id==='menuToggle'?'side':'projects').hidden)
   }
 }
 assert.equal(elem('briefField').parentElement.id,'firstBrief')
 elem('goal').value='Fictional project';elem('goal').input()
 assert(classes.has('hasBrief'))
 if(small){elem('menuToggle').onclick();assert(!elem('projects').hidden&&elem('side').hidden);elem('toolToggle').onclick();assert(elem('projects').hidden&&!elem('side').hidden);elem('side').click({target:{closest:()=>true}});assert(elem('side').hidden)}
 elem('chatPane').hidden=true;change()
 assert.equal(elem('briefField').parentElement.id,'briefSlot')
 elem('chatPane').hidden=false;change()
 elem('history').childElementCount=2;change()
 assert(elem('follow').open&&classes.has('conversation'))
 assert.equal(elem('briefField').parentElement.id,'briefSlot')
 elem('history').childElementCount=0;elem('goal').value='';change()
 assert(!elem('follow').open&&!classes.has('conversation'))
 for(const [key,target] of Object.entries({quickPlan:'plan',quickExport:'delivery',openDesign:'design',openTracker:'code',openSecurity:'security'})){let n=0;elem(target).click=()=>n++;elem(key).onclick();assert.equal(n,1);elem(target).disabled=true;elem(key).onclick();assert.equal(n,1)}
 assert(elem('trackerPanel').open);elem('modelPanel').querySelector=()=>elem('summary');elem('quickModel').onclick();assert(elem('modelPanel').open&&!elem('side').hidden)
 console.log(small?'Mobile':'Desktop','menu, brief, follow-up, reset passed')
}
