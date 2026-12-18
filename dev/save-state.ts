// Read only the scene changes prefix, never inventory, player name or save contents for export.
// Format references: Helco/zzio zzio/Savegame.cs and zzio/GameStateMod.cs.
export const changeKinds = ['Attack trigger disabled','Item removed','NPC state','Trigger disabled',
  'Model removed','Trigger parameters','NPC modifier'] as const
export interface SceneChange { kind:number; id:number; values:number[] }
export interface SaveState { slot:string; location:string; scenes:{name:string;changes:SceneChange[]}[] }
export const maxSaveBytes = 64*1024*1024

function reader(bytes:Uint8Array) {
  const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const decoder = new TextDecoder()
  let offset = 0
  function word() {
    const value = view.getUint32(offset,true)
    offset += 4
    return value
  }
  function string() {
    const size = word()
    if (size>1024 || offset+size>bytes.length) throw Error('Invalid save string')
    const value = decoder.decode(bytes.subarray(offset,offset+size))
    offset += size
    return value.replace(/\0+$/,'')
  }
  if (bytes.length>maxSaveBytes || string()!=='Funatics') throw Error('Invalid save header')
  offset = 28
  string()
  string()
  offset += 8
  string()
  offset += 8
  if (word()!==8) throw Error('Invalid location block')
  const at=offset
  const scene=word()
  const entry=word()
  return {offset:at,scene,entry,word,string}
}

export function saveLocation(bytes:Uint8Array) {
  const {offset,scene,entry}=reader(bytes)
  return {offset,scene,entry}
}

export function readSaveState(slot:string,bytes:Uint8Array):SaveState {
  const {word,string,scene}=reader(bytes)
  const location = 'sc_'+String(scene).padStart(4,'0')
  const count = word()
  if (count>10000) throw Error('Invalid scene count')
  const scenes:SaveState['scenes'] = []
  let remaining = 100000
  for (let i=0;i<count;i++) {
    const name = string().toLowerCase()
    const length = word()
    remaining -= length
    if (remaining<0) throw Error('Invalid change count')
    const changes:SceneChange[] = []
    for (let j=0;j<length;j++) {
      const kind = word()
      if (kind>=changeKinds.length) throw Error('Unknown save record')
      const values = Array.from({length:[1,1,2,1,1,5,2][kind]},word)
      // ChangeNPCState stores the replacement UID before its trigger id.
      const id = kind===2 ? values.pop()! : values.shift()!
      if (kind===6) values[0] |= 0
      changes.push({kind,id,values})
    }
    scenes.push({name,changes})
  }
  return {slot,location,scenes}
}
