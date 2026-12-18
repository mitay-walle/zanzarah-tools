import { flareView, flareName } from './flares'
import { sceneState } from './scene-state'
import { gridButton, gridVisible, navigation, type Navigation } from './navigation'
import { describe, option } from './locale'
import { selectionBounds } from 'virtual:zanzarah'
import { layers } from './viewport'
import { Move, Rotate3d, Scaling, Box, Blend, Crosshair, Cloud, Sun, Focus, RotateCcw, Settings, Camera as CameraIcon } from 'lucide'
import { button, icon, node } from './ui'
import type { Entity, Selection, Vector } from './history'
import type { Frame, Camera, Object3D } from './viewport'

interface Point extends Vector {
  set(x: number, y: number, z: number): void
  copy(other: Vector): void
}
interface Lens extends Camera {
  position: Point
  aspect: number
  fov: number
  updateProjectionMatrix(): void
}
interface RenderNode extends Object3D {
  parent: RenderNode | null
  el?: Entity
  visible: boolean
}
interface Engine {
  PerspectiveCamera: new (fov: number, aspect: number, near: number, far: number) => Lens
  OrbitControls: new (camera: Lens, canvas: HTMLCanvasElement) => Navigation & {
    enabled: boolean; enableKeys: boolean; target: Point; update(): void; dispose(): void
  }
  Raycaster: new () => {
    setFromCamera(point: { x:number; y:number }, camera: Lens): void
    intersectObjects(objects: object[], recursive: boolean): {object: RenderNode}[]
  }
}
interface StudioFrame extends Frame {
  canvas: HTMLCanvasElement
  camera: Lens
  object3D: Object3D
  systems: { selectable: Selection }
}

export function cameras(element: HTMLElement) {
  const frame = element as StudioFrame
  const T = (window as Window & typeof globalThis & { THREE: Engine }).THREE
  let active = 'view'
  const views = new Map<string, { drawFlares:ReturnType<typeof flareView>; state:ReturnType<typeof sceneState>; focus:()=>void; canvas: HTMLCanvasElement; lens: Lens; context: CanvasRenderingContext2D | null }>()
  frame.addEventListener('placement-camera',event => {
    const current = views.get(active)
    const view = current?.canvas.clientWidth ? current : [...views.values()].find(v => v.canvas.clientWidth)
    ;(event as CustomEvent).detail.camera = view?.lens ?? frame.camera
  })
  frame.addEventListener('frame-selection',() => {
    const current = views.get(active)
    const view = current?.canvas.clientWidth ? current : [...views.values()].find(v => v.canvas.clientWidth)
    view?.focus()
  })
  const render = frame.effect.render.bind(frame.effect)
  const source = frame.canvas
  const grid = frame.querySelector<Entity>('[grid]')
  const selection = frame.systems.selectable
  let mode = 'translate'
  function transformTools(area:HTMLElement,signal:AbortSignal) {
    const tools = node('div','transform-tools')
    tools.setAttribute('role','toolbar')
    describe(tools,'Transform')
    const choices = [
      ['translate','Move',Move,'KeyW'],['rotate','Rotate',Rotate3d,'KeyE'],['scale','Scale',Scaling,'KeyR'],
    ] as const
    function sync() {
      const controls = selection.getSelectedEntity()?.components.transformable?.controls
      controls?.setMode(mode)
      for (const item of tools.querySelectorAll('button')) {
        item.disabled = !controls
        item.setAttribute('aria-pressed',String(item.dataset.mode === mode))
      }
    }
    for (const [value,label,shape,key] of choices) {
      const item = button(label,shape,() => {
        if (transforming) return
        mode = value
        sync()
        source.focus({preventScroll:true})
      })
      item.dataset.mode = value
      item.setAttribute('aria-keyshortcuts',key.slice(-1))
      tools.append(item)
    }
    area.append(tools)
    sync()
    frame.addEventListener('selection-changed',sync,{signal})
    document.addEventListener('keydown',event => {
      if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
          !area.clientWidth || transforming || document.querySelector('dialog[open],canvas[data-flying]') ||
          event.target instanceof Element && event.target.closest('input,textarea,select,[contenteditable]')) return
      const choice = choices.find(entry => entry[3] === event.code)
      if (!choice) return
      const item = tools.querySelector<HTMLButtonElement>('[data-mode='+choice[0]+']')
      if (!item || item.disabled) return
      event.preventDefault()
      item.click()
    },{signal})
  }
  let transforming = false
  let skipClick = false
  frame.addEventListener('transform-start', () => { transforming = true; skipClick = true })
  frame.addEventListener('transform-end', () => { transforming = false })

  // Only one WebGL context and one simulation tick. Copy each additional
  // camera immediately, leaving the primary view on the original canvas.
  frame.effect.render = (world, camera, destination) => {
    if (destination || frame.is('vr-mode') || world !== frame.object3D) return render(world, camera, destination)
    const visible = [...views.values()].filter(v => v.canvas.clientWidth && v.canvas.clientHeight)
    if (!visible.length) return
    if (grid) grid.object3D.visible = gridVisible()
    const width = Math.max(...visible.map(v => v.canvas.clientWidth))
    const height = Math.max(...visible.map(v => v.canvas.clientHeight))
    if (source.width !== width || source.height !== height) {
      frame.renderer.setPixelRatio(1)
      frame.renderer.setSize(width, height, false)
    }
    for (const {canvas, lens, context,state,drawFlares} of visible.sort((a,b) => Number(a.canvas === source) - Number(b.canvas === source))) {
      const aspect = canvas.clientWidth / canvas.clientHeight
      if (lens.aspect !== aspect) {
        lens.aspect = aspect
        lens.updateProjectionMatrix()
      }
      state.draw(() => {
        render(world,lens)
        drawFlares(lens,selection.getSelectedEntity(),layers.flares && layers.transparent,layers.opaque)
      },selection.getSelectedEntity())
      if (context) {
        if (canvas.width !== canvas.clientWidth) canvas.width = canvas.clientWidth
        if (canvas.height !== canvas.clientHeight) canvas.height = canvas.clientHeight
        context.drawImage(source, 0, 0, canvas.width, canvas.height)
      }
    }
  }

  return function mount(id: string, host: HTMLElement) {
    const primary = id === 'view'
    const canvas = primary ? source : node('canvas')
    const lens = primary ? frame.camera : new T.PerspectiveCamera(55, 1, frame.camera.near, frame.camera.far)
    const toolbar = node('div', 'camera-tools')
    const area = node('div', 'camera-area')
    area.append(canvas)
    host.append(toolbar, area)
    const pose = node('select')
    describe(pose,'Camera angle')
    for (const label of ['Perspective','Front','Top','Right']) pose.add(option(label, label))
    const orbit = new T.OrbitControls(lens, canvas)
    orbit.enableKeys = false
    const reset = () => {
      orbit.target.set(0,0,0)
      if (pose.value === 'Top') lens.position.set(0,14,0.001)
      else if (pose.value === 'Right') lens.position.set(12,0,0)
      else if (pose.value === 'Front') lens.position.set(0,0,12)
      else lens.position.set(8,6,10)
      orbit.update()
    }
    pose.value = primary ? 'Perspective' : 'Top'
    pose.onchange = reset
    reset()

    function focus() {
      const entity = selection.getSelectedEntity()
      if (!entity) return
      if (flareName(entity)) {
        const point = entity.object3D.getWorldPosition()
        orbit.target.set(point.x,point.y,point.z)
        orbit.update()
        return
      }
      const {center:{x,y,z},radius} = selectionBounds(entity.object3D)
      const p = lens.position
      const dx = p.x-orbit.target.x, dy = p.y-orbit.target.y, dz = p.z-orbit.target.z
      const halfAngle = Math.atan(Math.tan(lens.fov*Math.PI/360)*Math.min(1,lens.aspect))
      const distance = Math.max(radius*1.1/Math.sin(halfAngle),radius+lens.near*2)
      const factor = distance / Math.hypot(dx,dy,dz)
      if (![factor,x,y,z].every(Number.isFinite)) return
      p.set(x+dx*factor,y+dy*factor,z+dz*factor)
      orbit.target.set(x,y,z)
      orbit.update()
    }
    const settings = document.getElementById('render-tools')!
    const gear = button('Rendering',Settings,() => {
      const box = gear.getBoundingClientRect()
      state.settings()
      settings.showPopover()
      settings.style.left = Math.max(0,box.right-settings.offsetWidth)+'px'
      settings.style.top = Math.max(0,Math.min(box.bottom+4,window.innerHeight-settings.offsetHeight))+'px'
    })
    gear.className = 'view-settings'
    const toggles = ([
      ['opaque','Opaque',Box],['transparent','Transparent',Blend],['overlay','Helpers',Crosshair],['sky','Skybox',Cloud],['flares','Lens flares',Sun],
    ] as const).map(([key,label,shape]) => {
      const toggle = button(label,shape,() => {
        layers[key] = !layers[key]
        for (const item of document.querySelectorAll('[data-layer='+key+']')) item.setAttribute('aria-pressed',String(layers[key]))
      })
      toggle.dataset.layer = key
      toggle.setAttribute('aria-pressed',String(layers[key]))
      return toggle
    })
    toolbar.append(icon(CameraIcon), pose, node('span','spacer'),...toggles,gridButton(),button('Frame selected', Focus, focus),button('Reset camera',RotateCcw,reset),gear)
    const events = new AbortController()
    const {signal} = events
    const state = sceneState(area,signal)
    host.addEventListener('pointerdown',() => { active = id },{signal})
    host.addEventListener('wheel',() => { active = id },{signal})
    navigation(canvas,orbit,focus,5,signal)
    if (primary) transformTools(area,signal)
    const ray = new T.Raycaster()
    let down: PointerEvent | undefined
    canvas.addEventListener('pointerdown', event => { down = event; skipClick = false },{signal})
    canvas.addEventListener('pointerup', event => {
      if (!down || skipClick || transforming || event.button !== 0 ||
          Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY) > 4) return
      const rect = canvas.getBoundingClientRect()
      ray.setFromCamera({
        x: (event.clientX - rect.left) / rect.width * 2 - 1,
        y: 1 - (event.clientY - rect.top) / rect.height * 2,
      }, lens)
      const roots = [...document.querySelectorAll<Entity>('#target > a-entity')].map(el => el.object3D)
      for (const hit of ray.intersectObjects(roots,true)) {
        let current: RenderNode | null = hit.object
        let entity: Entity | undefined
        let helper = false
        while (current && current.visible) {
          helper ||= !!current.userData.editorOverlay
          if (!entity && current.el?.hasAttribute('selectable')) entity = current.el
          current = current.parent
        }
        if (current || !entity || state.hidden.has(entity) || (helper && !layers.overlay)) continue
        selection.select(entity)
        return
      }
      selection.unselect()
    }, {signal})
    if (primary) {
      frame.addEventListener('transform-start', () => { orbit.enabled = false }, {signal})
      frame.addEventListener('transform-end', () => { orbit.enabled = true }, {signal})
    }
    views.set(id, {drawFlares:flareView(area,element,signal),state,focus,canvas,lens,context:primary ? null : canvas.getContext('2d')})
    return () => {
      events.abort()
      orbit.dispose()
      views.delete(id)
      if (primary) canvas.remove()
    }
  }
}
