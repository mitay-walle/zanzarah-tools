
// Native SCN kinds observed in game worlds. See zzio/scn/TriggerType.cs.
// Collider indices are independent of gameplay kinds. Kind 35 uses the flare editor.
export interface Trigger {
  id:string
  kind:number
  params:number[]
  type:string
  radius:number
}

export const triggerKinds = new Map<number,[string,string]>([
  [0,['Doorway','Travel']],
  [1,['Player start','Travel']],
  [16,['Elevator','Travel']],
  [37,['Rune target','Travel']],
  [45,['Escape','Travel']],
  [3,['NPC spawn','NPCs']],
  [8,['NPC attack position','NPCs']],
  [49,['Temporary NPC','NPCs']],
  [5,['Waypoint','Waypoints']],
  [40,['Animal waypoint','Waypoints']],
  [39,['Animal','Creatures']],
  [42,['Collectible fairy','Creatures']],
  [4,['Camera position','Cameras']],
  [25,['Event camera','Cameras']],
  [13,['Swamp marker','Environment']],
  [14,['River marker','Environment']],
  [28,['Shadow light','Environment']],
  [36,['Fog modifier','Environment']],
  [50,['Effect beam','Environment']],
  [54,['Ceiling','Environment']],
  [29,['Create items','Items']],
  [30,['Item','Items']],
  [44,['Item generator','Items']],
  [10,['Death zone','Interactions']],
  [18,['Sign','Interactions']],
  [26,['Platform','Interactions']],
  [27,['Create platforms','Interactions']],
  [43,['Elemental lock','Interactions']],
  [46,['Jump pad','Interactions']],
  [55,['Heal all fairies','Interactions']],
  [2,['Multiplayer start','Multiplayer']],
  [51,['Observer position','Multiplayer']],
  [52,['Healing pool','Multiplayer']],
  [53,['Mana pool','Multiplayer']],
])

export function triggerReference({kind,params}:Trigger) {
  if (kind === 0) return 'sc_'+String(params[2]).padStart(4,'0')+'.scn'
  if (kind === 3 || kind === 8) return Number(params[0]).toString(16).padStart(8,'0').toUpperCase()
  return ''
}

export function triggerLabel(data:Trigger,translate:(key:string)=>string) {
  const name = triggerKinds.get(data.kind)?.[0]
  const label = name ? translate(name) : translate('Unknown trigger')+' '+data.kind
  const ref = triggerReference(data)
  return label+' #'+data.id+(ref ? ' · '+ref : '')
}
