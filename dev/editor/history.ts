import type { Scene } from 'virtual:zanzarah'

export type Vector = { x: number; y: number; z: number }
export interface Entity extends HTMLElement {
  object3D: { getWorldPosition(): Vector; position: Vector; rotation: Vector; scale: Vector; visible: boolean }
  components: {
    'z-scene'?: { data: { scene: Scene }; getData(): Scene }
    'z-spatial'?: {data:import('./spatial').Spatial; refresh():void}
    'z-trigger'?: {data:import('../triggers').Trigger}
    'z-model'?: Model
    'z-fo-model'?: Model
    'z-world'?: Model
    'z-entity'?: { data: { type: string }; refreshColor():void }
    transformable?: { controls?: { visible:boolean; setMode(mode: string): void } }
  }
  sceneEl: { systems: { selectable: Selection } }
}
interface Model { data: { fileName: string;id?:string }; handleLoadModel(): void }
export interface Selection {
  select(el: Entity): void
  unselect(): void
  getSelectedEntity(): Entity | null
}

type Command = { label: string; undo(): void; redo(): void }

class History extends EventTarget {
  private past: Command[] = []
  private future: Command[] = []
  generation = 0

  get previous() { return this.past.at(-1)?.label }
  get next() { return this.future.at(-1)?.label }
  private changed() { this.dispatchEvent(new Event('change')) }
  reset() {
    this.generation++
    this.past = []
    this.future = []
    this.changed()
  }
  record(command: Command) {
    this.past.push(command)
    if (this.past.length > 150) this.past.shift()
    this.future = []
    this.changed()
  }
  undo() {
    const command = this.past.pop()
    if (!command) return
    command.undo()
    this.future.push(command)
    this.changed()
  }
  redo() {
    const command = this.future.pop()
    if (!command) return
    command.redo()
    this.past.push(command)
    this.changed()
  }
}

export const history = new History()

// A-Frame destroys components on detach. Resolve commands against the newly
// mounted instance on redo, using the original root and scene child order.
let serial = 0
export function openAsset(target: HTMLElement, name: string, create: () => HTMLElement, signal?:AbortSignal,restore=false) {
  const id = 'asset-' + ++serial
  function mount(request?:AbortSignal) {
    const root = create() as Entity
    root.id = id
    root.dataset.asset = name
    if (!restore) root.addEventListener('loaded', () => {
      if (root.isConnected && !request?.aborted) root.sceneEl.systems.selectable.select(root)
    }, { once: true })
    target.appendChild(root)
  }
  mount(signal)
  if (restore) return
  history.record({
    label: 'Open ' + name,
    undo() {
      const root = document.getElementById(id) as Entity
      const selection = root.sceneEl.systems.selectable
      if (root.contains(selection.getSelectedEntity())) selection.unselect()
      target.removeChild(root)
    },
    redo: mount,
  })
}

export function edit<T>(el: Entity, label: string, before: T, after: T,
  apply: (node: Entity, value: T) => void, alreadyApplied = false) {
  if (JSON.stringify(before) === JSON.stringify(after)) return
  const root = el.closest('[data-asset]') as Entity
  const id = root.id
  const path = Array.from(root.querySelectorAll('a-entity')).indexOf(el)
  function change(value: T) {
    const current = document.getElementById(id) as Entity
    const node = path < 0 ? current : current.querySelectorAll<Entity>('a-entity')[path]
    const update = () => {
      apply(node, value)
      node.sceneEl.systems.selectable.select(node)
    }
    if (node.components && node.sceneEl) update()
    else node.addEventListener('loaded', update, { once: true })
  }
  if (!alreadyApplied) apply(el, after)
  history.record({label, undo: () => change(before), redo: () => change(after)})
}

export function transform(el: Entity) {
  const vector = (v: Vector, factor = 1) => [v.x * factor, v.y * factor, v.z * factor]
  const { position, rotation, scale } = el.object3D
  return { position: vector(position), rotation: vector(rotation, 180 / Math.PI), scale: vector(scale) }
}

export function applyTransform(el: Entity, value: ReturnType<typeof transform>) {
  const previous = transform(el)
  for (const key of ['position','rotation','scale'] as const) {
    if (value[key].some((v,i) => v !== previous[key][i])) el.setAttribute(key, value[key].join(' '))
  }
}

export function trackGizmos(scene: HTMLElement) {
  let drag: ReturnType<typeof transform> | undefined
  scene.addEventListener('transform-start', event => { drag = transform(event.target as Entity) })
  scene.addEventListener('transform-end', event => {
    const el = event.target as Entity
    if (drag) edit(el, 'Transform', drag, transform(el), applyTransform, true)
    drag = undefined
  })
}
