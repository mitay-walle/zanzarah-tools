'use strict'
// Interpret the subset used by random decks. Never run game code or guess a branch.
function deckRoll(lines,random){
 const labels=new Map(),slots=new Map()
 lines.forEach((s,i)=>{
  if(!s.startsWith('label.'))return
  const id=Number(s.split('.')[1])
  if(labels.has(id))throw Error('Duplicate '+s)
  labels.set(id,i)
 })
 let budget=lines.length*2+10
 for(let i=0;i<lines.length;i++){
  if(!--budget)throw Error('Loop in Init')
  const [op,a,b,c]=lines[i].split('.')
  if(op==='gotoRandomLabel'||op==='goto'){
   const id=op==='goto'?Number(a):Number(b)+Math.floor(random()*Number(a))
   if(!labels.has(id))throw Error('Missing label '+id)
   i=labels.get(id)
  }else if(op==='defaultWizForm'||op==='wizform'){
   const slot=op==='wizform'?a:b
   slots.set(slot,{slot,id:op==='wizform'?b:a,level:c})
  }else if(op==='exit')break
  else if(!['','setModel','label','spell'].includes(op))throw Error('Unsupported Init · '+op)
 }
 return [...slots.values()]
}
function rewardRoll(pool,random,clover){
 const cards=pool.map(s=>{
  const [,count,type,id]=s.split('.')
  if(!/^\d+$/.test(count)||Number(count)>10000||!/^([0123])$/.test(type))throw Error('Invalid '+s)
  let weight=Number(count)
  if(type==='3'&&clover)for(let i=0;i<count;i++)if(random()<.8)weight--
  return {weight,type,id}
 })
 let pick=Math.floor(random()*cards.reduce((n,r)=>n+r.weight,0))
 return cards.find(r=>(pick-=r.weight)<0)
}
if(typeof module!=='undefined')module.exports={deckRoll,rewardRoll}
function npcLines(r,key){return changes.get('5-'+r.uid+'-'+key)?.value??r.row[key]}
function cardNames(n){
 return new Map(state.tables[n].rows.map(r=>[r.created?'@'+r.uid:String(r.row.cardId>>>16),translated(r.row.name?.uid)||r.uid]))
}
function encounterTargets(kind){
 const starters=['155FC724','E132C324','015ABF24']
 return state.tables[5].rows.filter(r=>{
  if(kind==='starter')return starters.includes(r.uid)
  if(kind==='reward'||kind==='trade')return npcLines(r,'trigger').some(s=>s.startsWith(kind==='reward'?'setupGambling.':'tradingItem.'))
  const init=npcLines(r,'init')
  return !starters.includes(r.uid)&&init.some(s=>/^(wizform|defaultWizForm)\./.test(s))&&init.some(s=>s.startsWith('gotoRandomLabel.'))===(kind==='random')
 })
}
async function npcPicker(ui,options,refresh){
 const revision=state.revision
 let locations={}
 try{locations=await (await fetch('/script-placements')).json()}catch{ui.error.textContent='Scene index unavailable'}
 if(!state||revision!==state.revision||busy||dirty()&&options.some(([k])=>k==='starter')){
  ui.form.parentElement.remove()
  message('Database changed. Reopen this action.',true)
  return false
 }
 const targetsFor=encounterTargets
 const t=fairyText,{field,fields:f}=ui
 fairyOptions(field('kind',t('Source','Источник')),options)
 field('scene',t('Scene','Сцена'))
 field('npc','NPC')
 const scenes=locations.scenes||{}
 function update(){
  const all=targetsFor(f.kind.value)
  const scene=f.scene.value,uid=f.npc.value
  const choices=[...new Set(all.flatMap(r=>scenes[r.uid]||[]))].sort()
  fairyOptions(f.scene,[['',t('All scenes','Все сцены')],...choices.map(x=>[x,x])])
  if(choices.includes(scene))f.scene.value=scene
  const targets=all.filter(r=>!f.scene.value||scenes[r.uid]?.includes(f.scene.value))
  fairyOptions(f.npc,targets.map(r=>[r.uid,[translated(r.row.name?.uid),r.row.internalName,r.uid,scenes[r.uid]?.join(', ')].filter(Boolean).join(' · ')]))
  if(targets.some(r=>r.uid===uid))f.npc.value=uid
  refresh()
 }
 f.npc.onchange=refresh
 f.kind.onchange=f.scene.onchange=update
 if(db===5&&selected&&!viewingDecks){
  const choice=options.find(([k])=>targetsFor(k).includes(selected))
  if(choice)f.kind.value=choice[0]
 }
 update()
 if(db===5&&selected&&!viewingDecks&&[...f.npc.options].some(o=>o.value===selected.uid)){f.npc.value=selected.uid;refresh()}
 return true
}
let viewingDecks=false
let sceneIndex={},actorTypes={}
function newOpponent(){
 const template=state.tables[5].rows.find(r=>actorTypes[r.uid]?.includes(8)&&!r.created&&
  ['trigger','update','defeated','victorious'].every(k=>r.row[k]?.join('')==='')&&
  /^defaultWizForm\.\d+\.0\.\d+\n$/.test(r.row.init.join('\n')))
 if(!template)return message(fairyText('No simple wild NPC template','Нет подходящего образца дикого NPC'),true)
 const draft=fairyDraftOrWarn()
 if(!draft)return
 let uid
 do{uid=crypto.randomUUID().slice(0,7).toUpperCase()+'4'}while(state.tables[5].index.has(uid))
 draft.add??=[]
 draft.add.push({db:5,uid,template:template.uid,values:{internalName:'Wild_'+uid,init:template.row.init.slice()}})
 task(async()=>{
  await request('save',draft)
  saveDatabase(draft)
  $('query').value=uid
  page=0;draw()
 })
}
function addDeckTab(){
 const tab=node('button',fairyText('Fairy assignments','Феи NPC'))
 tab.id='deckTab'
 if(localStorage.getItem('zz.language')==='ru')Array.from($('deckKind').options).forEach((o,i)=>o.text=['Стартовые','Команды NPC','Случайные команды','Торговцы','Лотерея'][i])
 tab.onclick=()=>{
  choose(5)
  viewingDecks=true
  $('tabs').querySelector('.selected')?.classList.remove('selected')
  tab.classList.add('selected')
  $('deckKind').hidden=false
  $('newOpponent').onclick=newOpponent
  $('raw').disabled=true
  document.querySelector('main').classList.add('deck-view')
  $('deckKind').onchange=()=>{page=0;draw()}
  draw()
  fetch('/script-placements').then(r=>r.json()).then(data=>{
   sceneIndex=data.scenes;actorTypes=data.types
   if(viewingDecks){
    $('newOpponent').disabled=!Object.keys(actorTypes).length
    for(const row of $('rows').rows)row.cells[0].textContent=(sceneIndex[row.dataset.npc]||[]).join(', ')
   }
  }).catch(()=>message('Scene index unavailable',true))
 }
 $('tabs').append(tab)
}
function drawDecks(){
 const t=fairyText,kind=$('deckKind').value
 $('newOpponent').hidden=kind!=='enemy'
 $('newOpponent').disabled=!Object.keys(actorTypes).length
 const names=cardNames(1),choices=[...names].sort((a,b)=>a[1].localeCompare(b[1]))
 const entries=[]
 for(const npc of encounterTargets(kind)){
  const key=['trade','reward'].includes(kind)?'trigger':'init'
  const lines=npcLines(npc,key)
  const scene=(sceneIndex[npc.uid]||[]).join(', ')
  const name=[translated(npc.row.name?.uid),npc.row.internalName,npc.uid].filter(Boolean).join(' · ')
  if($('only').checked&&!npc.created&&!changes.has('5-'+npc.uid+'-'+key))continue
  const add=(i,id,slot,value)=>entries.push({npc,key,lines,scene,name,i,id,slot,value})
  lines.forEach((s,i)=>{
   const [op,a,b,c]=s.split('.')
   if(op==='wizform')add(i,b,a,c)
   if(op==='defaultWizForm')add(i,a,b,c)
   if(op==='setupGambling'&&b==='2')add(i,c,'',a)
   if(op==='tradingWizform')add(i,b,'',a)
  })
  if(key==='trigger')add(-1,'','','1')
 }
 const byId=new Map(state.tables[1].rows.map(r=>[kind==='trade'?r.uid:r.created?'@'+r.uid:String(r.row.cardId>>>16),r]))
 const search=$('query').value.toLowerCase().trim()
 const filtered=entries.filter(e=>[e.name,e.scene,e.id,translated(byId.get(e.id)?.row.name.uid)].join(' ').toLowerCase().includes(search))
 const start=Math.min(page*pageSize,Math.floor(Math.max(0,filtered.length-1)/pageSize)*pageSize)
 page=start/pageSize
 $('range').textContent=(filtered.length?start+1:0)+'–'+Math.min(start+pageSize,filtered.length)+' / '+filtered.length
 $('prev').disabled=!start;$('next').disabled=start+pageSize>=filtered.length
 $('scale').hidden=true
 const header=node('tr')
 const caption=kind==='trade'?t('Price','Цена'):kind==='reward'?t('Weight','Вес'):t('Level','Уровень')
 for(const name of [t('Scene','Сцена'),'NPC',t('Source','Источник'),t('Slot','Слот'),t('Fairy','Фея'),caption])header.append(node('th',name))
 $('head').replaceChildren(header)
 $('rows').replaceChildren()
 const options=kind==='trade'?[...byId].map(([uid,r])=>[uid,translated(r.row.name.uid)]):choices
 for(const {npc,key,lines,scene,name,i,id,slot,value} of filtered.slice(start,start+pageSize)){
  const tr=node('tr'),link=node('button',i<0?'+ '+key:key+' · '+(i+1))
  tr.dataset.npc=npc.uid
  link.onclick=()=>showRecord(5,npc.uid,key)
  const cell=node('td');cell.append(link)
  const actor=node('td',name);actor.title=name
  const levels=node('input'),fairy=node('select')
  levels.type='number';levels.value=value;levels.required=true
  levels.min=key==='trigger'?'1':'0';levels.max=key==='trigger'?'999':'61'
  levels.disabled=kind==='starter'
  fairyOptions(fairy,[[id,id?(translated(byId.get(id)?.row.name.uid)||id):t('+ Add fairy','+ Добавить фею')]])
  const expand=()=>{
   if(fairy.options.length>1)return
   fairyOptions(fairy,[...(!byId.has(id)?[[id,fairy.options[0].text]]:[]),...options])
   fairy.value=id
  }
  fairy.onfocus=fairy.onpointerdown=expand
  const update=()=>{
   if(!levels.reportValidity()||!fairy.value)return
   try{
    const next=fairy.value
    const edits=[]
    const patch=(field,transform)=>{
     const scriptId='5-'+npc.uid+'-'+(field==='init'?2:1)
     if(JSON.parse(localStorage.getItem('zan.project.'+projectScope)||'[]').some(([s])=>s===scriptId))throw Error('Script IDE · '+scriptId)
     const value=npcLines(npc,field).slice()
     transform(value)
     edits.push({db:5,uid:npc.uid,key:field,expected:npc.row[field],value})
    }
    if(kind==='starter'){
     if(![1,3,7].includes(byId.get(next)?.row.class))throw Error(t('Starting spells require Nature, Water or Stone','Стартовые заклинания требуют природу, воду или камень'))
     patch('trigger',rows=>{
      const j=rows.indexOf('givePlayerCards.1.2.'+id)
      if(j<0||j!==rows.lastIndexOf(rows[j]))throw Error('Check Trigger · '+npc.uid)
      rows[j]='givePlayerCards.1.2.'+next
     })
    }
    patch(key,rows=>{
     if(key==='trigger'){
      const trade=kind==='trade'
      const line=(trade?'tradingWizform.':'setupGambling.')+levels.value+'.'+(trade?'':'2.')+next
      if(i<0)rows.splice(rows.findIndex(s=>s.startsWith(trade?'tradingItem.':'setupGambling.')),0,line)
      else rows[i]=line
     }else{
      const parts=lines[i].split('.')
      parts[parts[0]==='wizform'?2:1]=next
      parts[3]=levels.value
      rows[i]=parts.join('.')
     }
    })
    for(const c of edits){
     const ref='5-'+c.uid+'-'+c.key
     if(JSON.stringify(c.expected)===JSON.stringify(c.value))changes.delete(ref)
     else changes.set(ref,c)
    }
    message('');controls();draw()
   }catch(error){message(error.message,true);fairy.value=id;levels.value=value}
  }
  fairy.onchange=levels.onchange=update
  const pick=node('td'),amount=node('td')
  pick.append(fairy);amount.append(levels)
  if(changes.has('5-'+npc.uid+'-'+key))cell.style.color='var(--accent)'
  tr.append(node('td',scene),actor,cell,node('td',slot),pick,amount)
  $('rows').append(tr)
 }
}
async function openSimulations(){
 const t=fairyText,ui=fairyDialog(t('Simulation','Симуляция')),{field,fields:f}=ui
 const maps=[4,3,1].map(cardNames)
 const result=node('pre'),roll=node('button',t('Roll','Бросок')),many=node('button','× 1000')
 const clover=field('clover',t('Clover','Клевер'),'checkbox')
 function run(count){
  ui.error.textContent=result.textContent=''
  try{
   const npc=state.tables[5].index.get(f.npc.value),reward=f.kind.value==='reward'
   if(!npc)return
   const init=npcLines(npc,'init'),pool=npcLines(npc,'trigger').filter(s=>s.startsWith('setupGambling.'))
   const totals=new Map()
   const hit=key=>totals.set(key,(totals.get(key)||0)+1)
   for(let i=0;i<count;i++){
    if(reward){
     const card=rewardRoll(pool,Math.random,clover.checked)
     hit(!card?t('Empty pool','Пустой набор'):card.type==='3'?t('Blank','Пусто'):['Item','Spell','Fairy'][card.type]+' · '+(maps[card.type].get(card.id)||card.id))
    }else for(const r of deckRoll(init,Math.random))hit('#'+r.slot+' · '+(maps[2].get(r.id)||r.id)+' · Lv. '+r.level)
   }
   result.textContent=[...totals].sort((a,b)=>b[1]-a[1]).map(([k,n])=>(count===1?'':(100*n/count).toFixed(1)+'%   ')+k).join('\n')
  }catch(err){ui.error.textContent=err.message}
 }
 await npcPicker(ui,[['random',t('Enemy team · Init','Феи противника · Init')],['reward',t('Lottery · setupGambling','Лотерея · setupGambling')]],()=>{
  clover.parentNode.hidden=f.kind.value!=='reward';run(1)
 })
 roll.type=many.type='button';roll.onclick=clover.onchange=()=>run(1);many.onclick=()=>run(1000)
 ui.form.append(clover.parentNode,roll,many,result);ui.show()
}
