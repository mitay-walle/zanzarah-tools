import { creationButton, addFlare, triggerFields } from './creation'
import { encounterInspector } from './encounters'
import { sceneKind, sceneLabel } from './scene-kind'
import { triggerKinds, triggerLabel, type Trigger } from '../triggers'
import { DoorOpen, UserRound, Route, PawPrint, Camera, Cloud, Package, Hand, Users } from 'lucide'
import { flareName, flareInspector } from './flares'
import { previewScene } from './scene'
import { materials } from './materials'
import { projectFolders } from './folders'
import { effectSummary } from '../effects'
import { describeFile, effectLabel, details, textureDetails, ext, fileSize, modified, originLabel, replacedLabel, showTags, tagKey, type Metadata } from './asset-info'
import { assetColumns } from './asset-columns'
import { describe, option, t } from './locale'
import { localeDetails, localeTags } from './asset-locales'
import { inspectTexture, isImage } from './images'
import { inspectorPreview, preview, thumbnails } from './preview'
import { ArrowLeft, ArrowRight, Box, Boxes, ChevronDown, ChevronRight, Eye, EyeOff, File, FileBox, FileMusic, FolderOpen, Image, Layers, Lightbulb, Sun, MapPin, Search, Trash2, Upload } from 'lucide'
import { environmentInspector } from './environment'
import { spatialName, spatialInspector, location } from './spatial'
import { gizmoColor, saveScene, type Loader } from 'virtual:zanzarah'
import { edit, transform, applyTransform, type Entity, type Selection } from './history'
import { button, icon, node } from './ui'

export interface PackedAsset { path:string; pack:string; size:number; lastModified:number; load:()=>Promise<Blob> }
export interface LocalAsset extends Metadata { path:string; id:string }
interface FileMount {
  id: string
  index(): Promise<string[]>
  entity: {
    reset(): void
    clearMod?(): void
    mountResources?(files: FileList, mod:boolean, packed:PackedAsset[]): number
    mountLocal?(assets:LocalAsset[], fetchBlob:(id:string) => Promise<Blob>):void
    replacedSource?(path:string,source:string):Metadata['replaces']
    metadata?(path:string):(Metadata & {file?:File}) | undefined
    files?:File[]
  }
}
export interface Editor extends HTMLElement {
  systems: { selectable: Selection; loader: Loader; fs: {fileSystems: FileMount[]; includes(options:{url:string}):Promise<boolean>} }
}

const triggerIcons = new Map([
  ['Travel',DoorOpen],
  ['NPCs',UserRound],
  ['Waypoints',Route],
  ['Creatures',PawPrint],
  ['Cameras',Camera],
  ['Environment',Cloud],
  ['Items',Package],
  ['Interactions',Hand],
  ['Multiplayer',Users],
])

function triggerGroup(el:Entity) {
  const data = el.components?.['z-trigger']?.data
  return data && (data.kind === 35 ? 'Lens flares' : triggerKinds.get(data.kind)?.[1] ?? 'Triggers')
}

function triggerDetails(data:Trigger) {
  const details = node('dl','trigger-details')
  function row(key:string,value:string|number) {
    details.append(node('dt','',key),node('dd','',String(value)))
  }
  row('Trigger kind',data.kind)
  const shapes:Record<string,string> = {UnknownTrigger0:'Box',UnknownTrigger1:'Sphere',UnknownTrigger2:'Point'}
  row('Collider',shapes[data.type] ?? data.type)
  if (data.type === 'UnknownTrigger1') row('Radius',Number(data.radius.toFixed(3)))
  if (data.kind === 0) {
    row('Source entry',data.params[0])
    row('Target entry',data.params[1])
  } else if (data.kind === 3) row('NPC modifier',data.params[1])
  else row('Parameters',data.params.join(' · '))
  return details
}

export function nameOf(el: Entity) {
  const c = el.components
  if(c['z-spatial']?.data)return spatialName(c['z-spatial'].data)
  const trigger = c['z-trigger']?.data
  if (trigger) return flareName(el) || triggerLabel(trigger,t)
  return el.dataset.asset || c['z-model']?.data?.fileName || c['z-fo-model']?.data?.fileName ||
    c['z-world']?.data?.fileName || c['z-entity']?.data?.type || 'Entity'
}

function typeOf(el: Entity) {
  return el.components['z-entity']?.data?.type ?? el.dataset.asset?.split('.').pop() ?? 'entity'
}

function filter(label: string, change: () => void) {
  const input = node('input')
  input.type = 'search'
  input.placeholder = label
  describe(input,label)
  input.oninput = change
  const wrapper = node('label','search')
  wrapper.append(icon(Search),input)
  return { wrapper, input }
}

export function importFiles() {
  const input = node('input')
  input.type = 'file'
  input.multiple = true
  input.onchange = () => {
    const dataTransfer = new DataTransfer()
    for (const file of input.files ?? []) dataTransfer.items.add(file)
    document.dispatchEvent(new DragEvent('drop', {dataTransfer,cancelable:true}))
  }
  input.click()
}

export function assetBrowser(frame: Editor, report: (text: string,severity?:string) => void, openFont: (mask:string, texture:string) => void, openEffect:(path:string,files:string[])=>void, activate:(name:string)=>boolean, inspect:()=>void, activeMod:()=>string,openScripts:(table:string)=>void) {
  const element = node('section', 'assets panel')
  const controls = node('div','filter-row')
  const list = node('div','asset-list scroll')
  const search = filter('Search assets', render)
  const kind = node('select')
  describe(kind,'Asset type')
  kind.onchange = render
  let files: string[] = []
  let revision = 0
  const mounts = frame.systems.fs.fileSystems
  const browser = mounts.find(m => m.id === 'browser')?.entity
  const recognition = new Map<string,string>()
  const pending = new Map<string,HTMLElement>()
  let recognizing = false
  async function scan() {
    if (recognizing) return
    recognizing = true
    try {
      while (pending.size) {
        const [file,row] = pending.entries().next().value!
        pending.delete(file)
        if (!row.isConnected || recognition.has(file)) continue
        const current = revision
        const {recognize} = await import('./recognition')
        const detected = await recognize(file)
        const tag = detected==='UI' ? 'OCR?' : detected
        if (current !== revision) continue
        recognition.set(file,tag)
        const meta = info.get(file)
        if (!tag || !meta?.tags || meta.tags.includes(tag)) continue
        meta.tags.unshift(tag)
        for (const item of list.querySelectorAll<HTMLElement>('.asset')) {
          if (item.dataset.control !== file) continue
          const tags = item.querySelector<HTMLElement>('.tags')
          if (tags) showTags(tags,meta.tags)
        }
        if (selectedFile === file) {
          const label = document.querySelector<HTMLElement>('.asset-info .tags')
          if (label) showTags(label,meta.tags)
        }
      }
    } catch (error) {
      console.warn('Texture recognition',error)
    } finally { recognizing = false }
  }
  const previews = thumbnails(list,(file,row) => {
    if (recognition.has(file) || !isImage(file) || /FNT\d{3}[MT]\.BMP$/i.test(file)) return
    pending.set(file,row)
    void scan()
  })
  const largePreview = inspectorPreview()
  const info = new Map<string,Metadata>()
  const sourceOf = (file:string) => info.get(file)?.source ?? ''
  let archiveName = ''
  frame.addEventListener('archive-selected',event => { archiveName = (event as CustomEvent<string>).detail })
  let selectedFile = ''
  let restoreSelection = true
  const target = document.getElementById('target')!
  const shared=(window.frameElement as (HTMLIFrameElement & {studioMod?:{id:string;filter:(doc:Document,key:string,change:(on:boolean)=>void)=>HTMLElement;scenes:()=>Promise<{path:string}[]>}})|null)?.studioMod
  const worldsKey = shared && shared.id!=='local' ? 'zz.open-worlds.'+shared.id : 'zz.open-worlds'
  const roots = () => [...target.querySelectorAll<HTMLElement>(':scope > [data-asset]')]
  function worldKey(file:string) {
    const meta = info.get(file)
    return meta && meta.origin !== 'import' && /\.(scn|bsp)$/i.test(file) ? tagKey(file,meta) : ''
  }
  function rememberWorlds() {
    const keys = roots().map(root => worldKey(root.dataset.asset!)).filter(Boolean)
    localStorage.setItem(worldsKey,keys.join('\n'))
  }
  new MutationObserver(rememberWorlds).observe(target,{childList:true})
  const pendingWorlds = new Set((localStorage.getItem(worldsKey) ?? '').split('\n').filter(Boolean))
  function forgetWorlds() {
    pendingWorlds.clear()
    localStorage.removeItem(worldsKey)
  }
  frame.addEventListener('folders-cleared',forgetWorlds)
  frame.addEventListener('mod-switch',forgetWorlds)
  async function restoreWorlds(version:number) {
    if (!pendingWorlds.size) return
    const mounted = new Map(files.map(file => [worldKey(file),file]))
    for (const key of pendingWorlds) {
      if (version !== revision) return
      const file = mounted.get(key)
      if (!file) continue
      pendingWorlds.delete(key)
      if (roots().some(root => root.dataset.asset === file)) continue
      const source = sourceOf(file)
      if (source && ((!shared && activeMod() && activeMod() !== source) || !activate(source))) continue
      try {
        await frame.systems.loader.loadFile(file,undefined,true)
      } catch (error) { report(file+' · '+String(error)) }
    }
  }
  let opening:AbortController | undefined
  frame.addEventListener('mod-switch',() => {
    selectedFile = ''
    archiveName = ''
    search.input.value = ''
    kind.value = ''
    folders.reset()
  })
  frame.addEventListener('selection-changed',() => {
    selectedFile = ''
  })
  function selectedDetails() {
    const entity = frame.systems.selectable.getSelectedEntity()
    const file = selectedFile || entity?.dataset.asset
    if (!file) return null
    const meta = info.get(file)
    if (!meta) return null
    const content = details(file,meta,() => { delete meta.tags; render() })
    localeDetails(content,file,meta,() => { delete meta.tags; render(); inspect() })
    if (/\.(dds|bmp)$/i.test(file)) {
      const status = node('p','texture-check')
      content.querySelector('dl')!.before(status)
      if (meta.texture) textureDetails(status,meta.texture)
      else void inspectTexture(file).then(check => { meta.texture = check; textureDetails(status,check) })
    }
    if (/\/lsf000[mt]\.(bmp|dds)$/i.test(file)) {
      content.append(node('p','','Shared lens flare atlas'))
      const scene = activeScene(frame)
      if (scene) content.append(addFlare(scene))
    }
    const visual = entity?.hasAttribute('dff-model') ? null : largePreview(file)
    if (visual) content.firstElementChild!.after(visual)
    return content
  }
  function choose(file:string) {
    const source = sourceOf(file)
    const type = ext(file)
    const select = () => {
      selectFile(file)
      reveal(file)
    }
    if (/^(?:.*\/)?FNT[0-9]{3}[MT]\.BMP$/i.test(file)) {
      const pair = (suffix:string) => files.find(name => name.toLowerCase() === file.slice(0,-5).toLowerCase()+suffix)
      const mask = pair('m.bmp'), texture = pair('t.bmp')
      if (!mask || !texture) return report(t('Import both M and T font bitmaps'))
      if (originLabel(info.get(mask)!) !== originLabel(info.get(texture)!)) return report(t('Both font files must have the same source'))
      if (source && !activate(source)) return
      select()
      openFont(mask,texture)
      return
    }
    const script = /(?:^|\/)_fb0x0([45])\.fbs$/i.exec(file)
    if (__STUDIO_SCRIPTS__ && script) {
      if (source && !activate(source)) return
      select()
      openScripts(script[1])
      return
    }
    if (type === 'ED') {
      if (source && !activate(source)) return
      select()
      openEffect(file,files)
      return
    }
    if (!['SCN','DFF','BSP','AED','OBJ','MTL'].includes(type)) {
      select()
      if (isImage(file)) preview(file)
      return
    }
    if (source && !activate(source)) return
    if (type !== 'MTL') select()
    const match = [...document.querySelectorAll<Entity>('#target > a-entity')].find(el => el.dataset.asset === file)
    if (match) frame.systems.selectable.select(match)
    else frame.dispatchEvent(new CustomEvent('file-selected',{detail:{fileName:file,signal:opening?.signal}}))
    inspect()
    reveal(file)
  }
  let ordered:string[] = []
  let reveal: (file:string) => void = () => {}
  function navigate(step:number,from?:string) {
    const current = from ?? list.querySelector<HTMLButtonElement>('.asset[aria-pressed=true]')?.dataset.control
    const index = current ? ordered.indexOf(current) : -1
    const file = ordered[index < 0 ? (step < 0 ? ordered.length-1 : 0) : index+step]
    if (!file) return
    selectFile(file)
    reveal(file)
  }
  const previous = button('Previous asset',ArrowLeft,() => navigate(-1))
  const next = button('Next asset',ArrowRight,() => navigate(1))
  search.input.addEventListener('keydown',event => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    navigate(event.key === 'ArrowDown' ? 1 : -1)
  })
  list.addEventListener('keydown',event => {
    const target = event.target
    if (!(target instanceof HTMLButtonElement) || !target.matches('.asset') || event.altKey || !event.key.startsWith('Arrow')) return
    const columns = grid() ? getComputedStyle(list).gridTemplateColumns.split(' ').length : 1
    const step = event.key === 'ArrowUp' ? -columns : event.key === 'ArrowDown' ? columns : event.key === 'ArrowLeft' ? -1 : 1
    event.preventDefault()
    const options = [...list.querySelectorAll<HTMLButtonElement>('.folder-tile,.asset')]
    const item = options[options.indexOf(target)+step]
    if (item) { item.focus(); item.click() }
    else if (step > 0) navigate(step,target.dataset.control)
  })
  function selectFile(file:string) {
    opening?.abort()
    opening = new AbortController()
    // Opening an MTL applies it to the currently selected OBJ.
    const target = frame.systems.selectable.getSelectedEntity()
    if (target && !(ext(file) === 'MTL' && target.hasAttribute('obj-model'))) frame.systems.selectable.unselect()
    selectedFile = file
    const meta = info.get(file)
    if (meta) localStorage.setItem('zz.selected-asset',tagKey(file,meta))
    list.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed','false')
    list.querySelector(`.asset[data-control="${CSS.escape(file)}"]`)?.setAttribute('aria-pressed','true')
    previous.disabled = ordered.indexOf(file) <= 0
    next.disabled = !ordered.length || ordered.at(-1) === file
    inspect()
  }
  const clear = button('Clear all files',Trash2, () => {
    for (const mount of mounts) mount.entity.reset()
    frame.dispatchEvent(new Event('folders-cleared'))
  })
  const zoom = node('input')
  zoom.type = 'range'
  zoom.min = '24'
  zoom.max = '160'
  zoom.value = '44'
  describe(zoom,'Asset size')
  const value = node('output','tile-size',zoom.value + ' px')
  const table = () => zoom.value === zoom.min
  const grid = () => Number(zoom.value) >= 96
  zoom.oninput = () => {
    list.style.setProperty('--thumb',zoom.value + 'px')
    if (table() !== list.classList.contains('file-table') || grid() !== list.classList.contains('asset-grid')) render()
    value.value = table() ? t('Table') : zoom.value + ' px'
  }
  let changedOnly=false
  const scenePaths=new Set<string>()
  if(shared){
    const changed=shared.filter(document,'assets',on=>{
      changedOnly=on
      void shared.scenes().then(files=>{
        scenePaths.clear()
        for(const file of files)scenePaths.add(file.path.toLowerCase())
        render()
      })
    })
    controls.append(changed)
    frame.addEventListener('project-scene-saved',event=>{
      scenePaths.add((event as CustomEvent<string>).detail.toLowerCase())
      if(changedOnly)render()
    })
  }
  controls.append(previous,next,search.wrapper, kind, zoom, value, button('Import files',Upload,importFiles),clear)
  element.append(controls)
  const folders = projectFolders(element,list,render)
  let nextPage: IntersectionObserver | undefined
  const columns = assetColumns(list,info,ext,render)
  function render() {
    const focused = list.querySelector<HTMLButtonElement>('.asset:focus')?.dataset.control
    const oldScroll = list.scrollTop
    const oldCount = list.querySelectorAll('.tile').length
    nextPage?.disconnect()
    previews.reset()
    list.replaceChildren()
    const compact = table()
    list.classList.toggle('file-table',compact)
    value.value = compact ? t('Table') : zoom.value + ' px'
    list.classList.toggle('asset-grid',grid())
    if (compact) list.append(columns.header())
    folders.translate()
    const recursive = changedOnly || !!(search.input.value.trim() || kind.value)
    if (!recursive) folders.children()
    const active = selectedFile || frame.systems.selectable.getSelectedEntity()?.closest<HTMLElement>('[data-asset]')?.dataset.asset || ''
    search.input.title = t('Search assets · is:override · is:mine · is:error')
    const query = search.input.value.toLowerCase().trim().split(/\s+/)
    for (const file of files) {
      const meta = info.get(file)!
      if (meta.tags) continue
      const [tag] = describeFile(file)
      const categories = file.toLowerCase().split('/').slice(0,-1).filter(part =>
        !['resources','pack','data','models','bitmaps','textures','audio','effects'].includes(part) && part !== tag+'s' && !(tag === 'scene' && part === 'worlds'))
      meta.tags = [...new Set([sceneKind(file),...localeTags(file,meta),recognition.get(file) ?? '',/\/lsf000[mt]\.(bmp|dds)$/i.test(file) ? 'flare' : '',tag,...categories,...(localStorage.getItem(tagKey(file,meta)) ?? '').split(', ')].filter(Boolean))]
    }
    const rows:string[] = []
    for (const file of files.sort(columns.compare)) {
      if (changedOnly && !scenePaths.has(file.toLowerCase().replace(/^\//,''))) continue
      if (kind.value && ext(file) !== kind.value) continue
      const meta = info.get(file)!
      if (!folders.includes(file,recursive)) continue
      const origin = originLabel(meta)
      const tags = meta.tags!.flatMap(tag => [tag,sceneLabel(tag,true)]).join(', ')
      const names = meta.effect ? [...meta.effect.names,...meta.effect.types,...meta.effect.types.map(t)].join(' ') : ''
      const haystack = (file + ' ' + origin + ' ' + tags + ' ' + names).toLowerCase()
      if (!query.every(term => {
        const [prefix,...parts] = term.split(':')
        const value = parts.join(':')
        if (prefix === 'is' && value === 'error') return !!meta.texture?.error
        if (prefix === 'is' && value === 'override') return !!meta.replaces
        if (prefix === 'is' && value === 'mine') return !!meta.source && meta.source === activeMod()
        if (prefix === 'tag' && value) return meta.tags!.some(tag => tag.toLowerCase().includes(value) || sceneLabel(tag,true).toLowerCase().includes(value))
        if (prefix === 'type' && value) return ext(file).toLowerCase() === value
        if (prefix === 'source' && value) return origin.toLowerCase().includes(value)
        return haystack.includes(term)
      })) continue
      rows.push(file)
    }
    function appendRow(file:string) {
      const meta = info.get(file)!
      const origin = originLabel(meta)
      const source = sourceOf(file)
      const type = ext(file)
      const shape = type === 'SCN' ? Layers : ['SKA','WAV'].includes(type) ? FileMusic : isImage(file) ? Image :
        ['DFF','BSP','OBJ','AED'].includes(type) ? FileBox : File
      const item = button(file,shape,() => selectFile(file))
      item.ondblclick = () => choose(file)
      item.onkeydown = event => {
        if (event.key !== 'Enter') return
        event.preventDefault()
        if (!event.repeat) choose(file)
      }
      item.className = 'asset'
      if (file.includes('/')) item.title = file.slice(0,file.lastIndexOf('/'))
      item.dataset.origin = meta.origin
      if (source) item.dataset.source = source
      item.setAttribute('aria-pressed',String(file === active))
      const filename = node('span','filename',file.split('/').pop())
      const issue = meta.texture?.error
      if (issue) {
        item.dataset.issue = 'error'
        item.title = [t(issue),item.title].filter(Boolean).join('\n')
      }
      const label = effectLabel(meta)
      if (meta.replaces) {
        const description = t('Overrides')+' '+replacedLabel(meta.replaces)+' · '+origin
        const mark = icon(Layers)
        mark.classList.add('override-mark')
        filename.prepend(mark)
        item.dataset.override = 'true'
        item.setAttribute('aria-description',description)
        item.title = [description,item.title].filter(Boolean).join('\n')
      }
      if (source && source === activeMod()) item.dataset.mine = 'true'
      if (label) filename.append(node('small','effect-name',label))
      item.append(filename)
      if (compact) item.append(node('span','',type),node('span','',fileSize(meta.size)),node('span','',modified(meta)))
      if (compact || (meta.origin === 'mod' && folders.root())) {
        const badge = node('span','origin',origin)
        item.append(badge)
      }
      const labels = node('span','tags')
      showTags(labels,meta.tags!)
      item.append(labels)
      previews.add(item,file)
      const tile = node('div','tile')
      tile.append(item)
      list.append(tile)
    }
    ordered = rows
    previous.disabled = ordered.indexOf(active) <= 0
    next.disabled = !ordered.length || ordered.at(-1) === active
    reveal = file => {
      const row = Array.from(list.querySelectorAll<HTMLButtonElement>('.asset')).find(el => el.dataset.control === file)
      row?.focus({preventScroll:true})
      row?.scrollIntoView({block:'nearest',inline:'nearest'})
    }
    let cursor = 0
    function appendPage() {
      const end = Math.min(rows.length,cursor + (cursor === 0 && oldScroll ? Math.max(120,oldCount,ordered.indexOf(active)+1) : 120))
      while (cursor < end) appendRow(rows[cursor++])
      if (cursor === rows.length) return
      const sentinel = node('div','next-page')
      list.append(sentinel)
      nextPage = new IntersectionObserver(entries => {
        if (!sentinel.isConnected || !entries.some(entry => entry.isIntersecting)) return
        nextPage?.disconnect()
        sentinel.remove()
        appendPage()
      },{root:list,rootMargin:'320px'})
      nextPage.observe(sentinel)
    }
    appendPage()
    list.scrollTop = oldScroll
    if (focused) reveal(active || focused)
    if (!list.querySelector('.tile,.folder-tile')) {
      const empty = node('div','empty')
      empty.append(icon(FolderOpen),node('strong','',files.length ? 'No matching assets' : 'Drop files or a folder here'))
      if (!files.length) empty.append(node('span','','DFF · SCN · BSP · AED · ED · SKA · OBJ · DDS · PNG · JPEG · WebP · GIF · BMP · ZIP'))
      list.append(empty)
    }
  }
  async function index(dropped=false) {
    const current = ++revision
    const entries = await Promise.all(mounts.map(mount => mount.index()))
    if (current !== revision) return
    const unique = new Map<string,string>()
    for (const file of entries.flat()) {
      if (!file.endsWith('/') && !unique.has(file.toLowerCase())) unique.set(file.toLowerCase(),file)
    }
    files = [...unique.values()].sort()
    pending.clear()
    recognition.clear()
    previews.reset(true)
    previews.index(files)
    largePreview('')
    info.clear()
    const loose = new Map(mounts.find(m => m.id === 'dnd')?.entity.files?.map(file => [file.name,file]))
    const providers = new Map<string,string>()
    entries.forEach((paths,i) => {
      for (const path of paths) if (!providers.has(path)) providers.set(path,mounts[i].id)
    })
    const summaries:Promise<void>[] = []
    for (const file of files) {
      const provider = providers.get(file)
      const data = provider === 'browser' ? browser?.metadata?.(file) : undefined
      const imported = loose.get(file)
      const source = provider === 'zip' ? archiveName : data?.source
      const meta:Metadata = {source,pack:data?.pack,effect:data?.effect,origin:source ? 'mod' : data ? 'game' : 'import',
        size:data?.size ?? imported?.size,lastModified:data?.lastModified ?? imported?.lastModified}
      meta.replaces = provider === 'zip' && source ? browser?.replacedSource?.(file,source) : data?.replaces
      info.set(file,meta)
      const local = data?.file ?? imported
      if (local && ext(file) === 'ED' && local.size <= 262144) {
        summaries.push(local.arrayBuffer().then(buffer => { meta.effect = effectSummary(new Uint8Array(buffer)) }))
      }
    }
    const checks = [...info].filter(([path,meta]) => meta.origin !== 'game' && /\.(dds|bmp)$/i.test(path))
    async function checkTextures() {
      while (revision === current && checks.length) {
        const [file,meta] = checks.pop()!
        const check = meta.texture = await inspectTexture(file)
        if (revision === current && check.error) report(file+' · '+t(check.error),'Error')
      }
    }
    await Promise.allSettled([...summaries,...Array.from({length:Math.min(4,checks.length)},checkTextures)])
    if (revision !== current) return
    if (!info.has(selectedFile)) selectedFile = ''
    folders.index(info,dropped && !search.input.value.trim() && !kind.value ? [...loose.keys()].at(-1) : undefined)
    const selected = kind.value
    kind.replaceChildren(option('All types',''))
    for (const type of new Set(files.map(ext))) kind.add(option(type,type))
    if (files.some(file => ext(file) === selected)) kind.value = selected
    clear.disabled = !files.length
    if (restoreSelection && files.length) {
      restoreSelection = false
      const key = localStorage.getItem('zz.selected-asset')
      if (key && !selectedFile && !dropped) selectedFile = files.find(file => tagKey(file,info.get(file)!) === key) ?? ''
      if (selectedFile) inspect()
    }
    render()
    await restoreWorlds(current)
  }
  function update(event?:Event) { index((event as CustomEvent<{id:string}> | undefined)?.detail?.id === 'dnd').catch(error => report(String(error))) }
  frame.addEventListener('fs-updated',update)
  update()
  return {element, render,selectFile,selectedDetails,selectedPath:() => selectedFile,files:()=>files,choose}
}

function toggle(el: Entity) {
  const before = el.object3D.visible
  edit(el, 'Visibility', before, !before, (target,value) => target.setAttribute('visible',String(value)))
}

type Origin={field:string;ids:string[];active:string[];conflict:boolean}
let sceneOrigins:Record<string,Record<string,Origin[]>>={}
function ownership(el:HTMLElement) {
  const name=el.closest<HTMLElement>('[data-asset]')?.dataset.asset?.split(/[\\/]/).pop()?.replace(/\.scn$/i,'').toLowerCase()
  const rows=name&&el.dataset.mergeKey?sceneOrigins[name]?.[el.dataset.mergeKey]:undefined
  if(!rows?.length)return
  const project=(window.frameElement as (HTMLIFrameElement & {studioMod?:{id:string}})|null)?.studioMod?.id
  const own=(r:Origin)=>!!project&&project!=='local'&&r.ids.includes(project)
  const conflict=rows.some(r=>r.conflict&&own(r))
  const kind=conflict?'conflict':rows.some(own)?'current':'other'
  const ru=localStorage.getItem('zz.language')==='ru'
  const detail=rows.map(r=>r.ids.map(id=>{
    const author=r.active.includes(id)
    const prefix=author?(ru?'Изменено модом: ':'Changed by mod: '):(ru?'Перекрытый мод: ':'Overridden mod: ')
    return (r.conflict&&own(r)?'⚠ ':'')+r.field+' · '+prefix+id.replace(/-local$/,'').replace(/-/g,' ')
  }).join('\n')).join('\n')
  return {detail,conflict,names:[...new Set(rows.flatMap(r=>r.active))].join(', '),color:`var(--origin-${kind}, #b09bcc)`}
}
export function hierarchy(frame: Editor, target: HTMLElement, particleTree:()=>((list:HTMLElement,query:string)=>void) | undefined) {
  let particles = false
  let sceneQuery = ''
  let lastPick: {entity:Entity; time:number} | undefined
  const element = node('section','hierarchy panel')
  const list = node('div','scroll')
  const search = filter('Find an object',render)
  async function loadOrigins(){
    try{
      const data=await fetch('/merge',{method:'POST',headers:{'Content-Type':'application/json','X-ZZ-Editor':'1'},body:'{"op":"origins"}'}).then(r=>r.json())
      if(!data.scenes)throw Error(data.error)
      sceneOrigins=data.scenes
      render()
      frame.dispatchEvent(new Event('deployment-loaded'))
    }catch{sceneOrigins={};render()}
  }
  void loadOrigins()
  window.addEventListener('focus',()=>{void loadOrigins()})
  const collapsed = new Set((localStorage.getItem('zz.collapsed') ?? '').split('\n').filter(Boolean))
  const create=creationButton(frame,()=>activeScene(frame))
  const bar=node('div','filter-row')
  bar.append(create,search.wrapper)
  element.append(bar,list)
  function render() {
    const tree = particleTree()
    if (particles !== Boolean(tree)) {
      if (tree) sceneQuery = search.input.value
      search.input.value = tree ? '' : sceneQuery
      particles = Boolean(tree)
      list.scrollTop = 0
    }
    create.disabled=!!tree||!activeScene(frame)
    const query = search.input.value.trim().toLowerCase()
    if (tree) return tree(list,query)
    list.replaceChildren()
    const selected = frame.systems.selectable.getSelectedEntity()
    function add(el: Entity, depth: number) {
      if (!el.components) return
      const children = [...el.querySelectorAll<Entity>(':scope > a-entity[selectable]')]
      const title = t(nameOf(el))
      const type = typeOf(el)
      const root = el.closest<HTMLElement>('[data-asset]')
      const key = root?.dataset.asset+'|'+(root === el ? 'root' : title+'|'+type)
      const row = node('div','tree-row')
      row.style.paddingLeft = (6 + depth * 14) + 'px'
      const collapse = button('Toggle children',collapsed.has(key) ? ChevronRight : ChevronDown, () => {
        if (collapsed.has(key)) collapsed.delete(key)
        else collapsed.add(key)
        localStorage.setItem('zz.collapsed',[...collapsed].join('\n'))
        render()
      })
      if (!children.length) collapse.style.visibility = 'hidden'
      const shape = flareName(el) ? Sun : type === 'trigger' ? triggerIcons.get(triggerGroup(el) ?? '') ?? MapPin : type === 'sound' ? FileMusic : type === 'effect' ? Sun : type === 'light' ? Lightbulb : children.length ? Boxes : Box
      const pick = button(title, shape, () => {})
      // Selection rebuilds the rows between clicks, so track the underlying entity.
      pick.onclick = event => {
        const twice = event.detail && lastPick?.entity === el && event.timeStamp - lastPick.time < 500
        lastPick = event.detail && !twice ? { entity:el,time:event.timeStamp } : undefined
        frame.systems.selectable.select(el)
        if (twice) frame.dispatchEvent(new Event('frame-selection'))
      }
      pick.className = 'pick'
      const glyph = pick.querySelector('svg')
      if (glyph) glyph.style.color = '#'+gizmoColor(type.toLowerCase()).toString(16).padStart(6,'0')
      pick.append(node('span','',title))
      pick.removeAttribute('title')
      const visible = el.object3D.visible
      const eye = button(visible ? 'Hide object' : 'Show object',visible ? Eye : EyeOff, () => toggle(el))
      row.setAttribute('aria-selected',String(selected === el))
      const source=ownership(el)
      if(source){
        const tag=node('small','',source.conflict?'⚠':'●')
        tag.style.color=source.color
        tag.title=row.title=source.detail
        pick.prepend(tag)
      }
      row.append(collapse,pick,eye)
      if ((title+' '+type+' '+(source?.detail??'')).toLowerCase().includes(query)) list.append(row)
      if (!query && collapsed.has(key)) return
      const groups = new Map<string,Entity[]>()
      for (const child of children) {
        const kind = typeOf(child)
        const label = kind === 'trigger' ? triggerGroup(child) ?? 'Triggers' : kind === 'light' ? 'Lights' : kind==='dynamic_model'?'Dynamic models':kind==='sound'?'3D sounds':kind==='effect'?'Scene effects':
          child.matches('[z-model],[z-fo-model]') ? 'Models' : ''
        if (!label || query) add(child,depth + 1)
        else {
          if (!groups.has(label)) groups.set(label,[])
          groups.get(label)!.push(child)
        }
      }
      for (const [label,members] of groups) {
        const groupKey = key+'|'+label
        const folded = collapsed.has(groupKey)
        const heading = button(label,folded ? ChevronRight : ChevronDown,() => {
          if (folded) collapsed.delete(groupKey)
          else collapsed.add(groupKey)
          localStorage.setItem('zz.collapsed',[...collapsed].join('\n'))
          render()
        },true)
        heading.className = 'scene-group'
        heading.style.paddingLeft = (9 + (depth+1)*14)+'px'
        heading.setAttribute('aria-expanded',String(!folded))
        heading.append(node('small','',String(members.length)))
        list.append(heading)
        if (!folded) for (const member of members) add(member,depth + 2)
      }
    }
    for (const child of target.querySelectorAll<Entity>(':scope > a-entity')) add(child,0)
    if (!list.childElementCount) list.append(node('div','empty',query ? 'No matches' : 'No objects in the scene'))
  }
  return {element,render}
}

function field(title: string, value: string, change: (value: string) => void, numeric = false) {
  const label = node('label','property',title)
  const input = node('input')
  describe(input,title)
  if (numeric) {
    input.type = 'number'
    input.step = 'any'
  }
  input.value = value
  input.onchange = () => {
    if (numeric && !Number.isFinite(input.valueAsNumber)) input.value = value
    else change(input.value)
  }
  input.onkeydown = event => {
    if (event.key === 'Enter') input.blur()
    if (event.key === 'Escape') { input.value = value; input.blur() }
  }
  label.append(input)
  return label
}

export function activeScene(frame: Editor) {
  return frame.systems.selectable.getSelectedEntity()?.closest<Entity>('[z-scene]') ??
    document.querySelector<Entity>('#target > [z-scene]')
}

export function exportScene(frame: Editor) {
  const scene = activeScene(frame)?.components['z-scene']
  if (scene) saveScene(scene.getData())
}

export function inspector(frame: Editor, selectedDetails:()=>HTMLElement|null) {
  const element = node('section','inspector scroll')
  frame.addEventListener('deployment-loaded',()=>render())
  frame.addEventListener('model-loaded',event => {
    if (event.target === frame.systems.selectable.getSelectedEntity()) render()
  })
  function render() {
    element.replaceChildren()
    const el = frame.systems.selectable.getSelectedEntity()
    const summary = selectedDetails()
    const preview = summary?.querySelector<HTMLElement>('.asset-preview')
    if (summary) element.append(summary)
    if (preview && (!el || el.components['z-scene'])) element.append(preview)
    if (summary?.classList.contains('window-inspector') || (!el && summary)) return
    if (!el) {
      const empty = node('div','empty')
      empty.append(icon(Box),node('strong','','Nothing selected'),node('span','','Select an object in a view or the hierarchy.'))
      element.append(empty)
      return
    }
    const source=ownership(el)
    if(source){
      const note=node('div','',source.detail)
      note.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;padding:8px;font-size:12px;color:'+source.color
      element.append(note)
    }
    const header = node('div','inspect-title')
    header.append(icon(Box),node('strong','',nameOf(el)))
    if (!summary) element.append(header,node('small','category',typeOf(el)))
    const scene = el.components['z-scene']?.data?.scene
    if (scene) {
      for (const [section, title] of [['Version','About'],['Misc','Scene'],['Backdrop','Backdrop']] as const) {
        const values = scene[section]
        if (!values) continue
        element.append(node('h3','',title))
        for (const [key,value] of Object.entries(values)) {
          if (typeof value !== 'string' || key.startsWith('_')) continue
          const label = key[0].toUpperCase() + key.slice(1).replace(/[A-Z]/g, ch => ' ' + ch.toLowerCase())
          element.append(field(label,value,next => edit(el,label,value,next,(target,text) => {
            const record = target.components['z-scene']!.data.scene[section]!
            Object.assign(record,{[key]:text})
          })))
        }
      }
      element.append(creationButton(frame,()=>el,true),environmentInspector(el))
      element.append(button('Load all models',Boxes, () => {
        void previewScene(el,frame.systems.fs)
      },true))
      return
    }
    const snapshot = transform(el)
    for (const key of ['position','rotation','scale'] as const) {
      const spatial=el.components['z-spatial']
      if(spatial?.data&&(key!=='position'||!location(spatial.data.row)))continue
      if (flareName(el) && key !== 'position') continue
      const axes = node('div','axes')
      axes.append(node('span','axis-name',key === 'rotation' ? 'Rotation' : key))
      snapshot[key].forEach((value,i) => {
        const axis = 'XYZ'[i]
        const label = field(axis,String(Number(value.toFixed(5))),text => {
          const next = structuredClone(snapshot)
          next[key][i] = Number(text)
          edit(el,key + ' ' + axis,snapshot,next,applyTransform)
        },true)
        describe(label.querySelector('input')!,key + ' ' + axis)
        axes.append(label)
      })
      element.append(axes)
    }
    if(el.components['z-spatial']?.data)element.append(spatialInspector(el,frame))
    else if (flareName(el)) element.append(flareInspector(el))
    else if (el.components['z-trigger']?.data.kind===8) element.append(encounterInspector(el))
    else if (el.components['z-trigger']) element.append(triggerFields(el)??triggerDetails(el.components['z-trigger'].data))
    element.append(button(el.object3D.visible ? 'Hide object' : 'Show object',Eye,() => toggle(el),true))
    const model = el.components['z-model'] ?? el.components['z-fo-model'] ?? el.components['z-world']
    if (model && !el.matches('[dff-model],[bsp-model]')) element.append(button('Load model',FileBox, () => model.handleLoadModel(),true))
    if (preview) preview.remove()
    if (!materials(el,element) && preview) element.append(preview)
  }
  return {element,render}
}
