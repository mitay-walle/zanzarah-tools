'use strict'
function syncStudioTheme(){
 document.documentElement.dataset.theme=localStorage.getItem('zz.theme')==='light'?'light':'dark'
}
syncStudioTheme()
window.addEventListener('storage',e=>{if(e.key==='zz.theme')syncStudioTheme()})
const $=id=>document.getElementById(id)
function leaveDatabase(home){
 if(window.frameElement?.leaveDatabase)window.frameElement.leaveDatabase(home)
 else location.assign(home?'/?home':'/')
}
$('studioHome').onclick=()=>leaveDatabase(true)
$('backScripts').onclick=()=>leaveDatabase(false)
$('databaseTab').onclick=()=>$('query').focus()
function node(tag,text='',cls=''){
  const el=document.createElement(tag)
  el.textContent=text
  el.className=cls
  return el
}
const first=[[],['class','hp','speed','jump','critical','evolutionLevel','evolutionId','info','mesh','cardId'],
 ['Russian','English','text','group','define'],['type','damage','mana','loadup','priceA','priceB','priceC','missileEffect','impactEffect','info','cardId'],
 ['info','special','use','cardId'],['internalName','trigger','init','update'],['Russian','English','text','npc','voice']]
const labels={hp:'HP',uid:'UID',cardId:'Card ID',npc:'NPC',info:'Description',use:'Use script'}
const label=k=>labels[k]||k[0].toUpperCase()+k.slice(1).replace(/[A-Z]/g,m=>' '+m)
let db=1,selected,page=0,state,mode,lang,sort='',direction=1,busy=false
const changes=new Map(),pageSize=80
const keyOf=(uid,key)=>db+'-'+uid+'-'+key
const edited=(uid,key)=>changes.get(keyOf(uid,key))
const get=(r,k)=>k==='uid'?r.uid:edited(r.uid,k)?.value??r.row[k]
function message(text,error=false){
  $('status').textContent=text
  $('status').className=error?'error':''
}
async function request(op,next){
  const res=await fetch('/tables/api',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({op,mode,lang,revision:state?.revision,changes:op==='save'?[...changes.values()]:undefined,...next})})
  if(!res.ok)throw Error('Studio server returned '+res.status)
  const data=await res.json()
  if(data.error)throw Error(data.error)
  return data
}
const projectScope=new URLSearchParams(location.search).get('project')||'local'
const databaseKey='zan.project.'+projectScope+'.database'
let saved=null
function dirty(){
  if(mode==='campaign')return !!changes.size
  return JSON.stringify([...changes.values()])!==JSON.stringify(saved?.changes||[])
}
function restoreSaved(){
  changes.clear()
  for(const c of saved?.changes||[])changes.set(c.db+'-'+c.uid+'-'+c.key,c)
}
function saveDatabase(next=databaseDraft()){
  if(localStorage.getItem(databaseKey)!==(saved?JSON.stringify(saved):null))
    throw Error('The active project changed. Reopen Database before saving.')
  if(next)localStorage.setItem(databaseKey,JSON.stringify(next))
  else localStorage.removeItem(databaseKey)
  saved=next
  restoreSaved()
  mountAddedRows()
  message('Saved to local mod project')
}
function controls(){
  $('pending').textContent=dirty()?'Unsaved changes':''
  $('save').disabled=$('discard').disabled=busy||!dirty()
  $('build').disabled=busy||!!changes.size||!state
  $('campaignActions').hidden=mode!=='campaign'
  $('save').title=mode==='campaign'?'Save campaign (Ctrl+S)':'Save (Ctrl+S)'
  $('save').setAttribute('aria-label',$('save').title)
  $('lang').disabled=$('mode').disabled=busy
  document.querySelector('main').inert=$('tabs').inert=busy
}
async function task(run){
  if(busy)return
  busy=true;controls()
  try{await run()}catch(e){message(e.message,true)}
  finally{busy=false;controls()}
}
function loadTables(){
  if(dirty()&&!confirm('Discard unsaved table edits?')){
    $('mode').value=mode;$('lang').value=lang;return
  }
  mode=$('mode').value;lang=$('lang').value
  task(async()=>{
    message('Reading all six tables…')
    changes.clear();state=null;visible=[]
    for(const id of ['tabs','rows','head','editor','title'])$(id).replaceChildren()
    saved=null
    state=await request('open')
    if(mode==='game'){
      const stored=JSON.parse(localStorage.getItem(databaseKey)||'null')
      if(stored&&stored.lang===lang&&stored.revision===state.revision){
        saved=stored;restoreSaved()
      }
    }
    $('mode').options[1].disabled=!state.hasCampaign
    for(const [id,t] of Object.entries(state.tables)){
      t.index=new Map(t.rows.map(r=>[r.uid,r]))
      const button=node('button',t.name)
      button.append(node('small',t.rows.length))
      button.onclick=()=>choose(Number(id))
      $('tabs').append(button)
    }
    if(mode==='game')addDeckTab()
    mountAddedRows()
    choose(db)
    if(window.frameElement?.pendingRecord)showRecord(...window.frameElement.pendingRecord)
    message(mode==='campaign'?'Campaign':saved?'Loaded project edits':localStorage.getItem(databaseKey)?'Project edits belong to another language or game revision.':'')
  })
}
function showRecord(n,uid,key){
 const host=window.frameElement
 if(!state){host.pendingRecord=[n,uid,key];return}
 if(host)delete host.pendingRecord
 if(mode!=='game'||!state.tables[n]?.index.has(uid)){
  message('This script belongs to the installed game database.',true)
  return
 }
 $('only').checked=false;document.querySelector('[data-filter=database]')?.setFilter(false)
 choose(n)
 const index=visible.findIndex(r=>r.uid===uid)
 if(index<0)return
 focusCell(index,1)
 $('field-'+key)?.scrollIntoView({block:'nearest'})
}
if(window.frameElement)window.frameElement.showRecord=showRecord
function choose(n){
  viewingDecks=false
  $('deckKind').hidden=$('newOpponent').hidden=true
  $('raw').disabled=false
  document.querySelector('main').classList.remove('deck-view')
  $('newFairy').hidden=n!==1||mode!=='game'
  $('simulate').hidden=![1,5].includes(n)
  column=1;db=n;selected=null;page=0;sort='';direction=1
  $('query').value=''
  Array.from($('tabs').children).forEach((b,i)=>b.classList.toggle('selected',i+1===db))
  document.querySelector('.grid').scrollLeft=0
  draw()
}
function string(v){
  if(Array.isArray(v))return v.join('\n')
  if(v&&typeof v==='object')return v.uid
  return String(v??'')
}
function translated(uid){
  const row=state.tables[2].index.get(uid)
  if(!row)return ''
  const key=mode==='campaign'?(lang==='ru'?'Russian':'English'):'text'
  return changes.get('2-'+uid+'-'+key)?.value??row.row[key]
}
function display(r,k){
  const v=get(r,k)
  return v?.uid?translated(v.uid)||v.uid:string(v)
}
// Database field layout follows zzio FairyLevelData, ZZClass, CardId and SpellRow.
const summary=[[],['name','class','hp','speed','jump','critical','evolutionLevel'],
 ['text','Russian','English','group','define'],['name','priceA','damage','mana','loadup'],
 ['name','info'],['name','internalName','events'],['text','Russian','English','npc','voice']]
const classes=['None','Nature','Air','Water','Light','Energy','Mental','Stone','Ice','Fire','Dark','Chaos','Metal','Neutral']
const isClass=k=>k==='class'||/^price[ABC]$/.test(k)
const className=n=>classes[n]??String(n)
const events=['trigger','init','update','defeated','victorious']
const maxMana=v=>[5,15,30,40,55][v]??v
const numeric=new Set(['hp','speed','jump','critical','damage','mana','loadup'])
function readable(r,k){
  const v=get(r,k)
  if(k==='priceA')return ['priceA','priceB','priceC'].map(p=>get(r,p)).filter(Boolean).map(className).join(' / ')||'—'
  if(isClass(k))return className(v)
  if(k==='name'&&db===5&&!/[\p{L}\p{N}]/u.test(display(r,k)))return get(r,'internalName')||'—'
  if(k==='events')return events.filter(e=>string(get(r,e)).trim()).map(label).join(' · ')||'—'
  if(k==='mana'&&Number.isInteger(v))return String(maxMana(v))
  if(!Number.isInteger(v))return display(r,k)
  if(k==='evolutionLevel'||k==='evolutionId'){
    if(v===-1)return '—'
    const id=get(r,'evolutionId')
    const target=state.tables[1].rows.find(f=>get(f,'cardId')>>>16===id)
    const name=target?display(target,'name'):''
    return k==='evolutionLevel'?'Lv. '+v+(name?' → '+name:''):name||String(id)
  }
  if(k==='npc'){
    const uid=(v>>>0).toString(16).toUpperCase().padStart(8,'0')
    const actor=state.tables[5].index.get(uid)
    if(!actor)return v===-1||v===0?'—':uid
    const name=display(actor,'name')
    return /[\p{L}\p{N}]/u.test(name)?name:get(actor,'internalName')||String(v)
  }
  if(k==='cardId'&&r.created)return 'Vortex'
  if(k==='cardId')return (['Item','Spell','Fairy'][(v>>>8)&255]||'Card')+' '+(v>>>16)
  if(/^level\d$/.test(k)){
    const types=[v>>>8&15,v>>>4&15,v&15].filter(Boolean).map(className)
    if(types.length>1&&types.every(t=>t===types[0]))types.splice(0,types.length,types[0]+' ×'+types.length)
    return 'Lv. '+(v>>>16)+' · Slot '+(1+(v>>>12&3))+(types.length?' · '+types.join(' / '):'')
  }
  return display(r,k)
}
function cellText(r,k){
  return $('raw').checked?string(get(r,k)):readable(r,k)
}
function cellFields(k){
  if(k==='events')return events
  if(!$('raw').checked){
    if(k==='priceA')return ['priceA','priceB','priceC']
    if(k==='evolutionLevel')return ['evolutionLevel','evolutionId']
  }
  return [k]
}
function markValue(el,r,keys,resolveText=false){
  const sources=new Set()
  const ru=localStorage.getItem('zz.language')==='ru'
  const current=mode==='campaign'?'Campaign':projectScope==='local'?(ru?'Текущий мод':'Current mod'):projectScope
  let conflict=false,own=false
  function inspect(table,row,key){
    if(!row)return
    const origin=state.fieldOrigins?.[table+'-'+row.uid+'-'+key]
    const authors=origin?.ids??(row.modKeys?.includes(key)?[state.tables[table].mod]:[])
    const local=row.created||changes.has(table+'-'+row.uid+'-'+key)
    const matches=id=>projectScope!=='local'&&id===projectScope
    if(authors.some(id=>!matches(id))&&(local||origin?.conflict&&authors.some(matches)))conflict=true
    for(const id of authors){
      if(matches(id))own=true
      sources.add(id==='__merged.root'?(ru?'Развёрнутые моды':'Deployed mods'):id)
    }
    if(local){own=true;sources.add(current)}
  }
  for(const key of keys){
    inspect(db,r,key)
    const ref=resolveText&&get(r,key)?.uid
    if(ref)inspect(2,state.tables[2].index.get(ref),'text')
  }
  el.classList.toggle('mod-value',!!sources.size)
  if(sources.size){
    el.dataset.origin=conflict?'conflict':own?'current':'other'
    const title=conflict?(ru?'Конфликт модов: ':'Mod conflict: '):(ru?'Изменено модом: ':'Changed by mod: ')
    el.title=title+[...sources].join(', ')
  }else{
    delete el.dataset.origin
    el.removeAttribute('title')
  }
}
const symbols={
 Nature:'M3 17L12 8M5 15Q0 5 17 2Q17 18 5 15Z',
 Air:'M2 7h10a3 3 0 1 0-3-3M2 10h14a2 2 0 1 0-2-2M4 13h7a2 2 0 1 1-2 2',
 Water:'M10 2Q4 10 4 12a6 6 0 1 0 12 0Q16 10 10 2Z',
 Light:'M6 10a4 4 0 1 0 8 0a4 4 0 1 0-8 0M10 1v2m0 14v2M1 10h2m14 0h2M4 4l1 1m10 10 1 1M4 16l1-1M15 5l1-1',
 Energy:'M12 1L3 12h6l-1 7 9-11h-6Z',
 Mental:'M1 10Q10-2 19 10Q10 22 1 10ZM7 10a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
 Stone:'M1 16L7 5l4 7 3-5 5 9Z',
 Ice:'M10 1v18M2 6l16 8M2 14l16-8M7 3l3 3 3-3M7 17l3-3 3 3',
 Fire:'M10 2Q17 8 16 13a6 6 0 0 1-12-1l2-5 2 3Q11 6 10 2Z',
 Dark:'M14 3a8 8 0 1 0 3 12Q7 14 14 3Z',
 Chaos:'M10 1l3 6 6 3-6 3-3 6-3-6-6-3 6-3ZM8 10h4',
 Metal:'M10 2l7 4v8l-7 4-7-4V6ZM7 10a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
 Neutral:'M3 10a7 7 0 1 0 14 0a7 7 0 1 0-14 0M6 10h8'
}
const tones=['','#91c89b','#a1cce3','#7ab5ea','#edce82','#e3b571','#ca9eda','#c9ad91','#93dce2','#ea9982','#ad9bd6','#cc90b0','#a4b7ce','#b4c1cb']
// UIBuilder selects the sheet by CardType and the frame by CardId.EntityId.
// The first scanline contains inclusive end markers (Skin.Get), not image pixels.
const sheets=['itm','spl','wiz']
const pickups=new Set()
const art=new Map(),faces=new Map(),actors=new Map(),portraits=new Map()
async function assetResponse(id){
  const res=await fetch('/__zz/'+id,{headers:{'X-ZZ-Editor':'1'}})
  if(!res.ok)throw Error('Missing local asset')
  return res
}
async function actorFace(model){
  // The dialogue renderer uses the body DFF basename, which can differ from the actor.
  const actor=actors.get(model)
  if(actor){
    const res=await assetResponse(actor)
    const description=new TextDecoder('latin1').decode(await res.arrayBuffer())
    const body=description.match(/ModelFilename_Body[^a-z0-9]{1,16}(\w+)\.dff/i)
    if(!body)return null
    model=body[1].toLowerCase()
  }
  const id=faces.get(model)
  if(!id)return null
  return createImageBitmap(await (await assetResponse(id)).blob())
}
function loadFace(canvas){
  const model=canvas.dataset.model
  if(!actors.has(model)&&!faces.has(model))return
  if(!portraits.has(model))portraits.set(model,actorFace(model).catch(()=>null))
  portraits.get(model).then(image=>{
    if(!image)return
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
    canvas.hidden=false
  })
}
async function loadSprites(){
  const headers={'X-ZZ-Editor':'1'}
  const index=await fetch('/__zz/index',{headers})
  if(!index.ok)throw Error('Asset index unavailable')
  const {assets}=await index.json()
  for(const asset of assets){
    const pickup=/^resources\/models\/(?:models|actorsex)\/(itm\d{3})\.dff$/i.exec(asset.path)
    if(pickup)pickups.add(pickup[1].toLowerCase())
    const match=/^resources\/bitmaps\/faces\/(\w+)\.bmp$/i.exec(asset.path)
    if(match&&asset.size<1024*1024)faces.set(match[1].toLowerCase(),asset.id)
    const actor=/^resources\/models\/actorsex\/(\w+)\.aed$/i.exec(asset.path)
    if(actor&&asset.size<1024*1024)actors.set(actor[1].toLowerCase(),asset.id)
  }
  if(db===4&&selected)updateModel()
  for(const canvas of document.querySelectorAll('canvas[data-model]'))loadFace(canvas)
  await Promise.all(sheets.map(async (name,type)=>{
    const sheet=assets.find(a=>a.path.toLowerCase()==='resources/bitmaps/'+name+'000t.bmp')
    if(!sheet||sheet.size>32*1024*1024)return
    const response=await fetch('/__zz/'+sheet.id,{headers})
    if(!response.ok)return
    const image=await createImageBitmap(await response.blob())
    try{
      const {width,height}=image
      if(width>32768||height>1024||height<2)return
      const strip=node('canvas')
      strip.width=width;strip.height=height
      const ctx=strip.getContext('2d')
      ctx.drawImage(image,0,0)
      const markers=ctx.getImageData(0,0,width,1).data,frames=[]
      let left=0
      for(let x=0;x<width;x++){
        if(markers[x*4]||markers[x*4+1]||markers[x*4+2]){
          frames.push([left,x+1-left])
          left=x+1
        }
      }
      art.set(type,{strip,frames})
      for(const canvas of document.querySelectorAll('canvas[data-card]'))paintSprite(canvas)
    }finally{image.close()}
  }))
}
function paintSprite(canvas){
  const card=Number(canvas.dataset.card)
  const sheet=art.get(card>>>8&255),frame=sheet?.frames[card>>>16]
  if(!frame)return
  const [x,w]=frame,h=sheet.strip.height-1
  const ctx=canvas.getContext('2d')
  ctx.imageSmoothingQuality='high'
  const scale=Math.min(canvas.width/w,canvas.height/h)
  ctx.drawImage(sheet.strip,x,1,w,h,(canvas.width-w*scale)/2,(canvas.height-h*scale)/2,w*scale,h*scale)
  canvas.hidden=false
}
function spriteLinks(){
  const owners=new Map(),meshes=new Map()
  function link(map,key,card){
    if(key)map.set(key,map.has(key)&&map.get(key)!==card?null:card)
  }
  for(const id of [1,3,4])for(const r of state.tables[id].rows){
    const value=k=>changes.get(id+'-'+r.uid+'-'+k)?.value??r.row[k]
    const card=value('cardId')
    for(const k of ['name','info'])link(owners,value(k)?.uid,card)
    if(id===1)link(meshes,value('mesh')?.toLowerCase(),card)
  }
  return {owners,meshes}
}
let links
function rowModel(r){
  const actor=db===5?r:state.tables[5].index.get((get(r,'npc')>>>0).toString(16).toUpperCase().padStart(8,'0'))
  if(!actor)return
  const init=changes.get('5-'+actor.uid+'-init')?.value??actor.row.init
  const models=new Set(Array.from(string(init).matchAll(/^(?:setModel|C)\.(\w+)\s*$/gmi),m=>m[1].toLowerCase()))
  if(models.size===1)return [...models][0]
}
function iconCell(r,visibleKeys=new Set([...$('head').querySelectorAll('[data-key]')].flatMap(th=>cellFields(th.dataset.key)))){
  const cell=node('td','','icon')
  const hidden=Object.keys(r.types).filter(k=>!visibleKeys.has(k)&&(r.modKeys?.includes(k)||edited(r.uid,k)||state.fieldOrigins?.[keyOf(r.uid,k)]))
  markValue(cell,r,hidden)
  if(hidden.length)cell.title+=' · '+hidden.map(label).join(', ')
  if(r.created&&db===1){
    const pic=node('img')
    pic.src='data:image/png;base64,'+saved.portraits[r.uid];pic.alt=display(r,'name')
    cell.append(pic)
    return cell
  }
  const model=db===5||db===6?rowModel(r):null
  const card=model?links.meshes.get(model):db===2?links.owners.get(r.uid):get(r,'cardId')
  if(!model&&(!Number.isInteger(card)||card<0))return cell
  const canvas=node('canvas')
  canvas.width=canvas.height=64
  canvas.hidden=true
  canvas.setAttribute('role','img')
  cell.append(canvas)
  if(Number.isInteger(card)&&card>=0){
    canvas.dataset.card=card
    canvas.setAttribute('aria-label',(['Item','Spell','Fairy'][card>>>8&255]||'Card')+' '+(card>>>16))
    paintSprite(canvas)
  }else if(model){
    canvas.dataset.model=model
    canvas.setAttribute('aria-label','Portrait · '+model)
    loadFace(canvas)
  }
  return cell
}

function ranges(rows){
  const results={}
  for(const k of numeric){
    const decode=k==='mana'&&!$('raw').checked
    const values=rows.map(r=>decode?maxMana(r.row[k]):r.row[k]).filter(Number.isFinite)
    if(values.length)results[k]=[Math.min(...values),Math.max(...values)]
  }
  return results
}
function statColor(t){
  const low=[230,152,138],mid=[209,212,214],high=[103,215,173]
  const [a,b]=t<0.5?[low,mid]:[mid,high]
  return 'rgb('+a.map((x,i)=>Math.round(x+(b[i]-x)*(t<0.5?t*2:t*2-1))).join(',')+')'
}
function renderValue(cell,r,k){
  cell.textContent=cellText(r,k)
  markValue(cell,r,cellFields(k),!$('raw').checked)
  const range=state.tables[db].ranges[k],value=get(r,k)
  cell.classList.toggle('stat',!!range&&Number.isFinite(value))
  if(range&&Number.isFinite(value)){
    const [min,max]=range
    const ratio=max===min?0.5:Math.min(1,Math.max(0,(Number(cell.textContent)-min)/(max-min)))
    cell.style.setProperty('--fill',ratio*100+'%')
    cell.style.setProperty('--tone',statColor(ratio))
  }
  if($('raw').checked||!(k==='class'||k==='priceA'))return
  const elements=k==='class'?[value]:['priceA','priceB','priceC'].map(p=>get(r,p)).filter(Boolean)
  if(!elements.length)return
  cell.replaceChildren()
  for(const id of new Set(elements)){
    const kind=className(id),count=elements.filter(x=>x===id).length
    const tag=node('span','','element')
    tag.style.color=tones[id]||''
    if(Object.hasOwn(symbols,kind)){
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
      const path=document.createElementNS(svg.namespaceURI,'path')
      svg.setAttribute('viewBox','0 0 20 20')
      svg.setAttribute('aria-hidden','true')
      path.setAttribute('d',symbols[kind])
      svg.append(path);tag.append(svg)
    }
    tag.append(kind+(count>1?' ×'+count:''))
    cell.append(tag)
  }
}
function ordered(keys){
  const result=[...new Set(['name',...first[db],...keys])].filter(k=>keys.has(k))
  if(lang==='en'&&result.includes('Russian'))result.splice(0,2,'English','Russian')
  return result
}
let visible=[],column=1
function focusCell(index,col=column){
  if(!visible.length)return
  index=Math.max(0,Math.min(index,visible.length-1))
  const next=visible[index],nextPage=Math.floor(index/pageSize)
  if(nextPage!==page){
    page=nextPage;selected=next;draw()
  }else if(selected!==next){
    selected=next;inspector()
  }
  const row=$('rows').rows[index%pageSize]
  if(!row)return
  const previous=$('rows').querySelector('.selected')
  previous?.classList.remove('selected')
  previous?.removeAttribute('aria-selected')
  row.classList.add('selected')
  row.setAttribute('aria-selected','true')
  column=Math.max(1,Math.min(col,row.cells.length-1))
  const cell=row.cells[column]
  const last=$('rows').querySelector('[tabindex="0"]')
  if(last)last.tabIndex=-1
  cell.tabIndex=0
  cell.focus({preventScroll:true})
  const grid=document.querySelector('.grid')
  const box=grid.getBoundingClientRect(),rect=cell.getBoundingClientRect()
  const top=$('head').rows[0].cells[0].getBoundingClientRect().bottom
  if(rect.top<top)grid.scrollTop-=top-rect.top
  else if(rect.bottom>box.top+grid.clientHeight)grid.scrollTop+=rect.bottom-box.top-grid.clientHeight
  const left=row.cells[1].getBoundingClientRect().right
  if(column===1)grid.scrollLeft=0
  else if(rect.left<left)grid.scrollLeft-=left-rect.left
  else if(rect.right>box.left+grid.clientWidth)grid.scrollLeft+=rect.right-box.left-grid.clientWidth
}
function editCell(){
  const key=$('head').rows[0].cells[column].dataset.key
  const input=$('field-'+(key==='events'?events.find(k=>string(get(selected,k)).trim()):key))
  if(!input)return
  const group=input.closest('details')
  if(group)group.open=true
  input.focus({preventScroll:true});input.scrollIntoView({block:'nearest'});input.select?.()
}
$('rows').onkeydown=e=>{
  if(viewingDecks)return
  if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return
  const index=visible.indexOf(selected)
  switch(e.key){
    case 'ArrowDown':focusCell(index+1);break
    case 'ArrowUp':focusCell(index-1);break
    case 'ArrowLeft':focusCell(index,column-1);break
    case 'ArrowRight':focusCell(index,column+1);break
    case 'Home':focusCell(0);break
    case 'End':focusCell(visible.length-1);break
    case 'PageDown':focusCell(index+pageSize);break
    case 'PageUp':focusCell(index-pageSize);break
    case 'Enter':case 'F2':editCell();break
    default:return
  }
  e.preventDefault()
}
$('editor').onkeydown=e=>{
  if(e.key==='Escape'){e.preventDefault();focusCell(visible.indexOf(selected))}
}
$('query').onkeydown=e=>{
  if(!viewingDecks&&e.key==='ArrowDown'&&visible.length){e.preventDefault();focusCell(0,1)}
}
function draw(keepEditor=false){
  if(viewingDecks&&state)return drawDecks()
  if(!state)return
  links=spriteLinks()
  const rows=state.tables[db].rows
  state.tables[db].ranges=ranges(rows)
  $('scale').hidden=!Object.keys(state.tables[db].ranges).length
  const fields=ordered(new Set(rows.flatMap(r=>Object.keys(r.types))))
  const columns=$('raw').checked?['uid',...fields]:summary[db].filter(k=>fields.includes(k)||k==='events')
  if(lang==='en'&&columns[0]==='Russian')columns.splice(0,2,'English','Russian')
  const searchable=['uid',...fields,...(db===5?['events']:[])]
  const q=$('query').value.toLowerCase().trim()
  const changed=new Set([...changes.values()].filter(c=>c.db===db).map(c=>c.uid))
  if(mode==='game'&&$('only').checked){
    const scope='zan.project.'+projectScope
    for(const [id] of JSON.parse(localStorage.getItem(scope)||'[]')){
      const [table,uid]=id.split('-')
      if(Number(table)===db)changed.add(uid)
    }
    const patch=JSON.parse(localStorage.getItem(scope+'.merge')||'null')?.database
    for(const row of [...patch?.add||[],...saved?.add||[]])if(row.db===db)changed.add(row.uid)
  }
  visible=rows.filter(r=>(!$('only').checked||changed.has(r.uid))&&
    (!q||searchable.some(k=>readable(r,k).toLowerCase().includes(q)||string(get(r,k)).toLowerCase().includes(q))))
  if(sort)visible.sort((a,b)=>direction*cellText(a,sort).localeCompare(cellText(b,sort),undefined,{numeric:true}))
  page=Math.max(0,Math.min(page,Math.ceil(visible.length/pageSize)-1))
  const start=page*pageSize,slice=visible.slice(start,start+pageSize)
  if(!keepEditor&&!slice.includes(selected))selected=slice[0]
  $('range').textContent=(slice.length?start+1:0)+'–'+(start+slice.length)+' / '+visible.length
  $('prev').disabled=!page;$('next').disabled=start+pageSize>=visible.length
  const header=node('tr')
  const icon=node('th','','icon')
  icon.setAttribute('aria-label','Icon')
  header.append(icon)
  for(const k of columns){
    const caption=$('raw').checked?label(k):({evolutionLevel:'Evolution',priceA:'Classes',mana:'Max mana'}[k]||label(k))
    const th=node('th',caption+(sort===k?(direction>0?' ↑':' ↓'):''))
    if(state.tables[db].ranges[k])th.title='Low to high · '+state.tables[db].ranges[k].join(' – ')
    th.dataset.key=k
    th.classList.toggle('number',numeric.has(k))
    th.onclick=()=>{direction=sort===k?-direction:1;sort=k;page=0;draw()}
    header.append(th)
  }
  $('head').replaceChildren(header)
  const body=document.createDocumentFragment()
  const visibleKeys=new Set(columns.flatMap(cellFields))
  for(const r of slice){
    const tr=node('tr','',r===selected?'selected':'')
    tr.append(iconCell(r,visibleKeys))
    tr.onclick=e=>focusCell(start+tr.sectionRowIndex,e.target.closest('td').cellIndex)
    tr.ondblclick=editCell
    for(const k of columns){
      const td=node('td')
      renderValue(td,r,k)
      td.classList.toggle('number',numeric.has(k))
      td.classList.toggle('primary-value',k===columns[0])
      if(k==='uid')td.classList.add('uid')
      tr.append(td)
    }
    if(r===selected){
      column=Math.min(column,tr.cells.length-1)
      tr.cells[column].tabIndex=0
      tr.setAttribute('aria-selected','true')
    }
    body.append(tr)
  }
  $('rows').replaceChildren(body)
  if(!keepEditor){
    document.querySelector('.grid').scrollTop=0
    inspector()
  }
}
let preview,requestedModel,requestId=0,timer,yaw,pitch,zoom,drag
const canvas=$('actorCanvas')
$('modelPanel').open=localStorage.getItem('zan.database.preview')!=='closed'
$('modelPanel').ontoggle=()=>{localStorage.setItem('zan.database.preview',$('modelPanel').open?'open':'closed')}
let animation,visiblePreview=false
let shotTime=0,lastPaint,playing=true
function setPlaying(value){
 playing=value
 lastPaint=undefined
 $('playShot').textContent=playing?'Ⅱ':'▶'
 $('playShot').setAttribute('aria-label',playing?'Pause':'Play')
}
$('playShot').onclick=()=>{setPlaying(!playing);paintModel()}
$('shotTime').oninput=()=>{
 setPlaying(false)
 shotTime=$('shotTime').valueAsNumber
 paintModel()
}
function paintModel(){
 cancelAnimationFrame(animation)
 const timeline=preview?.timeline
 if(timeline){
   const now=performance.now()
   if(playing&&lastPaint!==undefined)shotTime=(shotTime+(now-lastPaint)*Number($('shotRate').value))%timeline.period
   lastPaint=now
   $('shotTime').value=Math.floor(shotTime)
   $('shotClock').textContent=(shotTime/1000).toFixed(2)+' s'
   $('modelStatus').textContent=shotTime<timeline.release?'Charge':shotTime<timeline.arrival?'Flight':'Impact'
 }
 preview?.draw(yaw,pitch,zoom,shotTime)
 if(preview?.animated&&visiblePreview&&playing)animation=requestAnimationFrame(paintModel)
}
new IntersectionObserver(([entry])=>{
 lastPaint=undefined
 visiblePreview=entry.isIntersecting
 if(visiblePreview)paintModel()
 else cancelAnimationFrame(animation)
}).observe(canvas)
function pickupName(r){return 'itm'+String(get(r,'cardId')>>>16).padStart(3,'0')}
function selectedModel(){
 if(!selected)return
 if(db===1)return String(get(selected,'mesh')||'').trim().toLowerCase()
 if(db===5||db===6)return rowModel(selected)
 if(db===4){
  const name=pickupName(selected)
  if(pickups.has(name))return name
 }
 if(db===3){
  const flight=get(selected,'missileEffect'),hit=get(selected,'impactEffect')
  if(Number.isInteger(flight)&&Number.isInteger(hit)&&(flight>=0||hit>0))return 'spell:'+flight+':'+hit
 }
}
function resetView(){yaw=0;pitch=.1;zoom=1;paintModel()}
function updateModel(){
 const model=selectedModel()
 const available=window.frameElement?.previewActor&&model&&(/^[\w-]+$/.test(model)||model.startsWith('spell:'))
 $('modelPanel').hidden=!available
 if(available)canvas.setAttribute('aria-label','3D preview · '+(display(selected,'name')||selected.row.internalName||model))
 if(available&&model===requestedModel)return
 clearTimeout(timer)
 const id=++requestId
 cancelAnimationFrame(animation);preview?.dispose();preview=null;drag=null
 $('shotControls').hidden=true
 requestedModel=available?model:null
 canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height)
 if(!available)return
 $('modelStatus').textContent='Loading '+model+'…'
 timer=setTimeout(async()=>{
  try{
   const next=await window.frameElement.previewActor(model,canvas)
   if(requestId!==id){next.dispose();return}
   preview=next
   $('modelStatus').textContent=next.label||model
   if(next.timeline){
     $('shotControls').hidden=false
     $('shotTime').max=next.timeline.period-1
     shotTime=next.timeline.release+(next.timeline.arrival-next.timeline.release)*.8
     setPlaying(true)
   }
   resetView()
   $('modelStatus').title=next.animated?'Approximate timing · '+model:''
  }catch{
   if(requestId!==id)return
   requestedModel=null
   $('modelStatus').textContent='Model unavailable · '+model
  }
 },90)
}
canvas.onpointerdown=e=>{
 if(!preview||e.button!==0)return
 canvas.setPointerCapture(e.pointerId)
 drag={x:e.clientX,y:e.clientY,yaw,pitch}
}
canvas.onlostpointercapture=()=>{drag=null}
canvas.onpointermove=e=>{
 if(!drag||!canvas.hasPointerCapture(e.pointerId))return
 yaw=drag.yaw-(e.clientX-drag.x)*.014
 pitch=Math.max(-1.5,Math.min(1.5,drag.pitch+(e.clientY-drag.y)*.014))
 paintModel()
}
canvas.onwheel=e=>{
 if(!preview)return
 e.preventDefault()
 zoom=Math.max(.35,Math.min(5,zoom*Math.exp(-e.deltaY*.0015)))
 paintModel()
}
canvas.ondblclick=resetView
canvas.onkeydown=e=>{
 if(e.key==='Home')resetView()
 else if(e.key==='ArrowLeft'||e.key==='ArrowRight')yaw+=e.key==='ArrowLeft'?-.2:.2
 else if(e.key==='+'||e.key==='-')zoom=Math.max(.35,Math.min(5,zoom*(e.key==='+'?1.1:1/1.1)))
 else return
 e.preventDefault();paintModel()
}
window.addEventListener('pagehide',()=>{clearTimeout(timer);requestId++;preview?.dispose()})
// Retail encounter groups, indexed by the fourth NpcAttackPosition parameter.
// See zzdocs internal/Triggers.md and zzre/game/StdFairyId.cs. These are
// possible encounters, not guaranteed spawns.
const attackGroups=[
 [9,26],[10,75],[57,1,0],[50,57],[18,10],[9,19],[18,0],[23],[64,23],[64,6],
 [6,24,25],[20],[62,20],[4,21],[3,62],[27,28],[27,47],[27,47],[46,27],
 [12,13],[41,40],[54,40],[55],[31,32],[34,35],[36,52],[15,37],[15,37],
 [15,53,69],[69,70,29],[65],[65],[65,66,29],[72,73,43]
]
const deckGroups=[[15,16,17,20,34,31,53,3],[35,21,17,48,32,40,4],[61,63,17,70,49,59,64,36,42,5]]
function worldKeys(){
 const keys=new Map()
 if(db===5)keys.set('npc:'+selected.uid,'NPC')
 if(db===6)keys.set('npc:'+(get(selected,'npc')>>>0).toString(16).padStart(8,'0').toUpperCase(),'Speaker')
 const model=selectedModel()
 if(model&&!model.startsWith('spell:'))keys.set('mesh:'+model,'Model')
 const card=get(selected,'cardId')
 if(Number.isInteger(card)){
  const id=selected.created?'@'+selected.uid:card>>>16,type=selected.created?2:(card>>>8)&255
  const matchesCard=value=>selected.created?value===id:Number(value)===id
  if(db===4)keys.set('item:'+id,'Pickup')
  if(db===1)attackGroups.forEach((group,i)=>{
   if(group.includes(id))keys.set('encounter:'+i,'Possible wild encounter')
  })
  for(const npc of state.tables[5].rows){
   for(const event of events){
    const script=changes.get('5-'+npc.uid+'-'+event)?.value??npc.row[event]
    for(const line of string(script).split(/\r?\n/)){
     const [cmd,a,b,c]=line.trim().split('.')
     const key='npc:'+npc.uid
     if(Number(b)===type&&matchesCard(c)&&Number(a)>0){
      if(cmd==='givePlayerCards'||cmd==='1')keys.set(key,'NPC reward')
      if(cmd==='setupGambling'||cmd==='B')keys.set(key,'Possible gambling prize')
     }
     if(db===3&&(cmd==='('||cmd==='spell')&&Number(c)===id)keys.set(key,'NPC spell')
     if(db!==1)continue
     if(cmd==='tradingWizform'&&b===selected.uid)keys.set(key,'Merchant')
     if((cmd==="'"||cmd==='wizform')&&matchesCard(b))keys.set(key,'NPC deck')
     if(cmd==='W'||cmd==='defaultWizForm'){
      if(matchesCard(a))keys.set(key,'NPC deck')
      if(Number(a)<0&&attackGroups[Number(b)]?.includes(id))keys.set(key,'Possible wild encounter')
     }
     if((cmd==='n'||cmd==='defaultDeck')&&deckGroups[Number(a)]?.includes(id))keys.set(key,'Possible NPC deck')
     if((cmd==='C'||cmd==='setModel')&&model&&b===undefined&&a?.toLowerCase()===model)keys.set(key,'NPC model')
    }
   }
  }
 }
 return keys
}
let worldRequest=0
$('openWorld').onclick=async()=>{
 const request=++worldRequest,button=$('openWorld'),status=$('worldStatus')
 button.disabled=true
 status.textContent='Checking scene references…'
 try{
  const keys=worldKeys()
  const {paths,failed,matches}=await window.frameElement.findWorlds([...keys.keys()])
  if(request!==worldRequest)return
  if(!paths.length){
   status.textContent=failed?'No match · '+failed+' scenes unreadable':
    db===3?'No scene references this spell directly. NPCs can choose spells during play.':
    'No matching placement or NPC reference in the loaded worlds.'
   return
  }
  status.textContent=failed?failed+' scenes unreadable':''
  const open=async path=>{
   try{await window.frameElement.openWorld(path)}
   catch(e){if(request===worldRequest)status.textContent=e.message}
  }
  if(paths.length===1)return await open(paths[0])
  $('worldList').replaceChildren(...paths.map(path=>{
   const option=node('button',path)
   const reasons=[...new Set((matches?.[path]??[]).map(k=>keys.get(k)).filter(Boolean))]
   if(reasons.length)option.append(node('small',reasons.join(' · ')))
   option.onclick=()=>{$('worldPicker').close();open(path)}
   return option
  }))
  $('worldPicker').showModal()
 }catch(e){if(request===worldRequest)status.textContent=e.message}
 finally{if(request===worldRequest)button.disabled=false}
}
function inspector(){
  updateModel()
  const r=selected
  worldRequest++
  $('worldStatus').textContent=''
  $('openWorld').disabled=false
  $('openWorld').hidden=!r||!window.frameElement?.findWorlds||db===2
  $('editor').replaceChildren()
  $('editor').scrollTop=0
  $('title').textContent=r?(display(r,'name')||r.row.internalName||state.tables[db].name):'No matching records'
  if(!r)return
  $('title').append(node('small',r.uid))
  if(db===1&&mode==='game'){
    const place=node('button',fairyText('Fairy assignments','Феи NPC'))
    place.id='placeFairy'
    place.onclick=()=>$('deckTab').click()
    $('editor').append(place)
  }
  if(r.created&&db===1){
    const edit=node('button',fairyText('Edit fairy','Изменить фею'))
    edit.onclick=()=>openFairy(r)
    $('editor').append(edit)
  }
  const levels=node('details'),advanced=node('details')
  levels.append(node('summary','Spell progression'))
  advanced.append(node('summary','Technical fields'))
  for(const key of ordered(new Set(Object.keys(r.types)))){
    const type=r.types[key]
    const field=node('div','','field')
    const caption=node('label',label(key)),reset=node('button','Reset')
    const chooseClass=isClass(key)&&!$('raw').checked
    const input=document.createElement(chooseClass?'select':type==='script'||['text','Russian','English'].includes(key)?'textarea':'input')
    input.id='field-'+key
    if(r.created&&db===1&&['cardId','name','info','mesh','class'].includes(key))input.disabled=true
    caption.htmlFor=input.id
    if(type==='script')input.className='script'
    if(input.tagName==='TEXTAREA')input.rows=type==='script'?7:4
    if(chooseClass){
      classes.forEach((name,id)=>input.add(new Option(name,String(id))))
      if(!classes[r.row[key]])input.add(new Option(String(r.row[key]),String(r.row[key])))
      if(!classes[get(r,key)]&&get(r,key)!==r.row[key])input.add(new Option(String(get(r,key)),String(get(r,key))))
    }else if(['int','byte'].includes(type)){
      input.type='number';input.min=type==='byte'?0:-2147483648;input.max=type==='byte'?255:2147483647
      input.required=true;input.step=1
    }
    if(type==='ref'){
      input.maxLength=8;input.pattern='[a-fA-F0-9]{8}';input.required=true
      caption.textContent+=' · '+(translated(get(r,key).uid)||'Text UID')
    }
    input.value=string(get(r,key))
    const hint=node('span','','hint')
    function mark(){
      const value=readable(r,key)
      hint.textContent=!chooseClass&&type!=='ref'&&value!==string(get(r,key))?value:''
      if(type==='ref')caption.textContent=label(key)+' · '+(translated(get(r,key).uid)||'Text UID')
      const changed=!!edited(r.uid,key)
      markValue(caption,r,[key],type==='ref')
      reset.hidden=!changed
    }
    mark()
    input.oninput=()=>{
      let v=input.value
      if(chooseClass||type==='int'||type==='byte')v=input.validity.valid?Number(v):v
      if(type==='ref')v={...r.row[key],uid:v.toUpperCase()}
      if(type==='script'){
        v=v.split('\n')
        if(r.row[key].some(line=>line.endsWith('\r')))v=v.map((line,i)=>i<v.length-1?line+'\r':line)
      }
      const id=keyOf(r.uid,key)
      if(JSON.stringify(r.row[key])===JSON.stringify(v))changes.delete(id)
      else changes.set(id,{db,uid:r.uid,key,expected:r.row[key],value:v})
      if(['mesh','init','npc','cardId','missileEffect','impactEffect'].includes(key))updateModel()
      mark();controls();message('')
      const tr=$('rows').querySelector('.selected')
      if(tr){
        tr.cells[0].replaceWith(iconCell(r))
        for(const th of $('head').querySelectorAll('[data-key]')){
          const k=th.dataset.key,cell=tr.cells[th.cellIndex]
          renderValue(cell,r,k)
        }
      }
    }
    reset.onclick=()=>{
      changes.delete(keyOf(r.uid,key));input.value=string(r.row[key]);mark();controls();draw(true);updateModel()
    }
    field.append(caption,reset,input,hint)
    if(mode==='game'&&type==='script'&&window.frameElement?.hasEvent?.(db,r.uid,key)){
      const link=node('button','Open in Script IDE','jump')
      link.dataset.view='scripts'
      link.onclick=()=>{
        if(edited(r.uid,key)){message('This field already has database edits. Reset that field before editing it in Script IDE.',true);return}
        window.frameElement.openEvent(db,r.uid,key)
      }
      field.append(link)
    }
    if(type==='ref'){
      const jump=node('button','Open text ↗','jump')
      jump.onclick=()=>{
        const uid=input.value.toUpperCase()
        if(!state.tables[2].index.has(uid)){message('No text for '+uid,true);return}
        $('only').checked=false;document.querySelector('[data-filter=database]')?.setFilter(false);choose(2);$('query').value=uid;draw()
      }
      field.append(jump)
    }
    if(!$('raw').checked&&/^level\d$/.test(key))levels.append(field)
    else if(!$('raw').checked&&['cardId','mesh','glow','secondary','sphere','unknown','unknown24','levelUp','wingSound','behavior'].includes(key))advanced.append(field)
    else {
      const group=db===1?{hp:'Stats',evolutionLevel:'Evolution',info:'Description'}:db===3?{damage:'Stats',priceA:'Requirements',missileEffect:'Effects'}:null
      if(!$('raw').checked&&group?.[key]&&key!=='info')$('editor').append(node('div',group[key],'groupName'))
      $('editor').append(field)
    }
  }
  for(const group of [levels,advanced])if(group.childElementCount>1)$('editor').append(group)
}
$('save').onclick=()=>task(async()=>{
  message('Validating changes…')
  if(mode==='game'&&!changes.size)return saveDatabase()
  const next=mode==='game'?databaseDraft():undefined
  const result=await request('save',next)
  if(mode==='game'){
    saveDatabase(next)
    draw()
    return
  }
  for(const c of changes.values())state.tables[c.db].index.get(c.uid).row[c.key]=c.value
  state.revision=result.revision
  changes.clear();draw()
  message('Saved both languages. Backup in '+result.backup)
})
$('build').onclick=()=>task(async()=>{
  message('Compiling and verifying '+lang.toUpperCase()+' campaign ZIP…')
  message('Verified '+(await request('build')).output)
})
$('discard').onclick=()=>{if(confirm('Discard unsaved changes?')){restoreSaved();controls();draw();message('Discarded unsaved changes.')}}
$('prev').onclick=()=>{page--;draw()}
$('next').onclick=()=>{page++;draw()}
$('raw').onchange=()=>{
  if(sort==='events')sort=''
  document.querySelector('.grid').scrollLeft=0
  draw()
}
$('only').onchange=$('query').oninput=()=>{page=0;draw()}
$('mode').onchange=$('lang').onchange=loadTables
window.addEventListener('storage',e=>{
  if(e.key!==databaseKey||mode!=='game'||busy)return
  if(dirty())message('The mod project changed in another tab. Reopen Database before saving.',true)
  else loadTables()
})
window.onbeforeunload=e=>{if(dirty()||busy){e.preventDefault();e.returnValue=true}}
window.onkeydown=e=>{
  if(viewingDecks||document.querySelector('dialog.studio-fairy[open]'))return
  if($('worldPicker').open){
    if(e.key==='Escape'){e.preventDefault();$('worldPicker').close()}
    return
  }
  if(e.key==='Escape'&&!e.defaultPrevented&&!e.isComposing&&window.frameElement?.leaveDatabase){
    e.preventDefault()
    leaveDatabase(false)
    return
  }
  if(e.defaultPrevented||busy||!state||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return
  if(e.target!==document.body&&e.target.tagName!=='BUTTON')return
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault()
    focusCell(visible.indexOf(selected)+(e.key==='ArrowDown'?1:-1))
  }
}
window.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();if(!document.querySelector('dialog.studio-fairy[open]'))$('save').click()}})
if(location.search==='?campaign')$('mode').value='campaign'
else if(localStorage.getItem(databaseKey))$('lang').value=JSON.parse(localStorage.getItem(databaseKey)).lang
$('newFairy').textContent=fairyText('+ New fairy','+ Создать фею')
$('newFairy').onclick=()=>openFairy()
$('simulate').textContent=fairyText('Simulate','Симуляция')
$('simulate').onclick=openSimulations
loadTables()
loadSprites().catch(error=>console.warn('Card previews unavailable',error))
