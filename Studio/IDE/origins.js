// Match commands in sequence, including repeats. Never attribute a new local
// line to a different mod just because its line number used to match.
function alignOrigins(before,after,owners,fallback){
 const result=after.map(()=>fallback)
 let a=0,b=before.length,c=after.length
 while(a<b&&a<c&&before[a]===after[a]){result[a]=owners[a];a++}
 while(b>a&&c>a&&before[b-1]===after[c-1])result[--c]=owners[--b]
 const w=c-a+1
 if((b-a+1)*w>1500000)return result
 const grid=new Uint32Array((b-a+1)*w)
 for(let i=b-1;i>=a;i--)for(let j=c-1;j>=a;j--){
  const k=(i-a)*w+j-a
  grid[k]=before[i]===after[j]?1+grid[k+w+1]:Math.max(grid[k+w],grid[k+1])
 }
 for(let i=a,j=a;i<b&&j<c;){
  const k=(i-a)*w+j-a
  if(before[i]===after[j])result[j++]=owners[i++]
  else if(grid[k+w]>=grid[k+1])i++
  else j++
 }
 return result
}
function scriptOrigins(row,deployed,edited,local){
 const lines=s=>(Array.isArray(s)?s.join('\n'):s||'').replaceAll('\r','').split('\n')
 const base=lines(row?.expected),src=lines(deployed)
 const owner=row?.active.join(' + ')||''
 const mods=alignOrigins(base,src,base.map(()=>''),owner)
 if(row?.parts?.every(Array.isArray)){
  const inserted=row.parts.flatMap((part,i)=>part.map(cmd=>[cmd,row.active[i]]))
  const indices=mods.flatMap((v,i)=>v?[i]:[])
  if(indices.length===inserted.length&&indices.every((n,i)=>src[n]===inserted[i][0]))
   indices.forEach((n,i)=>mods[n]=inserted[i][1])
 }
 return alignOrigins(src,lines(edited),mods,local)
}
if(typeof module!=='undefined'&&module.exports)module.exports=scriptOrigins
