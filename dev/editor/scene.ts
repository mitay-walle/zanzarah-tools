import { spatialType } from './spatial'
import type { Entity } from './history'
import { backdropScene, CommonPaths, dom, type Loader, type Scene } from 'virtual:zanzarah'

export function entity(props: Record<string, unknown>, ...children: HTMLElement[]) {
  return dom('a-entity', props, ...children)
}

export function editable(props: Record<string, unknown>) {
  const child = entity({
    selectable: true, transformable: true, 'z-debug': true,
    ...props,
  })
  if ((props['z-trigger'] as {kind?:number})?.kind === 35) child.dataset.lensFlare = ''
  return child
}

type SceneFiles = Loader['sceneEl']['systems']['fs']

export const skies = new WeakMap<HTMLElement,Awaited<ReturnType<typeof backdropScene>>>()

async function previewSky(root:HTMLElement,files:SceneFiles,name?:string) {
  if (!name || !/^[a-z0-9_-]+$/i.test(name)) return
  const url = CommonPaths.BackdropModels+'/'+name.toUpperCase()+'.DFF'
  if (await files.includes({url}) && root.isConnected) skies.set(root,await backdropScene(url))
}

const loading = new WeakMap<HTMLElement,Promise<void>>()

export function previewScene(root:HTMLElement,files:SceneFiles) {
  const running = loading.get(root)
  if (running) return running
  const children = [...root.querySelectorAll<Entity>('[z-world],[z-model],[z-fo-model]')]
  const available = new Map<string,Promise<boolean>>()
  let cursor = 0
  async function worker() {
    while (root.isConnected && cursor < children.length) {
      const child = children[cursor++]
      const c = child.components
      const model = c['z-world'] ?? c['z-model'] ?? c['z-fo-model']
      const name = model?.data.fileName?.toUpperCase()
      const attribute = c['z-world'] ? 'bsp-model' : 'dff-model'
      if (!model || !name || child.hasAttribute(attribute)) continue
      const url = c['z-world'] ? CommonPaths.Worlds+'/'+name+'.BSP' : CommonPaths.StaticModels+'/'+name+'.DFF'
      try {
        if (!available.has(url)) available.set(url,files.includes({url}))
        if (!await available.get(url) || !child.isConnected || child.hasAttribute(attribute)) continue
        // Loaders return before parsing finishes. Hold the slot until the mesh settles.
        await new Promise<void>((resolve,reject) => {
          const events = new AbortController()
          const finish = (event:Event) => {
            if (event.target !== child) return
            events.abort()
            if (event.type === 'model-error') {
              child.removeAttribute(attribute)
              const detail=(event as CustomEvent<{message:string}>).detail
              reject(new Error(detail.message))
            } else resolve()
          }
          for (const type of ['model-loaded','model-error']) child.addEventListener(type,finish,{signal:events.signal})
          try { model.handleLoadModel() } catch (error) { events.abort(); reject(error) }
        })
      } catch (error) {
        if (root.isConnected) root.dispatchEvent(new CustomEvent('asset-error',{bubbles:true,detail:url+' · '+String(error)}))
      }
    }
  }
  const task = Promise.all(Array.from({length:Math.min(6,children.length)},worker))
    .then(() => { loading.delete(root) })
  loading.set(root,task)
  return task
}

export function sceneEntity(scene: Scene,files:SceneFiles) {
  const fileName = scene.Misc.sceneFile
  const origin = scene.SceneOrigin?.origin
  const children: HTMLElement[] = []
  if (origin) children.push(entity({
    selectable: true, position: origin.join(' '), 'z-entity': { type: 'origin', singleton: true },
  }))
  children.push(editable({
    'z-entity': { type: 'world', singleton: true }, 'z-world': { fileName },
  }))
  for (const [type, component, entries] of [
    ['model_v3', 'z-model', scene.Models_v3?.models],
    ['fo_model_v4', 'z-fo-model', scene.FOModels_v4?.models],
    ['trigger', 'z-trigger', scene.Triggers?.triggers],
  ] as const) {
    const seen=new Map<number,number>()
    for (const entry of entries ?? []) {
      const child=editable({ [component]: entry, 'z-entity': { type } })
      const section=type==='trigger'?'Triggers':type==='model_v3'?'Models_v3':type==='fo_model_v4'?'FOModels_v4':''
      if(section && typeof entry.id==='number'){
        const nth=seen.get(entry.id)??0
        child.dataset.mergeKey=section+'/'+entry.id+':'+nth
        seen.set(entry.id,nth+1)
      }
      children.push(child)
    }
  }
  for(const [section,entries] of [
    ['DynamicModels',scene.DynamicModels?.models],['Lights',scene.Lights?.lights],['3DSamples_v2',scene['3DSamples_v2']?.samples],
    ['Effects',scene.Effects?.effects],['Effects_v2',scene.Effects_v2?.effects],
  ] as const){
    const seen=new Map<number,number>()
    for(const [index,row] of (entries??[]).entries()){
      const child=editable({'z-entity':{type:spatialType(section)},'z-spatial':{section,row}})
      const id=section==='DynamicModels'?index:Number(row.id),nth=seen.get(id)??0
      child.dataset.mergeKey=section+'/'+id+':'+nth
      seen.set(id,nth+1)
      children.push(child)
    }
  }
  const root = entity({
    selectable: true, 'z-scene': { scene },
    position: origin ? origin.map(n => -n).join(' ') : '0 0 0',
  }, ...children)
  root.dataset.spatial=''
  root.addEventListener('loaded',() => {
    Promise.all([previewScene(root,files),previewSky(root,files,scene.Backdrop?.fileName)]).catch(error => root.dispatchEvent(new CustomEvent('asset-error',{
      bubbles:true,detail:String(error),
    })))
  },{once:true})
  return root
}
