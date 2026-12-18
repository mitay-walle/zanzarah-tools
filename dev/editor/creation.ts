import { Plus, Sun, Copy, Box, MapPin, PawPrint, UserRound, Camera, Route, Package, Heart, ArrowUp } from 'lucide'
import { CommonPaths, placementPoint } from 'virtual:zanzarah'
import { actorOptions, actors, setRadius } from './encounters'
import { edit, history, type Entity } from './history'
import type { Editor } from './gui'
import { editable } from './scene'
import { t } from './locale'
import { button,node } from './ui'

import { newSpatial, resources, spatialType, location, type Spatial } from './spatial'

type Component='z-spatial'|'z-trigger'|'z-model'|'z-fo-model'
const types={'z-trigger':'trigger','z-model':'model_v3','z-fo-model':'fo_model_v4'}
const sections={'z-trigger':'Triggers','z-model':'Models_v3','z-fo-model':'FOModels_v4'} as const
const fields:Record<number,string[]>={
  3:['NPC UID','NPC modifier'],4:['Camera ID'],5:['Waypoint ID','Waypoint group'],
  25:['Camera ID'],29:[],30:['Item ID'],40:['Waypoint ID','Waypoint group'],46:[],55:[],
}
function nextId(numbers:number[]){
  const used=new Set(numbers)
  let id=Math.max(0,...used)+1
  if(id>0xffffffff){id=1;while(used.has(id))id++}
  return id
}

function insert(root:Entity,component:Component,source:object,label:string,surface:boolean){
  if(!root.isConnected)throw Error(t('Scene unavailable'))
  const event=new CustomEvent<{camera?:object}>('placement-camera',{detail:{},bubbles:true})
  root.dispatchEvent(event)
  if(!event.detail.camera)throw Error(t('No active camera'))
  const spatial=component==='z-spatial'?structuredClone(source) as Spatial:null
  const position=placementPoint(root.object3D,event.detail.camera,surface)
  const ids=Array.from(root.querySelectorAll<Entity>('[z-trigger],[z-model],[z-fo-model]'),el=>
    Number((el.components['z-trigger']??el.components['z-model']??el.components['z-fo-model'])!.data.id))
  if(spatial)for(const obj of root.querySelectorAll<Entity>('[z-spatial]'))ids.push(Number(obj.components['z-spatial']!.data.row.id))
  const id=String(nextId(ids))
  if(spatial){
    spatial.row.id=Number(id)
    const point=location(spatial.row)
    if(point)point.splice(0,3,...position)
  }
  const copy=structuredClone(source) as {type?:string;target?:number[];position?:number[]}
  const original=copy.position
  if(copy.type==='UnknownTrigger0'&&original&&copy.target){
    copy.target=copy.target.map((v,i)=>Number(v)+position[i]-Number(original[i]))
  }
  const data=spatial??{...copy,id,position}
  const sceneId=root.id
  const scene=()=>document.getElementById(sceneId) as Entity
  const mount=()=>{
    const child=editable({'z-entity':{type:component==='z-spatial'?spatialType(spatial!.section):types[component]},[component]:structuredClone(data)}) as Entity
    child.dataset.inserted=id
    child.dataset.mergeKey=(component==='z-spatial'?spatial!.section:sections[component])+'/'+id+':0'
    child.addEventListener('loaded',()=>{
      if(!child.isConnected)return
      child.sceneEl.systems.selectable.select(child)
      if(component==='z-model'||component==='z-fo-model'){
        const model=child.components[component]!
        const url=CommonPaths.StaticModels+'/'+model.data.fileName.toUpperCase()+'.DFF'
        const frame=child.sceneEl as unknown as Editor
        void frame.systems.fs.includes({url}).then(found=>{
          if(found&&child.isConnected&&!child.hasAttribute('dff-model'))model.handleLoadModel()
        })
      }
    },{once:true})
    scene().append(child)
  }
  mount()
  history.record({label:t(label),redo:mount,undo(){
    const parent=scene()
    parent.sceneEl.systems.selectable.select(parent)
    parent.querySelector('[data-inserted="'+id+'"]')?.remove()
  }})
}

function point(kind:number,params:number[],radius?:number){
  return {kind,params,_unknownFlag:0,_unknownString:'',rotation:[0,0,1],
    type:radius?'UnknownTrigger1':'UnknownTrigger2',radius:radius??0}
}
export function addFlare(root:Entity){
  return button('Add lens flare',Sun,()=>insert(root,'z-trigger',point(35,[0,200,200,200]),'Add lens flare',false),true)
}

export function creationMenu(root:Entity,frame:Editor){
  const scene=root.components['z-scene']!.data.scene
  const selected=frame.systems.selectable.getSelectedEntity()
  const dialog=node('dialog','scene-create')
  const heading=node('strong','','Create object')
  const close=node('button','','×')
  close.onclick=()=>dialog.close()
  heading.append(close)
  const search=node('input')
  search.type='search';search.placeholder=t('Search objects')
  const options=node('div','object-options')
  const modes=node('select')
  modes.add(new Option(t('Center of view · 5 m'),'front'))
  modes.add(new Option(t('World surface · center of view'),'surface'))
  const error=node('output')
  const menu=node('div','object-options')
  const choose=node('select')
  choose.size=9
  let choices:[string,string][]=[]
  let pick:((value:string)=>void)|undefined
  const confirm=button('Create object',Plus,()=>{if(choose.selectedIndex>=0)pick?.(choose.value)},true)
  const back=button('Back',Route,()=>{
    pick=undefined;search.value='';search.placeholder=t('Search objects');filter()
  },true)
  function filter(){
    const query=search.value.toLowerCase().trim()
    menu.hidden=!!pick
    choose.hidden=confirm.hidden=back.hidden=!pick
    if(pick){
      choose.replaceChildren(...choices.filter(([,name])=>name.toLowerCase().includes(query)).map(([id,name])=>new Option(name,id)))
      choose.selectedIndex=choose.length?0:-1
      confirm.disabled=!choose.length
    }else for(const el of menu.querySelectorAll('button'))el.hidden=!el.textContent?.toLowerCase().includes(query)
  }
  function select(rows:[string,string][],apply:(value:string)=>void){
    if(!rows.length)throw Error(t('No matching assets'))
    choices=rows;pick=apply;search.value='';search.placeholder=t('Search');filter();search.focus()
  }
  function create(component:Component,data:object,title:string){
    try{
      insert(root,component,data,title,modes.value==='surface')
      dialog.close()
    }catch(err){error.textContent=String(err)}
  }
  function entry(name:string,icon:typeof Plus,run:()=>void|Promise<void>){
    const action=button(name,icon,()=>{
      error.textContent=''
      menu.inert=true
      void Promise.resolve().then(run).catch(err=>{error.textContent=String(err)}).finally(()=>{menu.inert=false})
    },true)
    menu.append(action)
  }
  if(selected&&root.contains(selected)){
    for(const key of ['z-model','z-fo-model','z-trigger','z-spatial'] as const){
      const source=selected.components[key]
      if(key==='z-spatial'&&selected.components[key]?.data.section==='DynamicModels')continue
      if(source)entry('Copy selected object',Copy,()=>create(key,source.data,'Copy selected object'))
    }
  }
  for(const key of ['z-model','z-fo-model'] as const){
    const models=scene[sections[key]]?.models
    if(!models?.length)continue
    const title=key==='z-model'?'Static model':'FO model'
    entry(title,Box,async()=>{
      const files=await Promise.all(frame.systems.fs.fileSystems.map(m=>m.index()))
      const names=new Set(models.map(r=>String(r.fileName)))
      for(const path of files.flat()){
        const match=/(?:^|\/)models\/models\/([\w-]+)\.dff$/i.exec(path)
        if(match)names.add(match[1])
      }
      select([...names].sort().map(name=>[name,name]),fileName=>{
        const template=models.find(m=>m.fileName===fileName)??models[0]
        create(key,{...template,fileName},title)
      })
    })
  }
  if(scene.Lights)entry('Point light',Sun,()=>create('z-spatial',newSpatial('Lights',''),'Point light'))
  for(const [section,label,ext,icon] of [
    ['3DSamples_v2','3D sound','wav',Package],
    [scene.Effects_v2?'Effects_v2':'Effects','Scene effect','ed',Sun],
  ] as const){
    if(!scene[section])continue
    entry(label,icon,async()=>{
      const files=await resources(frame,ext)
      select([...files.keys()].sort().map(id=>[id,id]),name=>create('z-spatial',newSpatial(section,name),label))
    })
  }
  if(scene.Triggers){
    for(const kind of [3,8]){
      const title=kind===8?'Add encounter':'NPC spawn'
      entry(title,kind===8?PawPrint:UserRound,async()=>{
        const list=node('select')
        actorOptions(list,await actors(kind))
        select(Array.from(list.options,o=>[o.value,o.text]),uid=>
          create('z-trigger',kind===8?point(8,[parseInt(uid,16),0,100,0],5):point(3,[parseInt(uid,16),0,0,0]),title))
      })
    }
    entry('Item',Package,async()=>{
      const res=await fetch('/tables/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'open',mode:'game',lang:localStorage.getItem('zz.language')==='ru'?'ru':'en'})})
      const {tables}=await res.json()
      const names=new Map(tables[2].rows.map((r:{uid:string;row:{text:string}})=>[r.uid,r.row.text]))
      select(tables[4].rows.map(({row}:{row:{cardId:number;name:{uid:string}}})=>{
        const id=String(row.cardId>>>16)
        return [id,(names.get(row.name.uid)||row.name.uid)+' · '+id]
      }),id=>create('z-trigger',point(30,[Number(id),0,0,0]),'Item'))
    })
    for(const [kind,title,icon,radius] of [[5,'Waypoint',Route,0],[40,'Animal waypoint',Route,0],
      [4,'Camera position',Camera,0],[25,'Event camera',Camera,0],[46,'Jump pad',ArrowUp,1],
      [29,'Create items',Package,1.25],[55,'Heal all fairies',Heart,5],[35,'Lens flare',Sun,0]] as const){
      entry(title,icon,()=>{
        const rows=Array.from(root.querySelectorAll<Entity>('[z-trigger]'),child=>child.components['z-trigger']!.data)
        const ref=kind===4||kind===5?nextId(rows.filter(r=>r.kind===kind).map(r=>Number(r.params[0]))):0
        create('z-trigger',point(kind,kind===35?[0,200,200,200]:[ref,0,0,0],radius),title)
      })
    }
  }
  choose.ondblclick=()=>confirm.click()
  search.oninput=filter
  dialog.onkeydown=event=>{
    if(event.key==='Enter'&&(event.target===search||event.target===choose)){
      event.preventDefault()
      if(pick)confirm.click()
      else menu.querySelector<HTMLButtonElement>('button:not([hidden])')?.click()
    }
    event.stopPropagation()
  }
  options.append(back,choose,confirm)
  dialog.append(heading,modes,search,menu,options,error)
  dialog.onclose=()=>dialog.remove()
  document.body.append(dialog);filter();dialog.showModal();search.focus()
}
export function creationButton(frame:Editor,scene:()=>Entity|null,show=false){
  return button('Create object',show?MapPin:Plus,()=>{
    const target=scene()
    if(target)creationMenu(target,frame)
  },show)
}
export function triggerFields(el:Entity){
  const data=el.components['z-trigger']!.data
  const names=fields[data.kind]
  if(!names)return
  const panel=node('div','encounter-fields')
  function input(title:string,value:number,index:number){
    const label=node('label')
    const field=node('input')
    field.type='number';field.required=true;field.min=index<0?'0.01':'0';field.max=index<0?'10000':'4294967295'
    field.step=index<0?'any':'1';field.value=String(value)
    field.onchange=()=>{
      if(!field.reportValidity())return
      edit(el,t(title),value,Number(field.value),(target,next)=>{
        const trigger=target.components['z-trigger']!.data
        if(index>=0)trigger.params[index]=next
        else setRadius(target,next)
      })
    }
    label.append(node('span','',title),field);panel.append(label)
  }
  names.forEach((name,i)=>input(name,Number(data.params[i]),i))
  if(data.type==='UnknownTrigger1')input('Radius',data.radius,-1)
  if(data.kind===30)panel.append(node('small','','Item placement uses a CreateItems trigger.'))
  return panel
}

