function createWindowDesigner(mount,openCatalog){
const mainRoot=mount?document.createElement('div'):document
const $=id=>mainRoot.querySelector('#'+id)||refs[id]
const btn=(parent,text,click)=>{const b=document.createElement('button');b.textContent=text;b.onclick=click;parent.append(b);return b}
if(mount)mainRoot.innerHTML='<header><button id="kit"></button><button id="scriptsTab"></button><button id="mode"></button><button id="save"></button></header><main></main><footer></footer>'
const main=mainRoot.querySelector('main'),foot=mainRoot.querySelector('footer')
const ui=document.createElement('main')
ui.id='design'
ui.innerHTML='<aside><h3>Hierarchy <b id="num"></b></h3><div class="tools"><select id="kind"></select><button id="insert">+ Add</button></div><div id="nodes"></div><div class="tools"><button id="up">↑</button><button id="down">↓</button><button id="remove">Remove</button></div></aside><section><nav><button id="sample">Sample</button><button id="overview">Overview</button><button id="open">Open</button><input id="file" type="file" accept=".json" hidden><button id="undo">Undo</button><span class="space"></span><input id="lang" list="locales" aria-label="Preview locale"><datalist id="locales"></datalist><button id="test">▶ Test</button></nav><div id="stage"><div id="surface"><img id="frame" draggable="false"><div id="outline"></div></div></div><div id="note"></div></section><aside class="right"><h3>Inspector <b id="what"></b></h3><div id="props"></div></aside>'
ui.hidden=true;main.after(ui)
const tools=document.createElement('div');tools.className='tools';tools.hidden=true;(mount?$('kit'):$('scriptTools')).after(tools)
const store=typeof activeProject==='undefined'?'zan.window.v1':activeProject.layout,history=[],types='button text title item icon list panel mask floating row column richText toggle toggleGroup slider progress separator scrollRect scrollbar pagination tabs dropdown spacer overlay close collapseTitle resizeToggle'.split(' ')
for(const t of types)$('kind').add(new Option(t,t))
let root,sel,nodes=[],boxes=[],play=false,drag,chain=Promise.resolve(),version=0,latestMotion=0
const refs=Object.fromEntries([...mainRoot.querySelectorAll('[id]')].map(e=>[e.id,e]))
const note=s=>$('note').textContent=s
function outline(){
 const box=boxes.find(b=>nodes[b[0]]?.n===sel),o=$('outline')
 o.hidden=play||!box
 if(!o.hidden){
  const [,x,y,w,h]=box,W=Math.max(640,root.width),H=Math.max(480,root.height)
  Object.assign(o.style,{left:x/W*100+'%',top:y/H*100+'%',width:w/W*100+'%',height:h/H*100+'%'})
 }
}
function render(input={}){
 // Present completed drags even when a newer mouse event is pending.
 const id=input.op?version:++version
 const motion=input.op==='drag'?++latestMotion:0
 const body=JSON.stringify(input.op?input:{layout:JSON.stringify(root),lang:$('lang').value})
 chain=chain.then(async()=>{
  if(id!==version || (motion && motion!==latestMotion))return
  const data=await fetch((mount?'/zan-ui':'')+'/designer',{method:'POST',headers:{'x-zz-editor':'1','Content-Type':'application/json'},body}).then(r=>r.json())
  if(id!==version)return
  if(data.error)throw Error(data.error)
  if(data.closed){toggle(false);return}
  boxes=data.bounds;$('frame').src='data:image/png;base64,'+data.png;outline()
  note(data.msg||(play?'Test mode   ·   WASD or arrows to navigate   ·   Esc to return':'Select a control to inspect it. Drag the corner to resize.'))
 }).catch(e=>note(e.message))
}
let changedWidgets=false,baseline
if(typeof activeProject!=='undefined'){
 $('num').after(activeProject.filter(document,'layout',on=>{changedWidgets=on;if(root)tree()}))
}
function tree(){
 nodes=[];$('nodes').replaceChildren()
 function add(n,parent,depth){
  nodes.push({n,parent})
  const index=nodes.length-1
  const b=btn($('nodes'),n.type+(n.id?'   #'+n.id:n.text?'   '+n.text:''),()=>select(n))
  b.hidden=changedWidgets&&baseline?.[index]===JSON.stringify(n)
  b.style.paddingLeft=(12+depth*15)+'px';b.classList.toggle('chosen',n===sel)
  for(const c of n.children||[])add(c,n,depth+1)
 }
 add(root,null,0);$('num').textContent=$('nodes').querySelectorAll('button:not([hidden])').length
}
function change(fn,persist=true){
 const prev=JSON.stringify(root)
 try{
  fn();tree();inspect();if(persist)localStorage.setItem(store,JSON.stringify(root));if(prev)history.push(prev);if(history.length>50)history.shift();render()
 }catch(e){root=JSON.parse(prev);sel=root;tree();inspect();note(e.message)}
}
function select(n){
 sel=n;tree();inspect();outline()
 $('nodes').querySelector('.chosen')?.scrollIntoView({block:'nearest'})
}
const fields={window:'locale codePage opacity',button:'text action',title:'text align font',text:'text align font',richText:'text',icon:'sheet index action',item:'text sheet index count action',list:'rowHeight pageSize selected value onChange',tabs:'options value onChange',toggle:'text value onChange',dropdown:'options value onChange',toggleGroup:'options value onChange',mask:'shape',slider:'value min max step bind onChange',scrollbar:'value min max step bind onChange',progress:'value min max vertical bind',panel:'sheet index',floating:'text x y resizable collapsed',overlay:'opacity',pagination:'bind count value',scrollRect:'contentHeight rowHeight selected onChange',collapseTitle:'text bind',resizeToggle:'text bind'}
function inspect(){
 const p=$('props');p.replaceChildren();$('what').textContent=sel.type
 const group=s=>{const h=document.createElement('h4');h.textContent=s;p.append(h)}
 function field(k,v,save,type='text'){
  const l=document.createElement('label'),i=document.createElement('input')
  l.textContent=k;i.type=type
  if(type==='checkbox')i.checked=!!v;else i.value=v??''
  i.onchange=()=>change(()=>save(type==='checkbox'?i.checked:i.value))
  i.onkeydown=e=>{if(e.key==='Enter')i.blur()}
  if(k==='text'||k==='action'||k==='onChange'){
   const choices=document.createElement('datalist')
   choices.id='window-choices-'+k
   const locale=$('lang').value||root.locale||'en'
   const entries={...root.translations?.en,...root.translations?.[locale]}
   if(k==='text'){
    for(const [key,text] of Object.entries(entries))choices.append(new Option(text,'@'+key))
   }else{
    const actions=new Set(['close','overview'])
    if(k==='onChange' && sel.type==='toggle')
     for(const name of ['SkipIntro','AutoLoadSlot1','InvertAmyY'])actions.add('preference:'+name)
    for(const {n} of nodes){
     if(n.id)for(const verb of ['show','hide','toggle'])actions.add(verb+':'+n.id)
     for(const existing of [n.action,n.onChange])if(existing)actions.add(existing)
    }
    for(const name of actions)choices.append(new Option(name,name))
   }
   i.setAttribute('list',choices.id);l.append(choices)
  }
  l.append(i);p.append(l)
 }
 function prop(k){
  if(!k)return
  const arr=['menu','actions','options'].includes(k)
  const type=['hidden','collapsed','vertical','resizable'].includes(k)?'checkbox':arr||'id tooltip text action onChange align font sheet locale bind shape'.split(' ').includes(k)?'text':'number'
  field(k,arr?(sel[k]||[]).join(' | '):sel[k]??({step:1,max:100,gap:4,rowHeight:36,opacity:180,selected:-1})[k],v=>{
   if(v==='')delete sel[k]
   else sel[k]=arr?v.split('|').map(s=>s.trim()):type==='number'?Number(v):v
  },type)
 }
 group('Control');prop('id');prop('tooltip');(fields[sel.type]||'').split(' ').forEach(prop)
 if(sel.type==='list')btn(p,'Fill list…',()=>editData('Item rows   /   label | icon | count | action',(sel.children||[]).map(c=>[c.text,c.index,c.count,c.action].join(' | ')).join('\n'),s=>{
  if(sel.children?.some(c=>c.type!=='item'))throw Error('Fill list requires item rows')
  sel.children=s.split('\n').filter(Boolean).map((line,i)=>{
   const [text,index,count,action]=line.split('|').map(x=>x.trim())
   return {...sel.children?.[i],type:'item',text,index:Number(index||0),count:Number(count||1),action:action||undefined}
  });sel.selected=-1;sel.value=0
 }))
 group('Layout');'width height pad gap hidden'.split(' ').forEach(prop)
 group('Right-click menu');prop('menu');prop('actions')
 group('Translations');btn(p,'Edit catalog…',editCatalog)
 if(sel.text?.startsWith('@')){
  const lang=$('lang').value,key=sel.text.slice(1)
  field(lang,root.translations?.[lang]?.[key],v=>{root.translations={...root.translations,[lang]:{...root.translations?.[lang],[key]:v}}})
 }
 const help=document.createElement('p');help.textContent='Use @key for text. Separate options with |. Actions include show:id, hide:id, toggle:id, set:id:10, tab:id:0 and close. Mods toggles can save a setting with preference:Name.';p.append(help)
}
let catalogTab
function editCatalog(){
 const lang=$('lang').value||'en',layout=root,original=root.translations?.[lang]
 const title='Catalog / '+lang
 const page=document.createElement('div')
 page.className='catalog-page'
 page.innerHTML='<div class="catalog-bar"><strong></strong><button>Add key</button></div><div class="catalog-scroll"><table><thead><tr><th>Key</th><th>Translation</th><th></th></tr></thead><tbody></tbody></table></div><div class="catalog-bar"><span role="alert"></span></div>'
 const body=page.querySelector('tbody'),actions=page.lastElementChild,error=actions.firstChild
 page.querySelector('strong').textContent=title
 function row(key,value){
  const tr=body.insertRow(),k=document.createElement('input'),v=document.createElement('textarea')
  k.value=key;k.setAttribute('aria-label','Key');k.spellcheck=false
  v.value=value;v.rows=1;v.setAttribute('aria-label','Translation')
  tr.insertCell().append(k);tr.insertCell().append(v)
  const remove=btn(tr.insertCell(),'×',()=>tr.remove())
  remove.setAttribute('aria-label','Remove row')
  return k
 }
 for(const [key,value] of Object.entries(original||{}))row(key,value)
 page.querySelector('button').onclick=()=>row('','').focus()
 function apply(){
  if(layout!==root||original!==root.translations?.[lang]){
   error.textContent='Layout changed. Reopen the catalog.';return
  }
  const dict=new Map()
  for(const tr of body.rows){
   const input=tr.querySelector('input'),key=input.value
   if(!key.trim()||dict.has(key)){
    error.textContent=key.trim()?'Duplicate key':'Enter a key';input.focus();return
   }
   dict.set(key,tr.querySelector('textarea').value)
  }
  change(()=>{root.translations={...root.translations,[lang]:Object.fromEntries(dict)};locales()})
  close()
 }
 btn(actions,'Cancel',()=>close())
 btn(actions,'Apply',apply)
 page.onkeydown=e=>{
  if((e.ctrlKey||e.metaKey)&&e.code==='KeyS'){e.preventDefault();apply()}
  e.stopPropagation()
 }
 const close=openCatalog?openCatalog(title,page):standaloneCatalog(title,page)
}
function standaloneCatalog(title,page){
 if(catalogTab){catalogTab.button.click();return}
 const show=()=>{
  switchTab(true)
  ui.hidden=tools.hidden=true
  $('kit').classList.remove('chosen')
  page.hidden=false;button.classList.add('chosen')
 }
 const button=btn($('kit').parentElement,title,show)
 tools.after(button);ui.after(page)
 catalogTab={button,page};show()
 return ()=>{button.remove();page.remove();catalogTab=null;switchTab(true)}
}
function editData(title,value,save){
 const d=document.createElement('dialog'),a=document.createElement('textarea')
 d.textContent=title;a.value=value;d.append(a);(mount?$('props').getRootNode():document.body).append(d)
 btn(d,'Apply',()=>{change(()=>save(a.value));d.close()});btn(d,'Cancel',()=>d.close());d.onclose=()=>d.remove();d.showModal()
}
function locales(){
 $('locales').replaceChildren(...Object.keys(root.translations||{}).map(k=>new Option(k,k)))
}
function load(n,persist=true){
 if(n?.type!=='window')return note('Expected a window layout')
 change(()=>{root=sel=n;$('lang').value=n.locale||'en';locales()},persist)
}
function toggle(on){
 play=on;$('test').textContent=on?'■ Stop':'▶ Test'
 ui.classList.toggle('testing',play);render()
}
$('test').onclick=()=>toggle(!play)
$('lang').onchange=()=>{inspect();render()}
$('file').onchange=async e=>{try{load(JSON.parse(await e.target.files[0].text()))}catch(err){note(err.message)}e.target.value=''}
$('open').onclick=()=>$('file').click()
const template=id=>fetch((mount?'/zan-ui/':'/')+id,{headers:{'x-zz-editor':'1'}}).then(r=>r.json())
for(const id of ['sample','overview'])$(id).onclick=async()=>load(await template(id))
$('undo').onclick=()=>{if(history.length){const n=JSON.parse(history.pop());load(n);history.pop()}}
$('insert').onclick=()=>change(()=>{
 let p=sel
 while(!'window row column overlay panel mask floating list'.split(' ').includes(p.type))p=nodes.find(x=>x.n===p).parent
 const type=$('kind').value,c={type,height:32}
 if(fields[type]?.includes('text'))c.text=type
 if(['tabs','dropdown','toggleGroup'].includes(type))c.options=['One','Two']
 if(type==='tabs'||type==='scrollRect'){c.height=130;c.children=(c.options||[1]).map(()=>({type:'column'}))}
 if(type==='floating')Object.assign(c,{width:250,height:160,resizable:true})
 if(type==='mask')Object.assign(c,{shape:'ellipse',height:120})
 if(type==='scrollbar')Object.assign(c,{width:18,height:100})
 if(type==='list')c.height=120
 ;(p.children??=[]).push(c);sel=c
})
for(const [id,delta] of [['up',-1],['down',1],['remove',0]])$(id).onclick=()=>change(()=>{
 const p=nodes.find(x=>x.n===sel).parent;if(!p)return
 const a=p.children,i=a.indexOf(sel);if(i+delta<0||i+delta>=a.length)return
 a.splice(i,1);if(delta)a.splice(i+delta,0,sel);else sel=p
})
const createLayout=btn(tools,'New',()=>load({type:'window',width:480,height:360,pad:24,children:[]}))
const saveLayout=btn(tools,'Export JSON ↓',()=>{
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(root,null,2)]));a.download='Overview.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
})
if(!mount && typeof tool==='function'){
 tool(createLayout,'new','New layout')
 tool(saveLayout,'save','Export layout JSON')
}
function switchTab(design){
 if(catalogTab){catalogTab.page.hidden=true;catalogTab.button.classList.remove('chosen')}
 if(!mount)$('scriptTools').hidden=design
 main.hidden=foot.hidden=$('mode').hidden=$('save').hidden=design
 ui.hidden=tools.hidden=!design;$('kit').classList.toggle('chosen',design);$('scriptsTab').classList.toggle('chosen',!design)
 if(design&&!root){
  const saved=localStorage.getItem(store)
  if(saved)load(JSON.parse(saved),false)
  template('sample').then(n=>{
   baseline=[]
   function visit(node){baseline.push(JSON.stringify(node));(node.children||[]).forEach(visit)}
   visit(n)
   if(!root)load(n,false);else if(changedWidgets)tree()
  })
 }
}
$('kit').onclick=()=>switchTab(true);$('scriptsTab').onclick=()=>switchTab(false)
const surface=$('surface')
function point(e){
 const r=surface.getBoundingClientRect()
 return {x:Math.floor((e.clientX-r.left)*$('frame').naturalWidth/r.width),y:Math.floor((e.clientY-r.top)*$('frame').naturalHeight/r.height)}
}
surface.oncontextmenu=e=>e.preventDefault()
surface.onpointerdown=e=>{
 const {x,y}=point(e);surface.setPointerCapture(e.pointerId)
 if(play)return render({op:e.button===2?'right':'down',x,y})
 const hit=boxes.slice().reverse().find(([,l,t,w,h])=>x>=l&&x<l+w&&y>=t&&y<t+h)
 if(!hit)return
 const [i,l,t,w,h]=hit;select(nodes[i].n)
 const resize=x>=l+w-10&&y>=t+h-10
 if(resize||sel.type==='floating')drag={x,y,w,h,l:sel.x||0,t:sel.y||0,resize}
}
surface.onpointermove=e=>{
 if(!e.buttons)return
 const {x,y}=point(e)
 if(play){if(e.buttons===1)render({op:'drag',x,y});return}
 if(!drag)return
 const dx=x-drag.x,dy=y-drag.y
 const o=$('outline'),scale=surface.clientWidth/$('frame').naturalWidth
 if(drag.resize){o.style.width=Math.max(4,(drag.w+dx)*scale)+'px';o.style.height=Math.max(4,(drag.h+dy)*scale)+'px'}
 else o.style.transform='translate('+dx*scale+'px,'+dy*scale+'px)'
}
surface.onpointerup=e=>{
 const {x,y}=point(e)
 if(play)return render({op:'up',x,y})
 if(!drag)return
 const dx=x-drag.x,dy=y-drag.y
 $('outline').style.transform=''
 change(()=>{
  if(drag.resize){sel.width=Math.max(sel===root?160:sel.type==='floating'?168:4,drag.w+dx);sel.height=Math.max(sel===root?96:sel.type==='floating'?80:4,drag.h+dy)}
  else{sel.x=drag.l+dx;sel.y=drag.t+dy}
 });drag=null
}
surface.onwheel=e=>{e.preventDefault();render({op:'wheel',...point(e),wheel:-Math.sign(e.deltaY)})}
window.addEventListener('keydown',e=>{
 if((!mount||surface.isConnected)&&!ui.hidden&&play&&![ 'INPUT','TEXTAREA'].includes(e.target.tagName)&&[87,65,83,68,37,38,39,40,13,32,27].includes(e.keyCode)){
  e.preventDefault();render({op:'key',key:e.keyCode})
 }
})
if(mount){
 switchTab(true)
 const [left,center,right]=ui.children
 center.querySelector('nav').prepend(tools)
 mount(left,center,right)
 return {save:()=>tools.lastElementChild.click(),undo:()=>$('undo').click(),filter:q=>{
  for(const b of $('nodes').children)b.hidden=!b.textContent.toLowerCase().includes(q)
 }}
}
}
if(typeof document!=='undefined'&&document.currentScript?.src.endsWith('/designer.js'))createWindowDesigner()
