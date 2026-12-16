'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const native=require('./native.js')(require('./commands.json'),require('./language.js'))
const {fields,names,event}=require('./campaign.cjs')
const {patch}=require('./tables.cjs')
const packs=require('./language-assets.json')
const langs=['en','ru','uk']
const hex=n=>n.toString(16).padStart(8,'0').toUpperCase()
const hash=b=>crypto.createHash('sha256').update(b).digest('hex')
const ownerOK=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(s)&&!/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s)
const keyOK=s=>typeof s==='string'&&/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,99}$/.test(s)&&!Object.hasOwn(Object.prototype,s)
const json=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''))
function load(root,staging){
 const tables={},rows=new Map(),speakers=[],warnings=[]
 function row(id,info){
  if(!rows.has(id))rows.set(id,{id,...info,values:{},refs:[]})
  return rows.get(id)
 }
 function table(db,lang,data){
  const decode=new TextDecoder(lang==='en'?'windows-1252':'windows-1251')
  for(const {uid,cells:[text,num,key]} of native.rows(data)){
   const value=data.readUInt32LE(num.offset)
   const r=row(uid,db===2?{kind:'strings',group:value,key:key.text}:{kind:'dialogue',speaker:hex(value)})
   r.values[lang]=decode.decode(data.subarray(text.offset,text.offset+text.size-1))
  }
  tables[db+lang]=data
 }
 const manifest=path.join(root,'vortex.deployment.root.json')
 const deployed=fs.existsSync(manifest)?json(manifest).files:[]
 for(const db of [2,6]){
  const name=native.filename(db),file=path.join(root,name),backup=file+'.vortex_backup'
  if(fs.existsSync(backup))table(db,'en',fs.readFileSync(backup))
  else if(fs.existsSync(file)&&!deployed.some(f=>f.relPath.replaceAll('\\','/').toLowerCase()===name.toLowerCase()))table(db,'en',fs.readFileSync(file))
  else warnings.push('Missing original '+name)
 }
 for(const [owner,{locale,files}] of Object.entries(packs)){
  if(!fs.existsSync(path.join(staging,owner)))continue
  for(const file of files){
   const db=[2,6].find(i=>native.filename(i)===file.path)
   if(!db&&!file.path.endsWith('.zsub'))continue
   const src=path.join(staging,owner,file.path)
   const data=fs.existsSync(src)&&fs.readFileSync(src)
   if(!data||hash(data)!==file.sha256){warnings.push('Source changed · '+file.path);continue}
   if(db)table(db,locale,data)
   else for(const line of data.toString('utf8').trim().split(/\r?\n/)){
    const [a,b,text]=line.split('\t'),clip=path.basename(src,'.zsub')
    row(clip+':'+a,{kind:'subtitles',clip,start:+a,end:+b}).values[locale]=text
   }
  }
 }
 for(const db of [1,3,4,5]){
  const file=path.join(root,native.filename(db))
  if(!fs.existsSync(file))continue
  const b=fs.readFileSync(file)
  for(const {uid,cells} of native.rows(b)){
   const name=db===5?cells[6].text:uid
   if(db===5)speakers.push({uid,name})
   for(const [j,c] of cells.entries()){
    const ids=c.type===3?[hex(b.readUInt32LE(c.offset))]:event(db,j)?c.text.match(/\b[0-9a-f]{8}\b/gi)||[]:[]
    for(const id of new Set(ids))rows.get(id.toUpperCase())?.refs.push(names[db]+' · '+name+' / '+fields[db][j])
   }
  }
 }
 const dir=path.join(root,'Configs/Localization')
 for(const owner of fs.existsSync(dir)?fs.readdirSync(dir).filter(ownerOK):[]){
  for(const lang of langs){
   const file=path.join(dir,owner,lang+'.json')
   if(!fs.existsSync(file))continue
   for(const [key,value] of Object.entries(json(file))){
    if(typeof value!=='string')throw Error('Invalid catalog '+owner+'/'+key)
    row(owner+'/'+key,{kind:'mod',owner,key}).values[lang]=value
   }
  }
 }
 const settings=path.join(root,'Configs/ZanUI/Settings')
 for(const file of fs.existsSync(settings)?fs.readdirSync(settings).filter(f=>f.endsWith('.json')):[]){
  const owner=file.slice(0,-5),items=json(path.join(settings,file))
  if(Array.isArray(items))for(const item of items)rows.get(owner+'/'+item.id)?.refs.push('Settings / '+file)
 }
 const catalog={rows:[...rows.values()],speakers,warnings,sources:Object.keys(tables)}
 catalog.revision=hash(JSON.stringify(catalog))
 return {catalog,tables,rows}
}
function word(n){const b=Buffer.alloc(4);b.writeUInt32LE(n);return b}
function writeTable(db,base,entries,lang){
 if(!base)throw Error('Missing source table '+db+' / '+lang)
 const added=[],changes=[]
 for(const r of entries){
  if(r.fresh){
   const key=Buffer.from((db===2?r.key:'')+'\0','ascii')
   added.push(Buffer.concat([word(parseInt(r.id,16)),word(3),word(0),word(0),word(1),Buffer.alloc(1),
    word(1),word(db===2?1:29),word(4),word(db===2?r.group:parseInt(r.speaker,16)),
    word(0),word(db===2?2:30),word(key.length),key]))
  }
  changes.push({db,uid:r.id,key:'text',value:r.values[lang]})
 }
 const data=Buffer.concat([word(base.readUInt32LE()+added.length),base.subarray(4),...added])
 return Buffer.from(patch({[db]:data},changes,lang==='uk'?'ru':lang)[native.filename(db)],'base64')
}
function build(root,staging,profile,draft,custom){
 const {catalog,tables,rows}=load(root,staging)
 if(draft.revision!==catalog.revision)throw Error('Localization sources changed. Reload before building.')
 const seen=new Set(),mods=new Set(),edits={2:[],6:[]},clips=new Map()
 for(const change of draft.changes){
  const {id,kind,values,key,owner,speaker,group,clip,start,end}=change
  const old=rows.get(id),db=kind==='strings'?2:6
  if(typeof id!=='string'||typeof change.fresh!=='boolean'||seen.has(id)||!!old===!!change.fresh||old&&old.kind!==kind)throw Error('Duplicate or unknown key '+id)
  seen.add(id)
  if(!old){
   if(kind==='mod'){
    if(!ownerOK(owner)||!keyOK(key)||id!==owner+'/'+key||[...rows.values()].some(r=>r.owner&&r.owner!==owner&&r.owner.toLowerCase()===owner.toLowerCase()))throw Error('Invalid mod or key')
   }else if(kind==='subtitles'){
    if(!/^_(i000|v00[0-6])$/.test(clip)||!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<=start||end>=360000000||id!==clip+':'+start)throw Error('Invalid subtitle timing')
   }else if(!/^[A-F0-9]{7}$/.test(id.slice(0,-1))||!id.endsWith(db===2?'1':'5')||
    !(db===2?keyOK(key)&&Number.isInteger(group)&&group>=0&&group<=15&&![...rows.values()].some(r=>r.kind===kind&&r.key===key):
     kind==='dialogue'&&catalog.speakers.some(s=>s.uid===speaker)))throw Error('Invalid or duplicate entry '+id)
  }
  const r=old||{id,kind,values:{},fresh:true,...(kind==='mod'?{key,owner}:kind==='subtitles'?{clip,start,end}:{key,speaker,group})}
  for(const [lang,value] of Object.entries(values)){
   if(!langs.includes(lang)||typeof value!=='string'||!value.trim()||value.includes('\0'))throw Error('Invalid translation '+id)
   if(kind==='mod'&&value.length>64)throw Error('Maximum label length is 64 · '+id)
  }
  if(!Object.keys(values).length)throw Error('Enter a translation · '+id)
  Object.assign(r.values,values)
  rows.set(id,r)
  if(kind==='mod'){
   if(!r.values.en)throw Error('English fallback required · '+id)
   const tokens=v=>(v.match(/\{[^{}]+\}|%[sd]/g)||[]).sort().join('|')
   if(Object.values(r.values).some(v=>tokens(v)!==tokens(r.values.en)))throw Error('Placeholder mismatch · '+id)
   mods.add(r.owner)
  }else if(kind!=='subtitles'){
   const lang=db===2?profile.interface:profile.dialogue
   if(!old&&!values[lang])throw Error('Missing '+lang+' · '+id)
   if(values[lang])edits[db].push(r)
  }
 }
 for(const db of [2,6])if(edits[db].length){
  const lang=db===2?profile.interface:profile.dialogue
  custom.set(native.filename(db),writeTable(db,tables[db+lang],edits[db],lang))
 }
 for(const owner of mods)for(const lang of langs){
  const pairs=[...rows.values()].filter(r=>r.owner===owner&&r.values[lang]!=null).map(r=>[r.key,r.values[lang]])
  if(pairs.length)custom.set('Configs/Localization/'+owner+'/'+lang+'.json',JSON.stringify(Object.fromEntries(pairs),null,2))
 }
 for(const r of rows.values())if(r.kind==='subtitles'&&r.values[profile.captions]){
  if(!clips.has(r.clip))clips.set(r.clip,[])
  clips.get(r.clip).push(r)
 }
 if(profile.captions!=='off'&&!clips.size&&!customHasSubs(custom))throw Error('No subtitles for '+profile.captions)
 for(const [clip,list] of clips){
  const name='Resources/Videos/'+clip+'.zsub'
  if(profile.captions==='ru'&&!list.some(r=>seen.has(r.id)))continue
  if(custom.has(name)){
   if(list.some(r=>seen.has(r.id)))throw Error('Both SRT and table edits for '+clip)
   continue
  }
  let last=0,text=''
  for(const {start,end,values} of list.sort((a,b)=>a.start-b.start)){
   const label=values[profile.captions]
   if(start<last||end<=start||label.length>240||/[\x00-\x1f\uFFFD]/.test(label))throw Error('Overlapping or invalid subtitle · '+clip+' '+start)
   text+=start+'\t'+end+'\t'+label+'\n';last=end
  }
  if(Buffer.byteLength(text)>524288)throw Error('Subtitles too large')
  custom.set(name,text)
 }
}
function customHasSubs(custom){return [...custom.keys()].some(n=>n.endsWith('.zsub'))}
module.exports={read:(root,staging)=>load(root,staging).catalog,build,writeTable}
