import { ArrowUp, ChevronDown, ChevronLeft, ChevronRight, Folder, FolderOpen, PanelLeft } from 'lucide'
import { originLabel, type Metadata } from './asset-info'
import { language, t } from './locale'
import { button, icon, node } from './ui'

type FolderNode = {key:string; name:string; parent?:FolderNode; children:Map<string,FolderNode>; source?:Metadata}

export function projectFolders(host:HTMLElement,list:HTMLElement,refresh:()=>void) {
  const panel = node('div','project-browser')
  const tree = node('div','folder-tree scroll')
  tree.setAttribute('role','tree')
  const bar = node('div','folder-bar')
  const crumbs = node('div','breadcrumbs')
  const root:FolderNode = {key:'',name:'All assets',children:new Map()}
  const nodes = new Map<string,FolderNode>()
  const parents = new Map<string,string[]>()
  const expanded = new Set<string>()
  let restored = false
  function remember() {
    localStorage.setItem('zz.folders',JSON.stringify({current:current().key,expanded:[...expanded]}))
  }
  let trail = ['']
  let position = 0
  let locale = language
  const current = () => nodes.get(trail[position]) ?? root
  const back = button('Back folder',ChevronLeft,() => history(-1))
  const forward = button('Forward folder',ChevronRight,() => history(1))
  const up = button('Parent folder',ArrowUp,() => visit(current().parent))
  const toggle = button('Folder tree',PanelLeft,() => {
    tree.hidden = !tree.hidden
    localStorage.setItem('zz.folder-tree',tree.hidden ? 'hidden' : 'shown')
    draw()
  })
  tree.hidden = localStorage.getItem('zz.folder-tree') === 'hidden'
  bar.append(toggle,back,forward,up,crumbs)
  const divider = node('div','folder-divider')
  divider.setAttribute('role','separator')
  divider.setAttribute('aria-orientation','vertical')
  divider.tabIndex = 0
  const widthKey = 'zz.folder-width'
  const saved = Number(localStorage.getItem(widthKey))
  if (Number.isFinite(saved) && saved > 0) tree.style.flexBasis = saved+'px'
  function resize(width:number) {
    tree.style.flexBasis = Math.max(0,Math.round(width))+'px'
  }
  function saveWidth() {
    tree.style.flexBasis = tree.offsetWidth+'px'
    localStorage.setItem(widthKey,String(tree.offsetWidth))
  }
  divider.onpointerdown = e => {
    if (e.button !== 0 || !e.isPrimary) return
    e.preventDefault()
    const start = tree.offsetWidth
    divider.setPointerCapture(e.pointerId)
    divider.onpointermove = move => resize(start+move.clientX-e.clientX)
  }
  divider.onlostpointercapture = () => { divider.onpointermove = null; saveWidth() }
  divider.ondblclick = () => {
    tree.style.removeProperty('flex-basis')
    localStorage.removeItem(widthKey)
  }
  divider.onkeydown = e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    e.stopPropagation()
    resize(tree.offsetWidth + (e.key === 'ArrowRight' ? 8 : -8))
    saveWidth()
  }
  new ResizeObserver(() => {
    if (panel.clientWidth) divider.setAttribute('aria-valuenow',String(Math.round(100*tree.offsetWidth/panel.clientWidth)))
  }).observe(tree)
  panel.append(tree,divider,list)
  host.append(bar,panel)

  function label(dir:FolderNode) {
    if (dir === root) return t(dir.name)
    if (dir.source) return originLabel(dir.source)
    return dir.name.toLowerCase() === 'effects' ? t('Particles') : dir.name
  }
  function show() {
    for (let dir = current().parent; dir; dir = dir.parent) expanded.add(dir.key)
    list.scrollTop = 0
    remember()
    draw()
    refresh()
    tree.querySelector('[aria-selected=true]')?.scrollIntoView({block:'nearest'})
  }
  function visit(dir?:FolderNode) {
    if (!dir || dir === current()) return
    trail.splice(++position,Infinity,dir.key)
    show()
  }
  function history(step:number) {
    const index = position+step
    if (index < 0 || index >= trail.length) return
    position = index
    show()
  }
  function draw() {
    divider.setAttribute('aria-label',t('Resize')+' '+t('Folder tree'))
    locale = language
    const here = current()
    back.disabled = position === 0
    forward.disabled = position === trail.length-1
    up.disabled = !here.parent
    toggle.setAttribute('aria-pressed',String(!tree.hidden))
    crumbs.replaceChildren()
    const ancestors:FolderNode[] = []
    for (let dir:FolderNode|undefined = here; dir; dir = dir.parent) ancestors.unshift(dir)
    for (const dir of ancestors) {
      if (dir.parent) crumbs.append(icon(ChevronRight))
      const part = node('button')
      part.textContent = label(dir)
      part.onclick = () => visit(dir)
      part.disabled = dir === here
      crumbs.append(part)
    }
    crumbs.scrollLeft = crumbs.scrollWidth
    const offset = tree.scrollTop
    tree.replaceChildren()
    function branch(dir:FolderNode,depth:number) {
      const row = node('div','folder-entry')
      const open = expanded.has(dir.key)
      const active = dir === here
      const children = [...dir.children.values()].sort((a,b) => label(a).localeCompare(label(b),undefined,{numeric:true}))
      row.style.paddingLeft = depth*13+'px'
      row.setAttribute('role','treeitem')
      row.setAttribute('aria-level',String(depth+1))
      row.setAttribute('aria-selected',String(active))
      row.setAttribute('aria-label',label(dir))
      row.tabIndex = active || (here === root && !tree.childElementCount) ? 0 : -1
      if (children.length) row.setAttribute('aria-expanded',String(open))
      const arrow = node('span','folder-arrow')
      if (children.length) arrow.append(icon(open ? ChevronDown : ChevronRight))
      const name = node('span')
      name.textContent = label(dir)
      row.append(arrow,icon(active ? FolderOpen : Folder),name)
      const focus = () => tree.querySelector<HTMLElement>('[aria-selected=true]')?.focus({preventScroll:true})
      function expand(value:boolean) {
        if (value) expanded.add(dir.key)
        else expanded.delete(dir.key)
        if (!value && ancestors.includes(dir) && !active) visit(dir)
        else { remember(); draw() }
        focus()
      }
      row.onclick = event => {
        if (children.length && arrow.contains(event.target as Node)) expand(!open)
        else {
          if (children.length) expanded.add(dir.key)
          if (active) { remember(); draw() }
          else visit(dir)
          focus()
        }
      }
      row.onkeydown = event => {
        if (event.altKey) return
        const rows = [...tree.querySelectorAll<HTMLElement>('.folder-entry')]
        const next = rows[rows.indexOf(row)+(event.key === 'ArrowUp' ? -1 : 1)]
        switch (event.key) {
          case 'ArrowDown': case 'ArrowUp': next?.click(); break
          case 'ArrowLeft': if (open && children.length) expand(false); else { visit(dir.parent); focus() } break
          case 'ArrowRight': if (open && children.length) next?.click(); else if (children.length) expand(true); break
          case 'Enter': case ' ': if (children.length) expand(!open); break
          default: return
        }
        event.preventDefault()
      }
      tree.append(row)
      if (open) children.forEach(child => branch(child,depth+1))
    }
    for (const dir of [...root.children.values()].sort((a,b) => label(a).localeCompare(label(b),undefined,{numeric:true}))) branch(dir,0)
    tree.scrollTop = offset
  }
  host.addEventListener('keydown',event => {
    if (event.target instanceof Element && event.target.closest('input,select,textarea')) return
    if (event.key === 'Backspace' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault()
      if (position) history(-1)
      else visit(current().parent)
      tree.querySelector<HTMLElement>('[tabindex="0"]')?.focus({preventScroll:true})
      return
    }
    if (event.altKey && ['ArrowLeft','ArrowRight','ArrowUp'].includes(event.key)) {
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'ArrowUp') visit(current().parent)
      else history(event.key === 'ArrowLeft' ? -1 : 1)
      tree.querySelector<HTMLElement>('[aria-selected=true]')?.focus({preventScroll:true})
    }
  },true)
  function index(info:Map<string,Metadata>,reveal?:string) {
    root.children.clear()
    nodes.clear()
    nodes.set('',root)
    parents.clear()
    function addPath(file:string,meta:Metadata) {
      const parts = file.split('/').slice(0,-1).filter(Boolean)
      if (/^(resources|pack)$/i.test(parts[0])) parts.shift()
      const source = meta.origin+'|'+(meta.pack ?? meta.source ?? '')
      let parent = root
      for (const [i,name] of [source,...parts].entries()) {
        const key = parent.key+'/'+encodeURIComponent(name.toLowerCase())+'/'
        let child = nodes.get(key)
        if (!child) {
          child = {key,name,parent,children:new Map(),source:i ? undefined : meta}
          nodes.set(key,child)
          parent.children.set(key,child)
        }
        parent = child
      }
      const paths = parents.get(file) ?? []
      paths.push(parent.key)
      parents.set(file,paths)
    }
    for (const [file,meta] of info) {
      addPath(file,meta)
      const base = meta.replaces
      if (base) addPath(file,{...base,origin:base.source ? 'mod' : 'game'})
    }
    if (!restored && info.size) {
      restored = true
      try {
        const saved = JSON.parse(localStorage.getItem('zz.folders') ?? '{}') as {current?:string;expanded?:string[]}
        for (const key of saved.expanded ?? []) if (nodes.has(key)) expanded.add(key)
        if (saved.current && nodes.has(saved.current)) {
          trail = []
          for (let dir = nodes.get(saved.current); dir; dir = dir.parent) trail.unshift(dir.key)
          position = trail.length-1
        }
      } catch { localStorage.removeItem('zz.folders') }
    }
    if (!nodes.has(trail[position])) { trail = ['']; position = 0 }
    else {
      const before = trail.slice(0,position+1).filter(key => nodes.has(key))
      trail = before.concat(trail.slice(position+1).filter(key => nodes.has(key)))
      position = before.length-1
    }
    const target = reveal && parents.get(reveal)?.[0]
    if (target && target !== current().key) {
      trail.splice(++position,Infinity,target)
      list.scrollTop = 0
    }
    draw()
  }
  function children() {
    const directories = [...current().children.values()].sort((a,b) => label(a).localeCompare(label(b),undefined,{numeric:true}))
    for (const dir of directories) {
      const row = node('button','folder-tile')
      const text = node('span')
      text.textContent = label(dir)
      row.append(icon(Folder),text)
      row.setAttribute('aria-pressed','false')
      row.onclick = () => {
        list.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false')
        row.setAttribute('aria-pressed','true')
      }
      const open = () => {
        expanded.add(dir.key)
        visit(dir)
        list.querySelector<HTMLButtonElement>('.folder-tile,.asset')?.focus({preventScroll:true})
      }
      row.ondblclick = open
      row.onkeydown = event => {
        if (event.key === 'Enter') {
          event.preventDefault()
          if (!event.repeat) open()
          return
        }
        if (event.altKey || !event.key.startsWith('Arrow')) return
        const options = [...list.querySelectorAll<HTMLButtonElement>('.folder-tile,.asset')]
        const cols = list.classList.contains('asset-grid') ? getComputedStyle(list).gridTemplateColumns.split(' ').length : 1
        const step = event.key === 'ArrowUp' ? -cols : event.key === 'ArrowDown' ? cols : event.key === 'ArrowLeft' ? -1 : 1
        const next = options[options.indexOf(row)+step]
        if (next) { next.focus(); next.click() }
        event.preventDefault()
      }
      list.append(row)
    }
  }
  return {
    index,children,
    root:() => current() === root,
    includes:(file:string,recursive:boolean) => parents.get(file)?.some(parent =>
      recursive ? parent.startsWith(current().key) : parent === current().key),
    translate:() => { if (locale !== language) draw() },
    reset:() => { trail = ['']; position = 0; expanded.clear(); localStorage.removeItem('zz.folders') },
  }
}
