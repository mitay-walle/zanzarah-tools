import { sceneLabel } from './scene-kind'
import type { effectSummary } from '../effects'
import { language, t } from './locale'
import { node } from './ui'

export type Metadata = {
  size?:number
  lastModified?:number
  pack?:string
  effect?:ReturnType<typeof effectSummary>
  source?:string
  texture?:import('../texture').TextureCheck
  replaces?:{pack?:string;source?:string}
  origin?:'game'|'mod'|'import'
  tags?:string[]
  usage?:string
}

const formats: Record<string,[string,string,string]> = {
  SCN:['scene','Scene layout with object placements, lights and triggers.','\u0421\u0446\u0435\u043d\u0430 \u0441 \u043e\u0431\u044a\u0435\u043a\u0442\u0430\u043c\u0438, \u0438\u0441\u0442\u043e\u0447\u043d\u0438\u043a\u0430\u043c\u0438 \u0441\u0432\u0435\u0442\u0430 \u0438 \u0442\u0440\u0438\u0433\u0433\u0435\u0440\u0430\u043c\u0438.'],
  DFF:['model','RenderWare model geometry. Scenes and actors can reference it.','\u0413\u0435\u043e\u043c\u0435\u0442\u0440\u0438\u044f \u043c\u043e\u0434\u0435\u043b\u0438 RenderWare \u0434\u043b\u044f \u0441\u0446\u0435\u043d \u0438 \u043f\u0435\u0440\u0441\u043e\u043d\u0430\u0436\u0435\u0439.'],
  BSP:['world','RenderWare world geometry used for a level.','\u0413\u0435\u043e\u043c\u0435\u0442\u0440\u0438\u044f \u0443\u0440\u043e\u0432\u043d\u044f RenderWare.'],
  AED:['actor','Actor definition linking models, attachments and animations.','\u041e\u043f\u0438\u0441\u0430\u043d\u0438\u0435 \u043f\u0435\u0440\u0441\u043e\u043d\u0430\u0436\u0430, \u0435\u0433\u043e \u043c\u043e\u0434\u0435\u043b\u0435\u0439, \u043f\u0440\u0438\u0432\u044f\u0437\u043e\u043a \u0438 \u0430\u043d\u0438\u043c\u0430\u0446\u0438\u0439.'],
  SKA:['animation','Skeletal animation for a compatible actor.','\u0421\u043a\u0435\u043b\u0435\u0442\u043d\u0430\u044f \u0430\u043d\u0438\u043c\u0430\u0446\u0438\u044f \u0434\u043b\u044f \u0441\u043e\u0432\u043c\u0435\u0441\u0442\u0438\u043c\u043e\u0433\u043e \u043f\u0435\u0440\u0441\u043e\u043d\u0430\u0436\u0430.'],
  ED:['particles','Particle layers with a 3D viewport preview.','Слои частиц с трёхмерным предпросмотром.'],
  FBS:['database','Game database table. Exact records require a schema.','\u0422\u0430\u0431\u043b\u0438\u0446\u0430 \u0431\u0430\u0437\u044b \u0434\u0430\u043d\u043d\u044b\u0445 \u0438\u0433\u0440\u044b. \u0414\u043b\u044f \u0447\u0442\u0435\u043d\u0438\u044f \u0437\u0430\u043f\u0438\u0441\u0435\u0439 \u043d\u0443\u0436\u043d\u0430 \u0441\u0445\u0435\u043c\u0430.'],
  WAV:['audio','Audio sample. Exact playback event is unknown.','\u0417\u0432\u0443\u043a\u043e\u0432\u043e\u0439 \u0444\u0430\u0439\u043b. \u0421\u043e\u0431\u044b\u0442\u0438\u0435 \u0432\u043e\u0441\u043f\u0440\u043e\u0438\u0437\u0432\u0435\u0434\u0435\u043d\u0438\u044f \u043d\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043d\u043e.'],
  OBJ:['model','Wavefront mesh, optionally paired with an MTL material file.','\u041c\u043e\u0434\u0435\u043b\u044c Wavefront \u0441 \u043d\u0435\u043e\u0431\u044f\u0437\u0430\u0442\u0435\u043b\u044c\u043d\u044b\u043c \u043c\u0430\u0442\u0435\u0440\u0438\u0430\u043b\u043e\u043c MTL.'],
  MTL:['material','Material definitions for an OBJ model.','\u041e\u043f\u0438\u0441\u0430\u043d\u0438\u0435 \u043c\u0430\u0442\u0435\u0440\u0438\u0430\u043b\u043e\u0432 \u0434\u043b\u044f \u043c\u043e\u0434\u0435\u043b\u0438 OBJ.'],
}
export const ext = (path:string) => /\.([a-z0-9]{1,10})$/i.exec(path)?.[1].toUpperCase() ?? 'Other'
export function describeFile(path:string):[string,string] {
  const format = ext(path)
  const text = (en:string,ru:string) => language === 'ru' ? ru : en
  if (/FNT\d{3}[MT]\.bmp$/i.test(path)) return ['font',/M\.bmp$/i.test(path)
    ? text('Font mask with glyph separators. Requires the matching T bitmap.','\u041c\u0430\u0441\u043a\u0430 \u0438 \u0433\u0440\u0430\u043d\u0438\u0446\u044b \u0441\u0438\u043c\u0432\u043e\u043b\u043e\u0432. \u0422\u0440\u0435\u0431\u0443\u0435\u0442\u0441\u044f \u043f\u0430\u0440\u043d\u0430\u044f \u043a\u0430\u0440\u0442\u0430 T.')
    : text('Font color strip. Requires the matching M mask.','\u0426\u0432\u0435\u0442\u043e\u0432\u0430\u044f \u043a\u0430\u0440\u0442\u0430 \u0448\u0440\u0438\u0444\u0442\u0430. \u0422\u0440\u0435\u0431\u0443\u0435\u0442\u0441\u044f \u043f\u0430\u0440\u043d\u0430\u044f \u043c\u0430\u0441\u043a\u0430 M.')]
  if (/\/voices\//i.test(path) && format === 'WAV') return ['voice',text('Voice recording based on its location in the Voices folder.','\u0417\u0430\u043f\u0438\u0441\u044c \u043e\u0437\u0432\u0443\u0447\u043a\u0438 \u043f\u043e \u0440\u0430\u0441\u043f\u043e\u043b\u043e\u0436\u0435\u043d\u0438\u044e \u0432 \u043f\u0430\u043f\u043a\u0435 Voices.')]
  if (/\.(bmp|png|jpe?g|gif|webp|dds)$/i.test(path)) {
    if (/\/textures\//i.test(path)) return ['texture',text('Likely a material texture based on the folder.','\u0412\u0435\u0440\u043e\u044f\u0442\u043d\u043e, \u0442\u0435\u043a\u0441\u0442\u0443\u0440\u0430 \u043c\u0430\u0442\u0435\u0440\u0438\u0430\u043b\u0430 \u043f\u043e \u0440\u0430\u0441\u043f\u043e\u043b\u043e\u0436\u0435\u043d\u0438\u044e \u0432 \u043f\u0430\u043f\u043a\u0435.')]
    return ['image',text('Image resource. Exact game reference is unknown.','\u0418\u0437\u043e\u0431\u0440\u0430\u0436\u0435\u043d\u0438\u0435. \u0422\u043e\u0447\u043d\u043e\u0435 \u043d\u0430\u0437\u043d\u0430\u0447\u0435\u043d\u0438\u0435 \u0432 \u0438\u0433\u0440\u0435 \u043d\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043d\u043e.')]
  }
  const spec = formats[format]
  return spec ? [spec[0],spec[language === 'ru' ? 2 : 1]] : ['',text('No verified use for this file.','\u041d\u0430\u0437\u043d\u0430\u0447\u0435\u043d\u0438\u0435 \u0444\u0430\u0439\u043b\u0430 \u043f\u043e\u043a\u0430 \u043d\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u043d\u043e.')]
}
export function originLabel(meta:Metadata) {
  if (meta.pack) return meta.pack
  return meta.origin === 'mod' ? t('Mod') + ' \u00b7 ' + meta.source : t(meta.origin === 'game' ? 'Game folder' : 'Imported')
}
export function replacedLabel(base:NonNullable<Metadata['replaces']>) {
  return originLabel({...base,origin:base.source ? 'mod' : 'game'})
}
export function fileSize(bytes:number | undefined) {
  if (bytes === undefined) return '\u2014'
  const unit = Math.min(3,Math.floor(Math.log(Math.max(1,bytes))/Math.log(1024)))
  return Number((bytes/1024**unit).toFixed(1)) + ' ' + ['B','KB','MB','GB'][unit]
}
const dates = new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit'})
export const modified = (meta:Metadata) => meta.lastModified ? dates.format(meta.lastModified) : '\u2014'
export const tagKey = (path:string,meta:Metadata) => 'zz.tags.'+JSON.stringify([meta.origin,meta.pack ?? meta.source,path])
export function effectLabel(meta:Metadata) {
  const effect = meta.effect
  if (!effect) return ''
  return (effect.names.length ? effect.names : effect.types.map(t)).slice(0,2).join(' · ')
}
export function showTags(host:HTMLElement,tags:string[]) {
  const visible = tags.includes('scene') ? tags.filter(tag => tag !== 'worlds') : tags
  host.replaceChildren(...visible.map(tag => {
    const chip = node('span','tag')
    chip.textContent = tags.includes('scene') ? sceneLabel(tag,language === 'ru') : tag
    const group = tag.toLowerCase()
    const hue = ({ui:317,font:271,texture:180,image:180,model:207,actor:215,animation:250,particles:36,
      scene:138,arena:32,world:138,audio:17,voice:17,database:47} as Record<string,number>)[group]
    chip.style.setProperty('--hue',String(hue ?? [...group].reduce((h,ch) => (h*31+ch.charCodeAt(0))%360,11)))
    return chip
  }))
}
export function textureDetails(content:HTMLElement,check:import('../texture').TextureCheck) {
  const message = check.error
  const size = check.width && check.height ? check.width+' × '+check.height+(check.bits ? ' · '+check.bits+' bpp' : '') : ''
  content.textContent = [size,message && t('Error')+' · '+t(message)].filter(Boolean).join(' · ')
  if (message) content.dataset.issue = 'error'
}

export function details(path:string,meta:Metadata,update:()=>void) {
  const content = node('div','asset-info')
  const [kind,usage] = describeFile(path)
  const heading = node('strong','',path.split('/').pop())
  const name = effectLabel(meta)
  if (name) heading.append(node('small','effect-name',name))
  content.append(heading)
  const action = ({
    SCN:'Edit placements and export SCN or Vortex ZIP',ED:'Edit particle layers and export ED',
    DFF:'Preview model and materials',BSP:'Preview world and materials',
    FBS:__STUDIO_SCRIPTS__ && /_fb0x0[45]\.fbs$/i.test(path) ? 'Script IDE' : 'Inspect metadata only',WAV:'Preview waveform',
  } as Record<string,string>)[ext(path)] ?? (kind === 'font' ? 'Edit paired font and export ZIP' :
    ['image','texture'].includes(kind) ? 'Preview and convert, or export a BMP texture pair' : '')
  if (action) content.append(node('p','asset-action',action))
  if (path.includes('/')) content.append(node('p','hint',path.slice(0,path.lastIndexOf('/'))))
  content.append(node('p','',usage))
  const fields = node('dl')
  for (const [label,value] of [['Source',originLabel(meta)],['Type',ext(path)],['Size',fileSize(meta.size)],['Modified',modified(meta)]]) {
    fields.append(node('dt','',label),node('dd','',value))
  }
  if (meta.replaces) fields.append(node('dt','','Overrides'),node('dd','',replacedLabel(meta.replaces)))
  const tags = node('input')
  tags.setAttribute('aria-label',t('Tags'))
  tags.placeholder = t('Comma-separated tags')
  tags.maxLength = 256
  const key = tagKey(path,meta)
  tags.value = localStorage.getItem(key) ?? ''
  tags.onkeydown = event => {
    if (event.key === 'Enter') tags.blur()
    if (event.key === 'Escape') { tags.value = localStorage.getItem(key) ?? ''; tags.blur() }
  }
  tags.onchange = () => {
    const values = [...new Set(tags.value.split(',').map(s => s.trim()).filter(Boolean))]
    tags.value = values.join(', ')
    localStorage.setItem(key,tags.value)
    update()
    showTags(chips,meta.tags ?? [kind])
  }
  const chips = node('div','tags')
  showTags(chips,meta.tags ?? [kind])
  content.append(fields,node('h3','','Tags'),chips,tags)
  return content
}
