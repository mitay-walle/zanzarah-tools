import { playableWav } from '../ima-wav'
import { particleStill } from './effect-renderer'
import { convert, imageBitmap, isImage, modelTexture } from './images'
import { describe, option, t } from './locale'
import { Download, Play, Pause, Minus, Plus, RotateCw, X } from 'lucide'
import { gizmoColor, readAsset, readBlob, modelPreview } from 'virtual:zanzarah'
import { button, icon, node } from './ui'

async function draw(canvas: HTMLCanvasElement, path: string, size = 800) {
  const ctx = canvas.getContext('2d')!
  canvas.width = canvas.height = size
  if (isImage(path)) {
    const image = await imageBitmap(path)
    if (canvas.parentElement?.classList.contains('inspect-zoom')) {
      canvas.width = image.width
      canvas.height = image.height
      ctx.drawImage(image,0,0)
      image.close()
      return canvas.width + ' × ' + canvas.height
    }
    const strip = size < 800 && image.width > image.height*6
    const width = strip ? image.height*4 : image.width
    const scale = size / Math.max(width,image.height)
    const w = width * scale
    const h = image.height * scale
    ctx.drawImage(image,strip ? Math.floor((image.width-width)/2) : 0,0,width,image.height,(size-w)/2,(size-h)/2,w,h)
    const info = image.width + ' × ' + image.height
    image.close()
    return info
  }
  if (/\.wav$/i.test(path)) {
    const blob = await readBlob(path)
    if (blob.size > 16*1024*1024) return t('No visible geometry')
    const audio = await new OfflineAudioContext(1,1,16000).decodeAudioData(playableWav(await blob.arrayBuffer()))
    const samples = audio.getChannelData(0)
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()
    const step = Math.ceil(samples.length/size)
    for (let x=0;x<size;x++) {
      let peak = 0
      for (let i=x*step;i<Math.min(samples.length,(x+1)*step);i++) peak = Math.max(peak,Math.abs(samples[i]))
      const h = Math.max(3,peak*size)
      ctx.fillRect(x,(size-h)/2,1,h)
    }
    return audio.duration.toFixed(2) + ' s'
  }
  if (/\.dff$/i.test(path)) {
    const {count,textured} = await modelPreview(path,canvas,modelTexture)
    canvas.dataset.textured = String(textured)
    return count + ' ' + t('triangles')
  }
  const points: {position:number[];kind:string}[] = []
  if (/\.scn$/i.test(path)) {
    const scene = await readAsset(path,'scn')
    for (const [kind,entries] of [
      ['model_v3',scene.Models_v3?.models],['fo_model_v4',scene.FOModels_v4?.models],
      ['trigger',scene.Triggers?.triggers],['light',scene.Lights?.lights],
      ['sound',scene['3DSamples_v2']?.samples],['effect',scene.Effects?.effects],
      ['effect',scene.Effects_v2?.effects],['dynamic_model',scene.DynamicModels?.models],
    ] as const) {
      for (const entry of entries ?? []) {
        const pos = entry.position ?? entry._unknownVector ?? (Array.isArray(entry._unknownVectors) ? entry._unknownVectors[entry.type==='UnknownEffect13'?2:0] : null)
        if (Array.isArray(pos) && pos.length === 3 && pos.every(Number.isFinite)) points.push({position:pos.map(Number),kind})
      }
    }
  } else return t('No visual preview') + ' · ' + (await readBlob(path)).size.toLocaleString() + ' ' + t('bytes')
  if (!points.length) return t('No visible geometry')
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
  const projected = points.map(({position:[x,,z],kind}) => {
    const u = x
    const v = z
    left = Math.min(left,u)
    right = Math.max(right,u)
    top = Math.min(top,v)
    bottom = Math.max(bottom,v)
    return {u,v,kind}
  })
  const scale = size * .85 / (Math.max(right-left,bottom-top) || 1)
  ctx.translate(size/2,size/2)
  const dot = Math.max(4,size*.0075)
  projected.forEach(({u,v,kind}) => {
    ctx.fillStyle = '#'+gizmoColor(kind).toString(16).padStart(6,'0')
    const x = (u-(left+right)/2)*scale, y = (v-(top+bottom)/2)*scale
    if (kind === 'light') {
      ctx.beginPath()
      ctx.arc(x,y,dot,0,Math.PI*2)
      ctx.fill()
    } else {
      ctx.save()
      ctx.translate(x,y)
      if (kind === 'trigger') ctx.rotate(Math.PI/4)
      ctx.fillRect(-dot,-dot,2*dot,2*dot)
      ctx.restore()
    }
  })
  return points.length + ' ' + t('objects · top view')
}

function zoomArea(canvas:HTMLCanvasElement) {
  const area = node('div','inspect-zoom')
  area.append(canvas)
  let zoom = 1, x = 0, y = 0
  let drag: {left:number;top:number} | undefined
  let moved = false
  function update() {
    const fit = Math.min(area.clientWidth/canvas.width,area.clientHeight/canvas.height)
    const limit = (offset:number,extent:number) => Math.sign(offset)*Math.min(Math.abs(offset),Math.max(0,extent/2))
    x = limit(x,canvas.width*fit*zoom-area.clientWidth)
    y = limit(y,canvas.height*fit*zoom-area.clientHeight)
    canvas.style.transform = `translate(${x}px,${y}px) scale(${zoom})`
    area.classList.toggle('zoomed',zoom>1)
  }
  area.addEventListener('wheel',event => {
    if (!event.deltaY) return
    event.preventDefault()
    event.stopPropagation()
    const bounds = area.getBoundingClientRect()
    const next = Math.min(64,Math.max(1,zoom*(event.deltaY<0 ? 1.25 : .8)))
    x += (event.clientX-bounds.left-bounds.width/2-x)*(1-next/zoom)
    y += (event.clientY-bounds.top-bounds.height/2-y)*(1-next/zoom)
    zoom = next
    update()
  },{passive:false})
  area.onpointerdown = e => {
    moved = false
    if (zoom<=1 || e.button!==0) return
    canvas.setPointerCapture(e.pointerId)
    drag = {left:e.clientX-x,top:e.clientY-y}
  }
  area.onpointermove = e => {
    if (!drag) return
    const dx = e.clientX-drag.left, dy = e.clientY-drag.top
    if (!moved && Math.hypot(dx-x,dy-y)<3) return
    moved = true
    x = dx
    y = dy
    update()
  }
  canvas.onlostpointercapture = () => { drag = undefined }
  area.addEventListener('click',e => { if (moved) e.stopPropagation() },true)
  return area
}

export function soundPlayer(path:string){
  const audio=node('audio')
  const row=node('div','sound-player')
  const seek=node('input')
  seek.type='range'
  seek.step='any'
  seek.value='0'
  describe(seek,'Seek')
  const clock=node('span')
  const play=button('Play',Play,()=>{
    if(audio.paused)void audio.play().catch(error=>{if(audio.isConnected)clock.textContent=error.message})
    else audio.pause()
  })
  const time=(seconds:number)=>audio.duration<10 ? seconds.toFixed(2) :
    Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0')
  const refresh=()=>{
    play.disabled=seek.disabled=!Number.isFinite(audio.duration)
    seek.max=String(audio.duration||0)
    seek.value=String(audio.currentTime)
    clock.textContent=audio.error?t('Audio unavailable'):seek.disabled?'—':time(audio.currentTime)+' / '+time(audio.duration)+(audio.duration<10?' s':'')
  }
  audio.onplay=audio.onpause=()=>{
    play.replaceChildren(icon(audio.paused?Play:Pause))
    describe(play,audio.paused?'Play':'Pause')
  }
  seek.oninput=()=>{audio.currentTime=seek.valueAsNumber}
  audio.ontimeupdate=audio.ondurationchange=audio.onerror=refresh
  refresh()
  row.append(play,seek,clock,audio)
  void readBlob(path).then(async blob=>{
    const data=playableWav(await blob.arrayBuffer())
    if(!audio.isConnected)return
    const url=URL.createObjectURL(new Blob([data],{type:'audio/wav'}))
    audio.src=url
    const watch=new MutationObserver(()=>{
      if(audio.isConnected)return
      audio.pause()
      URL.revokeObjectURL(url)
      watch.disconnect()
    })
    watch.observe(document.body,{subtree:true,childList:true})
  }).catch(error=>row.replaceWith(String(error)))
  return row
}

export function inspectorPreview() {
  const section = node('details','asset-preview')
  const label = node('summary','','Preview')
  section.open = localStorage.getItem('zz.preview') !== 'closed'
  let current = ''
  let theme = document.documentElement.dataset.theme
  let drawn = false
  function paint() {
    if (!section.open || drawn || !current) return
    drawn = true
    const canvas = node('canvas')
    const info = node('small')
    canvas.onclick = () => preview(current)
    section.append(zoomArea(canvas),info)
    if(/\.wav$/i.test(current))section.append(soundPlayer(current))
    draw(canvas,current).then(result => {
      if (result === t('No visible geometry')) canvas.remove()
      info.textContent = result
    }).catch(error => { canvas.remove(); info.textContent = String(error) })
  }
  section.ontoggle = () => {
    localStorage.setItem('zz.preview',section.open ? 'open' : 'closed')
    paint()
  }
  return (path:string) => {
    if (path !== current || theme !== document.documentElement.dataset.theme) {
      theme = document.documentElement.dataset.theme
      current = path
      section.replaceChildren(label)
      drawn = false
    }
    if (!path || !(isImage(path) || /\.(scn|dff|wav)$/i.test(path))) return null
    label.textContent = t('Preview')
    paint()
    return section
  }
}

export function preview(path: string) {
  const dialog = node('dialog','preview')
  const tools = node('div','camera-tools')
  const area = node('div','preview-area')
  const canvas = node('canvas')
  const info = node('div','hint','Loading…')
  let zoom = 1
  const reset = node('button','','100%')
  function resize(value: number) {
    zoom = Math.min(6,Math.max(.25,value))
    reset.textContent = Math.round(100*zoom) + '%'
    canvas.style.width = (zoom * 100) + '%'
    area.scrollTo((area.scrollWidth-area.clientWidth)/2,(area.scrollHeight-area.clientHeight)/2)
  }
  reset.onclick = () => resize(1)
  area.onwheel = e => { e.preventDefault(); resize(zoom * (e.deltaY < 0 ? 1.25 : .8)) }
  let angle = 0
  tools.append(node('strong','',path),node('span','spacer'),
    button('Zoom out',Minus,() => resize(zoom/1.25)),reset,button('Zoom in',Plus,() => resize(zoom*1.25)),
    button('Rotate preview',RotateCw,() => { canvas.style.rotate = (angle += 90) + 'deg' }),
    button('Close preview',X,() => dialog.close()))
  area.append(canvas)
  dialog.append(tools,area,info)
  if (isImage(path)) {
    const formats = node('select')
    describe(formats,'Image format')
    formats.add(option('Texture pair','pair'))
    for (const ext of ['bmp','png','jpeg','webp']) formats.add(new Option(ext.toUpperCase(),ext))
    const row = node('div','camera-tools')
    const save = button('Convert',Download,() => {
      save.disabled = true
      convert(path,formats.value).catch(error => { info.textContent = String(error) })
        .finally(() => { save.disabled = false })
    },true)
    row.append(formats,save)
    dialog.append(row)
  }
  document.body.append(dialog)
  dialog.onclose = () => dialog.remove()
  dialog.showModal()
  draw(canvas,path).then(result => { info.textContent = result }).catch(error => { info.textContent = String(error) })
}

// Keep decoding bounded even when a whole installation is mounted.
export function thumbnails(list:HTMLElement,visible:(file:string,row:HTMLElement)=>void) {
  const cache = new Map<string,string>()
  const pending = new Set<HTMLElement>()
  let paths = new Map<string,string>()
  let active = 0
  let generation = 0
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const tile = entry.target as HTMLElement
      if (entry.isIntersecting) pending.add(tile)
      else pending.delete(tile)
    }
    pump()
  },{root:list})
  async function load(tile:HTMLElement,version:number) {
    const path = tile.dataset.preview!
    const key = (isImage(path) ? '' : document.documentElement.dataset.theme) + '/' + path
    let url = cache.get(key)
    if (!url) {
      const canvas = node('canvas')
      if (/\.ed$/i.test(path)) {
        if (!await particleStill(canvas,path,paths)) return
      } else if (await draw(canvas,path,192) === t('No visible geometry')) return
      if (generation !== version || !tile.isConnected) return
      url = canvas.toDataURL()
      if (cache.size >= 96) cache.delete(cache.keys().next().value!)
      cache.set(key,url)
    }
    const image = node('img','thumbnail')
    image.alt = ''
    image.src = url
    tile.prepend(image)
    visible(path,tile)
  }
  function pump() {
    for (const tile of pending) {
      if (active >= 3) break
      pending.delete(tile)
      observer.unobserve(tile)
      if (!tile.isConnected || tile.querySelector('img')) continue
      active++
      load(tile,generation).catch(() => { /* Keep the type icon for unsupported data. */ })
        .finally(() => { active--; pump() })
    }
  }
  return {
    index(files:string[]) {
      paths = new Map(files.map(file => [file.split('/').pop()!.toLowerCase(),file]))
    },
    add(tile:HTMLElement,path:string) {
      if (!isImage(path) && !/\.(ed|scn|dff|wav)$/i.test(path)) return
      tile.dataset.preview = path
      observer.observe(tile)
    },
    reset(invalidate = false) {
      observer.disconnect()
      pending.clear()
      if (invalidate) { generation++; cache.clear() }
    },
  }
}
