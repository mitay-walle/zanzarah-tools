import type { Entity } from './history'
import { edit } from './history'
import { t } from './locale'
import { node } from './ui'
import { soundPlayer } from './preview'
import { particleStill } from './effect-renderer'
import type { Editor } from './gui'

export type Section='DynamicModels'|'Lights'|'3DSamples_v2'|'Effects'|'Effects_v2'
export type Row={id?:number;type?:string;_unknownInt?:number;position?:number[];fileName?:string;color?:number[];_unknownString?:string;
  _unknownFloat?:number;_unknownInts?:number[];_unknownVector?:number[];_unknownVectors?:number[][]}
export type Spatial={section:Section;row:Row}

export function spatialType(section:Section){
  return section==='DynamicModels'?'dynamic_model':section==='Lights'?'light':section==='3DSamples_v2'?'sound':'effect'
}
export function location(row:Row){
  return row.position??row._unknownVector??row._unknownVectors?.[row.type==='UnknownEffect13'?2:0]
}
export function spatialName({row,section}:Spatial){
  const lights:Record<string,string>={UnknownLight1:'Directional light',UnknownLight128:'Point light',UnknownLight129:'Spot light'}
  const name=section==='DynamicModels'?t('Dynamic model'):row.fileName||row._unknownString||lights[row.type??'']||row.type?.replace('UnknownEffect',t('Effect')+' ')||section
  return t(name)+' · '+row.id
}
function asFloat(value:number){
  const data=new DataView(new ArrayBuffer(4))
  data.setUint32(0,value)
  return data.getFloat32(0)
}
function bits(value:number){
  const data=new DataView(new ArrayBuffer(4))
  data.setFloat32(0,value)
  return data.getUint32(0)
}
export async function resources(frame:Editor,ext:string){
  const files=(await Promise.all(frame.systems.fs.fileSystems.map(m=>m.index()))).flat()
  const entries=new Map<string,string>()
  for(const path of files){
    const base=path.split('/').pop()!
    if(ext==='wav'&&/\/audio\/(music|voices)\//i.test(path))continue
    if(base.toLowerCase().endsWith('.'+ext)&&/^[\w -]+\.[a-z]+$/i.test(base))
      entries.set(base.slice(0,-ext.length-1).toLowerCase(),path)
  }
  return entries
}
export function spatialInspector(el:Entity,frame:Editor){
  const panel=node('div','spatial-fields')
  const {row,section}=el.components['z-spatial']!.data
  function commit(title:string,apply:(next:Row)=>void){
    const current=el.components['z-spatial']!.data.row
    const next=structuredClone(current)
    apply(next)
    edit(el,title,structuredClone(current),next,(target,r)=>{
      const component=target.components['z-spatial']!
      component.data.row=structuredClone(r)
      component.refresh()
    })
  }
  function numeric(title:string,value:number,max:number,change:(r:Row,n:number)=>void,min=0,integer=false){
    const label=node('label','property',title),input=node('input')
    input.type='number';input.min=String(min);input.max=String(max);input.step=integer?'1':'any'
    input.value=String(Number(value.toFixed(5)))
    input.onchange=()=>{
      if(!input.value||!input.reportValidity()){input.value=String(value);return}
      commit(title,r=>change(r,input.valueAsNumber))
    }
    label.append(input);panel.append(label)
  }
  if(section==='Lights'){
    row.color!.forEach((value,i)=>numeric(['Red','Green','Blue','Alpha'][i],value,Math.max(1,value),(r,n)=>r.color![i]=n))
    if(row.type==='UnknownLight128')numeric('Radius',row._unknownFloat!,100000,(r,n)=>r._unknownFloat=n)
    if(row.type==='UnknownLight1')row._unknownVectors![1].forEach((v,i)=>numeric(t('Direction')+' '+'XYZ'[i],v,1,(r,n)=>r._unknownVectors![1][i]=n,-1))
  }
  if(section==='3DSamples_v2'){
    const [near,far,volume,loops]=row._unknownInts!
    numeric('Min distance',asFloat(near),asFloat(far),(r,n)=>r._unknownInts![0]=bits(n))
    numeric('Max distance',asFloat(far),100000,(r,n)=>r._unknownInts![1]=bits(n),asFloat(near))
    numeric('Volume',volume,100,(r,n)=>r._unknownInts![2]=n,0,true)
    numeric('Loop count',loops,4294967295,(r,n)=>r._unknownInts![3]=n,0,true)
  }
  const key=section==='3DSamples_v2'?'fileName':'_unknownString'
  const name=row[key]
  if(name){
    const ext=key==='fileName'?'wav':'ed'
    const select=node('select')
    select.add(new Option(name,name));panel.append(select)
    const preview=node('div')
    panel.append(preview)
    void resources(frame,ext).then(files=>{
      for(const id of [...files.keys()].sort())if(id!==name.toLowerCase())select.add(new Option(id,id))
      function show(id:string){
        preview.replaceChildren()
        const path=files.get(id.toLowerCase())
        if(!path){preview.textContent=t('No matching assets');return}
        if(ext==='wav')preview.append(soundPlayer(path))
        else{
          const canvas=node('canvas')
          canvas.width=canvas.height=192
          preview.append(canvas)
          void Promise.all(frame.systems.fs.fileSystems.map(m=>m.index())).then(all=>particleStill(canvas,path,new Map(all.flat().map(f=>[f.split('/').pop()!.toLowerCase(),f])))).catch(e=>{canvas.replaceWith(String(e))})
        }
      }
      select.onchange=()=>{commit('Resource',r=>r[key]=select.value);show(select.value)}
      show(name)
    }).catch(e=>{preview.textContent=String(e)})
  }
  return panel
}
export function newSpatial(section:Section,name:string):Spatial{
  const vectors=[[0,1,0],[1,0,0],[0,0,0]]
  if(section==='3DSamples_v2')return {section,row:{fileName:name,position:[0,0,0],_unknownVectors:[[0,0,1],[0,1,0]],_unknownInts:[bits(2),bits(10),75,0,3]}}
  if(section==='Lights')return {section,row:{type:'UnknownLight128',color:[1,1,1,1],_unknownVector:[0,0,0],_unknownFloat:8,_unknownInt:3}}
  return {section,row:{type:'UnknownEffect13',_unknownString:name,_unknownVectors:vectors,_unknownInt:1,...(section==='Effects_v2'?{_unknownInts:[2,0,0,0,0]}:{})}}
}
