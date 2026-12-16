;(()=>{
 const button=document.querySelector('#localePanel')
 const ru=localStorage.getItem('zz.language')==='ru'
 const tr=(en,rus)=>ru?rus:en
 button.textContent=tr('Localization','Локализация')
 const panel=document.createElement('div')
 panel.className='studio-page'
 panel.id='localizationView'
 panel.setAttribute('aria-label',button.textContent)
 document.body.append(panel)
 const content=document.createElement('div')
 panel.append(content)
 const add=(tag,label='')=>{const el=document.createElement(tag);el.textContent=label;content.append(el);return el}
 add('h2',tr('Game languages','Языки игры'))
 const controls={}
 const names=new Intl.DisplayNames([ru?'ru':'en'],{type:'language'})
 const display=code=>new Intl.DisplayNames([code],{type:'language'}).of(code)?.replace(/^./,c=>c.toLocaleUpperCase(code))||names.of(code)
 for(const [key,label] of Object.entries({
  interface:tr('Interface & artwork','Интерфейс и графика'),dialogue:tr('Dialogue','Диалоги'),
  voices:tr('Amy’s voice','Голос Эмми'),movies:tr('Cutscene audio','Озвучение роликов'),
  captions:tr('Subtitles','Субтитры')})){
   const row=add('label',label)
   row.className='language-row'
   const select=controls[key]=document.createElement('select')
   select.name=key
   row.append(select)
   if(key==='captions')select.add(new Option(tr('Off','Выкл.'),'off'))
   else if(key!=='interface')select.add(new Option(tr('Use interface','Как интерфейс'),''))
   if(key==='interface')select.add(new Option(display('en'),'en'))
   select.onchange=()=>{status.textContent=''}
 }
 add('h2',tr('Custom subtitles','Свои субтитры'))
 const files=add('label',tr('Optional UTF-8 subtitles · _i000.srt, _v000.srt – _v006.srt','Субтитры UTF-8 · _i000.srt, _v000.srt – _v006.srt'))
 files.className='subtitle-files'
 const picker=document.createElement('input')
 picker.type='file';picker.accept='.srt';picker.multiple=true;picker.style.display='block';files.append(picker)
 add('h2',tr('Local profile','Локальный профиль'))
 add('p',tr('Use one profile in Vortex. Disable the original language packs first. Keep HD Video enabled for HD pictures.','Включайте только один профиль в Vortex. Сначала отключите исходные переводы. Оставьте HD Video для HD-картинки.'))
 const submit=add('button',tr('Build local ZIP','Собрать ZIP'))
 submit.className='local-export'
 const status=add('p');status.role='status'
 async function request(data){
  const res=await fetch('/localization',{method:'POST',headers:{'Content-Type':'application/json','X-ZZ-Editor':'1'},body:JSON.stringify(data)})
  if(!res.ok)throw Error(tr('Build unavailable','Сборка недоступна'))
  if(res.headers.get('Content-Type')==='application/zip')return res.blob()
  const info=await res.json()
  if(info.error)throw Error(info.error)
  return info
 }
 const make=(parent,tag,text='',cls='')=>{
  const e=document.createElement(tag);e.className=cls;e.textContent=text;parent.append(e);return e
 }
 const bar=make(panel,'div','','loc-bar')
 panel.prepend(bar)
 const grid=make(panel,'div','','loc-grid')
 const tools=make(grid,'div','','loc-tools')
 const input=(parent,name,type='text')=>{
  const e=make(parent,'input');e.type=type;e.placeholder=name;e.setAttribute('aria-label',name);return e
 }
 const action=(parent,text,fn)=>{
  const e=make(parent,'button',text);e.type='button';e.onclick=fn;return e
 }
 const labels={strings:tr('Strings','Строки'),dialogue:tr('Dialogue','Диалоги'),mod:tr('Mod strings','Строки модов'),subtitles:tr('Subtitles','Субтитры'),languages:tr('Languages','Языки')}
 const groups=ru?['Феи','Заклинания','Предметы','Титры','Меню','Имена NPC','Резерв','Локации','Знаки','Описание предметов','Описание заклинаний','Описание фей','Помощь','Танцы','Вступление','Классы']:
 ['Fairies','Spells','Items','Credits','Menus','NPC names','Unused','Scenes','Signs','Item descriptions','Spell descriptions','Fairy descriptions','Help','Dances','Intro','Classes']
 const langs=['en','ru','uk']
 const tabs={},storage='zz.localization.v1'
 let catalog,kind='strings',page=0,changes=new Map(),base=new Map(),focused
 const values=r=>({...base.get(r.id)?.values,...changes.get(r.id)?.values})
 const all=()=>[...[...changes.values()].filter(r=>r.fresh).reverse(),...base.values()]
 const missing=r=>langs.some(l=>!values(r)[l]?.trim())
 function open(k){
  if(k!==kind){page=0;search.value='';focused=null}
  kind=k
  for(const [id,b] of Object.entries(tabs))b.setAttribute('aria-pressed',String(k===id))
  grid.hidden=k==='languages';content.hidden=!grid.hidden
  if(grid.hidden)summary()
  else render()
 }
 for(const [k,v] of Object.entries(labels))tabs[k]=action(bar,v,()=>open(k))
 const note=make(bar,'span');note.role='status'
 const draft=()=>({revision:catalog.revision,changes:[...changes.values()]})
 function persist(){
  try{
   if(changes.size)localStorage.setItem(storage,JSON.stringify(draft()))
   else localStorage.removeItem(storage)
   note.textContent=changes.size?changes.size+tr(' saved locally',' сохранено локально'):catalog.warnings.join(' · ')
  }catch{note.textContent=tr('Storage full. Save a copy.','Нет места. Сохраните копию.')}
 }
 function restore(data){
  if(data.revision!==catalog.revision||!Array.isArray(data.changes))throw Error(tr('Draft sources differ','Источники проекта отличаются'))
  const next=new Map()
  for(const r of data.changes){
   if(!r||!Array.isArray(r.refs||[])||typeof r.id!=='string'||typeof r.fresh!=='boolean'||r.fresh===base.has(r.id)||next.has(r.id)||
     !['strings','dialogue','mod','subtitles'].includes(r.kind)||!r.values||Object.values(r.values).some(v=>typeof v!=='string'))throw Error('Invalid entry')
   next.set(r.id,r)
  }
  changes=next;persist();render();summary()
 }
 const save=action(bar,tr('Save copy','Сохранить копию'),()=>{
  const link=document.createElement('a');link.download='Localization.json'
  link.href=URL.createObjectURL(new Blob([JSON.stringify(draft(),null,2)],{type:'application/json'}))
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
 })
 const file=input(bar,'JSON','file');file.hidden=true;file.accept='.json'
 const load=action(bar,tr('Open copy','Открыть копию'),()=>file.click())
 file.onchange=async()=>{
  try{
   if(file.files[0]&&(!changes.size||confirm(tr('Replace local edits?','Заменить изменения?'))))restore(JSON.parse(await file.files[0].text()))
  }catch(e){note.textContent=e.message}
  file.value=''
 }
 const search=input(tools,tr('Search keys, text or references','Ключ, текст или ссылка'),'search')
 const check=text=>{const label=make(tools,'label'),c=input(label,text,'checkbox');label.append(text);return c}
 const gaps=check(tr('Missing','Пропуски')),edited=check(tr('Edited','Изменено'))
 for(const control of [search,gaps,edited])control.oninput=()=>{page=0;render()}
 const addRow=action(tools,tr('+ Add entry','+ Добавить'),create)
 save.disabled=load.disabled=addRow.disabled=true
 const prev=action(tools,'‹',()=>{page--;render()}),count=make(tools,'span'),next=action(tools,'›',()=>{page++;render()})
 const scroll=make(grid,'div','','loc-scroll'),table=make(scroll,'table')
 const header=make(make(table,'thead'),'tr')
 for(const name of [tr('Key','Ключ'),...langs.map(display)])make(header,'th',name)
 const body=make(table,'tbody'),refs=make(grid,'div','','loc-refs')
 const meta=r=>r.kind==='strings'?groups[r.group]:r.kind==='dialogue'?speakers.get(r.speaker)||r.speaker:
  r.kind==='mod'?r.owner:r.start+' – '+r.end+' ms'
 const speakers=new Map()
 function inspect(r){
  focused=r.id;refs.replaceChildren()
  make(refs,'strong',r.id)
  make(refs,'span',tr('References','Ссылки')+' · '+(r.refs||[]).length)
  make(refs,'span',(r.refs||[]).join('     •     '))
  const undo=action(refs,r.fresh?tr('Remove entry','Удалить строку'):tr('Revert row','Отменить правки'),()=>{
   changes.delete(r.id);persist();render()
  })
  undo.hidden=!changes.has(r.id)
 }
 function render(){
  if(!catalog)return
  const q=search.value.toLowerCase().trim(),size=60
  const rows=all().filter(r=>r.kind===kind&&(!edited.checked||changes.has(r.id))&&(!gaps.checked||missing(r))&&
   (!q||[r.id,r.key,meta(r),...Object.values(values(r)),...(r.refs||[])].join(' ').toLowerCase().includes(q)))
  page=Math.max(0,Math.min(page,Math.ceil(rows.length/size)-1))
  const start=page*size,visible=rows.slice(start,start+size)
  prev.disabled=!page;next.disabled=start+size>=rows.length
  count.textContent=rows.length?(start+1)+'–'+(start+visible.length)+' / '+rows.length:'0'
  body.replaceChildren();refs.replaceChildren();scroll.scrollTop=0
  if(!visible.length)make(make(body,'tr'),'td',tr('No entries','Нет записей')).colSpan=4
  for(const r of visible){
   const row=make(body,'tr'),key=make(row,'td')
   action(key,r.key||r.clip||r.id,()=>inspect(r))
   make(key,'small',[kind==='strings'&&r.key?r.id:'',meta(r)].filter(Boolean).join(' · '))
   for(const l of langs){
    const cell=make(row,'td'),area=make(cell,'textarea')
    area.setAttribute('aria-label',r.id+' '+l)
    area.value=values(r)[l]||''
    area.rows=2
    if(kind==='strings'||kind==='dialogue')area.disabled=!catalog.sources.includes((kind==='strings'?2:6)+l)
    const update=()=>{
     cell.classList.toggle('missing',!area.value.trim())
     cell.classList.toggle('changed',changes.get(r.id)?.values[l]!=null)
    }
    area.onfocus=()=>inspect(r)
    area.oninput=()=>{
     const c=changes.get(r.id)||{id:r.id,kind:r.kind,fresh:false,values:{}}
     if(area.value===(base.get(r.id)?.values[l]??''))delete c.values[l]
     else c.values[l]=area.value
     if(c.fresh||Object.keys(c.values).length)changes.set(r.id,c)
     else changes.delete(r.id)
     update();persist();inspect(r)
    }
    update()
   }
  }
  if(visible.length)inspect(visible.find(r=>r.id===focused)||visible[0])
 }
 function create(){
  const dialog=make(panel,'dialog'),form=make(dialog,'form')
  make(form,'strong',labels[kind])
  const field=(title,choices)=>{
   const label=make(form,'label',title)
   const e=choices?make(label,'select'):input(label,title)
   if(choices)for(const [v,t] of choices)e.add(new Option(t,v))
   e.required=true
   return e
  }
  const clips=['_i000',...Array.from({length:7},(_,i)=>'_v00'+i)]
  const key=['strings','mod'].includes(kind)&&field(tr('Key','Ключ'))
  if(key)key.pattern='[a-zA-Z0-9_][a-zA-Z0-9_.\\x2D]{0,99}'
  const owner=kind==='mod'&&field(tr('Mod ID','ID мода'))
  if(owner)owner.pattern='[a-zA-Z0-9][a-zA-Z0-9_\\x2D]{0,63}'
  const group=kind==='strings'&&field(tr('Group','Группа'),groups.entries())
  const npc=kind==='dialogue'&&field('NPC',[...speakers].map(([id,name])=>[id,name+' · '+id]))
  const clip=kind==='subtitles'&&field(tr('Clip','Ролик'),clips.map(c=>[c,c]))
  const start=clip&&field(tr('Start (ms)','Начало (мс)')),end=clip&&field(tr('End (ms)','Конец (мс)'))
  if(clip)for(const x of [start,end]){x.type='number';x.min=0;x.max=359999999}
  const error=make(form,'span')
  action(form,tr('Cancel','Отмена'),()=>dialog.close())
  make(form,'button',tr('Add','Добавить')).type='submit'
  form.onsubmit=e=>{
   e.preventDefault()
   const r={kind,fresh:true,values:{},refs:[]}
   if(key)r.key=key.value
   if(owner){r.owner=owner.value;r.id=r.owner+'/'+r.key}
   else if(clip){
    r.clip=clip.value;r.start=+start.value;r.end=+end.value;r.id=r.clip+':'+r.start
    if(r.end<=r.start){error.textContent=tr('Invalid timing','Проверьте время');return}
   }else{
    if(npc)r.speaker=npc.value
    else r.group=+group.value
    do{r.id=crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8,'0').slice(0,7).toUpperCase()+(npc?'5':'1')}
    while(base.has(r.id)||changes.has(r.id))
   }
   if(base.has(r.id)||changes.has(r.id)||group&&all().some(x=>x.kind===kind&&x.key===r.key)){
    error.textContent=tr('Duplicate key','Ключ уже существует');return
   }
   changes.set(r.id,r);focused=r.id;page=0;search.value='';gaps.checked=false
   persist();render();dialog.close();body.querySelector('textarea:not(:disabled)')?.focus()
  }
  dialog.onclose=()=>dialog.remove()
  dialog.showModal()
 }
 const installed=make(content,'p')
 content.insertBefore(installed,content.querySelector('h2').nextSibling)
 const report=make(content,'p')
 content.insertBefore(report,submit)
 function summary(){
  if(!catalog)return
  const caps=controls.captions,old=caps.value
  const available=langs.filter(l=>all().some(r=>r.kind==='subtitles'&&values(r)[l]?.trim()))
  caps.length=1
  for(const l of available)caps.add(new Option(display(l),l))
  caps.value=available.includes(old)?old:'off'
  const counts={}
  for(const r of changes.values()){
   const l={strings:controls.interface.value,dialogue:controls.dialogue.value||controls.interface.value,subtitles:caps.value}[r.kind]
   if(l&&!r.values[l])counts[r.kind]=(counts[r.kind]||0)+1
  }
  report.textContent=Object.entries(counts).map(([k,n])=>labels[k]+' · '+n+tr(' outside selected language',' вне выбранного языка')).join(' / ')
 }
 content.addEventListener('change',summary)
 open(kind)

 let loading=false
 button.addEventListener('activate',async()=>{
  if(loading)return
  loading=true
  submit.disabled=true
  try{
   const packs=(await request(null)).filter(p=>p.installed)
   installed.textContent=packs.map(p=>p.name).join(' · ')
   for(const [key,select] of Object.entries(controls)){
    const selected=select.value
    select.length=key==='interface'?0:1
    const available=new Set(key==='captions'?[]:['en'])
    for(const pack of packs)if(pack.counts[key])available.add(pack.locale)
    for(const code of available)select.add(new Option(display(code),code))
    if(available.has(selected))select.value=selected
   }
   if(!catalog){
    catalog=await request({op:'catalog'})
    base=new Map(catalog.rows.map(r=>[r.id,r]))
    for(const s of catalog.speakers)speakers.set(s.uid,s.name)
    save.disabled=load.disabled=addRow.disabled=false
    const stored=localStorage.getItem(storage)
    if(stored){
     try{restore(JSON.parse(stored))}
     catch(e){note.textContent=e.message}
    }else note.textContent=catalog.warnings.join(' · ')
    render()
   }
   summary()
   submit.disabled=false
   const count=packs.reduce((n,p)=>n+(p.counts.captions||0),0)
   status.textContent=tr('Installed subtitle files','Установлено файлов субтитров')+' · '+count
  }catch(e){note.textContent=status.textContent=e.message}
  finally{loading=false}
 })
 submit.onclick=async()=>{
  loading=true;submit.disabled=true;status.textContent=tr('Checking files…','Проверка файлов…')
  try{
   const selected=Object.fromEntries(Object.entries(controls).map(([k,s])=>[k,s.value||controls.interface.value]))
   const subtitles={}
   for(const file of picker.files){
    const name=file.name.toLowerCase()
    if(!/^_(v00[0-6]|i000)\.srt$/.test(name) || file.size>524288 || name in subtitles)throw Error(tr('Invalid or duplicate SRT','Проверьте имя и размер SRT')+' · '+file.name)
    subtitles[name]=await file.text()
   }
   const blob=await request({...selected,subtitles:picker.files.length?subtitles:undefined,catalog:draft()})
   const link=document.createElement('a')
   link.href=URL.createObjectURL(blob);link.download='ZanZarah-Local-'+Object.values(selected).join('-')+'.zip'
   link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)
   status.textContent=link.download
  }catch(e){status.textContent=e.message}
  finally{loading=false;submit.disabled=false}
 }
})()
