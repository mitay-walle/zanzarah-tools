
import { Sun } from 'lucide'
import { placeFlare, projectFlare } from 'virtual:zanzarah'
import { edit, history, type Entity } from './history'
import { imageBitmap } from './images'
import { editable } from './scene'
import { node, button } from './ui'
import { option, t } from './locale'

export function flareName(el:Entity) {
  const data = el.components?.['z-trigger']?.data
  if (data?.kind === 35) return t(Number(data.params[0]) === 0 ? 'Sun flare' : 'Lens flare')+' #'+data.id
  return ''
}

export function addFlare(root:Entity) {
  return button('Add lens flare',Sun,() => {
    const sceneId = root.id
    const event = new CustomEvent<{camera?:object}>('flare-camera',{detail:{},bubbles:true})
    root.dispatchEvent(event)
    if (!event.detail.camera) return
    const position = placeFlare(root.object3D,event.detail.camera)
    const used = new Set(Array.from(root.querySelectorAll<Entity>('[z-trigger]'),child =>
      Number(child.components['z-trigger']!.data.id)))
    let id = Math.max(0,...used)+1
    if (id > 0xffffffff) {
      id = 1
      while (used.has(id)) id++
    }
    const current = () => document.getElementById(sceneId) as Entity
    const mount = () => {
      const child = editable({'z-entity':{type:'trigger'},'z-trigger':{
        type:'UnknownTrigger2',kind:35,id:String(id),params:[0,200,200,200],
        _unknownFlag:0,_unknownString:'',position:[...position],rotation:[0,0,1],
      }}) as Entity
      child.dataset.newFlare = String(id)
      child.addEventListener('loaded',() => {
        if (child.isConnected) child.sceneEl.systems.selectable.select(child)
      },{once:true})
      current().append(child)
    }
    mount()
    history.record({label:t('Add lens flare'),redo:mount,undo() {
      const parent = current()
      parent.sceneEl.systems.selectable.select(parent)
      parent.removeChild(parent.querySelector('[data-new-flare="'+id+'"]')!)
    }})
  },true)
}

// SCN trigger 35. Layout follows the zzio LensFlare reference.
// Each sprite has a signed offset from screen center, relative width and atlas index.
const layouts:[number,number,number][][] = [
  [[1,1,1],[1.2,.1,2],[.5,.12,7],[.1,.08,3],[-.3,.07,2],[-.5,.12,4],[-.9,.4,0],[.3,.05,2],[-.05,.03,1],[-.4,.04,1]],
  [[1,1,1],[.5,.1,3],[.25,.3,2],[.15,.25,2],[.05,.2,2]],
  [[1,1,1],[.5,.1,3],[.25,.3,2]],
  [[1,.4,4]],[[1,.4,5]],[[1,.4,8]],[[1,.4,9]],
]

let atlas:HTMLCanvasElement | undefined
let loading:Promise<void> | undefined
const colorEdits = new WeakMap<Entity,HTMLInputElement>()
const occludeSelected = new WeakSet<Entity>()
const tinted = new Map<string,HTMLCanvasElement>()
function loadAtlas() {
  const path = 'Resources/TEXTURES/EFFECTS/LSF000'
  const read = (suffix:string) => imageBitmap(path+suffix+'.BMP').catch(() => imageBitmap(path+suffix+'.DDS'))
  const task = loading ??= Promise.all([read('T'),read('M')]).then(([color,mask]) => {
    try {
      if (loading !== task) return
      const sheet = node('canvas')
      sheet.width = color.width
      sheet.height = color.height
      const ctx = sheet.getContext('2d')!
      ctx.drawImage(mask,0,0,sheet.width,sheet.height)
      const alpha = ctx.getImageData(0,0,sheet.width,sheet.height)
      ctx.globalCompositeOperation = 'copy'
      ctx.drawImage(color,0,0)
      const pixels = ctx.getImageData(0,0,sheet.width,sheet.height)
      for (let i=0;i<pixels.data.length;i+=4) pixels.data[i+3] = alpha.data[i]
      ctx.putImageData(pixels,0,0)
      atlas = sheet
    } finally { color.close(); mask.close() }
  }).catch(error => console.warn('LSF000',error))
  return task
}

function rgb(params:number[]) {
  return '#'+params.slice(1).map(value => Number(value).toString(16).padStart(2,'0')).join('')
}

function draw(ctx:CanvasRenderingContext2D,params:number[],x:number,y:number,angle:number,opacity:number) {
  const sprites = layouts[Number(params[0])]
  if (!atlas || !sprites) return
  const key = rgb(params)
  let sheet = tinted.get(key)
  if (!sheet) {
    sheet = node('canvas')
    sheet.width = atlas.width
    sheet.height = atlas.height
    const paint = sheet.getContext('2d')!
    paint.drawImage(atlas,0,0)
    const image = paint.getImageData(0,0,sheet.width,sheet.height)
    for (let i=0;i<image.data.length;i+=4) {
      for (let c=0;c<3;c++) image.data[i+c] *= params[c+1]/255
    }
    paint.putImageData(image,0,0)
    if (tinted.size >= 24) tinted.delete(tinted.keys().next().value!)
    tinted.set(key,sheet)
  }
  const {width,height} = ctx.canvas
  for (const [index,[offset,size,tile]] of sprites.entries()) {
    const n = tile < 2 ? tile : tile-2
    const unit = tile < 2 ? .5 : .25
    const u = n%4*unit, v = tile < 2 ? 0 : .5+Math.floor(n/4)*unit
    const side = height*size*4/3*(index === 0 ? .7*Math.SQRT1_2 : 1)
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = opacity
    ctx.translate(width*(1+x*offset)/2,height*(1-y*offset)/2)
    if (index === 0) ctx.rotate(Math.PI/4-angle*4)
    ctx.drawImage(sheet,u*sheet.width,v*sheet.height,unit*sheet.width,unit*sheet.height,-side/2,-side/2,side,side)
    ctx.restore()
  }
}

export function flareInspector(el:Entity) {
  const params = el.components['z-trigger']!.data.params.map(Number)
  const panel = node('section','flare-editor')
  const preset = node('select')
  for (const index of [0,1,2,3,4,6]) preset.append(option(index ? t('Lens flare')+' '+index : 'Sun flare',String(index)))
  if (![...preset.options].some(o => Number(o.value) === params[0])) preset.append(option(String(params[0]),String(params[0])))
  preset.value = String(params[0])
  const color = node('input')
  color.type = 'color'
  color.value = rgb(params)
  colorEdits.set(el,color)
  const sample = node('canvas')
  sample.width = 480
  sample.height = 200
  function values() {
    return [Number(preset.value),...color.value.slice(1).match(/../g)!.map(pair => parseInt(pair,16))]
  }
  function preview() {
    const ctx = sample.getContext('2d')!
    ctx.clearRect(0,0,sample.width,sample.height)
    draw(ctx,values(),.53,.1,.3,1)
  }
  for (const control of [preset,color]) {
    const title = control === preset ? 'Flare preset' : 'Flare color'
    const label = node('label')
    label.append(node('span','',title),control)
    control.oninput = preview
    control.onchange = () => edit(el,t(title),params,values(),(target,next) => {
      target.components['z-trigger']!.data.params = [...next]
    })
    panel.append(label)
  }
  const visibility = node('label')
  const check = node('input')
  check.type = 'checkbox'
  check.checked = !occludeSelected.has(el)
  check.onchange = () => {
    if (check.checked) occludeSelected.delete(el)
    else occludeSelected.add(el)
  }
  visibility.append(node('span','','Preview through walls while selected'),check)
  panel.append(visibility,sample,node('small','','LSF000T + LSF000M'))
  void loadAtlas().then(() => {
    if (atlas) preview()
    else sample.replaceWith(node('small','','Flare atlas unavailable'))
  })
  return panel
}

export function flareView(area:HTMLElement,frame:HTMLElement,signal:AbortSignal) {
  const canvas = node('canvas','lens-flares')
  const ctx = canvas.getContext('2d')!
  const view = document.querySelector<HTMLSelectElement>('#view')!
  frame.addEventListener('fs-updated',() => {
    loading = atlas = undefined
    tinted.clear()
  },{signal})
  return (camera:object,selected:Entity|null,enabled:boolean,opaque:boolean) => {
    if (!canvas.hidden && canvas.parentNode) {
      ctx.clearRect(0,0,canvas.width,canvas.height)
      canvas.hidden = true
    }
    if (!enabled || view.value === 'depth') return
    for (const el of frame.querySelectorAll<Entity>('[data-lens-flare]')) {
      const data = el.components?.['z-trigger']?.data
      if (data?.kind !== 35 || !el.object3D.visible) continue
      const root = el.parentElement as Entity
      if (!root.object3D.visible) continue
      if (!atlas) { void loadAtlas(); return }
      const occlude = opaque && (selected !== el || occludeSelected.has(el))
      const world = occlude ? root.querySelector<Entity>('[z-world]')?.object3D : null
      const point = projectFlare(el.object3D,camera,world ?? null)
      if (!point) continue
      const {x,y,cos,distance} = point
      const brightness = Number(data.params[0]) <= 2 ? (cos-.75)/.15 : 1-distance/30
      if (brightness <= 0) continue
      if (!canvas.parentNode) area.append(canvas)
      canvas.hidden = false
      if (canvas.width !== area.clientWidth) canvas.width = area.clientWidth
      if (canvas.height !== area.clientHeight) canvas.height = area.clientHeight
      const picker = el === selected ? colorEdits.get(el) : undefined
      const tint = picker?.isConnected && picker.value !== rgb(data.params) && picker.value
      const params = tint ? [data.params[0],...tint.slice(1).match(/../g)!.map(pair => parseInt(pair,16))] : data.params
      draw(ctx,params,x,y,Math.acos(cos),Math.min(1,brightness))
    }
  }
}
