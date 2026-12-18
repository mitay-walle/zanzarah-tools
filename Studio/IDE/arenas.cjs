'use strict'
const fs=require('node:fs'),path=require('node:path')
function scan(root,split){
 const dir=path.join(root,'Resources','Worlds'),result=[]
 for(const file of fs.readdirSync(dir)){
  const match=/^sd_(\d{4})\.scn$/i.exec(file)
  if(!match)continue
  const id=Number(match[1])
  try{
   const {rows}=split(fs.readFileSync(path.join(dir,file)))
   const exits=[...rows.values()].filter(r=>r.readUInt32LE(24)===45)
   result.push({id,exits:exits.length})
  }catch{result.push({id,exits:null})}
 }
 return result.sort((a,b)=>a.id-b.id)
}
// Record known NPC placements. Unknown placements still need a warning.
function placements(root,split,withScenes=false){
 const scenes={}
 const dir=path.join(root,'Resources','Worlds'),result={}
 for(const file of fs.readdirSync(dir)){
  if(!/^sc_\d{4}\.scn$/i.test(file))continue
  try{
   for(const row of split(fs.readFileSync(path.join(dir,file))).rows.values()){
    const kind=row.readUInt32LE(24)
    if(kind!==3&&kind!==8)continue
    const uid=row.readUInt32LE(28).toString(16).padStart(8,'0').toUpperCase()
    const ids=scenes[uid]??=[]
    const scene=file.slice(0,-4).toLowerCase()
    if(!ids.includes(scene))ids.push(scene)
    const types=result[uid]??=[]
    if(!types.includes(kind))types.push(kind)
   }
  }catch{ /* Partial scene catalog. Never infer safety from a missing row. */ }
 }
 if(!withScenes)return result
 const names={}
 try{
  const npcs=require('./campaign.cjs').unpack(5,fs.readFileSync(path.join(root,'Data/_fb0x05.fbs')))
  for(const uid of Object.keys(result))if(npcs[uid])names[uid]=npcs[uid].internalName
 }catch{ /* Scene references are still useful without the database. */ }
 return {types:result,scenes,names}
}
module.exports={scan,placements}
