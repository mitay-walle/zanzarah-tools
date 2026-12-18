import { edit, type Entity } from './history'
import { node } from './ui'
import { t } from './locale'

const surfaces=['Wood / stone','Snow','Metal','Wood','Grass','Mud','Marble','Road','Mountain stone',
  'Snow / stone','Damped metal','Footbridge','Grass 2','Mud 2','Damped wood','Swamp','Creaky wood','Carpet','Hard soil','Wood 2']
function data(el:Entity){return el.components['z-scene']!.data.scene}
export function environmentInspector(el:Entity){
  const scene=data(el),panel=node('div','spatial-fields')
  function group(title:string){
    const block=node('details')
    block.append(node('summary','',title))
    panel.append(block)
    return block
  }
  function options(label:string,entries:string[],value:number,change:(i:number)=>void){
    const field=node('label','property',label),select=node('select')
    entries.forEach((v,i)=>select.add(new Option(t(v),String(i))))
    select.selectedIndex=value
    select.onchange=()=>change(select.selectedIndex)
    field.append(select)
    return {field,select}
  }
  const audio=group('Environment audio')
  for(const key of ['AmbientSound','Music'] as const){
    const record=scene[key]
    if(!record)continue
    const values=key==='Music'?[0,2,0xcdcdcdcd]:Array.from({length:18},(_,i)=>i)
    const field=options(key,values.map(v=>v===0xcdcdcdcd?'0xCDCDCDCD':String(v)),values.indexOf(record._unknownValue),i=>{
      edit(el,key,record._unknownValue,values[i],(target,n)=>{data(target)[key]!._unknownValue=n})
    })
    audio.append(field.field)
  }
  const textures=scene.TextureProperties?.properties
  if(textures?.length){
    const block=group('Footstep sounds')
    const texture=options('Texture',textures.map(r=>r.fileName),0,i=>surface.select.selectedIndex=textures[i].footstepSound)
    const surface=options('Surface',surfaces,textures[0].footstepSound,value=>{
      const i=texture.select.selectedIndex
      edit(el,'Surface',textures[i].footstepSound,value,(target,n)=>{data(target).TextureProperties!.properties[i].footstepSound=n})
    })
    block.append(texture.field,surface.field)
  }
  const behaviors=scene.Behaviours?.behaviours
  if(behaviors?.length){
    const block=group('Model behaviours')
    const types=[...new Set(behaviors.map(b=>b.type))]
    const model=options('Model',behaviors.map((r,i)=>'#'+r.modelId+' · '+(i+1)),0,i=>type.select.selectedIndex=types.indexOf(behaviors[i].type))
    const type=options('Behaviour',types.map(String),types.indexOf(behaviors[0].type),index=>{
      const i=model.select.selectedIndex
      edit(el,'Behaviour',behaviors[i].type,types[index],(target,n)=>{data(target).Behaviours!.behaviours[i].type=n})
    })
    block.append(model.field,type.field)
  }
  const points=scene.WaypointSystem?._v5
  if(points?.length){
    const block=group('Waypoint graph')
    const fields=node('div')
    const render=(i:number)=>{
      const row=points[i]
      fields.replaceChildren()
      row._unknownVector1.forEach((value,k)=>{
        const label=node('label','property','XYZ'[k]),input=node('input')
        input.type='number';input.step='any';input.value=String(value)
        input.onchange=()=>{
          if(!Number.isFinite(Math.fround(input.valueAsNumber)))return
          edit(el,'Waypoint',row._unknownVector1[k],input.valueAsNumber,(target,n)=>{data(target).WaypointSystem!._v5[i]._unknownVector1[k]=n})
        }
        label.append(input);fields.append(label)
      })
      for(const list of [row._unknownArray1,row._unknownArray2])fields.append(node('small','',list.join(', ')||'—'))
    }
    block.append(options('Waypoint',points.map((_,i)=>'#'+i),0,render).field,fields)
    render(0)
  }
  return panel
}
