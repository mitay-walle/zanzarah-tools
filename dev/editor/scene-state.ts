import { changeKinds, maxSaveBytes, readSaveState, type SaveState } from '../save-state'
import type { Entity } from './history'
import { describe, option, t } from './locale'
import { node } from './ui'

const saves = new Map<string,SaveState>()
const updated = new EventTarget()
export function setSaveStates(entries:SaveState[]) {
  saves.clear()
  for (const entry of entries) saves.set(entry.slot,entry)
  updated.dispatchEvent(new Event('reset'))
}

// Each lens has its own mask. Never mutate SCN records, author visibility or history.
export function sceneState(area:HTMLElement,signal:AbortSignal) {
  const badge = node('span','state-badge')
  badge.hidden = true
  area.append(badge)
  let current = ''
  const hidden = new Set<Entity>()
  const rows:string[] = []
  function refresh() {
    hidden.clear()
    rows.length = 0
    const save = saves.get(current)
    badge.hidden = !save
    if (!save) return
    for (const root of document.querySelectorAll<Entity>('#target > [z-scene]')) {
      const name = root.dataset.asset?.split('/').pop()?.replace(/\.scn$/i,'').toLowerCase()
      const changes = save.scenes.find(scene => scene.name===name)?.changes
      if (!changes?.length) continue
      const triggers = new Map<number,Entity>()
      const models = new Map<number,Entity>()
      for (const child of root.querySelectorAll<Entity>('[z-trigger],[z-model]')) {
        const c = child.components
        if (c['z-model']) models.set(Number(c['z-model'].data.id),child)
        if (c['z-trigger']) triggers.set(Number(c['z-trigger'].data.id),child)
      }
      for (const {kind,id,values} of changes) {
        const isModel = kind===1 || kind===4
        const entity = (isModel ? models : triggers).get(id)
        if (entity && (isModel || kind===3 || kind===0)) hidden.add(entity)
        const extra = values.length ? ' → '+values.join(', ') : ''
        rows.push(name+' · '+t(changeKinds[kind])+' #'+id+extra)
      }
    }
    badge.textContent = current+' · '+t('Hidden')+' '+hidden.size
    badge.title = rows.join('\n') || t('No changes in open scenes')
  }
  const observer = new MutationObserver(refresh)
  observer.observe(document.getElementById('target')!,{childList:true})
  signal.addEventListener('abort',() => observer.disconnect(),{once:true})
  updated.addEventListener('reset',() => { current = ''; refresh() },{signal})
  function settings() {
    const host = document.getElementById('scene-state')!
    const label = node('label','row','Scene state')
    const select = node('select')
    describe(select,'Scene state')
    select.add(option('Base scene',''))
    for (const {slot,location} of saves.values()) select.add(new Option(slot+' · '+location,slot))
    select.add(option('Open save…','@open'))
    select.value = current
    label.append(select)
    const details = node('div','state-details')
    function show() {
      refresh()
      details.textContent = current ? rows.join('\n') || t('No changes in open scenes') : ''
    }
    select.onchange = () => {
      if (select.value !== '@open') {
        current = select.value
        show()
        return
      }
      select.value = current
      const input = node('input')
      input.type = 'file'
      input.accept = '.dat'
      input.onchange = async () => {
        const file = input.files?.[0]
        if (!file) return
        try {
          if (file.size>maxSaveBytes) throw Error()
          const bytes = new Uint8Array(await file.arrayBuffer())
          if (signal.aborted || !label.isConnected) return
          let slot = file.name
          for (let i=2;saves.has(slot);i++) slot = file.name+' ('+i+')'
          saves.set(slot,readSaveState(slot,bytes))
          current = slot
          settings()
        } catch { details.textContent = t('Invalid or unsupported save') }
      }
      input.click()
    }
    host.replaceChildren(label,details)
    show()
  }
  function draw(render:()=>void,selected:Entity|null) {
    if (!hidden.size) return render()
    const changed:{visible:boolean}[] = []
    function hide(object:{visible:boolean}) {
      if (object.visible) { changed.push(object); object.visible = false }
    }
    try {
      for (const entity of hidden) hide(entity.object3D)
      const controls = selected?.components.transformable?.controls
      if (controls && selected && hidden.has(selected)) hide(controls)
      render()
    } finally { for (const object of changed) object.visible = true }
  }
  return {settings,draw,hidden}
}
