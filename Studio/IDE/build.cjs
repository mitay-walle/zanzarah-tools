'use strict'
// Packaged as runtime/IDE/build.cjs. Foundation owns the separate runtime compiler.
const fs=require('node:fs'),path=require('node:path')
async function build(input,output,...extra){
 if(!input||!output?.toLowerCase().endsWith('.zip')||extra.length)throw Error('Usage: node build.cjs mod.zan.json output.zip')
 const ide=fs.existsSync(path.join(__dirname,'merge.cjs'))?__dirname:path.join(__dirname,'IDE')
 const {merge,archive}=require(path.join(ide,'merge.cjs'))
 const mod=JSON.parse(fs.readFileSync(input,'utf8').replace(/^\uFEFF/,''))
 mod.modId??=path.basename(input).toLowerCase().replace(/\.(zan|events|mod)\.json$|\.json$/,'')
 mod.release??='1.0.0'
 if(mod.database?.changes?.some(c=>c.expected===undefined))throw Error('Missing original field value')
 if(mod.database)delete mod.database.revision
 if(!/^[a-z0-9][a-z0-9.-]{0,63}$/.test(mod.modId))throw Error('Invalid mod ID')
 const name=mod.modId+'.zan.json'
 const db=require(path.join(ide,'db.cjs'))
 if(Object.keys(mod).every(key=>['version','modId','release','scripts'].includes(key))){
  const base=new Map(db.native.catalog(db.tables).scripts.map(s=>[s.id,s.source.replaceAll('\r','')]))
  if(!mod.scripts?.length||mod.scripts.some(s=>s.expected===undefined||s.expected!==base.get(s.id)))throw Error('Missing or changed script base')
  const files=db.native.compile(db.tables,mod)
  const updated={...db.tables}
  for(const id of [4,5])if(files[db.native.filename(id)])updated[id]=files[db.native.filename(id)]
  const after=new Map(db.native.catalog(updated).scripts.map(s=>[s.id,s.source.replaceAll('\r','')]))
  mod.scripts=mod.scripts.filter(s=>after.get(s.id)!==s.expected).map(({id,source,expected})=>({id,source,expected}))
  if(!mod.scripts.length)throw Error('No changes')
 }else merge(db.root,[{name,mod}])
 const bytes=await archive({[name]:JSON.stringify(mod,null,2)})
 fs.writeFileSync(output,bytes,{flag:'wx'})
}
build(...process.argv.slice(2)).catch(error=>{console.error(error.message);process.exitCode=1})
