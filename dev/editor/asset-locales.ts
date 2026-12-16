import { localizedAsset } from '../localized-assets'
import { language } from './locale'
import { node } from './ui'
import { tagKey, type Metadata } from './asset-info'
import { isImage } from './images'

const storageKey=(file:string,meta:Metadata)=>'zz.text.'+tagKey(file,meta)
export function localeTags(file:string,meta:Metadata) {
  const tags=localizedAsset(file).tags
  if(isImage(file) && localStorage.getItem(storageKey(file,meta)))tags.push('TXT','LOC')
  return tags
}
export function localeDetails(content:HTMLElement,file:string,meta:Metadata,update:()=>void) {
  const info=localizedAsset(file)
  if(!info.languages.length && !isImage(file))return
  const tr=(en:string,ru:string)=>language==='ru'?ru:en
  const section=node('section','asset-locale')
  section.append(node('h3','',tr('Localization','Локализация')))
  if(info.languages.length) {
    section.append(node('p','',tr('Source packs','Исходные переводы')+' · '+info.languages.join(' / ')))
    if(info.upscale)section.append(node('p','',tr('Upscaled variant. Coverage refers to the source sheet.','Увеличенная версия. Языки указаны для исходного листа.')))
    if(info.movie || info.voice)section.append(node('p','',info.movie?tr('Movie soundtrack','Озвучение видео'):tr('Amy voice clip','Голос Эми')))
  }
  if(isImage(file)){
    const label=node('label','',tr('Baked text · frame IDs','Текст на изображении · номера кадров'))
    const marks=node('input')
    marks.type='text';marks.maxLength=256
    marks.placeholder=tr('e.g. 0, 3 or * for all','Например 0, 3 или * для всех')
    marks.setAttribute('aria-label',label.textContent!)
    const key=storageKey(file,meta)
    const known=info.frames.length?info.frames.map((_,i)=>i).join(', '):info.baked?'*':''
    marks.value=localStorage.getItem(key) ?? known
    marks.oninput=()=>marks.setCustomValidity('')
    marks.onchange=()=>{
      const value=marks.value.trim()
      if(value && value!=='*' && (!/^\d{1,5}(\s*,\s*\d{1,5})*$/.test(value) ||
          (info.frames.length && value.split(',').some(i=>Number(i)>=info.frames.length)))){
        marks.setCustomValidity(tr('Invalid frame list','Проверьте номера кадров'));marks.reportValidity();return
      }
      if(value && value!==known)localStorage.setItem(key,value)
      else {localStorage.removeItem(key);marks.value=known}
      update()
    }
    label.append(marks);section.append(label)
    if(info.frames.length){
      const rows=node('details')
      rows.append(node('summary','',tr('10 battle captions','10 боевых надписей')))
      info.frames.forEach((name,i)=>rows.append(node('p','',i+' · '+name)))
      section.append(rows)
    }
    if(!info.baked && meta.tags?.includes('OCR?'))section.append(node('p','',tr('OCR candidate. Confirm the frames above.','OCR нашёл возможный текст. Проверьте кадры.')))
  }
  content.append(section)
}
