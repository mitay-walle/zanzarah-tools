import { locales } from './locale-index.ts'

const battles = ['critical-hit','very-effective','ineffective','catch','mana','defeated','caught','round','enchanted','victory']
export function localizedAsset(file:string) {
  let key=file.toLowerCase().replaceAll('\\','/').replace(/^.*?((?:resources|data)\/)/,'$1')
  if (/^(bitmaps|textures|audio|videos|worlds)\//.test(key)) key='resources/'+key
  const upscale=/\/[rz](?:ms000|lp00[0-4]|fn00[0-3])/.test(key)
  key=key.replace(/\/[rz]ms000/,'/bms000').replace(/\/[rz]lp00/,'/hlp00').replace(/\/[rz]fn00/,'/fnt00')
    .replace(/(?:\.hd)?\.bik$/,'.zza')
  const languages=locales[key] ?? []
  const battle=/\/bms000t\.(bmp|dds)$/.test(key)
  const baked=battle || /\/hlp00[0-4]t\.bmp$/.test(key)
  const voice=/\/voices\/amy\/.+\.wav$/.test(key)
  const movie=/\/_v00[0-6]\.zza$/.test(key)
  const font=/\/fnt00[0-3][mt]\.bmp$/.test(key)
  const tags:string[]=[]
  if(languages.length) {
    tags.push('LOC')
    if(baked) tags.push('TXT')
    if(voice || movie) tags.push('VO')
    if(key.endsWith('.zsub')) tags.push('SUB')
    if(font) tags.push('font')
    if(!upscale) tags.push(...languages)
    if(!upscale && languages.length<2) tags.push(languages.includes('UK')?'no-RU':'no-UK')
  }
  return {tags, languages, baked, frames:battle?battles:[], upscale, voice, movie}
}
