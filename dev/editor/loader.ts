import { t } from './locale'
import { isImage } from './images'
import { preview } from './preview'
import { AFRAME, readAsset } from 'virtual:zanzarah'
import { history, openAsset } from './history'
import { editable, entity, sceneEntity } from './scene'

function workspace() {
  const target = document.getElementById('target')
  if (!target) throw Error('Missing editor workspace')
  return target
}

AFRAME.registerSystem('loader', {
  init() {
    this.sceneEl.addEventListener('file-selected', event => {
      const { fileName,signal } = (event as CustomEvent<{ fileName: string; signal?:AbortSignal }>).detail
      this.loadFile(fileName,signal).catch(error => {
        this.sceneEl.dispatchEvent(new CustomEvent('asset-error', { detail: String(error) }))
      })
    })
  },
  clear() {
    this.sceneEl.systems.selectable.unselect()
    history.reset()
    const target = workspace()
    while (target.firstChild) target.removeChild(target.firstChild)
  },
  async loadFile(name,signal,restore=false) {
    const generation = history.generation
    const open = (create: () => HTMLElement) => {
      if (!signal?.aborted && generation === history.generation) openAsset(workspace(), name, create,signal,restore)
    }
    const extension = name.split('.').pop()?.toLowerCase()
    switch (extension) {
      case 'obj':
        open(() => entity({ 'obj-model': { obj: name }, transformable: true, selectable: true }))
        break
      case 'mtl': {
        const selected = this.sceneEl.systems.selectable.getSelectedEntity()
        if (!selected?.hasAttribute('obj-model')) return console.warn('Select an OBJ model first')
        // A-Frame extends setAttribute with a component property overload.
        const model = selected as HTMLElement & { setAttribute(key: string, prop: string, value: string): void }
        model.setAttribute('obj-model', 'mtl', name)
        break
      }
      case 'dff': open(() => editable({ 'dff-model': name })); break
      case 'bsp': open(() => editable({ 'bsp-model': name })); break
      case 'aed': {
        const actor = await readAsset(name, 'aed')
        open(() => editable({ 'z-actor': structuredClone(actor) }))
        break
      }
      case 'scn': {
        const scene = await readAsset(name, 'scn')
        open(() => sceneEntity(structuredClone(scene),this.sceneEl.systems.fs))
        break
      }
      default:
        if (isImage(name)) {
          if (!/FNT[0-9]{3}[MT]\.BMP$/i.test(name)) preview(name)
          return
        }
        this.sceneEl.dispatchEvent(new CustomEvent('asset-error', { detail: t('Dependency only') + ' · ' + name }))
    }
  },
})
