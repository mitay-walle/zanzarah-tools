// Shared by the editor and MCP. Pages are data, never executable HTML.
const studioReference=(()=>{
 const events={
  Trigger:'NPC interaction. Set a camera, speak and wait for player input.',
  Init:'Actor setup. Assign the model and configure behaviour before updates.',
  Update:'Repeated NPC behaviour. Check conditions and use the existing movement loop.',
  Defeated:'The NPC lost the fight. Inspect rewards and follow-up dialogue.',
  Victorious:'The NPC won the fight. Check the player defeat path before editing.',
  Item:'Use an item on a fairy. Check the target and modification parameters.'
 }
 function search({pages},query){
  const words=query.toLowerCase().trim().split(/\s+/)
  return Object.keys(pages).map(id=>{
   const name=id.toLowerCase(),body=pages[id].toLowerCase()
   const score=words.reduce((n,w)=>n+(name.endsWith('/'+w+'.md')?10:name.includes(w)?3:body.includes(w)?1:-Infinity),0)
   const start=Math.max(0,body.indexOf(words[0])-45)
   return {id,score,snippet:pages[id].slice(start,start+160)}
  }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score)
 }
 function read({pages,revision},id){
  if(!Object.hasOwn(pages,id))throw Error('Unknown zzdocs page')
  return {id,revision,source:'https://github.com/Helco/zzdocs/blob/'+revision+'/docs/'+id.split('/').map(encodeURIComponent).join('/'),markdown:pages[id]}
 }
 function examples(scripts,L){
  const result=new Map()
  for(const s of scripts){
   const lines=s.source.trim().split('\n')
   if(!lines[0])continue
   if(!result.has(s.type))result.set(s.type,new Map())
   const examples=result.get(s.type)
   for(const line of lines){
    const {entry}=L.parse(line)
    if(!entry)continue
    const old=examples.get(entry.name)
    if(!old||old.source.length>s.source.length)examples.set(entry.name,s)
   }
  }
  return result
 }
 return {events,search,read,examples}
})()
if(typeof module!=='undefined')module.exports=studioReference
