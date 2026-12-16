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
function placements(root,split){
 const dir=path.join(root,'Resources','Worlds'),result={}
 for(const file of fs.readdirSync(dir)){
  if(!/^sc_\d{4}\.scn$/i.test(file))continue
  try{
   for(const row of split(fs.readFileSync(path.join(dir,file))).rows.values()){
    const kind=row.readUInt32LE(24)
    if(kind!==3&&kind!==8)continue
    const uid=row.readUInt32LE(28).toString(16).padStart(8,'0').toUpperCase()
    const types=result[uid]??=[]
    if(!types.includes(kind))types.push(kind)
   }
  }catch{ /* Partial scene catalog. Never infer safety from a missing row. */ }
 }
 return result
}
module.exports={scan,placements}
