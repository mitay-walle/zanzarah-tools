'use strict'
const fs=require('node:fs'),path=require('node:path')
const digest=b=>require('node:crypto').createHash('sha256').update(b).digest('hex')
const native=require('./native.js')(require('./commands.json'),require('./language.js'))
// Only bitmap entries in this directory. The PAK also contains a different LOG000.
function bitmaps(root,read){
 const folder=path.join(root,'Resources'),fd=fs.openSync(path.join(folder,'DATA_0.PAK'),'r')
 try{
  let pos=0
  function bytes(size,offset){
   if(size<1||size>16777216)throw Error('Invalid asset size')
   const buf=Buffer.alloc(size)
   if(fs.readSync(fd,buf,0,size,offset)!==size)throw Error('Truncated PAK')
   return buf
  }
  function next(n){const data=bytes(n,pos);pos+=n;return data}
  const word=()=>next(4).readUInt32LE()
  if(word()!==0)throw Error('Unknown PAK version')
  const count=word(),entries=new Map()
  if(count>100000)throw Error('Invalid PAK count')
  for(let i=0;i<count;i++){
   const n=word()
   if(n>1024)throw Error('Invalid PAK path')
   const file=next(n).toString('ascii').toUpperCase(),offset=word(),size=word()-8
   if(file.startsWith('..\\RESOURCES\\BITMAPS\\'))entries.set(path.win32.basename(file),{offset,size})
  }
  return read(name=>{
   const file=path.join(folder,'Bitmaps',name),entry=entries.get(name)
   if(fs.existsSync(file)){
    if(fs.statSync(file).size>16777216)throw Error('Oversized bitmap')
    return fs.readFileSync(file)
   }
   return entry?bytes(entry.size,pos+4+entry.offset):null
  })
 }finally{fs.closeSync(fd)}
}
function itemNames(root){
 const table=id=>fs.readFileSync(path.join(root,native.filename(id)))
 const strings=table(2),items=table(4),names={},byId=new Map()
 const profile=path.join(root,'Configs/Localization/interface.txt')
 const lang=fs.existsSync(profile)?fs.readFileSync(profile,'utf8').trim().toLowerCase():'en'
 const decoder=new TextDecoder(['ru','uk'].includes(lang)?'windows-1251':'windows-1252')
 for(const {uid,cells:[c]} of native.rows(strings))
  if(c?.type===0)byId.set(parseInt(uid,16),decoder.decode(strings.subarray(c.offset,c.offset+c.size-1)))
 for(const {cells:[ref,index]} of native.rows(items)){
  if(ref?.type!==3||ref.size<4||index?.type!==1||index.size!==4)continue
  const label=byId.get(items.readUInt32LE(ref.offset))
  if(label)names[items.readUInt16LE(index.offset+2)]=label
 }
 return names
}
// Slots registered by the game at 0x43661b..0x43687c. Null entries point to fonts.
const slots=[
 [null,null,'FSP000','ITM000','CLS000',null,'LOG000','CLS001'],
 [null,'INF000'],
 [null,'INF000','FSP000','ITM000','CLS000','CLS001'],
 [null,null,'FSP000','ITM000',null,null,'LOG000','CLS001']
]
function catalog(root){
 const sheets={},warnings=[]
 let art=[]
 const manifest=path.join(root,'Resources/Bitmaps/ZUI2.json')
 try{
  if(fs.existsSync(manifest)&&fs.statSync(manifest).size<100000){
   const list=JSON.parse(fs.readFileSync(manifest,'utf8').replace(/^\uFEFF/,''))
   if(Array.isArray(list))art=list
  }
 }catch{warnings.push('Invalid UI Upscale manifest')}
 let items={}
 try{items=itemNames(root)}catch{warnings.push('Item names unavailable')}
 return bitmaps(root,get=>{
  for(const name of new Set(slots.flat().filter(Boolean))){
   try{
    let tex=get(name+'T.BMP'),mask=get(name+'M.BMP'),source=name,scale=1
    if(!tex||tex.toString('ascii',0,2)!=='BM')throw Error()
    const base=mask?[tex,mask]:[tex]
    for(const a of art){
     if(a?.name!==name||![2,3].includes(a.k)||!/^[A-Z]{3}\d{3}$/.test(a.target))continue
     if(a.source?.length!==base.length||!base.every((b,i)=>digest(b)===a.source[i]))continue
     try{
      const hd=base.map((_,i)=>get(a.target+(i?'M':'T')+'.BMP'))
      if(!hd.every((b,i)=>b&&digest(b)===a.outputs?.[i]&&b.readInt32LE(18)===tex.readInt32LE(18)*a.k&&b.readInt32LE(22)===(tex.readInt32LE(22)-1)*a.k+1))continue
      tex=hd[0];mask=hd[1];source=a.target;scale=a.k
      break
     }catch{warnings.push(a.target+' unavailable')}
    }
    sheets[name]={source,scale,texture:tex.toString('base64'),mask:mask?.toString('base64')}
   }catch{warnings.push(name+' unavailable')}
  }
  return {sheets,slots,items,warnings}
 })
}
module.exports={catalog}
