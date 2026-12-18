'use strict'
function fairyText(en,ru){return localStorage.getItem('zz.language')==='ru'?ru:en}
function databaseDraft(){
 const add=structuredClone(saved?.add||[]),edits=[]
 for(const c of changes.values()){
  const entry=add.find(a=>a.db===c.db&&a.uid===c.uid)
  if(entry)entry.values[c.key]=structuredClone(c.value)
  else edits.push(c)
 }
 if(!add.length&&!edits.length)return null
 return {lang,revision:state.revision,changes:edits,...(add.length?{add,portraits:{...saved.portraits}}:{})}
}
function mountAddedRows(){
 for(const n of [2,1,5]){
  const t=state.tables[n]
  t.rows=t.rows.filter(r=>{if(!r.created)return true;t.index.delete(r.uid);return false})
  for(const a of saved?.add||[]){
   if(a.db!==n)continue
   const base=t.index.get(a.template)
   if(!base||t.index.has(a.uid))throw Error('Invalid template or duplicate '+a.uid)
   const r={uid:a.uid,created:true,types:base.types,row:{...base.row,...a.values}}
   if(n===1)r.row.cardId=-1
   t.rows.push(r);t.index.set(r.uid,r)
   if(db===n&&selected?.uid===r.uid)selected=r
  }
  $('tabs').children[n-1]?.querySelector('small')?.replaceChildren(String(t.rows.length))
 }
}
function fairyDialog(title,action,submit){
 const dialog=node('dialog','','studio-fairy'),form=node('form'),fields={},error=node('output','','error')
 const close=node('button','×'),heading=node('strong',title)
 close.type='button';close.onclick=()=>dialog.close()
 heading.append(close);form.append(heading);dialog.append(form);document.body.append(dialog)
 dialog.onclose=()=>dialog.remove()
 const field=(id,text,type='select',value='')=>{
  const label=node('label',text),el=node(['select','textarea'].includes(type)?type:'input')
  if(el.tagName==='INPUT')el.type=type
  el.id='fairy-'+id;el.value=value;label.append(el);form.append(label);fields[id]=el
  return el
 }
 const show=()=>{
  form.append(error)
  if(action){
   const save=node('button',action);save.type='submit';save.id='fairy-apply';form.append(save)
   form.onsubmit=async e=>{
    e.preventDefault();if(save.disabled)return
    error.textContent='';save.disabled=close.disabled=true;dialog.oncancel=e=>e.preventDefault()
    try{await submit();dialog.close()}catch(err){error.textContent=err.message}
    finally{save.disabled=close.disabled=false;dialog.oncancel=null}
   }
  }else form.onsubmit=e=>e.preventDefault()
  dialog.showModal()
 }
 return {field,fields,show,form,error}
}
function fairyOptions(el,entries){
 el.replaceChildren(...entries.map(([value,name])=>new Option(name,value)))
}
function fairyDraft(){
 if(dirty())throw Error(fairyText('Save database edits first','Сначала сохраните изменения базы'))
 return databaseDraft()||{lang,revision:state.revision,changes:[]}
}
async function commitFairy(draft,uid){
 await request('save',draft)
 saveDatabase(draft)
 showRecord(1,uid,'name');controls()
}
function openFairy(record){
 const t=fairyText,existing=state.tables[1].rows.filter(r=>!r.created)
 const draft=fairyDraftOrWarn()
 if(!draft)return
 draft.add??=[];draft.portraits??={}
 const original=draft.add.find(a=>a.uid===record?.uid)
 const uid=record?.uid||newUid(0)
 function newUid(suffix){
  let id
  do{id=crypto.randomUUID().slice(0,7).toUpperCase()+suffix}
  while(state.tables[suffix+1].index.has(id)||draft.add.some(a=>a.uid===id))
  return id
 }
 const {field,fields:f,form,show}=fairyDialog(t('Fairy','Фея')+' · '+uid,t('Save to mod','Сохранить в мод'),async()=>{
  const base=source(),row=record?.row||base
  if(![1,3,7].includes(Number(f.class.value))&&draft.changes.some(c=>c.db===5&&['155FC724','E132C324','015ABF24'].includes(c.uid)&&c.value?.includes('givePlayerCards.1.2.@'+uid)))throw Error(t('Starting spells require Nature, Water or Stone','Стартовые заклинания требуют природу, воду или камень'))
  if(!f.name.value.trim()||!f.info.value.trim())throw Error('Name / Description')
  const values={...original?.values,mesh:f.mesh.value}
  for(const k of ['class','hp','speed','jump','critical'])values[k]=Number(f[k].value)
  for(const k of ['name','info']){
   const textUid=record?.row[k].uid||newUid(1)
   values[k]={...base[k],uid:textUid}
   const item=draft.add.find(a=>a.uid===textUid)
   if(item)item.values.text=f[k].value.trim()
   else draft.add.push({db:2,uid:textUid,template:base[k].uid,values:{text:f[k].value.trim(),define:''}})
  }
  if(!record)Object.assign(values,{evolutionId:-1,evolutionLevel:-1})
  if(values.class!==row.class)for(let i=0;i<10;i++){
   let level=row['level'+i]
   for(const shift of [0,4,8])if(((level>>>shift)&15)===row.class)level=(level&~(15<<shift))|(values.class<<shift)
   values['level'+i]=level
  }
  if(original)original.values=values
  else draft.add.push({db:1,uid,template:f.template.value,values})
  await image.decode()
  const canvas=node('canvas');canvas.width=canvas.height=128
  const side=Math.min(image.naturalWidth,image.naturalHeight)
  canvas.getContext('2d').drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,0,0,128,128)
  draft.portraits[uid]=canvas.toDataURL().split(',')[1]
  await commitFairy(draft,uid)
 })
 const source=()=>state.tables[1].index.get(f.template.value).row
 fairyOptions(field('template',t('Template & progression','Образец и развитие')),existing.map(r=>[r.uid,translated(r.row.name.uid)||r.uid]))
 f.template.value=original?.template||(selected&&!selected.created?selected.uid:existing[0].uid)
 f.template.disabled=!!record
 const image=node('img');image.width=image.height=96;form.append(image)
 field('portrait',t('Portrait · PNG','Портрет · PNG'),'file').accept='image/png'
 f.portrait.onchange=()=>{
  const file=f.portrait.files[0]
  if(!file)return
  const reader=new FileReader()
  reader.onload=()=>image.src=reader.result;reader.readAsDataURL(file)
 }
 field('name',t('Name','Имя'),'text').required=true
 field('info',t('Description','Описание'),'textarea').required=true
 fairyOptions(field('mesh',t('Model','Модель')),existing.map(r=>[r.row.mesh,r.row.mesh+' · '+translated(r.row.name.uid)]))
 fairyOptions(field('class',t('Class','Стихия')),[...new Set(existing.map(r=>r.row.class))].sort((a,b)=>a-b).map(n=>[n,className(n)]))
 for(const k of ['hp','speed','jump','critical']){
  const el=field(k,label(k),'number')
  el.min=k==='hp'?1:0;el.max=k==='hp'?65535:Math.max(...existing.map(r=>r.row[k]));el.required=true
 }
 f.template.onchange=()=>{
  const row=record?.row||source()
  for(const k of ['mesh','class','hp','speed','jump','critical'])f[k].value=row[k]
  f.name.value=record?translated(row.name.uid):''
  f.info.value=translated(row.info.uid)
  f.portrait.value=''
  image.src=record?'data:image/png;base64,'+draft.portraits[uid]:'/fairy-portrait/'+f.template.value
 }
 f.template.onchange();show()
}
function fairyDraftOrWarn(){
 try{return fairyDraft()}catch(err){message(err.message,true)}
}
