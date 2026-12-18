import { edit,type Entity } from './history'
import { node } from './ui'
import { language,t } from './locale'

type Actor={uid:string;name:string;scenes:string[]}
type Database={tables:Record<number,{rows:{uid:string;row:{cardId:number;name:{uid:string};text:string;init:string[]}}[]}>}
type Draft={lang?:string;changes?:{db:number;uid:string;key:string;value:string[]}[];add?:{db:number;uid:string;values:{name:{uid:string};text:string;internalName:string;init:string[]}}[]}
const catalogs=new Map<string,Promise<Database>>()
export async function actors(kind=8):Promise<Actor[]>{
  const res=await fetch('/script-placements')
  if(!res.ok)throw Error('Scene index unavailable')
  const {types,scenes,names}=await res.json()
  const mod=(window.frameElement as (HTMLIFrameElement & {studioMod?:{id:string}})|null)?.studioMod
  const draft:Draft=JSON.parse(localStorage.getItem('zan.project.'+(mod?.id||'local')+'.database')||'null')||{}
  const lang=draft.lang||language
  if(!catalogs.has(lang))catalogs.set(lang,fetch('/tables/api',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({op:'open',mode:'game',lang})}).then(r=>r.json()))
  const {tables}=await catalogs.get(lang)!
  const texts=new Map(tables[2].rows.map(r=>[r.uid,r.row.text]))
  for(const a of draft.add||[])if(a.db===2)texts.set(a.uid,a.values.text)
  const fairies=new Map(tables[1].rows.map(r=>[String(r.row.cardId>>>16),texts.get(r.row.name.uid)]))
  for(const a of draft.add||[])if(a.db===1)fairies.set('@'+a.uid,texts.get(a.values.name.uid))
  for(const a of draft.add||[])if(a.db===5){
    const deck=a.values.init?.find(line=>line.startsWith('defaultWizForm.'))?.split('.')
    if(!deck)continue
    types[a.uid]=[8];scenes[a.uid]=[]
    names[a.uid]=(fairies.get(deck[1])||deck[1])+' · Lv. '+deck[3]+' · '+a.values.internalName
  }
  for(const {uid,row} of tables[5].rows){
    if(kind===3){
      if(!types[uid]?.includes(3))continue
      names[uid]=[texts.get(row.name.uid),names[uid]].filter(Boolean).join(' · ')
      continue
    }
    if(!types[uid]?.includes(kind))continue
    const lines=draft.changes?.find(c=>c.db===5&&c.uid===uid&&c.key==='init')?.value||row.init
    const deck=lines.flatMap(line=>{
      const [op,a,b,c]=line.split('.')
      if(op!=='wizform'&&op!=='defaultWizForm')return []
      const id=op==='wizform'?b:a
      return [(fairies.get(id)||id)+' · Lv. '+c]
    })
    if(deck.length)names[uid]=deck.slice(0,3).join(', ')+' · '+(names[uid]||uid)
  }
  return Object.keys(types).filter(uid=>types[uid].includes(kind)).map(uid=>({
    uid,name:names?.[uid]||uid,scenes:scenes[uid]
  })).sort((a,b)=>a.name.localeCompare(b.name))
}
export function actorOptions(select:HTMLSelectElement,list:Actor[],uid?:string){
  select.replaceChildren()
  if(uid&&!list.some(a=>a.uid===uid))select.add(new Option(uid,uid))
  for(const a of list)select.add(new Option(a.name+' · '+a.uid+(a.scenes.length?' · '+a.scenes.join(', '):''),a.uid))
  if(uid)select.value=uid
}
export function setRadius(target:Entity,value:number){
  target.components['z-trigger']!.data.radius=value
  const mesh=(target as Entity & {getObject3D(name:string):{scale:{setScalar(n:number):void};geometry:{parameters:{radius:number}}}}).getObject3D('mesh')
  const original=mesh?.geometry.parameters.radius
  if(original)mesh.scale.setScalar(value/original)
}


export function encounterInspector(el:Entity){
  const data=el.components['z-trigger']!.data
  const panel=node('div','encounter-fields')
  const before={params:data.params.map(Number),radius:data.radius}
  const [actor,condition,chance,group]=before.params
  const uid=actor.toString(16).padStart(8,'0').toUpperCase()
  function field(name:string,input:HTMLSelectElement|HTMLInputElement){
    const row=node('label')
    row.append(node('span','',name),input)
    panel.append(row)
    input.onchange=()=>{
      if(!input.reportValidity())return
      const after={params:[parseInt(npc.value,16),Number(mode.value),Number(percent.value),Number(pool.value)],radius:Number(radius.value)}
      edit(el,t(name),before,after,(target,value)=>{
        const trigger=target.components['z-trigger']!.data
        trigger.params=[...value.params]
        setRadius(target,value.radius)
      })
    }
  }
  function numeric(name:string,value:number,min:number,max:number,step='1'){
    const input=node('input')
    input.type='number';input.required=true
    input.min=String(min);input.max=String(max);input.step=step;input.value=String(value)
    field(name,input)
    return input
  }
  const npc=node('select')
  actorOptions(npc,[],uid)
  field('NPC',npc)
  void actors().then(list=>actorOptions(npc,list,uid)).catch(()=>{npc.disabled=true})
  const mode=node('select')
  for(const n of new Set([0,1,2,3,25,condition]))mode.add(new Option(String(n),String(n)))
  mode.value=String(condition)
  field('Condition',mode)
  const percent=numeric('Chance (%)',chance,0,100)
  const pool=numeric('Encounter group',group,0,33)
  const radius=numeric('Radius',data.radius,0.01,10000,'any')
  return panel
}
