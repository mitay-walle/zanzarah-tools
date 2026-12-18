import { triggerReference } from '../triggers'
import {windowDesigner} from './windows'
import {available} from 'virtual:window-tools'
import { effectEditor } from './effect'
import { packIndex } from '../pack'
import { studioConsole } from './console'
import { createDockview, themeDark } from 'dockview'
import 'dockview/dist/styles/dockview.css'
import { Archive, FolderOpen, FileDown, LayoutGrid, Moon, ArrowLeft, Plus, Redo2, RotateCcw, Sun, Trash2, Undo2, Upload } from 'lucide'
import { modelTexture } from './images'
import { spellPreview } from './effect-renderer'
import { worldLookup } from './world-lookup'
import { actorPreview, saveMod, readBlob, sceneBytes } from 'virtual:zanzarah'
import { fontEditor } from './font'
import { describe, language, switchLanguage, t, translateTree } from './locale'
import { setSaveStates } from './scene-state'
import type { SaveState } from '../save-state'
import { cameras } from './cameras'
import { activeScene, assetBrowser, exportScene, hierarchy, importFiles, inspector, nameOf, type Editor, type LocalAsset, type PackedAsset } from './gui'
import { history, trackGizmos, type Entity } from './history'
import { button, icon, node } from './ui'

export function startStudio(scene: HTMLElement) {
  const frame = scene as Editor
  const target = document.getElementById('target')!
  const tools = document.getElementById('tools')!
  const dock = document.getElementById('dock')!
  const status = document.getElementById('status')!
  const {panel:consolePanel,report,run:launch,stop} = studioConsole(status,() => open('console'))
  for (const el of document.querySelectorAll<HTMLElement>('#render-tools :is(summary,h3,legend,label,option,button)')) {
    const text = [...el.childNodes].find(n => n.nodeType === Node.TEXT_NODE && n.textContent?.trim())?.textContent?.trim()
    if (text) el.dataset.caption = el.dataset.hint = text
  }
  describe(document.getElementById('range')!,'Depth range')
  const mount = cameras(frame)
  trackGizmos(frame)
  const font = fontEditor(report)
  const effects = effectEditor(report,(path):void => assets.selectFile(path))
  frame.addEventListener('fs-updated',() => { if (fontMode.querySelector('.effect-editor')) showScene(); effects.reset() })
  frame.addEventListener('fs-updated',font.discardSources)
  const fontMode = node('div','font-mode')
  const back = button('Back to scene',ArrowLeft,showScene,true)
  let designer: ReturnType<typeof windowDesigner> | undefined
  const designing=()=>!!designer?.element.isConnected
  let mode = 0
  function display(panel:HTMLElement) {
    const focused = document.activeElement
    if (!api.getPanel('view')) addView()
    api.getPanel('view')!.api.setActive()
    fontMode.replaceChildren(back,panel)
    translateTree(fontMode)
    primary!.append(fontMode)
    primary!.classList.add('editing-font')
    if (focused instanceof HTMLElement && focused.matches('.asset')) focused.focus({preventScroll:true})
  }
  let primary: HTMLElement | undefined
  function showScene() {
    mode++
    const editingEffect = designing() || fontMode.querySelector('.effect-editor')
    effects.close()
    api.getPanel('catalog')?.api.close()
    if(designing())designer?.element.remove()
    if (editingEffect) {
      panels.hierarchy.render()
      panels.inspector.render()
    }
    primary?.classList.remove('editing-font')
    fontMode.remove()
  }
  const shared=(window.frameElement as (HTMLIFrameElement & {studioMod?:{
    id:string;name:string
    saveScene(path:string,data:ArrayBuffer):Promise<void>
    scenes():Promise<Array<{path:string;data:ArrayBuffer;modified:number}>>
  }})|null)?.studioMod
  let activeMod = ''
  const project = node('span','active-mod')
  status.after(project)
  let showHostLink:(()=>void)|undefined
  function showProject() {
    showHostLink?.()
    project.textContent = shared ? t('Active mod')+' · '+shared.name : activeMod ? t('Active mod') + ' · ' + activeMod : t('No active mod')
  }
  function activate(name:string,replace=false) {
    if(shared&&!replace)return true
    if (activeMod && (name !== activeMod || replace)) {
      if (!window.confirm(t('Switch mod and discard open edits? Export first to keep changes.') + '\n' + activeMod + ' → ' + name)) return false
      frame.dispatchEvent(new Event('mod-switch'))
      frame.systems.loader.clear()
      showScene()
      font.close()
      for (const mount of frame.systems.fs.fileSystems) {
        if (mount.id === 'zip' || mount.id === 'dnd') mount.entity.reset()
        if (mount.id === 'browser') mount.entity.clearMod?.()
      }
    }
    activeMod = name
    showProject()
    return true
  }
  const host=window.frameElement as (HTMLIFrameElement & {returnToScripts?:(table?:string,uid?:string)=>void;openDatabase?:()=>void}) | null
  function scriptContext() {
    const scene=activeScene(frame)
    const name=scene?.components['z-scene']?.data.scene.Misc.sceneFile ?? ''
    const triggers=Array.from(scene?.querySelectorAll<Entity>('[z-trigger]') ?? []).flatMap(el=>{
      const data=el.components['z-trigger']?.data
      return data ? [{id:data.id,kind:data.kind,name:nameOf(el)}] : []
    })
    return {name,number:name.match(/\d+/)?.[0],triggers}
  }
  if (host?.returnToScripts) Object.assign(host,{scriptContext})
  const previewActor = (model:string,canvas:HTMLCanvasElement)=>{
    const spell=/^spell:(-?\d+):(-?\d+)$/.exec(model)
    if(spell)return spellPreview(Number(spell[1]),Number(spell[2]),assets.files(),canvas)
    return actorPreview(model,canvas,modelTexture)
  }
  function scripts(table?:string,database=false) {
    if(database && host?.openDatabase && (shared||!activeMod)) { host.openDatabase();return }
    const current=fontMode.querySelector<HTMLIFrameElement>('.script-ide')
    if(database && current?.isConnected){
      current.contentDocument?.getElementById('tablesTab')?.click()
      return
    }
    const selected=frame.systems.selectable.getSelectedEntity()?.components['z-trigger']?.data
    const uid=!table && selected?.kind===3 ? triggerReference(selected) : undefined
    if(host?.returnToScripts && (shared||!activeMod)) {
      host.returnToScripts(table,uid)
      return
    }
    showScene()
    const editor = node('iframe','script-ide')
    editor.title = t('Script IDE')
    editor.dataset.project = activeMod || 'game'
    editor.dataset.table = table ?? '5'
    if(uid) editor.dataset.uid=uid
    if(database) editor.dataset.database='true'
    Object.assign(editor,{scriptContext,previewActor,...worlds,loadStudioTables:async () => {
      const pairs = await Promise.all([2,4,5,6].map(async id => {
        const path = 'Data/_fb0x0'+id+'.fbs'
        if (!await frame.systems.fs.includes({url:path})) {
          if(id===2) return [id,null] as const
          throw Error(t('Open the game folder including Data'))
        }
        return [id,new Uint8Array(await (await readBlob(path)).arrayBuffer())] as const
      }))
      return Object.fromEntries(pairs)
    }})
    editor.src = './script-ide/index.html'
    display(editor)
  }
  frame.addEventListener('fs-updated',() => {
    if (fontMode.querySelector('.script-ide')) showScene()
  })
  const assets = assetBrowser(frame,report,(mask,texture) => {
    showScene()
    const request = mode
    font.load(mask,texture).then(loaded => {
      if (loaded && request === mode) display(font.element)
    }).catch(error => report(String(error)))
  },(path,files) => {
    showScene()
    effects.load(path,files).then(panel => {
      if (!panel) return
      if (assets.selectedPath() !== path) return showScene()
      if (!api.getPanel('hierarchy')) open('hierarchy')
      display(panel)
      panels.hierarchy.render()
      panels.inspector.render()
      panels.inspector.element.scrollTop = 0
    }).catch(error => report(String(error)))
  },activate,() => {
    open('inspector')
    panels.inspector.render()
    panels.inspector.element.scrollTop = 0
  },() => shared?.id||activeMod,scripts)
  const worlds=worldLookup(assets.files,path=>{
    showScene()
    if(!api.getPanel('view'))addView()
    api.getPanel('view')!.api.setActive()
    assets.choose(path)
  })
  const panels = {
    assets,console:consolePanel,
    hierarchy: hierarchy(frame,target,()=>designing()?designer?.tree:effects.hierarchy()),
    inspector: inspector(frame,() => {
      if(designing() && designer)return designer.inspector
      const summary = assets.selectedDetails()
      const fields = effects.inspector(assets.selectedPath())
      if (!summary || !fields) return summary
      const details = node('details','effect-meta')
      details.append(node('summary','','Asset details'),...Array.from(summary.children).slice(1))
      summary.append(fields,details)
      return summary
    }),
  }
  const titles = { console:'Console', hierarchy:'Hierarchy', assets:'Asset browser', inspector:'Inspector' }
  type Panel = keyof typeof panels
  let catalog:HTMLElement | undefined
  function openCatalog(title:string,element:HTMLElement) {
    const current=api.getPanel('catalog')
    if(current) current.api.setActive()
    else {
      catalog=element
      api.addPanel({id:'catalog',component:'catalog',title,
        position:api.getPanel('view') ? {referencePanel:'view',direction:'within'} : undefined})
    }
    return ()=>api.getPanel('catalog')?.api.close()
  }
  const api = createDockview(dock,{
    theme:themeDark,
    createComponent({name,id}) {
      // Accept old saved layouts long enough to remove the obsolete tab.
      if (name === 'catalog') return {element:catalog ?? node('div'),init() {},dispose(){catalog=undefined}}
      if (name === 'font') return { element:node('div'),init() {} }
      if (name !== 'camera') {
        const panel = panels[name as Panel]
        return { element:panel.element, init() { panel.render() } }
      }
      const element = node('section','camera-panel panel')
      if (id === 'view') primary = element
      const dispose = mount(id,element)
      return {element,init() {},dispose}
    },
  })
  function open(id: Panel) {
    const existing = api.getPanel(id)
    if (existing) return existing.api.setActive()
    if (id === 'console' && api.getPanel('assets')) {
      api.addPanel({id,component:id,title:t(titles[id]),position:{referencePanel:'assets',direction:'within'}})
      return
    }
    const direction = id === 'assets' || id === 'console' ? 'below' : id === 'inspector' ? 'right' : 'left'
    api.addPanel({id,component:id,title:t(titles[id]),
      initialWidth:id === 'hierarchy' ? 208 : 264, initialHeight:188,
      position:api.getPanel('view') ? {referencePanel:'view',direction} : {direction}})
  }
  function addView() {
    let n = 1
    while (api.getPanel(n === 1 ? 'view' : 'view-' + n)) n++
    api.addPanel({id:n === 1 ? 'view' : 'view-' + n,component:'camera',title:t('Viewport') + ' ' + n,
      position:api.getPanel('view') ? {referencePanel:'view',direction:'right'} : undefined})
  }
  function reset() {
    api.clear()
    addView()
    open('hierarchy')
    open('inspector')
    open('assets')
    open('console')
    open('assets')
    api.getPanel('view')!.api.setActive()
  }
  const layoutKey = 'zz.layout.1'
  const saved = localStorage.getItem(layoutKey)
  try {
    if (saved) api.fromJSON(JSON.parse(saved) as ReturnType<typeof api.toJSON>)
    api.getPanel('font')?.api.close()
    api.getPanel('catalog')?.api.close()
    if (!api.panels.length) reset()
    if (!localStorage.getItem('zz.console-layout') && !api.getPanel('console') && api.getPanel('assets')) {
      open('console')
      open('assets')
    }
    localStorage.setItem('zz.console-layout','1')
    localStorage.setItem(layoutKey, JSON.stringify(api.toJSON()))
  } catch (error) {
    console.warn('Restoring default layout',error)
    reset()
  }
  function maximize() {
    if (api.hasMaximizedGroup()) api.exitMaximizedGroup()
    else api.activePanel?.api.maximize()
  }
  dock.addEventListener('dblclick',event => {
    if (event.target instanceof Element && event.target.closest('.dv-tab') && !event.target.closest('.dv-default-tab-action')) maximize()
  })
  api.onDidLayoutChange(() => localStorage.setItem(layoutKey, JSON.stringify(api.toJSON())))

  function studioLogo() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg')
    svg.setAttribute('viewBox','0 0 32 32')
    svg.setAttribute('aria-hidden','true')
    svg.innerHTML = '<path fill="none" stroke="currentColor" stroke-width="1.7" d="M16 3 28 16 16 29 4 16Z M11 11H21L11 21H21"/>'
    return svg
  }
  const logo = node('summary','brand')
  logo.setAttribute('aria-label',document.title)
  logo.append(studioLogo(),node('span','',document.title))
  const undo = button('Undo',Undo2,() => history.undo())
  const redo = button('Redo',Redo2,() => history.redo())
  const save = button('Save scene',FileDown,async () => {
    if(!shared)return exportScene(frame)
    const data=activeScene(frame)?.components['z-scene']?.getData()
    if(!data)return
    try {
      const file='Resources/Worlds/'+data.Misc.sceneFile+'.scn'
      await shared.saveScene(file,sceneBytes(data))
      frame.dispatchEvent(new CustomEvent('project-scene-saved',{detail:file}))
      report(t('Active mod')+' · '+shared.name+' / '+file)
    } catch(error){report(String(error))}
  },true)
  const gameOptions = node('div','commands')
  const gate = node('dialog')
  gate.id = 'workspace'
  gate.oncancel = event => event.preventDefault()
  const gateBar = node('div','brand')
  const choices = node('div','choices')
  const problem = node('output')
  const connected = node('div','connections')
  let pending = 0
  gateBar.append(studioLogo(),document.title)
  gate.append(gateBar,node('h2','','Choose a workspace'),node('p','','Select the game or a mod folder to start editing.'),choices,problem)
  document.body.append(gate)
  const locale = node('select')
  locale.id = 'language'
  describe(locale,'Interface language')
  locale.add(new Option('English','en'))
  locale.add(new Option('Русский','ru'))
  locale.value = language
  function folder(mod:boolean) {
    const input = node('input')
    input.type = 'file'
    input.webkitdirectory = true
    input.onchange = async () => {
      const browser = frame.systems.fs.fileSystems.find(item => item.id === 'browser')
      if (mod && !Array.from(input.files ?? []).some(file => !/\.pak$/i.test(file.name))) {
        if (gate.open) problem.value = t('No readable files in this folder')
        else report(t('No readable files in this folder'))
        return
      }
      if (mod && input.files?.length && !activate(input.files[0].webkitRelativePath.split('/')[0],true)) return
      const packed:PackedAsset[] = []
      const request = pending
      if (!mod) for (const file of input.files ?? []) {
        if (!/^(?:[^/]+\/)?resources\/[^/]+\.pak$/i.test(file.webkitRelativePath)) continue
        try {
          const header = new Uint8Array(await file.slice(0,8*1024*1024).arrayBuffer())
          for (const {path,size,offset} of packIndex(header,file.size)) {
            packed.push({path,pack:file.name,size,lastModified:file.lastModified,
              load:async () => file.slice(offset,offset+size)})
          }
        } catch (error) {
          report(file.name+' · '+String(error))
        }
      }
      if (request !== pending) return
      const count = input.files && browser?.entity.mountResources?.(input.files,mod,packed)
      if (!count) {
        const warning = t(mod ? 'No readable files in this folder' : 'Choose the game or Resources directory')
        if (gate.open) problem.value = warning
        else report(warning)
        return
      }
      pending++
      if (!mod) { setSaveStates([]); connected.replaceChildren(); stop() }
      gate.close()
      preferences.append(locale,theme)
      report(count + ' ' + t('assets mounted read-only'))
    }
    input.click()
  }
  for (const host of [gameOptions,choices]) {
    host.append(button('Open game folder',FolderOpen,() => folder(false),true),
      button('Open mod folder',FolderOpen,() => folder(true),true))
  }
  for (const type of ['dragover','drop']) {
    document.addEventListener(type,event => {
      if (!gate.open) {
        if (event instanceof DragEvent && event.type === 'drop' && event.dataTransfer) {
          const roots = [...event.dataTransfer.items].filter(item => item.webkitGetAsEntry()?.isDirectory ||
            /\.zip$/i.test(item.getAsFile()?.name ?? ''))
          if (!roots.length) return
          if (roots.length > 1) report(t('Open one mod at a time'))
          else {
            const name = roots[0].getAsFile()?.name ?? roots[0].webkitGetAsEntry()?.name ?? ''
            if (activate(name,true)) {
              frame.dispatchEvent(new CustomEvent('archive-selected',{detail:name}))
              return
            }
          }
        } else return
      }
      event.preventDefault()
      event.stopImmediatePropagation()
    },true)
  }
  const pack = button('Export Vortex ZIP',Archive,() => {
    const data = activeScene(frame)?.components['z-scene']?.getData()
    if (!data) return
    const name = data.Misc.sceneFile
    if (!/^[a-z0-9_-]+$/i.test(name) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name)) {
      report(t('Invalid scene file name. Use letters, digits, underscores or hyphens.'))
      return
    }
    saveMod(data,name).then(() => report(t('Install ZIP in Vortex') + '  /  Resources/Worlds/' + name + '.scn'))
      .catch(error => report(String(error)))
  },true)
  if(shared)gameOptions.append(button('Export SCN',FileDown,()=>exportScene(frame),true))
  else gameOptions.append(pack)
  if (import.meta.env.DEV) gameOptions.append(button('Reconnect local folders',RotateCcw,() => { void connect() },true))
  const menu = node('details')
  menu.id = 'main-menu'
  describe(logo,'Main menu')
  const flyout = node('div','options')
  const options = node('div','commands')
  options.append(node('h3','','Panels'),button('New viewport',Plus,addView,true))
  for (const id of Object.keys(titles) as Panel[]) {
    options.append(button(titles[id],LayoutGrid,() => open(id),true))
  }
  function viewButton(view:'scripts'|'database',action:()=>void){
    const label=view==='scripts'?'Script IDE':'Database'
    const el=node('button','icon-action',label)
    el.dataset.view=view
    el.dataset.control=label
    el.onclick=action
    return el
  }
  if(host?.returnToScripts) gateBar.append(viewButton('scripts',()=>host.returnToScripts?.()))
  if(host?.openDatabase) gateBar.append(viewButton('database',()=>host.openDatabase?.()))
  if(import.meta.env.DEV && available){
    options.append(button('Window Designer',LayoutGrid,()=>{
      showScene()
      designer??=windowDesigner(openCatalog)
      open('hierarchy')
      open('inspector')
      display(designer.element)
      panels.hierarchy.render()
      panels.inspector.render()
      panels.inspector.element.scrollTop=0
    },true))
  }
  options.append(button('Reset layout',RotateCcw,reset,true))
  menu.append(logo,flyout)
  const theme = button('Toggle theme',Sun,() => {
    applyTheme(document.documentElement.dataset.theme !== 'light')
    for (const entity of target.querySelectorAll<Entity>('[z-entity]')) entity.components['z-entity']?.refreshColor()
    assets.render()
    panels.hierarchy.render()
    panels.inspector.render()
  })
  function applyTheme(light: boolean) {
    const root = document.documentElement
    root.dataset.theme = light ? 'light' : 'dark'
    localStorage.setItem('zz.theme',root.dataset.theme)
    theme.replaceChildren(icon(light ? Moon : Sun))
    theme.dataset.hint = light ? 'Switch to dark theme' : 'Switch to light theme'
    theme.title = t(theme.dataset.hint)
    frame.querySelector('a-sky')?.setAttribute('color',getComputedStyle(root).getPropertyValue('--sky').trim())
  }
  const preferences = node('div','preferences')
  preferences.append(node('strong','','Interface'))
  applyTheme(localStorage.getItem('zz.theme') === 'light')
  const clear = button('Clear workspace',Trash2,() => frame.systems.loader.clear(),true)
  clear.dataset.hint = 'Clear workspace and undo history'
  gameOptions.prepend(button('Import',Upload,importFiles,true),save,clear,node('h3','','Game'))
  flyout.append(gameOptions,options,preferences,connected)
  tools.append(menu)
  if(__STUDIO_SCRIPTS__) tools.append(viewButton('scripts',()=>{
    const current=fontMode.querySelector<HTMLIFrameElement>('.script-ide')
    if(current?.isConnected){
      const db=current.contentDocument?.querySelector<HTMLIFrameElement>('#databaseView[open] iframe')
      if(db) db.contentDocument?.getElementById('backScripts')?.click()
      else current.focus()
    }else scripts()
  }))
  if(host?.openDatabase) tools.append(viewButton('database',()=>scripts(undefined,true)))
  tools.append(undo,redo)
  if(host?.returnToScripts){
    const returnToHost=button('Back to scripts',ArrowLeft,()=>host.returnToScripts?.(),true)
    returnToHost.hidden=!activeMod
    tools.append(returnToHost)
    showHostLink=()=>{returnToHost.hidden=!activeMod}
  }
  tools.append(node('span','spacer'),launch)
  document.addEventListener('click',event => {
    for (const details of tools.querySelectorAll('details')) {
      if (!event.composedPath().includes(details) || (event.target instanceof Element && event.target.closest('.options') && !event.target.closest('.preferences'))) details.open = false
    }
  })
  document.addEventListener('keydown',event => {
    if (gate.open) return
    if (event.key === 'Escape') tools.querySelectorAll('details').forEach(el => { el.open = false })
    if (document.querySelector('dialog[open],canvas[data-flying]')) return
    if ((event.ctrlKey || event.metaKey) && event.code === 'KeyS') {
      event.preventDefault()
      if (event.repeat) return
      const scriptsFrame = fontMode.querySelector<HTMLIFrameElement>('.script-ide')
      if(scriptsFrame) scriptsFrame.contentWindow?.focus()
      else if(designing())designer?.save()
      else if (fontMode.querySelector('.effect-editor')) effects.save()
      else if (fontMode.isConnected) font.save()
      else save.click()
      return
    }
    if (event.shiftKey && event.code === 'Space' && !event.ctrlKey && !event.metaKey) {
      if (event.target instanceof HTMLElement && event.target.closest('input,textarea,select,[contenteditable]')) return
      event.preventDefault()
      if (!event.repeat) maximize()
      return
    }
    if (!event.ctrlKey && !event.metaKey) return
    if (event.target instanceof HTMLElement && event.target.closest('input,textarea,select,[contenteditable]')) return
    const key = event.code === 'KeyZ' ? 'z' : event.code === 'KeyY' ? 'y' : event.key.toLowerCase()
    if (key !== 'z' && key !== 'y') return
    event.preventDefault()
    if(designing()){if(key==='z'&&!event.shiftKey)designer?.undo();return}
    if (key === 'y' || event.shiftKey) history.redo()
    else history.undo()
  })
  function refresh() {
    const selected = frame.systems.selectable.getSelectedEntity()
    undo.hidden = undo.disabled = !history.previous
    redo.hidden = redo.disabled = !history.next
    undo.title = t('Undo') + ' ' + t(history.previous ?? '') + ' (Ctrl+Z)'
    redo.title = t('Redo') + ' ' + t(history.next ?? '') + ' (Ctrl+Y)'
    save.disabled = pack.disabled = !activeScene(frame)
    clear.disabled = !target.childElementCount
    report((selected ? nameOf(selected) : t('Ready')) + '   /   ' + target.childElementCount + ' ' + t('open'))
    font.render()
    for (const panel of Object.values(panels)) panel.render()
  }
  history.addEventListener('change',refresh)
  frame.addEventListener('selection-changed',() => {
    if (frame.systems.selectable.getSelectedEntity()) showScene()
    refresh()
  })
  frame.addEventListener('asset-error',event => report((event as CustomEvent<string>).detail))
  new MutationObserver(refresh).observe(target,{childList:true,subtree:true})
  function applyLanguage() {
    switchLanguage(locale.value)
    showProject()
    for (const panel of Object.values(panels)) translateTree(panel.element)
    for (const panel of api.panels) {
      const key = titles[panel.id as Panel]
      panel.api.setTitle(key ? t(key) : t('Viewport') + ' ' + (panel.id.split('-')[1] ?? '1'))
    }
    problem.value = ''
    refresh()
  }
  locale.onchange = applyLanguage
  applyLanguage()
  function lock() {
    gateBar.append(locale,theme)
    problem.value = ''
    gate.showModal()
  }
  async function connect() {
    const run = ++pending
    const request = async (id:string) => {
      const result = await fetch('/__zz/' + id,{headers:{'X-ZZ-Editor':'1'},mode:'same-origin'})
      if (!result.ok) throw Error(t('Local folders unavailable'))
      return result
    }
    if (gate.open) problem.value = t('Connecting…')
    try {
      const {assets,mods,canLaunch,saves} = await (await request('index')).json() as {assets:LocalAsset[]; mods:string[]; canLaunch:boolean;saves?:SaveState[]}
      if (run !== pending) return
      if (!assets.length) {
        problem.value = ''
        if (!gate.open) report(t('Local folders unavailable'))
        return
      }
      const browser = frame.systems.fs.fileSystems.find(m => m.id === 'browser')?.entity
      if (!browser?.mountLocal) throw Error(t('Local folders unavailable'))
      setSaveStates(saves ?? [])
      launch.hidden = !canLaunch
      const edits=new Map<string,Blob>()
      for(const saved of await shared?.scenes()??[]){
        const id='project/'+saved.path
        edits.set(id,new Blob([saved.data]))
        assets.push({id,path:saved.path,source:shared?.id,size:saved.data.byteLength,lastModified:saved.modified})
      }
      browser.mountLocal(assets,async id => edits.get(id)??(await request(id)).blob())
      if(host){
        Object.assign(host,{previewActor,...worlds})
        host.dispatchEvent(new Event('actor-preview-ready'))
      }
      connected.replaceChildren(node('strong','','Local assets'),node('span','',String(assets.length)))
      if (mods.length) connected.append(node('strong','','Deployed mods'),node('span','',String(mods.length)),
        ...mods.map(name => node('small','',name)))
      gate.close()
      preferences.append(locale,theme)
      report(t('Local assets') + ' ' + assets.length + '  /  ' + t('Deployed mods') + ' ' + mods.length)
    } catch (error) {
      if (run !== pending) return
      console.warn(error)
      if (gate.open) problem.value = t('Local folders unavailable')
      else report(t('Local folders unavailable'))
    }
  }
  frame.addEventListener('folders-cleared',() => {
    setSaveStates([])
    pending++
    stop()
    connected.replaceChildren()
    frame.systems.loader.clear()
    showScene()
    font.close()
    activeMod = ''
    showProject()
    lock()
  })
  lock()
  if ((import.meta.env.DEV || host?.returnToScripts) && !new URLSearchParams(location.search).has('manual')) void connect()
}
