import { describe, option, t, translateTree } from './locale'
import { Archive, Eraser, Type, Upload } from 'lucide'
import { readBlob, saveFont } from 'virtual:zanzarah'
import { history } from './history'
import { button, node } from './ui'

// Work on copies of the original DIBs. Keep file headers, padding, separators
// and any trailing bytes verbatim, including on an unedited round trip.
function bitmap(buffer: ArrayBuffer) {
  const view = new DataView(buffer)
  const data = new Uint8Array(buffer)
  const width = view.getInt32(18,true), height = view.getInt32(22,true)
  const start = view.getUint32(10,true)
  const stride = Math.ceil(width*3/4)*4
  if (view.getUint16(0,true) !== 0x4d42 || start < 54 || view.getUint16(28,true) !== 24 ||
      view.getUint32(30,true) || width < 448 || height < 2 || width > 32768 || height > 256 ||
      start + stride*height > data.length) throw Error(t('Expected an uncompressed 24-bit font BMP'))
  const offset = (x:number,y:number) => start + (height-y-1)*stride + x*3
  return {data,width,height,offset}
}

async function parse(maskName:string, textureName:string) {
  const read = async (path:string) => bitmap(await (await readBlob(path)).arrayBuffer())
  const [mask,texture] = await Promise.all([read(maskName),read(textureName)])
  const {width,height} = mask
  if (width !== texture.width || height !== texture.height) throw Error(t('Font dimensions differ'))
  const slots: {left:number; width:number}[] = []
  // Some retail atlases have a white mask header. Their texture marks
  // the dividers instead, with 223 complete columns.
  const solidHeader = mask.data.subarray(mask.offset(0,0),mask.offset(0,0)+width*3).every(value => value === 255)
  const markers = solidHeader ? texture : mask
  let left = 0
  for (let x=0; x<width; x++) {
    if (!markers.data[markers.offset(x,0)]) continue
    for (let y=0;y<height;y++) {
      if (!mask.data[mask.offset(x,y)]) throw Error(t('Incomplete font separator'))
    }
    if (left === x) throw Error(t('Empty font slot'))
    slots.push({left,width:x-left})
    left = x+1
  }
  if (slots.length !== (solidHeader ? 223 : 224) || left !== width) throw Error(t('Expected 224 marked character slots'))
  const name = maskName.split('/').pop()!.slice(0,-5).toUpperCase()
  if (!/^FNT[0-9]{3}$/.test(name)) throw Error(t('Invalid font name'))
  const original = {mask:{...mask,data:mask.data.slice()},texture:{...texture,data:texture.data.slice()},height,slots}
  return {mask,texture,height,slots,name,original}
}
type Atlas = Awaited<ReturnType<typeof parse>>

export function fontEditor(report:(message:string) => void) {
  const element = node('section','font-editor scroll')
  const controls = node('div','font-tools')
  const canvas = node('canvas')
  describe(canvas,'Glyph pixels')
  const ctx = canvas.getContext('2d')!
  const title = node('strong')
  const slot = node('select')
  describe(slot,'Character slot')
  const encoding = node('select')
  describe(encoding,'Character encoding')
  const languages = [
    ['Cyrillic','1251','ЗанЗара  Ёжик  Їжак  Є Ґ'],
    ['Western','1252','ZanZarah  Straße  forêt'],
    ['Central Europe','1250','Zażółć gęślą jaźń'],
    ['Greek','1253','Νεράιδες'],
    ['Turkish','1254','Güneş  ışık'],
    ['Baltic','1257','Žemė  Ābele'],
  ]
  for (const [name,code] of languages) encoding.add(new Option(name + ' / ' + code,'windows-' + code))
  const phrase = node('input')
  describe(phrase,'Localization preview')
  phrase.value = languages[0][2]
  phrase.maxLength = 100
  const sample = node('canvas','font-sample')
  const warning = node('span','hint')
  warning.setAttribute('role','status')
  const preview = node('div','font-preview')
  const before = node('canvas','font-sample')
  const compare = node('div','font-compare')
  function line(name:string,image:HTMLCanvasElement) {
    const row = node('div')
    row.append(node('span','hint',name),image)
    return row
  }
  compare.append(line('Original',before),line('Edited',sample))
  const magnify = node('select')
  describe(magnify,'Preview scale')
  for (const n of [1,2,3,4]) magnify.add(new Option(n+'×',String(n)))
  magnify.value = '2'
  magnify.onchange = render
  const filter = node('select')
  describe(filter,'Preview filtering')
  filter.add(option('Filtered','auto'))
  filter.add(option('Pixels','pixelated'))
  filter.onchange = render
  const sampleTools = node('div','font-tools')
  sampleTools.append(phrase,magnify,filter)
  preview.append(sampleTools,compare,warning)
  const workspace = node('div','glyph-workspace')
  const glyphs = node('div','glyph-list')
  const editor = node('div','glyph-canvas')
  editor.append(canvas)
  workspace.append(glyphs,editor)
  const detail = node('select')
  describe(detail,'Glyph rendering')
  detail.add(option('Smooth edges','smooth'))
  detail.add(option('Soft mask','alpha'))
  detail.add(option('Hard edges','hard'))
  const applyText = button('Apply text',Type,() => {
    const indices = [...new Set(mappedText().filter(i => i >= 0))]
    if (indices.length) rasterize(indices)
  },true)
  applyText.disabled = true
  const color = node('input')
  color.type = 'color'
  color.value = '#ffffff'
  describe(color,'Ink color')
  const picker = node('input')
  picker.type = 'file'
  picker.accept = '.ttf,.otf'
  const size = node('input')
  size.type = 'number'
  size.min = '1'
  size.max = '256'
  describe(size,'Font size in pixels')
  let atlas: Atlas | undefined
  const opened = new Map<string,Atlas>()
  let revision = 0
  let face: FontFace | undefined
  const label = node('span','hint','Select a local font to rasterize characters.')
  const decoder = () => new TextDecoder(encoding.value)
  function characters() {
    const index = slot.selectedIndex
    const text = decoder()
    slot.replaceChildren()
    for (let byte=32;byte<32+(atlas?.slots.length ?? 224);byte++) {
      slot.add(new Option(byte + '   ' + text.decode(Uint8Array.of(byte)),String(byte)))
    }
    slot.selectedIndex = index < 0 || index >= slot.length ? 33 : index
    glyphs.replaceChildren()
    Array.from(slot.options).forEach((item,i) => {
      const key = node('button')
      key.textContent = text.decode(Uint8Array.of(i+32)).trim() || '␣'
      key.setAttribute('aria-label',item.text)
      key.onclick = () => { slot.selectedIndex = i; render() }
      glyphs.append(key)
    })
  }
  characters()
  encoding.onchange = () => {
    characters()
    phrase.value = languages[encoding.selectedIndex][2]
    render()
  }
  phrase.oninput = render
  function mappedText() {
    const text = decoder()
    const codes = new Map<string,number>()
    for (let i=0;i<slot.length;i++) codes.set(text.decode(Uint8Array.of(i+32)),i)
    return Array.from(phrase.value,letter => codes.get(letter) ?? -1)
  }

  function drawText({slots,mask,texture,height}: Atlas['original'],sample:HTMLCanvasElement) {
    const indices = mappedText()
    const letters = Array.from(phrase.value)
    const missing = new Set<string>()
    const width = (index:number) => slots[index]?.width ?? 8
    sample.width = Math.min(8192,indices.reduce((w,i) => w+width(i)+1,1))
    sample.height = height
    const painter = sample.getContext('2d')!
    const bitmap = painter.createImageData(sample.width,height)
    let start = 0
    indices.forEach((i,j) => {
      const area = slots[i]
      let visible = false
      if (area) {
        for (let y=1;y<height;y++) for (let x=0;x<area.width && start+x<sample.width;x++) {
          const alpha = mask.data[mask.offset(area.left+x,y)]
          if (!alpha) continue
          visible = true
          const t = texture.offset(area.left+x,y)
          bitmap.data.set([texture.data[t+2],texture.data[t+1],texture.data[t],alpha],4*(start+x+y*sample.width))
        }
      }
      if (!visible && letters[j].trim()) missing.add(letters[j])
      start += width(i)+1
    })
    painter.putImageData(bitmap,0,0)
    sample.style.width = sample.width*Number(magnify.value) + 'px'
    sample.style.imageRendering = filter.value
    warning.textContent = missing.size ? t('Unmapped or blank') + ': ' + [...missing].join(' ') : ''
  }
  function render() {
    if (!atlas) return
    languages.forEach(([name,code],i) => { encoding.options[i].text = t(name) + ' / ' + code })
    drawText(atlas.original,before)
    drawText(atlas,sample)
    glyphs.querySelector('.selected')?.classList.remove('selected')
    glyphs.children[slot.selectedIndex]?.classList.add('selected')
    const {name,mask,texture,height,slots} = atlas
    const {left,width} = slots[slot.selectedIndex]
    title.textContent = name + ' / ' + width + ' x ' + height
    canvas.width = width
    canvas.height = height
    canvas.style.height = Math.min(height*12,360) + 'px'
    const image = ctx.createImageData(width,height)
    for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
      const t = texture.offset(left+x,y)
      image.data.set([texture.data[t+2],texture.data[t+1],texture.data[t],mask.data[mask.offset(left+x,y)]],4*(x+y*width))
    }
    ctx.putImageData(image,0,0)
  }
  slot.onchange = () => {
    render()
    glyphs.children[slot.selectedIndex]?.scrollIntoView({block:'nearest'})
  }
  function change(label:string, indices:number[], draw:(index:number,w:number,h:number) => (x:number,y:number) => number | {rgb:number;alpha:number} | undefined) {
    if (!atlas) return
    const selected = slot.selectedIndex
    const current = atlas
    const {mask,texture,slots,height} = current
    const changes: number[][] = []
    for (const i of indices) {
      const {left,width} = slots[i]
      const pixel = draw(i,width,height)
      for (let y=1;y<height;y++) for (let x=0;x<width;x++) {
        const ink = pixel(x,y)
        if (ink === undefined) continue
        const m = mask.offset(x+left,y), t = texture.offset(x+left,y)
        const alpha = typeof ink === 'number' ? (ink < 0 ? 0 : 255) : ink.alpha
        const rgb = typeof ink === 'number' ? ink : ink.rgb
        for (let k=0;k<3;k++) {
          const value = alpha ? (rgb >> (k*8)) & 255 : 0
          if (mask.data[m+k] !== alpha || texture.data[t+k] !== value) {
            changes.push([m+k,t+k,mask.data[m+k],texture.data[t+k],alpha,value])
          }
        }
      }
    }
    if (!changes.length) return
    function apply(column:number) {
      atlas = current
      if (slot.length !== current.slots.length) characters()
      slot.selectedIndex = selected
      for (const row of changes) {
        mask.data[row[0]] = row[column]
        texture.data[row[1]] = row[column+1]
      }
      render()
    }
    apply(4)
    history.record({label,undo:() => apply(2),redo:() => apply(4)})
  }
  const ink = () => parseInt(color.value.slice(1),16)
  canvas.oncontextmenu = event => event.preventDefault()
  canvas.onpointerdown = event => {
    const rect = canvas.getBoundingClientRect()
    const col = Math.floor((event.clientX-rect.left)*canvas.width/rect.width)
    const row = Math.floor((event.clientY-rect.top)*canvas.height/rect.height)
    change('Glyph pixel',[slot.selectedIndex],() => (x,y) => x === col && y === row ? (event.button === 2 ? -1 : ink()) : undefined)
  }
  const glyph = button('Apply glyph',Type,() => rasterize([slot.selectedIndex]),true)
  const all = button('Apply all',Type,() => rasterize(Array.from({length:slot.length},(_,i) => i)),true)
  glyph.disabled = all.disabled = true
  function rasterize(indices:number[]) {
    if (!face || !size.checkValidity() || !size.value) return
    const text = decoder()
    const scratch = node('canvas')
    const painter = scratch.getContext('2d',{willReadFrequently:true})!
    const scale = 8
    const style = size.valueAsNumber*scale + 'px ' + face.family
    const fill = ink()
    change('Rasterize font',indices,(index,w,h) => {
      const letter = text.decode(Uint8Array.of(index+32))
      if (/[\u007f-\u009f\ufffd]/.test(letter)) return () => undefined
      scratch.width = w*scale
      scratch.height = h*scale
      painter.font = style
      painter.textAlign = 'center'
      const metrics = painter.measureText(letter)
      const baseline = Math.round(h*.8)*scale
      const fit = Math.min(1,(baseline-scale)/Math.max(1,metrics.actualBoundingBoxAscent),
        (scratch.height-baseline)/Math.max(1,metrics.actualBoundingBoxDescent))
      painter.translate(scratch.width/2,baseline)
      painter.scale(1,fit)
      painter.fillText(letter,0,0,scratch.width)
      const data = painter.getImageData(0,0,scratch.width,scratch.height).data
      return (x,y) => {
        let total = 0
        for (let dy=0;dy<scale;dy++) for (let dx=0;dx<scale;dx++) {
          total += data[((y*scale+dy)*scratch.width+x*scale+dx)*4+3]
        }
        const coverage = total/(255*scale*scale)
        if (detail.value === 'hard') return coverage >= .4 ? fill : -1
        if (detail.value === 'alpha') return {rgb:fill,alpha:Math.round(coverage*255)}
        if (coverage < .04) return -1
        // Preserve the binary mask. Shade edges in the color bitmap.
        const shade = (channel:number) => Math.round((channel & 255)*Math.sqrt(coverage))
        return (shade(fill >> 16) << 16) | (shade(fill >> 8) << 8) | shade(fill)
      }
    })
  }
  picker.onchange = () => {
    const file = picker.files?.[0]
    if (!file) return
    file.arrayBuffer().then(bytes => new FontFace('StudioFont',bytes).load()).then(next => {
      if (face) document.fonts.delete(face)
      face = next
      document.fonts.add(face)
      delete label.dataset.caption
      label.textContent = file.name
      glyph.disabled = all.disabled = applyText.disabled = false
    }).catch(error => report(String(error)))
    picker.value = ''
  }
  const save = button('Export font ZIP',Archive,() => {
    if (atlas) saveFont(atlas.name,atlas.mask.data.slice(),atlas.texture.data.slice()).catch(error => report(String(error)))
  },true)
  const soften = button('Soften bitmap',Type,() => {
    if (!atlas) return
    const {mask,texture,slots} = atlas
    change('Soften bitmap',slots.map((_,i)=>i),(index,w,h) => {
      const left = slots[index].left
      return (x,y) => {
        // Keep separators, neighbouring glyphs and the metadata row out of the kernel.
        const center = mask.data[mask.offset(left+x,y)]
        // Straight stems and baselines need no smoothing. Only filter turns and steps.
        const differs = (dx:number,dy:number) => x+dx>=0 && x+dx<w && y+dy>=1 && y+dy<h &&
          mask.data[mask.offset(left+x+dx,y+dy)] !== center
        if (!(differs(-1,0) || differs(1,0)) || !(differs(0,-1) || differs(0,1))) return undefined
        let sum = 0, weight = 0, red = 0, green = 0, blue = 0
        for (let dy=-1; dy<=1; dy++) for (let dx=-1; dx<=1; dx++) {
          if (x+dx<0 || x+dx>=w || y+dy<1 || y+dy>=h) continue
          const k = dx && dy ? 1 : dx || dy ? 2 : 20
          const a = mask.data[mask.offset(left+x+dx,y+dy)]*k
          const p = texture.offset(left+x+dx,y+dy)
          sum += a
          weight += k
          red += a*texture.data[p+2]
          green += a*texture.data[p+1]
          blue += a*texture.data[p]
        }
        const alpha = Math.round(sum/weight)
        if (!sum || alpha===center) return undefined
        const p = texture.offset(left+x,y)
        const rgb = center ? texture.data[p+2]*65536+texture.data[p+1]*256+texture.data[p]
          : Math.round(red/sum)*65536+Math.round(green/sum)*256+Math.round(blue/sum)
        return {rgb,alpha}
      }
    })
  },true)
  const imports = node('div','font-tools')
  controls.append(title,slot,encoding,color,button('Clear glyph',Eraser,() => change('Clear glyph',[slot.selectedIndex],() => () => -1)),
    soften,save)
  imports.append(button('Import TTF / OTF',Upload,() => picker.click(),true),size,detail,glyph,applyText,all)
  async function load(mask:string,texture:string) {
    const id = ++revision
    const result = opened.get(mask) ?? await parse(mask,texture)
    if (revision !== id) return false
    opened.set(mask,result)
    atlas = result
    characters()
    size.value = String(result.height-3)
    element.replaceChildren(controls,imports,label,preview,workspace,node('p','hint','Click to paint, right-click to erase. Top row and slot widths are locked.'))
    translateTree(element)
    render()
    return true
  }
  function discardSources() {
    revision++
    opened.clear()
  }
  function close() {
    discardSources()
    atlas = undefined
    element.replaceChildren()
    translateTree(element)
  }
  return {element,load,render,discardSources,close,save:() => save.click()}
}
