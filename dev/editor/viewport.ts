import { skies } from './scene'
import { activeScene, type Editor } from './gui'

export const layers = {opaque:true,transparent:true,overlay:true,sky:true,flares:true}

const vertexShader = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0., 1.);
}`

const fragmentShader = `
precision highp float;
varying vec2 vUv;
uniform sampler2D sceneDepth;
uniform float zNear, zFar, distanceLimit;
void main() {
  float z = texture2D(sceneDepth, vUv).r;
  float metres = zNear * zFar / (zFar - z * (zFar - zNear));
  float d = clamp(metres / distanceLimit, 0., 1.);
  gl_FragColor = vec4(vec3(1. - d), 1.);
}`

interface Material {
  visible: boolean
  transparent: boolean
  depthWrite: boolean
  depthFunc: number
  editorUnlit?: boolean
  vertexColors?: number
  needsUpdate: boolean
  opacity: number
  materials?: Material[]
}
export interface Object3D {
  children: Object3D[]
  userData: { editorOverlay?: boolean; editorGizmo?: boolean; editorGrid?: boolean }
  layers: { mask: number }
  material?: Material
}
export interface Camera { near: number; far: number; layers: { mask: number } }
interface Target {
  texture: { generateMipmaps: boolean }
  depthTexture: object
  setSize(width: number, height: number): void
  dispose(): void
}
interface Renderer {
  setPixelRatio(value: number): void
  setSize(width: number, height: number, updateStyle: boolean): void
  getContext(): WebGLRenderingContext
  autoClear: boolean
  sortObjects: boolean
  clearDepth(): void
  render(world: Object3D, camera: Camera, target?: Target | null): void
}
export interface Frame extends HTMLElement {
  renderer: Renderer
  effect: { render(world: Object3D, camera: Camera, target?: Target | null): void }
  is(state: string): boolean
}
interface Three {
  LinearFilter: number
  GreaterDepth: number
  WebGLRenderTarget: new (width: number, height: number, options: object) => Target
  DepthTexture: new (width: number, height: number) => object
  Scene: new () => Object3D & { add(mesh: object): void }
  OrthographicCamera: new (...args: number[]) => Camera
  PlaneBufferGeometry: new (width: number, height: number) => { dispose(): void }
  RawShaderMaterial: new (params: object) => { dispose(): void }
  Mesh: new (geometry: object, material: object) => { material: { dispose(): void } }
}

function control<T extends HTMLElement>(id: string) {
  const el = document.getElementById(id)
  if (!el) throw Error('Missing viewport control ' + id)
  return el as T
}

export function setupViewport(element: HTMLElement) {
  const frame = element as Frame
  const { renderer, effect } = frame
  const { THREE } = (window as Window & typeof globalThis & { AFRAME: { THREE: Three } }).AFRAME
  const gl = renderer.getContext()
  const background = frame.querySelector<HTMLElement & {object3D:{visible:boolean}}>('a-sky')
  const view = control<HTMLSelectElement>('view')
  const range = control<HTMLInputElement>('range')
  const hasDepth = Boolean(gl.getExtension('WEBGL_depth_texture')) ||
    (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext)
  const target = new THREE.WebGLRenderTarget(1, 1, {
    stencilBuffer: false, minFilter: THREE.LinearFilter,
    depthTexture: hasDepth ? new THREE.DepthTexture(1, 1) : null,
  })
  target.texture.generateMipmaps = false
  const uniforms = {
    sceneDepth: { value: target.depthTexture },
    zNear: { value: 0 }, zFar: { value: 0 }, distanceLimit: { value: 30 },
  }
  const screen = new THREE.Scene()
  const camera2D = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const geometry = new THREE.PlaneBufferGeometry(2, 2)
  const quad = new THREE.Mesh(geometry,new THREE.RawShaderMaterial({
    uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false,
  }))
  screen.add(quad)
  view.querySelector<HTMLOptionElement>('[value=depth]')!.disabled = !hasDepth
  range.oninput = () => { control<HTMLOutputElement>('distance').value = range.value + ' m' }

  // Use Three's native opaque and back-to-front transparent queues. Only
  // opaque fragments write scene depth. Reserve a camera bit for editor UI.
  const uiBit = 1 << 30
  const gizmoBit = 1 << 29
  const gridBit = 1 << 28
  const baked = new WeakMap<Material,number>()
  const markers = new Set<Material>()
  let helperLayers = 0
  const masks = new Map<Object3D, number>()
  const hidden = new Set<Material>()
  const depthWriters = new Set<Material>()
  function prepare(object: Object3D, parentLayer: number) {
    const data = object.userData
    const helper = parentLayer || (data.editorGizmo ? gizmoBit : data.editorGrid ? gridBit : data.editorOverlay ? uiBit : 0)
    if (helper) {
      masks.set(object, object.layers.mask)
      object.layers.mask = helper
      helperLayers |= helper
      if (helper === gizmoBit && object.material) {
        const material = object.material
        if (material.depthWrite) {
          depthWriters.add(material)
          material.depthWrite = false
        }
        markers.add(material)
      }
    } else if (object.material) {
      for (const item of object.material.materials ?? [object.material]) {
        const unlit = view.value === 'unlit' || item.editorUnlit
        if (unlit && item.vertexColors) {
          baked.set(item,item.vertexColors)
          item.vertexColors = 0
          item.needsUpdate = true
        } else if (!unlit && baked.has(item)) {
          item.vertexColors = baked.get(item)!
          baked.delete(item)
          item.needsUpdate = true
        }
        if (item.visible && !(item.transparent ? layers.transparent : layers.opaque)) {
          hidden.add(item)
          item.visible = false
        }
        if (item.transparent && item.depthWrite) {
          depthWriters.add(item)
          item.depthWrite = false
        }
      }
    }
    for (const child of object.children) prepare(child, helper)
  }

  window.addEventListener('pagehide', event => {
    if (event.persisted) return
    target.dispose()
    geometry.dispose()
    quad.material.dispose()
  }, { once: true })
  const original = effect.render.bind(effect)
  effect.render = (world, camera, destination) => {
    if (destination || frame.is('vr-mode')) return original(world, camera, destination)
    const { autoClear, sortObjects } = renderer
    const mask = camera.layers.mask
    try {
      helperLayers = 0
      prepare(world, 0)
      camera.layers.mask = mask & ~(uiBit | gizmoBit | gridBit)
      renderer.sortObjects = true
      if (view.value !== 'depth') {
        const owner = layers.sky && world === (element as Frame & {object3D:Object3D}).object3D && activeScene(element as Editor)
        const sky = owner && owner.object3D.visible && skies.get(owner)
        if (sky && background) {
          sky.position.copy((camera as Camera & {position:object}).position)
          renderer.render(sky,camera)
          renderer.autoClear = false
          renderer.clearDepth()
          background.object3D.visible = false
        }
        renderer.render(world, camera)
      } else {
        target.setSize(gl.drawingBufferWidth, gl.drawingBufferHeight)
        uniforms.zNear.value = camera.near
        uniforms.zFar.value = camera.far
        uniforms.distanceLimit.value = range.valueAsNumber
        renderer.render(world, camera, target)
        renderer.render(screen, camera2D)
      }
      if (layers.overlay) {
        renderer.autoClear = false
        // Keep opaque depth intact for spatial helpers. Draw hidden fragments
        // faintly first, then visible fragments in transparent distance order.
        if (view.value !== 'depth' && markers.size) {
          const saved = new Map<Material,[number,number]>()
          try {
            for (const material of markers) {
              saved.set(material,[material.depthFunc,material.opacity])
              material.depthFunc = THREE.GreaterDepth
              material.opacity *= .2
            }
            camera.layers.mask = gizmoBit
            renderer.render(world,camera)
          } finally {
            for (const [material,[depthFunc,opacity]] of saved) {
              material.depthFunc = depthFunc
              material.opacity = opacity
            }
          }
        }
        if (helperLayers & (gridBit | gizmoBit)) {
          camera.layers.mask = gridBit | gizmoBit
          renderer.render(world,camera)
        }
        if (helperLayers & uiBit) {
          renderer.clearDepth()
          camera.layers.mask = uiBit
          renderer.render(world, camera)
        }
      }
    } finally {
      if (background) background.object3D.visible = true
      camera.layers.mask = mask
      renderer.autoClear = autoClear
      renderer.sortObjects = sortObjects
      for (const [object, previous] of masks) object.layers.mask = previous
      for (const item of hidden) item.visible = true
      for (const item of depthWriters) item.depthWrite = true
      markers.clear()
      masks.clear()
      hidden.clear()
      depthWriters.clear()
    }
  }
}

