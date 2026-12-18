'use strict'
const sections=['Lights','3DSamples_v2','Effects','Effects_v2']
function check(ok,msg){if(!ok)throw Error('Scene object: '+msg)}
function records(data,section){
 check(sections.includes(section),'unknown section')
 const marker=Buffer.from('['+section+']')
 const at=data.indexOf(marker)
 check(at>=4&&at===data.lastIndexOf(marker)&&data.readUInt32LE(at-4)===marker.length,'missing or ambiguous '+section)
 const head=data.subarray(0,at+marker.length)
 let p=head.length
 function word(){const n=data.readUInt32LE(p);p+=4;return n}
 const count=word(),rows=new Map(),seen=new Map()
 check(count<=65535,'count')
 for(let i=0;i<count;i++){
  const start=p,id=word(),type=section==='3DSamples_v2'?0:word()
  let name
  function string(){
   const len=word()
   check(len<=4096,'filename length')
   name=data.toString('latin1',p,p+len)
   p+=len
  }
  if(section==='Lights'){
   check([1,128,129].includes(type),'light type')
   p+=20+(type===1?24:type===128?16:28)
  }else if(section==='3DSamples_v2'){
   string();p+=56
  }else{
   const v2=section==='Effects_v2'
   if(v2)p+=20
   check((v2?[1,6,10,11,13]:[1,4,5,6,7,10,13]).includes(type),'effect type')
   if(type===13||type===7)string()
   p+=({4:16,7:12,11:4,13:40})[type]??28
  }
  check(p<=data.length,'truncated '+section)
  const n=seen.get(id)||0
  seen.set(id,n+1)
  rows.set(id+':'+n,{bytes:data.subarray(start,p),name,type})
 }
 const tail=data.subarray(p)
 check(tail[4]===91,'invalid '+section+' boundary')
 return {head,tail,rows}
}
// Only expose the documented fixed-size fields. Keep all links and opaque payloads intact.
const fields=['DynamicModels','WaypointSystem','TextureProperties','Behaviours','Music','AmbientSound']
function slots(data,section){
 check(fields.includes(section),'invalid field section')
 const marker=Buffer.from('['+section+']')
 const at=data.indexOf(marker)
 check(at>=4&&at===data.lastIndexOf(marker)&&data.readUInt32LE(at-4)===marker.length,'ambiguous '+section)
 let p=at+marker.length
 const rows=new Map()
 const word=()=>{const v=data.readUInt32LE(p);p+=4;return v}
 const skipString=()=>{const n=word();p+=n}
 const track=(index,length)=>{
  check(p+length<=data.length,'invalid field')
  rows.set(index+':0',data.subarray(p,p+length))
  p+=length
 }
 if(section==='Music'||section==='AmbientSound')track(0,4)
 else{
  if(section==='WaypointSystem')p+=32
  const count=word()
  check(count<=65535,'invalid field count')
  for(let i=0;i<count;i++){
   switch(section){
    case 'TextureProperties':skipString();track(i,4);break
    case 'Behaviours':track(i,8);break
    case 'DynamicModels':
     p+=12;track(i,12);p+=40
     for(let j=0;j<3;j++){p+=37;skipString();skipString()}
     break
    case 'WaypointSystem':
     p+=8;track(i,12)
     for(let j=0;j<2;j++){const n=word();p+=4*n}
     break
   }
  }
 }
 check(section==='WaypointSystem'||data[p+4]===91,'invalid field boundary '+section)
 return rows
}
function differences(base,data){
 const edits=[]
 for(const section of fields){
  if(!base.includes('['+section+']'))continue
  const previous=slots(base,section)
  for(const [key,bytes] of slots(data,section)){
   if(!bytes.equals(previous.get(key)))edits.push({section,key,record:bytes.toString('hex')})
  }
 }
 for(const section of sections){
  if(!base.includes('['+section+']'))continue
  const old=records(base,section).rows,after=records(data,section).rows
  for(const key of old.keys())if(!after.has(key))edits.push({section,key,record:null})
  for(const [key,row] of after)if(!old.get(key)?.bytes.equals(row.bytes))
   edits.push({section,key,record:row.bytes.toString('hex')})
 }
 return edits
}
function merge(data,changes,report,ordered){
 for(const [section,entries] of changes){
  if(fields.includes(section)){
   data=Buffer.from(data)
   const rows=slots(data,section),owners=new Map()
   for(const {modId,edit:{key,record}} of entries){
    const dest=rows.get(key),prev=owners.get(key)
    check(dest&&typeof record==='string'&&record.length===2*dest.length&&/^[a-f0-9]+$/.test(record),'invalid field')
    check(!prev||(ordered&&prev!==modId),'conflict '+section+' '+key)
    if(prev)report.push(section+' '+key+' '+prev+' -> '+modId)
    owners.set(key,modId)
    const b=Buffer.from(record,'hex'),value=b.readUInt32LE()
    if(section==='TextureProperties')check(value<=19,'footstep')
    if(section==='AmbientSound')check(value<=17,'ambient')
    if(section==='Music')check([0,2,0xcdcdcdcd].includes(value),'music')
    if(section==='Behaviours')check([...rows.values()].some(r=>r.readUInt32LE()===value)&&b.readUInt32LE(4)===dest.readUInt32LE(4),'behaviour')
    if(b.length===12)check([0,4,8].every(i=>Number.isFinite(b.readFloatLE(i))),'position')
    b.copy(dest)
   }
   continue
  }
  const {head,tail,rows}=records(data,section)
  const owners=new Map(),result=new Map(rows)
  for(const {modId,edit:{key,record}} of entries){
   check(typeof key==='string'&&/^(0|[1-9]\d{0,9}):(0|[1-9]\d{0,4})$/.test(key),'invalid key')
   const prev=owners.get(key)
   check(!prev||(ordered&&prev!==modId),'conflict '+section+' '+key)
   if(prev)report.push(section+' '+key+' '+prev+' -> '+modId)
   owners.set(key,modId)
   if(record===null){check(rows.has(key),'missing '+key);result.delete(key);continue}
   check(typeof record==='string'&&record.length<=8500&&/^(?:[a-f0-9]{2})+$/.test(record),'invalid data')
   const bytes=Buffer.from(record,'hex')
   const parsed=records(Buffer.concat([head,Buffer.from([1,0,0,0]),bytes,tail.subarray(0,5)]),section)
   const row=[...parsed.rows.values()][0]
   check(parsed.tail.length===5&&key===(bytes.readUInt32LE(0)+':'+key.split(':')[1])&&(rows.has(key)||key.endsWith(':0')),'ID or length mismatch')
   if(row.name!==undefined&&row.name!==rows.get(key)?.name)
    check(/^[\w -]{1,128}(\.(ed|wav))?$/i.test(row.name),'invalid resource')
   const float=(offset)=>{const v=bytes.readFloatLE(offset);check(Number.isFinite(v),'invalid float');return v}
   if(section==='3DSamples_v2'){
    const offset=bytes.length-56
    for(let i=0;i<36;i+=4)float(offset+i)
    check(float(offset+36)>=0&&float(offset+40)>=float(offset+36)&&bytes.readUInt32LE(offset+44)<=100,'distance or volume')
   }else if(section==='Lights'){
    for(let i=8;i<bytes.length;i+=4)if(i!==24)float(i)
    if(row.type!==1)check(float(28)>=0,'radius')
   }else if(row.type!==11){
    const end=bytes.length-(row.type===13?4:0)
    for(let i=end-(row.type===13?36:[4,7].includes(row.type)?12:24);i<end;i+=4)float(i)
   }
   result.set(key,row)
  }
  check(result.size<=65535,'too many records')
  const count=Buffer.alloc(4);count.writeUInt32LE(result.size)
  data=Buffer.concat([head,count,...Array.from(result.values(),r=>r.bytes),tail])
 }
 return data
}
module.exports={slots,fields,sections,records,differences,merge}
