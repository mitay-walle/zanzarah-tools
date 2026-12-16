import { originLabel, type Metadata } from './asset-info'
import { t } from './locale'
import { node } from './ui'

const labels = ['Name','Type','Size','Modified','Source','Tags']
const minimum = [116,52,60,84,65,58]
const initial = [0,55,64,90,90,68]
const collator = new Intl.Collator(undefined,{numeric:true,sensitivity:'base'})

export function assetColumns(list:HTMLElement, info:Map<string,Metadata>, ext:(path:string)=>string, render:()=>void) {
  const saved = localStorage.getItem('zz.asset-table')?.split(',').map(Number) ?? []
  let sort = labels[saved[0]] ? saved[0] : 0
  let direction = saved[1] === -1 ? -1 : 1
  const widths = initial.map((value,i) => saved[i+2] >= minimum[i] && saved[i+2] <= 1600 ? saved[i+2] : value)
  function save() {
    localStorage.setItem('zz.asset-table',[sort,direction,...widths].join(','))
  }
  function layout() {
    widths.forEach((width,i) => list.style.setProperty('--col'+i,width ? width+'px' : 'minmax(116px,1fr)'))
    list.style.setProperty('--table-width',widths[0] ? 'var(--table-min)' : 'max(100%,var(--table-min))')
    list.style.setProperty('--table-min',widths.reduce((sum,w,i) => sum+(w || minimum[i]),0)+'px')
  }
  layout()
  function compare(a:string,b:string) {
    const name = collator.compare(a.slice(a.lastIndexOf('/')+1),b.slice(b.lastIndexOf('/')+1)) || collator.compare(a,b)
    if (!sort) return name*direction
    if (sort === 1) return collator.compare(ext(a),ext(b))*direction || name
    if (sort >= 4) {
      const field = (m:Metadata) => sort === 4 ? originLabel(m) : (m.tags ?? []).join(',')
      return collator.compare(field(info.get(a)!),field(info.get(b)!))*direction || name
    }
    const key = sort === 2 ? 'size' : 'lastModified'
    const left = info.get(a)?.[key], right = info.get(b)?.[key]
    if (left === undefined || right === undefined) return Number(left === undefined)-Number(right === undefined) || name
    return (left-right)*direction || name
  }
  function header() {
    const row = node('div','file-head')
    row.setAttribute('role','row')
    labels.forEach((label,i) => {
      const cell = node('div','column')
      cell.setAttribute('role','columnheader')
      if (i === sort) cell.setAttribute('aria-sort',direction === 1 ? 'ascending' : 'descending')
      const button = node('button','sort',label)
      button.title = t('Sort by') + ' ' + t(label)
      button.onclick = () => {
        direction = sort === i ? -direction : 1
        sort = i
        save()
        list.scrollTop = 0
        render()
        list.querySelectorAll<HTMLButtonElement>('.sort')[i].focus({preventScroll:true})
      }
      const grip = node('span','resize')
      grip.title = t('Drag to resize. Double-click to reset.')
      grip.setAttribute('aria-label',t('Resize')+' '+t(label))
      grip.setAttribute('role','separator')
      grip.setAttribute('aria-orientation','vertical')
      grip.tabIndex = 0
      const resize = (width:number) => {
        if (i && !widths[0]) widths[0] = row.children[0].getBoundingClientRect().width
        widths[i] = Math.min(1600,Math.max(minimum[i],Math.round(width)))
        layout()
      }
      grip.onpointerdown = e => {
        if (e.button !== 0) return
        e.preventDefault()
        e.stopPropagation()
        const start = cell.getBoundingClientRect().width
        grip.setPointerCapture(e.pointerId)
        grip.onpointermove = move => resize(start+move.clientX-e.clientX)
      }
      grip.onlostpointercapture = () => { grip.onpointermove = null; save() }
      grip.ondblclick = () => { widths[i] = initial[i]; layout(); save() }
      grip.onkeydown = e => {
        if (!['ArrowLeft','ArrowRight'].includes(e.key)) return
        e.preventDefault()
        resize(cell.offsetWidth + (e.key === 'ArrowRight' ? 8 : -8))
        save()
      }
      cell.append(button,grip)
      row.append(cell)
    })
    return row
  }
  return {header,compare}
}
