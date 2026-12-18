// Compare source values only. Vortex owns deployment order and the actual merge.
function zanOverrides(entries,orders){
 const byId=new Map(),rows=new Map()
 for(const {name,mod} of entries){
  const id=mod.modId??name.toLowerCase().replace(/\.(zan|events|zanmod)\.json$|\.json$/,'')
  if(mod.version!==1||typeof id!=='string'||!/^[a-z0-9][a-z0-9.-]{0,63}$/.test(id)||byId.has(id))throw Error('Invalid or duplicate ID · '+id)
  byId.set(id,mod)
  function add(db,uid,key,expected,value,kind){
   const slot=[db,uid,key].join(' · ')
   if(!rows.has(slot))rows.set(slot,{slot,db,uid,key,expected,values:new Map(),kinds:new Map()})
   const row=rows.get(slot)
   if(row.values.has(id))throw Error('Duplicate edit · '+id+' · '+slot)
   if(expected===undefined||JSON.stringify(row.expected)!==JSON.stringify(expected))row.stale=true
   row.values.set(id,value);row.kinds.set(id,kind)
  }
  for(const scene of mod.scenes||[]){
   const db=scene.name.toLowerCase()
   for(const e of scene.edits||[])add(db,e.key,'trigger',scene.sha256,e,'field')
   for(const o of scene.objects||[])add(db,o.key,o.section+'.record',scene.sha256,o.record,'field')
   for(const m of scene.models||[]){
    for(const [field,value] of Object.entries(m.add?{add:m}:m.values))add(db,m.key,m.section+'.'+field,scene.sha256,value,'field')
   }
  }
  for(const r of mod.database?.sequence||[])add(r.db,'*','sequence',r.sha256,r,'field')
  for(const r of mod.database?.add||[])add(r.db,r.uid,"record",null,r,"field")
  for(const c of mod.database?.changes||[])add(c.db,c.uid,c.key,c.expected,c.value,'field')
  for(const s of mod.scripts||[]){
   const [db,uid,col]=s.id.split('-')
   add(+db,uid,db==='4'?'use':['','trigger','init','update','defeated','victorious'][col],s.expected,s.source,'script')
  }
  for(const h of mod.handlers||[]){
   if(h.quest)add(5,h.uid,'quest',null,h.quest,'exclusive')
   if(h.quest?.defeat)add(5,h.quest.defeat.uid,'quest',null,h.quest,'exclusive')
   const key={ItemUsed:'use',NpcInteraction:'trigger',NpcModelReady:'init',NpcDefeated:'defeated'}[h.event]
   add(key==='use'?4:5,h.uid,key,h.expected,h.quest||h.when?{commands:h.commands,quest:h.quest,when:h.when}:h.commands,h.event==='NpcModelReady'?'exclusive':'subscriber')
  }
 }
 for(const row of rows.values()){
  const order=orders[row.db]||[]
  const ids=order.filter(id=>row.values.has(id))
  if(ids.length!==row.values.size)throw Error('Incomplete deployment · '+row.slot)
  row.ids=ids
  const last=ids.at(-1)
  row.active=row.kinds.get(last)==='subscriber'?ids.filter(id=>row.kinds.get(id)==='subscriber'):[last]
  row.conflict=row.active.length<ids.length&&new Set([...row.values.values()].map(v=>JSON.stringify(v))).size>1
 }
 return {rows:[...rows.values()],ids:[...byId.keys()]}
}
if(typeof document==='undefined')module.exports=zanOverrides
else {
 const tr=(en,ru)=>localStorage.getItem('zz.language')==='ru'?ru:en
 const open=document.createElement('button')
 open.textContent=tr('Deployment','Развёртывание')
 open.id='inspectDeployment'
 open.setAttribute('aria-haspopup','dialog')
 document.querySelector('#localePanel').after(open)
 const dialog=document.createElement('dialog')
 dialog.style.cssText='width:min(1080px,90vw);max-height:80vh;overflow:auto;background:#18222c;color:#eef6fa;border:1px solid #53667a;border-radius:10px;padding:24px;margin:auto'
 document.body.append(dialog)
 function add(tag,text=''){
  const node=document.createElement(tag);node.textContent=text;dialog.append(node);return node
 }
 const close=add('button','×')
 close.style.float='right'
 close.setAttribute('aria-label',tr('Close','Закрыть'))
 close.onclick=()=>dialog.close()
 add('h2',tr('Last Vortex deployment','Последнее развёртывание Vortex')).id='deploymentTitle'
 dialog.setAttribute('aria-labelledby','deploymentTitle')
 add('p',tr('Read only. Change Before / After rules in Vortex, deploy, then refresh here.','Только просмотр. Измените правила «До / После» в Vortex, примените изменения и обновите список.'))
 const refresh=add('button',tr('Refresh','Обновить'))
 const label=add('label')
 const only=document.createElement('input')
 only.type='checkbox'
 label.append(only,tr(' Current mod conflicts',' Конфликты текущего мода'))
 const summary=add('p')
 summary.setAttribute('role','status')
 const states=add('details')
 const title=document.createElement('summary')
 title.textContent=tr('Saved mod data','Данные модов в сохранениях')
 states.append(title)
 const list=document.createElement('pre')
 list.style.cssText='max-height:24vh;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text'
 states.append(list)
 async function readStates(){
  list.textContent=tr('Reading…','Чтение…')
  try{
   const response=await fetch('/merge',{method:'POST',headers:{'Content-Type':'application/json','X-ZZ-Editor':'1'},body:JSON.stringify({op:'savedMods'})})
   const slots=await response.json()
   if(!Array.isArray(slots))throw Error()
   list.textContent=slots.map(({name,invalid,owners})=>name+' · '+(invalid?tr('Check file and save','Проверьте файл и сохранение'):
    owners.map(m=>m.owner+' v'+m.version+' ['+m.keys.join(', ')+']').join(' · ')||'—')).join('\n')||tr('No saved mod data','Нет данных модов')
  }catch{list.textContent=tr('Cannot inspect saved mod data','Не удалось прочитать данные модов')}
 }
 states.ontoggle=()=>{if(states.open)readStates()}
 const grid=add('div')
 grid.style.cssText='max-height:50vh;overflow:auto;line-height:1.45;user-select:text'
 let view
 function render(){
  grid.replaceChildren()
  if(!view)return
  const project=typeof activeProject==='undefined'?localStorage.getItem('zan.activeProject')||'local':activeProject.id
  const conflict=r=>project!=='local'&&r.conflict&&r.ids.includes(project)
  const rows=view.rows.filter(r=>!only.checked||conflict(r))
  summary.textContent=rows.length+' / '+view.rows.length+' · '+tr('Conflicts','Конфликты')+' '+view.rows.filter(conflict).length
  if(!view.rows.length)summary.textContent=tr('No deployed record patches','Нет развёрнутых патчей записей')
  if(!rows.length)return
  const table=document.createElement('table')
  table.style.cssText='width:100%;text-align:left;border-spacing:2px;font:13px/1.45 "Segoe UI",sans-serif'
  grid.append(table)
  const cell=(row,text,active=false)=>{
   const td=row.insertCell()
   td.style.cssText='min-width:120px;max-width:320px;white-space:pre-wrap;overflow-wrap:anywhere;padding:7px;vertical-align:top;background:'+(active?'#204e44':'#263443')+';color:#e4edf4'
   td.textContent=text
   return td
  }
  const head=table.insertRow()
  for(const name of [tr('Record · Field','Запись · Поле'),tr('Expected base','Исходное значение'),...view.ids,tr('Vortex order / winner','Порядок / победитель')]){
   const td=cell(head,name)
   td.style.cssText+=';position:sticky;top:0;background:#36485b;font-weight:600'
  }
  const format=v=>v===undefined?'—':Array.isArray(v)?v.join('\n'):typeof v==='object'?JSON.stringify(v):String(v)
  for(const r of rows){
   const line=table.insertRow()
   const title=cell(line,r.slot)
   if(conflict(r))title.style.color='var(--origin-conflict)'
   cell(line,r.stale?tr('Check base','Проверьте основу'):format(r.expected))
   for(const id of view.ids)cell(line,format(r.values.get(id)),r.active.includes(id))
   cell(line,r.active.join(' → '))
  }
 }
 only.onchange=render
 async function inspect(){
  refresh.disabled=only.disabled=true
  grid.replaceChildren();view=null
  if(states.open)readStates()
  summary.textContent=tr('Reading Vortex deployment…','Чтение данных Vortex…')
  try{
   const res=await fetch('/merge',{method:'POST',headers:{'Content-Type':'application/json','X-ZZ-Editor':'1'},body:JSON.stringify({op:'deployment'})})
   if(!res.ok)throw Error('HTTP '+res.status)
   const data=await res.json()
   if(data.error)throw Error(data.error)
   view=zanOverrides(data.entries,data.orders)
   render()
  }catch(e){summary.textContent=tr('Cannot read Vortex deployment','Не удалось прочитать данные Vortex')+' · '+e.message}
  finally{refresh.disabled=only.disabled=false}
 }
 refresh.onclick=inspect
 open.onclick=()=>{dialog.showModal();inspect()}
}
