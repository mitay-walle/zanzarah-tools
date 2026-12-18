function syncStudioTheme(){
 document.documentElement.dataset.theme=localStorage.getItem('zz.theme')==='light'?'light':'dark'
}
syncStudioTheme()
if(window===window.top && document.documentElement.hasAttribute('data-session')){
 let connection
 const connectTab=()=>{connection??=new EventSource('/__zz/session')}
 connectTab()
 window.addEventListener('pagehide',()=>{connection?.close();connection=null})
 window.addEventListener('pageshow',connectTab)
}
window.addEventListener('storage',e=>{if(e.key==='zz.theme')syncStudioTheme()})
const $=id=>document.getElementById(id)
const btn=(parent,text,click)=>{const b=document.createElement('button');b.textContent=text;b.onclick=click;parent.append(b);return b}
// Static icon paths only. Button names stay available to keyboard and screen-reader users.
const icons={
 workspace:'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10',
 scripts:'M8 6l-6 6 6 6 M16 6l6 6-6 6 M14 3l-4 18',
 designer:'M3 3h18v18H3z M3 9h18 M10 9v12',
 open:'M3 18V5h6l2 3h9v3 M3 19l3-8h16l-3 8z',
 save:'M4 3h13l4 4v14H3V3z M7 3v6h9V3 M7 21v-8h10v8',
 check:'M2 12l5 5 9-10 M12 16l2 2 8-9',
 build:'M3 4h18v4H3z M5 8v13h14V8 M12 10v7 M9 14l3 3 3-3',
 more:'M5 11h1v1H5z M11.5 11h1v1h-1z M18 11h1v1h-1z',
 new:'M12 4v16 M4 12h16'
}
function tool(button,icon,label){
 if(button.title===label&&button.classList.contains('icon-action'))return
 button.setAttribute('aria-label',label)
 button.title=label
 button.classList.add('icon-action')
 button.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="'+icons[icon]+'"/></svg>'
}
for(const [id,icon,label] of [
 ['saveScript','save','Save script (Ctrl+S)'],
 ['checkMod','check','Validate mod against game tables'],['more','more','More actions']
])tool($(id),icon,label)
tool($('buildMod'),'build','Finalize mod')
$('buildMod').removeAttribute('title')
$('buildMod').append(Object.assign(document.createElement('span'),{textContent:'Finalize mod'}))
const actions=$('moreActions')
actions.addEventListener('beforetoggle',e=>{
 if(e.newState==='open'){
  const box=$('more').getBoundingClientRect()
  actions.style.top=box.bottom+4+'px'
  actions.style.right=Math.max(4,innerWidth-box.right)+'px'
 }
})
actions.onclick=e=>{if(e.target.closest('button'))actions.hidePopover()}
require.config({paths:{vs:new URL('vs',document.baseURI).href}})
const timings={navigationStartUtc:Math.round(performance.timeOrigin),response:Math.round(performance.getEntriesByType('navigation')[0]?.responseStart||0)}
const stamp=key=>{timings[key]=Math.round(performance.now());performance.mark('studio-'+key)}
stamp('scripts')
// Keep both documents alive while switching views, including uncommitted database edits.
let databaseView,pendingHome=false,workspace,ensureWorkspace,selectEvent
// One editing target for the lifetime of this Studio window. A mounted file
// is an input, never a request to change the mod that receives edits.
const activeProject=(()=>{
 const key='zan.activeProject',valid=/^[a-z0-9][a-z0-9_-]{0,62}$/
 const saved=localStorage.getItem(key)
 const id=window.frameElement?.dataset.project||(saved&&valid.test(saved)?saved:'local')
 const scope='zan.project.'+id
 const layout=id==='local'?'zan.window.v1':scope+'.layout'
 const currentMod=localStorage.getItem('zz.language')==='ru'?'Текущий мод':'Current mod'
 const name=id==='local'?currentMod:id
 const catalog=()=>Array.from(new Set(['local',...Object.keys(localStorage)
  .filter(k=>k.startsWith('zan.project.')).map(k=>k.slice(12).split('.')[0]).filter(k=>valid.test(k)),id]))
 let database
 function store(mode,action){
  database??=new Promise((resolve,reject)=>{
   const request=indexedDB.open('zan.studio.scenes',1)
   request.onupgradeneeded=()=>request.result.createObjectStore('scenes')
   request.onsuccess=()=>resolve(request.result)
   request.onerror=()=>reject(request.error)
  })
  return database.then(db=>new Promise((resolve,reject)=>{
   const tx=db.transaction('scenes',mode)
   const result=action(tx.objectStore('scenes'))
   tx.oncomplete=()=>resolve(result?.result)
   tx.onabort=()=>reject(tx.error)
  }))
 }
 const range=IDBKeyRange.bound(scope+'/',scope+'/\uffff')
 const scenes=()=>store('readonly',s=>s.getAll(range))
 const checkPath=path=>{
  if(!/^Resources\/Worlds\/[a-z0-9_-]+\.scn$/i.test(path))throw Error('Invalid scene path')
  return scope+'/'+path.toLowerCase()
 }
 async function saveScene(path,data){
  const k=checkPath(path)
  if(!data.byteLength)throw Error('Empty scene')
  await store('readwrite',s=>s.put({path,data,modified:Date.now()},k))
 }
 async function restore(files){
  const records=files.map(({path,base64})=>{
   const data=Uint8Array.from(atob(base64),c=>c.charCodeAt(0)).buffer
   if(!data.byteLength)throw Error('Empty scene')
   return [checkPath(path),{path,data,modified:Date.now()}]
  })
  await store('readwrite',s=>{
   s.delete(range)
   for(const [k,v] of records)s.put(v,k)
  })
 }
 function select(target){
  if(target===id)return
  if(!valid.test(target))throw Error('Use 1–63 letters, digits, hyphens or underscores.')
  if(!confirm('Switch to '+target+'? Saved edits stay in '+name+'. Save any unfinished scene or database changes first.'))return
  if(!localStorage.getItem('zan.project.'+target))localStorage.setItem('zan.project.'+target,'[]')
  localStorage.setItem(key,target)
  location.reload()
 }
 async function menu(doc){
  const dialog=doc.createElement('dialog')
  dialog.className='modPicker'
  dialog.innerHTML='<h2>Active mod</h2><strong></strong><p></p><div class="sceneList"></div><label>Open saved mod<select></select></label><label>New mod ID<input maxlength="63" placeholder="my-mod"></label><output></output><div class="modButtons"><button>Close</button><button>Create mod</button></div>'
  const el=q=>dialog.querySelector(q)
  el('strong').textContent=name
  const files=await scenes()
  const scripts=JSON.parse(localStorage.getItem(scope)||'[]').length
  const dbDraft=JSON.parse(localStorage.getItem(scope+'.database')||'null')
  const fields=(dbDraft?.changes?.length||0)+(dbDraft?.add?.length||0)
  el('p').textContent='Scripts '+scripts+'   ·   Database '+fields+'   ·   Scenes '+files.length+'   ·   UI '+Number(!!localStorage.getItem(layout))
  for(const file of files){
   const line=doc.createElement('div')
   const remove=doc.createElement('button')
   line.textContent=file.path
   remove.textContent='Remove'
   remove.onclick=async()=>{
    if(!confirm('Remove '+file.path+' from '+name+'? This only removes the saved scene copy.'))return
    await store('readwrite',s=>s.delete(checkPath(file.path)))
    dialog.close();location.reload()
   }
   line.append(remove);el('.sceneList').append(line)
  }
  const projects=catalog()
  for(const project of projects)el('select').add(new Option(project==='local'?currentMod:project,project,false,project===id))
  el('select').onchange=e=>{select(e.target.value);e.target.value=id}
  el('.modButtons button').onclick=()=>dialog.close()
  el('.modButtons button:last-child').onclick=()=>{
   const value=el('input').value.trim().toLowerCase()
   try{
    if(projects.includes(value))throw Error('Choose an existing mod from the list.')
    select(value)
   }catch(error){el('output').textContent=error.message}
  }
  dialog.onclose=()=>dialog.remove()
  doc.body.append(dialog);dialog.showModal()
 }
 function mount(doc){
  const tab=doc.querySelector('header.studio-header [data-view="scripts"]')
  if(!tab||doc.querySelector('.activeProjectButton'))return
  const button=doc.createElement('button')
  button.className='activeProjectButton'
  button.textContent=name
  button.title='Active mod · '+name+' · Open or create a mod'
  button.onclick=()=>menu(doc).catch(error=>alert(error.message))
  tab.before(button)
 }
 function filter(doc,key,change){
  const button=doc.createElement('button')
  button.type='button'
  button.className='modFilter'
  button.dataset.filter=key
  button.innerHTML='<svg viewBox="0 0 16 16" width="16" height="16" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M1 2h14L10 8v5l-4 2V8z"/></svg>'
  const ru=localStorage.getItem('zz.language')==='ru'
  const label=ru?'Только изменённые':'Changed only'
  button.setAttribute('aria-label',label)
  function show(on){
   button.setAttribute('aria-pressed',String(on))
   button.title=on?(ru?'Показать все':'Show all'):label
  }
  show(false)
  button.onclick=()=>{
   const on=button.getAttribute('aria-pressed')!=='true'
   show(on);change(on)
  }
  button.setFilter=show
  return button
 }
 return {id,name,scope,layout,scenes,saveScene,restore,mount,filter}
})()
const initialDatabase=location.hash==='#database'||window.frameElement?.dataset.database
async function workspaceHost(){
 const host=window.frameElement?.previewActor?window.frameElement:ensureWorkspace?.()
 if(!host)throw Error('Open Studio to preview models')
 if(!host.previewActor)await new Promise((resolve,reject)=>{
  const ready=()=>{clearTimeout(timer);resolve()}
  const timer=setTimeout(()=>{host.removeEventListener('actor-preview-ready',ready);reject(Error('Model loader unavailable'))},15000)
  host.addEventListener('actor-preview-ready',ready,{once:true})
 })
 return host
}
// The portable shell owns the long-lived documents. Switching views must
// not navigate away from an editor or discard its unsaved state.
const artLink=document.querySelector('header a[href="/artwork"]')
const localeTab=$('localePanel')
const extraTabs=[artLink,localeTab].filter(Boolean)
let artworkView
if(artLink){
 artLink.removeAttribute('target')
 artLink.removeAttribute('style')
 artLink.dataset.view='artwork'
 artLink.className='icon-action'
}
if(localeTab){
 localeTab.dataset.view='localization'
 localeTab.className='icon-action'
 localeTab.removeAttribute('aria-haspopup')
 localeTab.textContent=localStorage.getItem('zz.language')==='ru'?'Локализация':'Localization'
}
const totals={error:0,warning:0,conflict:0}
const badgeClass={error:'scriptErrorCount',warning:'scriptWarningCount',conflict:'scriptConflictCount'}
function issueLabel(kind,count){
 const ru=localStorage.getItem('zz.language')==='ru'
 return ru?({error:'Ошибок в скриптах',warning:'Предупреждений в скриптах',conflict:'Конфликтов модов'})[kind]+' · '+count:
  count+' '+({error:'script error',warning:'script warning',conflict:'mod conflict'})[kind]+(count===1?'':'s')
}
function markBadge(el,kind,count){
 let badge=el.querySelector('.'+badgeClass[kind])
 if(!count){badge?.remove();return}
 if(!badge){
  badge=el.ownerDocument.createElement('b')
  badge.className=badgeClass[kind]
  const following=kind==='error'?el.querySelector('.scriptWarningCount,.scriptConflictCount'):kind==='warning'?el.querySelector('.scriptConflictCount'):null
  el.insertBefore(badge,following)
 }
 badge.textContent=(kind==='conflict'?'⚠ ':'')+count
 badge.title=issueLabel(kind,count)
 badge.setAttribute('aria-label',badge.title)
 return badge
}
function markScriptsTab(doc){
 for(const tab of doc.querySelectorAll('header.studio-header [data-view="scripts"]')){
  if(!tab.dataset.baseLabel)tab.dataset.baseLabel=tab.getAttribute('aria-label')||tab.textContent
  const labels=[tab.dataset.baseLabel]
  for(const kind of Object.keys(totals)){
   const mark=markBadge(tab,kind,totals[kind])
   if(mark){
    mark.setAttribute('aria-hidden','true')
    if(kind==='conflict')mark.id='conflictCount'
    labels.push(mark.title)
   }
  }
  tab.setAttribute('aria-label',labels.join(' · '))
 }
}
function refreshTabs(){
 for(const doc of [document,workspace?.contentDocument,databaseView?.querySelector('iframe')?.contentDocument,artworkView?.contentDocument])if(doc)markScriptsTab(doc)
}
const studioTitle='ZanZarah Studio 1.7.27'
document.title=studioTitle
function mountViews(doc){
 const title=doc.querySelector('header.studio-header :is(#home strong,#studioHome strong,.brand span)')
 if(title?.textContent==='ZanZarah Studio')title.textContent=studioTitle
 const only=doc.querySelector('#only')
 if(only&&!doc.querySelector('[data-filter=database]')){
  const toggle=activeProject.filter(doc,'database',on=>{only.checked=on;only.onchange()})
  only.parentElement.hidden=true
  only.parentElement.after(toggle)
 }
 const database=doc.querySelector('header.studio-header [data-view="database"]')
 if(!database)return
 for(const button of doc.querySelectorAll('header.studio-header button[data-view]')){
  if(!button.hasAttribute('aria-label'))button.setAttribute('aria-label',button.textContent)
 }
 const tabs=extraTabs.map(tab=>{
  const item=doc===document?tab:tab.cloneNode(true)
  item.removeAttribute('aria-current')
  item.setAttribute('aria-label',item.textContent)
  item.onclick=e=>{e.preventDefault();showExtra(tab.dataset.view)}
  return item
 })
 database.after(...tabs)
 if(doc!==document&&!doc.getElementById('buildMod')){
  const finalizeButton=$('buildMod').cloneNode(true)
  finalizeButton.onclick=()=>$('buildMod').click()
  database.closest('header').append(finalizeButton)
 }
 markScriptsTab(doc)
 activeProject.mount(doc)
}
function attachViews(frame){
 frame.addEventListener('load',()=>{
  const doc=frame.contentDocument
  if(!doc)return
  if(!doc.querySelector('link[href$="studio-theme.css"]')){
   const link=doc.createElement('link')
   link.rel='stylesheet';link.href='/studio-theme.css';doc.head.append(link)
  }
  mountViews(doc)
 })
}
function showExtra(view){
 if(view){
  if(databaseView?.open){
   displayDatabase(false)
   history.replaceState(null,'',location.pathname+location.search)
  }
  if(workspace)workspace.hidden=true
  if(!$('scriptsTab').classList.contains('chosen'))$('scriptsTab').click()
 }
 if(view==='artwork'&&!artworkView){
  artworkView=document.createElement('iframe')
  artworkView.title='Artwork'
  artworkView.className='studio-page'
  artworkView.addEventListener('load',()=>markScriptsTab(artworkView.contentDocument))
  artworkView.src='/artwork'
  document.body.append(artworkView)
 }
 if(artworkView){
  artworkView.hidden=view!=='artwork'
  if(!artworkView.hidden)artworkView.focus()
 }
 if(view)document.body.dataset.page=view
 else delete document.body.dataset.page
 for(const tab of extraTabs){
  if(tab.dataset.view===view)tab.setAttribute('aria-current','page')
  else tab.removeAttribute('aria-current')
 }
 if(view==='localization')localeTab.dispatchEvent(new Event('activate'))
}
mountViews(document)
for(const id of ['scriptsTab','tablesTab','home'])$(id).addEventListener('click',()=>showExtra())
window.addEventListener('popstate',()=>showExtra())
function goHome(){
 if($('home').onclick)$('home').click()
 else pendingHome=true
}
function displayDatabase(show){
 if(show&&!databaseView){
  databaseView=document.createElement('dialog')
  databaseView.id='databaseView'
  const frame=document.createElement('iframe')
  frame.title='Database'
  attachViews(frame)
  if(ensureWorkspace||window.frameElement?.previewActor){
   frame.previewActor=async(model,canvas)=>(await workspaceHost()).previewActor(model,canvas)
   frame.findWorlds=async keys=>(await workspaceHost()).findWorlds(keys)
   frame.openWorld=async path=>{
    const host=await workspaceHost()
    frame.leaveDatabase(true)
    host.openWorld(path)
   }
  }
  frame.openEvent=(db,uid,key)=>selectEvent?.(db,uid,key)
  frame.hasEvent=(db,uid,key)=>selectEvent?.(db,uid,key,true)
  const url=new URL('/tables.html',location.href)
  if(location.search==='?campaign')url.search='?campaign'
  if(activeProject.id!=='local')url.searchParams.set('project',activeProject.id)
  frame.src=url.href
  frame.leaveDatabase=home=>{
   if(history.state?.studioDatabase){
    window.addEventListener('popstate',()=>{if(home)goHome()},{once:true})
    history.back()
   }else{
    displayDatabase(false)
    if(location.hash==='#database')history.replaceState(null,'',location.pathname+location.search)
    if(home)goHome()
   }
  }
  databaseView.oncancel=e=>{e.preventDefault();frame.leaveDatabase(false)}
  databaseView.append(frame)
  document.body.append(databaseView)
 }
 if(show){
  if(!databaseView.open)databaseView.showModal()
  databaseView.firstChild.focus()
 }else databaseView?.close()
}
$('tablesTab').onclick=()=>{
 if(!history.state?.studioDatabase)history.pushState({studioDatabase:true},'','#database')
 displayDatabase(true)
}
window.addEventListener('popstate',()=>displayDatabase(location.hash==='#database'))
const editorLoaded=new Promise(resolve=>require(['vs/editor/editor.main'],()=>{stamp('monaco');resolve()}))
;(async()=>{
 const embedded=window.frameElement?.loadStudioTables
 if(embedded)document.body.classList.add('embedded')
 let native,tables,data
 try {
  const commands=fetch('commands.json').then(r=>r.json()).then(value=>{stamp('commands');return value})
  const bytes=embedded?embedded():Promise.all([2,4,5,6].map(async id=>{
   const response=await fetch('/table'+id)
   if(!response.ok&&id===2)return [id,null]
   if(!response.ok)throw Error('Missing game table '+id)
   return [id,new Uint8Array(await response.arrayBuffer())]
  })).then(Object.fromEntries)
  const [api,files]=await Promise.all([commands,Promise.resolve(bytes).then(value=>{stamp('tables');return value})])
  tables=files
  native=nativeScripts(api,language)
 }catch(error){$('name').textContent=String(error);$('status').textContent='Open the game folder, then reopen Scripts';if(initialDatabase)displayDatabase(true);return}
 const mergeKey=activeProject.scope+'.merge'
 const mergedSource=JSON.parse(localStorage.getItem(mergeKey)||'null')
 function slotId(c){
  const slot=c.db===5?['','trigger','init','update','defeated','victorious'].indexOf(c.key):c.db===4&&c.key==='use'?4:-1
  return slot>0?c.db+'-'+String(c.uid).toUpperCase()+'-'+slot:null
 }
 const scope=activeProject.scope
 const project=new Map(JSON.parse(localStorage.getItem(scope)||'[]'))
 const availableSlots=[]
 try{data=native.catalog(tables,true)
  const used=new Set(mergedSource?.database?.changes?.map(slotId))
  const prefix=embedded||activeProject.id!=='local'?scope+'.':'zan.'
  data.scripts=data.scripts.filter(s=>{
   if(s.source.trim()||used.has(s.id)||project.has(s.id)||localStorage.getItem(prefix+s.id))return true
   availableSlots.push(s)
   return false
  })
  for(const row of mergedSource?.database?.add||[])if(row.db===6&&typeof row.values?.text==='string')data.dialog[row.uid]=row.values.text
  stamp('catalog')}catch(error){$('name').textContent=String(error);$('status').textContent='Unsupported database';if(initialDatabase)displayDatabase(true);return}
 await editorLoaded
 function firstLevel(owner=entry){
  const family=groups.get(owner.uid).filter(s=>s.db===5)
  const init=family.find(s=>s.type==='Init')
  if(!init)return
  return L.firstFairyLevel(sourceFor(init),family.filter(s=>s!==init).map(sourceFor))
 }
 const [rows,locations]=await Promise.all(['/arenas','/script-placements'].map(url=>fetch(url).then(r=>r.ok?r.json():null).catch(()=>null)))
 const placements=locations?.types,sceneFiles=locations?.scenes||{}
 const arenas=arenaHints(rows||[],localStorage.getItem('zz.language')==='ru',(owner=entry)=>placements?.[owner.uid]||[],firstLevel)
 const {scripts,api,dialog}=data,L=language(api,dialog,arenas),M=monaco

 const download=(name,blob)=>{
   const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(blob);a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),2000)
 }
 const sourceText=()=>L.translate(ed.getValue(),true)
 const databaseKey=scope+'.database'
 const databaseEdits=()=>JSON.parse(localStorage.getItem(databaseKey)||'null')
 const manifest=()=>({version:1,scripts:[...project.values()],database:databaseEdits()||undefined})
 function readMerge(input){
  if(!Array.isArray(input.database.changes))throw Error('Missing database changes')
  const ids=new Set(),patches=[]
  const available=native.catalog(tables,new Set(input.database.changes.map(slotId))).scripts
  for(const change of input.database.changes){
   const id=slotId(change)
   if(!id)continue
   const target=available.find(s=>s.id===id)
   if(!target||ids.has(id)||!Array.isArray(change.value)||!change.value.every(line=>typeof line==='string'))
    throw Error('Invalid or missing script '+id)
   ids.add(id)
   patches.push({id,source:change.value.join('\n'),expected:original(target)})
  }
  if(!patches.length)throw Error('No NPC or item script changes in this patch')
  return patches
 }
 // The installed merge compiler accepts previously empty slots as database fields.
 function encodeNewEvents(input){
  input.scripts=(input.scripts||[]).filter(patch=>{
   if(patch.expected!=='')return true
   const s=scripts.find(s=>s.id===patch.id)
   if(!s||s.source!=='')throw Error('Base script changed: '+patch.id)
   const {compiled}=L.analyze(patch.source,s)
   const value=compiled.split('\n').map(line=>line?L.parse(line).entry.name+line.slice(1):'')
   input.database??={lang:ruErrors?'ru':'en',changes:[]}
   if(input.database.changes.some(c=>slotId(c)===s.id))throw Error('Duplicate script '+s.id)
   input.database.changes.push({db:s.db,uid:s.uid,key:s.db===4?'use':s.type.toLowerCase(),expected:[''],value})
   return false
  })
  return input
 }
 function exportMerge(){
  const output=structuredClone(mergedSource)
  const remaining=new Map(project)
  output.database.changes=output.database.changes.filter(change=>{
   const id=slotId(change)
   if(!id)return true
   const patch=remaining.get(id)
   if(!patch)return false
   remaining.delete(id)
   if(patch.source!==change.value.join('\n'))change.value=patch.source.split('\n')
   return true
  })
  if(remaining.size)output.scripts=[...(output.scripts||[]),...remaining.values()]
  return encodeNewEvents(output)
 }
 async function compileProject(input,importing=false,finalizing=false){
  if(!importing){
   for(const patch of input.scripts){
    const owner=scripts.find(s=>s.id===patch.id)
    if(!owner)continue
    const issue=L.analyze(patch.source,owner).errors.find(e=>e.code==='ZZ001'&&e.severity==='error')
    if(issue)throw Error(patch.id+' · Line '+issue.line+' · '+issue.message)
   }
   if(mergedSource)throw Error('Imported campaign records cannot be isolated. Save project source to keep this project.')
  }
  if(input?.version!==1||!Array.isArray(input.scripts))throw Error('Invalid Studio project')
  const output={},base={...tables}
  if(input.database){
   const {lang,revision,changes}=input.database
   if(!Array.isArray(changes)||(!changes.length&&!input.database.add?.length)||!['ru','en'].includes(lang)||typeof revision!=='string')throw Error('Invalid database edits')
   const response=await fetch('/tables/api',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({op:'save',mode:'game',lang,revision,changes,add:input.database.add,portraits:input.database.portraits})})
   if(!response.ok)throw Error('Database validation failed')
   const result=await response.json()
   if(!result.files||result.error)throw Error(result.error||'No database output')
   if(finalizing&&result.resolvedChanges){
    input.database.changes=result.resolvedChanges
    input.database.add=result.resolvedAdd
   }
   for(const [name,value] of Object.entries(result.files)){
    const id=[1,2,3,4,5,6].find(id=>native.filename(id)===name)
    if(!id)throw Error('Unexpected database file')
    output[name]=base[id]=Uint8Array.from(atob(value),c=>c.charCodeAt(0))
   }
  }
  if(input.scripts.length){
   // Compile on the edited tables so other fields in the same FBS survive.
   // Native compilation checks the original script against its saved baseline.
   if(input.database){
    for(const c of input.database.changes){
     const slot=c.db===4&&c.key==='use'?4:c.db===5?['','trigger','init','update','defeated','victorious'].indexOf(c.key):-1
     if(slot>0&&input.scripts.some(s=>s.id===c.db+'-'+c.uid+'-'+slot))
       throw Error('Script also edited in Database · '+c.uid+' · '+c.key+'. Keep the edit in one place.')
    }
   }
   Object.assign(output,native.compile(base,input))
  }
  if(!importing&&output[native.filename(5)]){
   const modified=native.catalog({...base,5:output[native.filename(5)]}).scripts
   const touched=new Set(input.scripts.map(s=>s.id.split('-')[1]))
   for(const c of input.database?.changes||[])if(c.db===5)touched.add(c.uid)
   for(const uid of touched){
    const family=modified.filter(s=>s.db===5&&s.uid===uid)
    const init=family.find(s=>s.type==='Init')
    const hints=arenaHints(rows||[],localStorage.getItem('zz.language')==='ru',()=>placements?.[uid]||[],
     ()=>init&&L.firstFairyLevel(init.source,family.filter(s=>s!==init).map(s=>s.source)))
    const check=language(api,dialog,hints)
    for(const s of family){
     const issue=check.analyze(s.source).errors.find(e=>e.code==='ZZ001'&&e.severity==='error')
     if(issue)throw Error(s.id+' · Line '+issue.line+' · '+issue.message)
    }
   }
  }
  return output
 }
 function projectControls(){
  const empty=!project.size&&!databaseEdits()
  $('source').disabled=false
  $('checkMod').disabled=empty
 }
 window.addEventListener('storage',e=>{if(e.key===databaseKey)projectControls()})

 const original=s=>s.source.replaceAll('\r','')
 function updateProject(){
  localStorage.setItem(scope,JSON.stringify([...project]))
  $('removeScript').disabled=!project.has(entry.id)
  projectControls()
 }
 function fail(error){$('problems').textContent=String(error.message||error);$('status').textContent='Build stopped'}
 function refreshSource(){
   const patch=project.get(entry.id)
   if(patch){patch.source=sourceText();updateProject()}
 }
 let entry,raw=false,changing=false
 M.languages.register({id:'zan'})
 M.languages.setMonarchTokensProvider('zan',{tokenizer:{root:[[/^ *\d+ │ /,'comment','@example'],[/\/\/.*/,'comment'],[/^.[\w]*/,'keyword'],[/\./,'delimiter'],[/[a-fA-F0-9]{5,8}/,'string'],[/-?\d+/,'number']],example:[[/.[\w]*/,'keyword','@pop']]}})
 M.editor.defineTheme('studio',{base:'vs-dark',inherit:true,rules:[{token:'keyword',foreground:'84dec8'},{token:'string',foreground:'e8bd89'},{token:'number',foreground:'aea5ff'}],colors:{'editor.background':'#10141c','editor.lineHighlightBackground':'#182430','editorLineNumber.foreground':'#65738c'}})
 const editorTheme=()=>document.documentElement.dataset.theme==='light'?'vs':'studio'
 window.addEventListener('storage',e=>{if(e.key==='zz.theme')M.editor.setTheme(editorTheme())})
 const editorOptions={language:'zan',theme:editorTheme(),fontSize:embedded?14:16,lineHeight:embedded?21:26,padding:{top:16},automaticLayout:true,minimap:{enabled:false},scrollBeyondLastLine:false,wordBasedSuggestions:'off',wordWrap:'on',quickSuggestions:{other:true,strings:true,comments:false}}
 const ed=M.editor.create($('editor'),editorOptions)
 const ownersButton=$('owners'),originRu=localStorage.getItem('zz.language')==='ru'
 let originRows={},expandedOrigins=localStorage.getItem('zz.expandedOrigins')==='1'
 function alignOwners(){
  const {lineNumbersLeft:left,lineNumbersWidth:width}=ed.getLayoutInfo()
  const nav=ownersButton.parentElement
  const pad=parseFloat(getComputedStyle(nav).paddingLeft)||0
  ownersButton.style.cssText='color:'+ownersButton.style.color+';flex:none;padding:0;min-width:0;margin-left:'+(left-pad)+'px;width:'+width+'px;overflow:hidden'
 }
 ed.onDidLayoutChange(alignOwners)
 alignOwners()
 const labelOwner=id=>id===activeProject.id?activeProject.name:id.replace(/-/g,' ')
 const ownerTitle=id=>(originRu?'Изменено модом: ':'Changed by mod: ')+labelOwner(id)
 const projectOwner=mergedSource?.modId||activeProject.id
 function originTitle(info){
  if(!info.conflict)return info.active.map(ownerTitle).join('\n')
  return [ownerTitle(projectOwner),...info.ids.filter(id=>id!==projectOwner).map(id=>
   (originRu?'Конфликт с модом: ':'Conflicts with mod: ')+labelOwner(id))].join('\n')
 }
 function canonicalScript(source){
  return source.replaceAll('\r','').split('\n').map(line=>{
   const parsed=L.parse(line)
   return parsed.entry?L.format(parsed,true):line
  }).join('\n')
 }
 function lineOwners(){
  return scriptOrigins(originRows[entry.id],entry.source,canonicalScript(sourceText()),mergedSource?.modId||activeProject.id)
 }
 function editedScript(s){
  const source=sourceFor(s)
  return source!==s.source&&canonicalScript(source).trimEnd()!==canonicalScript(s.source).trimEnd()
 }
 function currentModChanged(s){
  return editedScript(s)||projectOwner!=='local'&&originRows[s.id]?.ids.includes(projectOwner)
 }
 function updateConflict(s){
  const info=originRows[s.id]
  if(!info)return false
  const conflict=info.ids.some(id=>id!==projectOwner)&&
   (editedScript(s)||info.deployedConflict&&projectOwner!=='local'&&info.ids.includes(projectOwner))
  if(!!info.conflict===!!conflict)return false
  info.conflict=!!conflict
  return true
 }
 function refreshConflicts(){
   const conflicts=scripts.filter(s=>originRows[s.id]?.conflict)
   const badge=$('scriptConflicts')
   badge.hidden=!conflicts.length
   badge.textContent='⚠ '+conflicts.length
   badge.title=originRu?'Конфликты модов':'Mod conflicts'
   badge.onclick=()=>{
    const i=conflicts.indexOf(entry)
    open(conflicts[(i+1)%conflicts.length]);tree();reveal()
   }
   totals.conflict=conflicts.length
   refreshTabs()
 }
 function checkEditedConflict(){
  if(entry&&updateConflict(entry)){
   refreshConflicts()
   tree(false)
  }
 }
 function updateOriginBadge(b,s){
  const group=s===entry&&parentsByUid.get(s.uid)
  if(group)group.classList.toggle('included',groups.get(s.uid).some(currentModChanged))
  if(!b)return
  const origin=originRows[s.id],edited=currentModChanged(s)
  const changedBy=edited?ownerTitle(mergedSource?.modId||activeProject.id):''
  let dot=b.querySelector('.scriptOrigin')
  if(!edited)dot?.remove()
  else if(!dot){
   dot=document.createElement('small')
   dot.className='scriptOrigin'
   dot.textContent=' ●'
   dot.style.color='var(--origin-current)'
   dot.title=changedBy
   b.append(dot)
  }
  const hint=origin?.conflict?originTitle(origin):changedBy
  if(hint)b.title=hint
  else b.removeAttribute('title')
 }
 function paintOrigins(){
  if(!entry)return
  updateOriginBadge(rowsById.get(entry.id),entry)
  const info=originRows[entry.id],labels=lineOwners()
  const current=mergedSource?.modId||activeProject.id
  const projectName=current===activeProject.id?activeProject.name:current
  const width=expandedOrigins?Math.max(projectName.length,...[...new Set(labels)].map(v=>labelOwner(v).length))+String(labels.length).length+4:4
  const hint=info?originTitle(info):''
  ownersButton.style.color=info?.conflict?'var(--origin-conflict)':''
  ownersButton.textContent=(info?.conflict?'⚠ ':'')+(expandedOrigins?(originRu?'▥ Моды':'▥ Mods'):'#')
  ownersButton.title=[originRu?'Переключить вид авторства':'Toggle mod column',hint].filter(Boolean).join(' · ')
  ownersButton.setAttribute('aria-label',ownersButton.title)
  ownersButton.setAttribute('aria-pressed',String(expandedOrigins))
  ed.updateOptions({lineNumbersMinChars:width,lineNumbers:n=>{
   const author=labels[n-1],id=author||current
   const first=n===1||labels[n-2]!==author
   if(!author&&!expandedOrigins)return String(n)
   const span=document.createElement('span')
   const kind=id===current?'current':'other'
   span.style.color=author?'var(--origin-'+(info?.conflict?'conflict':kind)+')':'var(--studio-muted)'
   const label=!author?'Vanilla':id===current?projectName:labelOwner(id)
   span.title=author?(info?.conflict?hint:ownerTitle(id)):(originRu?'Исходный код игры':'Original game script')
   span.textContent=(first&&author&&info?.conflict?'⚠':'')+(expandedOrigins?label+'  ':'')+n
   return span.outerHTML
  }})
 }
 ownersButton.onclick=()=>{expandedOrigins=!expandedOrigins;localStorage.setItem('zz.expandedOrigins',expandedOrigins?'1':'0');paintOrigins()}
 async function loadOrigins(){
  try{
   const res=await fetch('/merge',{method:'POST',headers:{'Content-Type':'application/json','X-ZZ-Editor':'1'},body:'{"op":"origins"}'})
   const data=await res.json()
   if(data.error)throw Error(data.error)
   originRows=data.scripts
   for(const s of scripts){
    const info=originRows[s.id]
    if(!info)continue
    info.deployedConflict=info.conflict
    updateConflict(s)
   }
   refreshConflicts()
   paintOrigins();if(entry){tree();validate()}
  }catch(e){ownersButton.title=String(e)}
 }
 loadOrigins()
 let originTimer
 ed.onDidChangeModelContent(()=>{clearTimeout(originTimer);originTimer=setTimeout(paintOrigins,120)})
 stamp('create')
 const panel=$('diagnostics'),handle=document.createElement('div')
 handle.id='diagnosticsResize';handle.tabIndex=0;handle.setAttribute('role','separator')
 handle.setAttribute('aria-orientation','horizontal')
 handle.title=originRu?'Высота панели диагностики':'Resize diagnostics'
 handle.setAttribute('aria-label',handle.title)
 panel.prepend(handle)
 const panelKey='zz.diagnostics.height'
 let desired=Number(localStorage.getItem(panelKey))||(embedded?74:110)
 function resizePanel(value,save=false){
  const max=Math.max(54,panel.parentElement.clientHeight-150)
  if(save){desired=Math.max(54,Math.min(max,Math.round(value)));localStorage.setItem(panelKey,String(desired))}
  const height=Math.max(54,Math.min(max,desired))
  panel.style.height=height+'px'
  for(const [key,n] of Object.entries({min:54,max,now:height}))handle.setAttribute('aria-value'+key,String(n))
 }
 handle.onpointerdown=e=>{
  if(e.button!==0)return
  handle.setPointerCapture(e.pointerId);e.preventDefault()
  const y=e.clientY,h=panel.offsetHeight
  handle.onpointermove=move=>resizePanel(h+y-move.clientY,true)
 }
 handle.onlostpointercapture=()=>{handle.onpointermove=null}
 handle.ondblclick=()=>resizePanel(embedded?74:110,true)
 handle.onkeydown=e=>{
  if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();resizePanel(panel.offsetHeight+(e.key==='ArrowUp'?16:-16),true)}
 }
 new ResizeObserver(()=>resizePanel()).observe(panel.parentElement)
 resizePanel()
 const draft=(s=entry)=>(embedded||activeProject.id!=='local'?scope+'.':'zan.')+s.id
 if(!embedded && document.documentElement.hasAttribute('data-workspace')){
  ensureWorkspace=()=>{
   if(!workspace){

    workspace=document.createElement('iframe')
    workspace.studioMod=activeProject
    workspace.title='ZanZarah Studio workspace'
    attachViews(workspace)
    workspace.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0;z-index:10000;background:#181818'
    workspace.returnToScripts=(table,uid)=>{
     workspace.hidden=true
     if(!$('scriptsTab').classList.contains('chosen'))$('scriptsTab').click()
     const next=uid?scripts.find(s=>s.uid===uid):table&&entry.db!==Number(table)?scripts.find(s=>s.db===Number(table)):null
     if(next&&next.id!==entry.id){$('filter').value='';open(next);reveal()}
     ed.focus()
    }
    workspace.openDatabase=()=>{
     workspace.hidden=true
     $('tablesTab').click()
    }
    workspace.hidden=true
    workspace.src='/workspace'
    document.body.append(workspace)
   }
   return workspace
  }
  $('home').onclick=()=>{
   ensureWorkspace()
   workspace.hidden=false
   workspace.focus()
  }
 }else $('home').onclick=()=>$('scriptsTab').click()
 const byEvent=new Map(scripts.map(s=>[s.db+'-'+s.uid+'-'+(s.db===4?'use':s.type.toLowerCase()),s]))
 selectEvent=(db,uid,key,check)=>{
  const next=byEvent.get(db+'-'+uid+'-'+key)
  if(check)return !!next
  if(!next)return
  if(!$('scriptsTab').classList.contains('chosen'))$('scriptsTab').click()
  if(next!==entry){$('filter').value='';open(next);reveal()}
  databaseView.firstChild.leaveDatabase(false)
 }
 $('record').hidden=false
 $('record').onclick=()=>{
  $('tablesTab').click()
  const frame=databaseView.firstChild
  const args=[entry.db,entry.uid,entry.db===4?'use':entry.type.toLowerCase()]
  if(frame.showRecord)frame.showRecord(...args)
  else frame.pendingRecord=args
 }
 const scene=()=>window.frameElement?.scriptContext?.()??workspace?.scriptContext?.()??{}
 const examples=studioReference.examples(scripts,L)
 const exampleSource=s=>s.source.trimEnd().split('\n').map(line=>{
  const parsed=L.parse(line)
  return parsed.entry?L.format(parsed,false):line
 }).join('\n')
 function exampleTitle(s){
  const name=s.displayName&&s.displayName!==s.name?s.displayName+' ('+s.name+')':s.name
  return (originRu?'Пример из игры':'Game example')+' · '+s.type+' · '+(s.db===4?(originRu?'Предмет':'Item'):'NPC')+' '+name+' · UID '+s.uid
 }
 function exampleSnippet(s,command){
  const lines=exampleSource(s).split('\n')
  const at=Math.max(0,lines.findIndex(line=>L.parse(line).entry?.name===command))
  const first=Math.max(0,at-1)
  return lines.slice(first,at+2).map((line,i)=>String(first+i+1).padStart(String(at+2).length)+' │ '+line.slice(0,140)).join('\n')
 }
 const docs=document.createElement('dialog')
 docs.id='docs'
 docs.innerHTML='<div><input type="search" placeholder="Search events, commands and zzdocs" aria-label="Search reference"><a href="https://helco.github.io/zzdocs/" target="_blank" rel="noopener">Helco / zzdocs ↗</a><button aria-label="Close reference">×</button></div><div><div class="pages"></div><article></article></div>'
 document.body.append(docs)
 const search=docs.querySelector('input'),pages=docs.querySelector('.pages'),article=docs.querySelector('article')
 docs.querySelector('button').onclick=()=>docs.close()
 // Chrome dispatches close asynchronously. Do not steal focus from a newly opened Quick Fix.
 docs.onclose=()=>{if(document.activeElement===document.body)ed.focus()}
 // Keep local documentation offline. Render Markdown with raw HTML disabled.
 const markdown=window.markdownit({html:false,linkify:false})
 markdown.renderer.rules.image=(tokens,i)=>markdown.utils.escapeHtml(tokens[i].content)
 const foldedDocs=new Map()
 const docTitle=id=>{
  const heading=snapshot.pages[id].match(/^#\s+(.+)$/m)?.[1]
  return heading?.replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/[*_`]/g,'').trim()||
   (id==='index.md'?'ZanZarah':id.split('/').pop().replace(/\.md$/,''))
 }
 function cameraDescription(value){
  if(!/^\d{1,4}$/.test(value))return
  const n=Number(value)
  const fixed={1006:'directly behind the player',1007:'directly in front of the player',2100:'following the NPC',4000:'looking at the NPC'}
  if(fixed[n])return fixed[n]
  const side=['upper left','lower left','center left','upper right','lower right','center right'][n%1000]
  if(side&&n>=1000&&n<=2005)return 'behind the '+(n<2000?'player':'NPC')+' ('+side+')'
  const view={0:'facing the player',30:'using the direction of the trigger',50:'facing the NPC'}[Math.floor(n/100)]
  if(view)return 'at CameraPosition trigger '+n%100+', '+view
 }
 let snapshot
 function showReference(command){
  const cmd=api.find(a=>a.name===command)||L.parse(ed.getModel().getLineContent(ed.getPosition().lineNumber)).entry
  const type=entry.type
  const add=(tag,text,parent=article)=>{
   const el=document.createElement(tag);el.textContent=text;parent.append(el);return el
  }
  function showPage(id,anchor=''){
   const page=studioReference.read(snapshot,id)
   article.replaceChildren()
   const link=add('a','zzdocs ↗');link.href=page.source;link.target='_blank';link.rel='noopener'
   const body=add('div','')
   body.className='doc-body'
   body.innerHTML=markdown.render(page.markdown)
   if(!body.querySelector('h1'))body.prepend(Object.assign(document.createElement('h1'),{textContent:docTitle(id)}))
   const sections=[{level:0,node:body}]
   const anchors=new Map()
   for(const node of [...body.children]){
    if(/^H[1-6]$/.test(node.tagName)){
     const level=Number(node.tagName[1])
     while(sections.at(-1).level>=level)sections.pop()
     const slug=node.textContent.toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu,'').replace(/\s+/g,'-')
     if(level===1)anchors.set(slug,node)
     else{
      const section=add('details','',sections.at(-1).node)
      section.open=true
      add('summary','',section).append(node)
      anchors.set(slug,section)
      sections.push({level,node:section})
     }
    }else if(sections.length>1)sections.at(-1).node.append(node)
   }
   for(const a of body.querySelectorAll('a[href]')){
    const href=a.getAttribute('href')
    if(/^https?:\/\//i.test(href)){a.target='_blank';a.rel='noopener noreferrer';continue}
    try{
     const url=new URL(href,'https://docs.invalid/'+id)
     const dest=decodeURIComponent(url.pathname.slice(1))
     const hash=decodeURIComponent(url.hash.slice(1))
     if(url.origin==='https://docs.invalid'&&Object.hasOwn(snapshot.pages,dest)){
      a.onclick=e=>{e.preventDefault();e.stopPropagation();showPage(dest,hash)}
      continue
     }
    }catch{ /* Unsupported links remain plain text. */ }
    a.replaceWith(a.textContent)
   }
   for(const b of pages.querySelectorAll('[data-doc]')){
    b.removeAttribute('aria-current')
    if(b.dataset.doc===id){
     b.setAttribute('aria-current','page')
     for(let p=b.parentElement;p!==pages;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true
     b.scrollIntoView({block:'nearest'})
    }
   }
   article.scrollTop=0
   if(anchor)anchors.get(anchor.toLowerCase())?.scrollIntoView({block:'start'})
  }
  function showEvent(event,command){
   article.replaceChildren()
   if(!command){add('h2',event);add('p',studioReference.events[event])}
   const list=examples.get(event)
   const sample=command?list?.get(command):list?.values().next().value
   if(command){
    const c=api.find(a=>a.name===command)
    const signature=L.signature(c)
    add('h3',signature).className='doc-command'
    const current=L.parse(ed.getModel().getLineContent(ed.getPosition().lineNumber))
    const here=current.entry?.name===command
    const example=sample&&exampleSource(sample).split('\n').map(L.parse).find(p=>p.entry?.name===command)
    const args=here?current.args:example?.args
    const instruction=here?ed.getModel().getLineContent(ed.getPosition().lineNumber):command
    const detail=L.explain(instruction,1,sourceText,scripts,scene)?.detail
    if(command==='setCamera'){
     add('p','cameraMode selects a viewpoint relative to the player, an NPC or a camera trigger in this scene.')
     const values=new Set([args?.[0],example?.args[0]])
     for(const value of values)if(value!==undefined){
      const label=here&&value===args[0]?'Current line':'Example'
      const p=add('p',label+' · ')
      add('code','setCamera.'+value,p)
      p.append(' — '+(cameraDescription(value)||'undocumented camera mode'))
     }
    }else if(detail&&detail!==signature)add('p',detail)
    if(!sample)add('p','No example of this command in this event.')
   }
   if(sample){
    const lines=exampleSource(sample).split('\n')
    const at=Math.max(0,lines.findIndex(line=>L.parse(line).entry?.name===command))
    const heading=add('strong',originRu?'Пример из игры · ':'Game example · ')
    const link=add('a',exampleTitle(sample).split(' · ').slice(1).join(' · '),heading)
    link.href='#'+sample.id+':'+(at+1)
    link.onclick=e=>{
     e.preventDefault()
     docs.close()
     $('filter').value=''
     problemFilters.clear()
     if(changedOnly&&!project.has(sample.id))changedFilter.click()
     const current=sourceFor(sample).split('\n')
     const target=current.findIndex(line=>L.parse(line).entry?.name===command)
     visit(sample,target<0?Math.min(at+1,current.length):target+1)
     reveal()
    }
    const block=add('pre','')
    block.className='sample'
    const tokens=M.editor.tokenize(lines.join('\n'),'zan')
    lines.forEach((line,i)=>{
     const row=add('span','',block)
     row.className='example-line'
     row.dataset.line=i+1
     if(command&&i===at)row.classList.add('example-target')
     tokens[i].forEach(({offset,type},j)=>{
      const part=add('span',line.slice(offset,tokens[i][j+1]?.offset),row)
      part.className=type.split('.')[0]
     })
    })

   }
   const id='internal/script commands/'+command+'.md'
   if(command&&snapshot&&Object.hasOwn(snapshot.pages,id))add('button',command+' ↗ zzdocs').onclick=()=>showPage(id)
   article.scrollTop=0
  }
  function filter(){
   const q=search.value.trim().toLowerCase()
   pages.replaceChildren()
   const result=snapshot?studioReference.search(snapshot,q):[]
   function branch(parent,key,title,open){
    const group=add('details','',parent)
    const summary=add('summary','',group)
    add('h4',title,summary)
    group.open=!!q||(foldedDocs.get(key)??open)
    summary.onclick=()=>{if(!q)foldedDocs.set(key,!group.open)}
    return group
   }
   const events=Object.keys(studioReference.events).filter(t=>t.toLowerCase().includes(q))
   if(events.length){
    const group=branch(pages,'events',ruErrors?'Примеры по событиям':'Event examples',true)
    for(const t of events)add('button',t,group).onclick=()=>showEvent(t)
   }
   if(result.length){
    const root=branch(pages,'docs',ruErrors?'Документация':'Documentation',true)
    const folders=new Map()
    for(const {id} of result){
     let parent=root,path=''
     for(const name of id.split('/').slice(0,-1)){
      path+=name+'/'
      if(!folders.has(path))folders.set(path,branch(parent,path,name[0].toUpperCase()+name.slice(1),false))
      parent=folders.get(path)
     }
     const b=add('button',docTitle(id),parent)
     b.dataset.doc=id;b.title=id;b.onclick=()=>showPage(id)
    }
   }
   const commands=q?L.complete(q):[]
   if(commands.length){
    const group=branch(pages,'api','API',true)
    for(const a of commands)add('button',a.name,group).onclick=()=>showEvent(type,a.name)
   }
   if(!snapshot)add('p','Offline pages unavailable. Open zzdocs above.',pages)
   if(!pages.querySelector('button'))add('p','No matches',pages)
  }
  search.value='';search.oninput=filter
  filter();showEvent(type,cmd?.name)
  function context(){
   if(!docs.open)return
   filter()
   const id='internal/script commands/'+cmd?.name+'.md'
   if(snapshot&&Object.hasOwn(snapshot.pages,id)){
    if(!article.querySelector('button')&&article.querySelector('.doc-command')?.textContent.split('.')[0]===cmd.name)add('button',cmd.name+' ↗ zzdocs').onclick=()=>showPage(id)
   }
  }
  docs.showModal();search.focus()
  if(snapshot)context()
  else fetch('reference/zzdocs.json').then(r=>r.json()).then(data=>{snapshot=data;context()}).catch(()=>{})
 }
 $('reference').onclick=showReference
 // Capture before Monaco dispatches its command palette or Chrome opens Help.
 window.addEventListener('keydown',e=>{
  if(e.key!=='F1'||e.altKey||e.shiftKey||e.metaKey)return
  if(!docs.open&&!ed.hasTextFocus()&&!$('editor').contains(e.target))return
  e.preventDefault()
  e.stopImmediatePropagation()
  if(!e.repeat&&!docs.open)showReference()
 },true)
 const observed=new Map()
 for(const s of scripts)for(const line of s.source.split('\n')){
  const {entry:cmd,args}=L.parse(line)
  if(!cmd)continue
  if(!observed.has(cmd.name))observed.set(cmd.name,[])
  const fields=observed.get(cmd.name)
  args.forEach((v,i)=>(fields[i]??=new Set()).add(v))
 }
 // Start suggestions at the token boundary, so the existing text doesn't filter
 // out alternatives. The completion range replaces the whole token on acceptance.
 function tokenAt(line,column){
  return L.tokens(line).find(part=>column-1<=part.end)
 }
 function change(){
  const pos=ed.getPosition(),line=ed.getModel().getLineContent(pos.lineNumber)
  const part=tokenAt(line,pos.column)
  if(!part)return
  ed.focus()
  ed.setPosition({lineNumber:pos.lineNumber,column:part.from+1})
  ed.trigger('zan','editor.action.triggerSuggest',{})
 }
 ed.addAction({id:'zan.change',label:'Change',contextMenuGroupId:'1_modification',contextMenuOrder:0,run:change})
 ed.addCommand(M.KeyMod.Alt|M.KeyCode.Enter,()=>ed.trigger('zan','editor.action.quickFix',{}))
 M.languages.registerCodeActionProvider('zan',{provideCodeActions(model,range,context){
  const line=range.startLineNumber
  const diagnostics=context.markers.filter(m=>m.owner==='zan'&&m.startLineNumber===line)
  const candidates=diagnostics.length?L.fixes(model.getValue(),line,raw):[]
  const actions=candidates.map(({title,from,end,text})=>({
   title,kind:'quickfix',diagnostics,
   edit:{edits:[{resource:model.uri,versionId:model.getVersionId(),textEdit:{range:new M.Range(line,from+1,line,end+1),text}}]}
  }))
  return {actions,dispose(){}}
 }},{providedCodeActionKinds:['quickfix']})
 M.languages.registerCompletionItemProvider('zan',{triggerCharacters:['.'],provideCompletionItems(model,pos){
   const text=model.getLineContent(pos.lineNumber),before=text.slice(0,pos.column-1)
   const ctx=L.context(text,pos.column),arg=tokenAt(text,pos.column)
   const isLine=ctx?.key==='dialogUID'
   const from=arg?.from??text.length-text.trimStart().length
   const range=new M.Range(pos.lineNumber,Math.min(pos.column,from+1),pos.lineNumber,arg?arg.end+1:pos.column)
   const items=L.hints(before,model.getValue(),scripts,['trigger','waypoint'].includes(ctx?.key)?scene():{},raw)
   if(!items.length&&ctx?.i>=0&&!ctx.key?.match(/^(dialogUID|trigger|waypoint|label)$/)){
    for(const value of observed.get(ctx.entry.name)?.[ctx.i]||[])items.push({value,title:value,kind:'Value',detail:'Used in game scripts'})
   }
   return {suggestions:items.map(({value,title,detail,doc,kind})=>{
    const literal=isLine?L.literals.get(value):null
    const sample=kind==='Function'&&examples.get(entry.type)?.get(title)
    if(sample){
     detail=entry.type+' · '+detail
     doc=studioReference.events[entry.type]+'\n\n'+exampleTitle(sample)+'\n'+exampleSnippet(sample,title)
    }
    return {sortText:(sample?'0':'1')+title,label:literal?literal.slice(1,-1):title,filterText:literal?literal+' '+value:value+' '+title,
     detail,documentation:doc,insertText:literal&&!raw?literal:value,kind:M.languages.CompletionItemKind[kind],range}
   })}
 }})
 M.languages.registerHoverProvider('zan',{provideHover(model,pos){
   const ctx=L.context(model.getLineContent(pos.lineNumber),pos.column)
   if(ctx?.entry&&ctx.i<0){
    const sample=examples.get(entry.type)?.get(ctx.entry.name)
    const tip=L.explain(model.getLineContent(pos.lineNumber),pos.column,sourceText,scripts,scene)
    return {contents:[{value:L.signature(ctx.entry)+'  ·  F1'},{value:tip?.detail||''},...(sample?[{value:exampleTitle(sample).replace(/[\\*`_\[\]<>]/g,'\\$&')+'\n\n    '+exampleSnippet(sample,ctx.entry.name).replaceAll('\n','\n    ')}]:[])]}
   }
   if(ctx?.key==='encounterType')return {contents:[{value:'0 · SingleOpponent  \n1 · MultipleOpponents'},{value:arenas.describe(ctx.parts[1]?.value,ctx.value)}]}
   if(ctx?.key==='arena')return {contents:[{value:arenas.describe(ctx.value,ctx.parts[2]?.value)}]}
   if(ctx?.key!=='dialogUID')return
   const id=L.ids.get(ctx.value)
   if(!id)return
   const part=ctx.parts[ctx.i+1]
   return {range:new M.Range(pos.lineNumber,part.from+1,pos.lineNumber,part.end+1),contents:[{value:(originRu?'UID реплики':'Dialogue UID')+' · '+id}]}
 }})
 M.languages.registerSignatureHelpProvider('zan',{signatureHelpTriggerCharacters:['.'],provideSignatureHelp(model,pos){
   const line=model.getLineContent(pos.lineNumber).trimStart()
   const command=line[0]+line.slice(1).split('.')[0],a=L.parse(command).entry
   if(!a)return
   const label=L.signature(a),parameters=label.split('.').slice(1).map(label=>({label}))
   if(!parameters.length)return
   const activeParameter=Math.max(0,L.context(model.getLineContent(pos.lineNumber),pos.column)?.i??0)
   return {value:{signatures:[{label,parameters}],activeSignature:0,activeParameter},dispose(){}}
 }})
 function inspect(){
   const p=ed.getPosition(),line=ed.getModel().getLineContent(p.lineNumber)
   $('pos').textContent='Ln '+p.lineNumber+'   Col '+p.column
   const help=$('caretHelp'),info=$('info')
   help.replaceChildren();info.replaceChildren()
   const tip=L.explain(line,p.column,sourceText,scripts,scene)
   if(!tip)return
   const head=document.createElement('strong');head.textContent=tip.title
   help.append(head,tip.detail)
   const sig=document.createElement('strong');sig.textContent=L.signature(tip.entry)
   info.append(sig,'Opcode  '+tip.entry.op)
 }
 M.editor.registerLinkOpener({open(uri){
  if(uri.scheme!=='zan-api'||!api.some(a=>a.name===uri.path))return false
  showReference(uri.path)
  return true
 }})
 function goToIssue(line){
  ed.setPosition({lineNumber:line,column:1})
  ed.revealLineInCenter(line)
  ed.focus()
 }
 // Preserve Monaco's API links and navigation actions.
 function describeIssue(node){
  for(const part of [...node.childNodes]){
   if(part.nodeType!==Node.TEXT_NODE||!part.data.trim())continue
   const chunks=part.data.split(/(^(?:Missing|Duplicate|Invalid|Unknown|Unexpected|Unclosed) [A-Za-z]+|\b[A-Za-z]+(?:\.[\w-]+)+|\b[A-F\d]{8}\b|\b\d+\b)/g)
   if(chunks.length===1)continue
   part.replaceWith(...chunks.map((value,i)=>{
    if(i%2===0)return document.createTextNode(value)
    const el=document.createElement(value.includes(' ')?'strong':'code')
    el.className='issue-token';el.textContent=value
    return el
   }))
  }
 }
 const messages='.marker-widget .message > div,.monaco-hover .marker > span:first-child'
 new MutationObserver(records=>{
  for(const record of records){
   if(record.target.matches(messages)&&[...record.addedNodes].some(n=>n.nodeType===3&&n.data.trim()))describeIssue(record.target)
   for(const node of record.addedNodes)if(node.nodeType===1&&!node.classList.contains('issue-token')){
    if(node.matches(messages))describeIssue(node)
    if(node.childElementCount)node.querySelectorAll(messages).forEach(describeIssue)
   }
  }
 }).observe($('editor'),{childList:true,subtree:true})
 function validate(){
   const out=L.analyze(sourceText(),entry),problems=$('problems')
   refreshErrors(out)
   const model=ed.getModel()
   const range=line=>({startLineNumber:line,endLineNumber:line,startColumn:1,endColumn:model.getLineMaxColumn(line)})
   const markers=out.errors.map(e=>{
    const command=L.parse(model.getLineContent(e.line)).entry?.name
    const code=command?{value:command+' API',target:M.Uri.from({scheme:'zan-api',path:command})}:undefined
    const relatedInformation=e.relatedLine?[{resource:model.uri,...range(e.relatedLine),message:'First declaration'}]:undefined
    return {...range(e.line),message:e.message,severity:e.severity==='error'?8:4,code,relatedInformation}
   })
   M.editor.setModelMarkers(model,'zan',markers)
   problems.replaceChildren()
   const owners=out.errors.length?lineOwners():[]
   out.errors.forEach((e,i)=>{
    const author=owners[e.line-1],row=document.createElement('div')
    row.className='issueRow'
    problems.append(row)
    describeIssue(btn(row,'Line '+e.line+'    '+e.message+(author?' · '+labelOwner(author):''),()=>goToIssue(e.line)))
    if(e.relatedLine)btn(row,'First on line '+e.relatedLine,()=>goToIssue(e.relatedLine))
    const {code}=markers[i]
    if(code)btn(row,code.value,()=>showReference(code.target.path))
    if(e.severity==='error')row.classList.add('crashIssue')
   })
   $('status').textContent=out.errors.length?out.errors.length+' diagnostics':'';inspect()
 }
 function open(s){
   changing=true;entry=s;const d=JSON.parse(localStorage.getItem(draft())||'null');raw=d?.raw||false
   updateMode()
   $('name').textContent=s.displayName||s.name
   $('name').title=s.displayName?s.name:''
   const events=$('event')
   events.replaceChildren(...groups.get(s.uid).filter(e=>e.db===s.db).map(e=>new Option(e.type+' · '+e.uid,e.id,false,e.id===s.id)))
   events.onchange=()=>{open(scripts.find(e=>e.id===events.value));reveal();ed.focus()}
   $('db').textContent='_fb0x0'+s.db+'.fbs    /    '+s.id
   const source=project.get(s.id)?.source??d?.source??s.source.replaceAll('\r','').split('\n').map(line=>{const parsed=L.parse(line);return parsed.entry?L.format(parsed,false):line}).join('\n');ed.setValue(raw?source:L.translate(source));ed.setPosition({lineNumber:1,column:1});changing=false;validate();updateProject()
 }
 const categories=new Map()
 for(const s of scripts)if(s.type==='Init')categories.set(s.uid,L.category(s.source))
 const explorer=$('tree'),groups=new Map(),expanded=new Set(),folded=new Set()
 for(const s of scripts){
  if(!groups.has(s.uid))groups.set(s.uid,[])
  groups.get(s.uid).push(s)
 }
 // Index each script once. Recheck siblings when the active NPC's deck changes.
 const errorsById=new Map(),warningsById=new Map(),rowsById=new Map(),parentsByUid=new Map()
 const ruErrors=localStorage.getItem('zz.language')==='ru'
 const nextError=document.createElement('button')
 nextError.id='scriptErrors'
 nextError.className='scriptErrorCount'
 nextError.hidden=true
 const nextWarning=document.createElement('button')
 nextWarning.id='scriptWarnings'
 nextWarning.className='scriptWarningCount'
 nextWarning.hidden=true
 const diagnostics=[['error',errorsById,nextError],['warning',warningsById,nextWarning]]
 const problemFilters=new Set()
 const matchesProblem=s=>!problemFilters.size||diagnostics.some(([kind,index])=>problemFilters.has(kind)&&index.has(s.id))
 let changedOnly=false
 const changedFilter=activeProject.filter(document,'scripts',on=>{changedOnly=on;folded.clear();tree();explorer.scrollTop=0})
 const warning=document.createElement('button')
 warning.id='scriptConflicts';warning.hidden=true
 warning.style.cssText='color:var(--origin-conflict);background:var(--studio-panel);font-weight:bold;padding:2px 6px'
 $('total').after(nextError,nextWarning,warning,changedFilter)
 function sourceFor(s){
  if(s===entry)return sourceText()
  return project.get(s.id)?.source??JSON.parse(localStorage.getItem(draft(s))||'null')?.source??s.source
 }
 function indexErrors(s,analysis){
  const issues=(analysis||L.analyze(sourceFor(s),s)).errors
  for(const [kind,index] of diagnostics){
   const list=issues.filter(e=>e.severity===kind)
   if(list.length)index.set(s.id,list)
   else index.delete(s.id)
  }
 }
 function renderIssues(row,items){
  if(!row)return
  for(const [kind,index] of diagnostics){
   const locations=items.flatMap(s=>(index.get(s.id)||[]).map(issue=>({s,issue})))
   const badge=markBadge(row,kind,locations.length)
   if(!badge)continue
   const detail=locations.map(({s,issue})=>s.type+' · '+(ruErrors?'Строка ':'Line ')+issue.line+' · '+issue.message)
   badge.title=detail.join('\n')
   badge.setAttribute('aria-label',issueLabel(kind,locations.length)+' · '+detail[0])
   badge.onclick=e=>{
    e.stopPropagation()
    const {s,issue}=locations[0]
    $('filter').value=''
    visit(s,issue.line)
    if(!rowsById.has(s.id))reveal()
   }
  }
 }
 function refreshErrors(out){
  const family=groups.get(entry.uid)
  const before=family.map(issueCounts).join()
  for(const s of family){
   if(s===entry)indexErrors(s,out)
   else if(entry.type==='Init'||entry.db===5&&s.type==='Trigger')indexErrors(s)
   renderIssues(rowsById.get(s.id),[s])
  }
  renderIssues(parentsByUid.get(entry.uid),family.filter(s=>(!changedOnly||project.has(s.id))&&matchesProblem(s)))
  let dirty=false
  for(const [kind,index,button] of diagnostics){
   const count=Array.from(index.values()).reduce((sum,list)=>sum+list.length,0)
   const shown=changedOnly?[...project.keys()].reduce((sum,id)=>sum+(index.get(id)?.length||0),0):count
   button.hidden=!shown&&!problemFilters.has(kind)
   button.setAttribute('aria-pressed',String(problemFilters.has(kind)))
   button.textContent=String(shown)
   const action=ruErrors?'Фильтр по проблемам':'Filter scripts'
   button.title=issueLabel(kind,shown)+' · '+action
   button.setAttribute('aria-label',button.title)
   if(count!==totals[kind]){totals[kind]=count;dirty=true}
  }
  if(dirty)refreshTabs()
  if((grouped||problemFilters.size||sortButton.value.startsWith('problems:'))&&before!==family.map(issueCounts).join())tree(false)
 }
 function issueCounts(s){
  const errors=errorsById.get(s.id)?.length||0
  return [errors+(warningsById.get(s.id)?.length||0),errors]
 }
 function scanErrors(){
  for(const [,index] of diagnostics)index.clear()
  for(const s of scripts)indexErrors(s)
 }
 for(const [kind,,button] of diagnostics)button.onclick=()=>{
  if(problemFilters.has(kind))problemFilters.delete(kind)
  else problemFilters.add(kind)
  filterTree()
 }
 const sortButton=$('sortScripts'),sortKey=scope+'.scriptOrder'
 const collator=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'})
 const sortFields={
  name:['Name',s=>s.displayName||s.name],
  code:['Internal name',s=>s.name],
  category:['Category',s=>s.db===4?'Item':categories.get(s.uid)?.label||'NPC'],
  problems:[ruErrors?'Проблемы':'Problems'],
  uid:['UID',s=>parseInt(s.uid,16)]
 }
 for(const [field,[label]] of Object.entries(sortFields)){
  sortButton.add(new Option(label+' ↑',field+':asc'))
  sortButton.add(new Option(label+' ↓',field+':desc'))
 }
 const defaultOrder='category:desc'
 sortButton.value=localStorage.getItem(sortKey)||defaultOrder
 if(!sortButton.value)sortButton.value=defaultOrder
 localStorage.setItem(sortKey,sortButton.value)
 let orderedGroups
 function sortGroups(){
  const [field,direction]=sortButton.value.split(':')
  const key=sortFields[field]?.[1]
  orderedGroups=Array.from(groups)
  if(key)orderedGroups.sort(([, [a]],[, [b]])=>{
   const diff=field==='uid'?key(a)-key(b):collator.compare(key(a),key(b))
   return (direction==='desc'?-diff:diff)||collator.compare(a.displayName||a.name,b.displayName||b.name)||a.uid.localeCompare(b.uid)
  })
  sortButton.title='Sort scripts · '+sortButton.selectedOptions[0].text
  sortButton.parentElement.classList.toggle('sorted',field!=='game')
 }
 sortGroups()
 sortButton.onchange=()=>{
  localStorage.setItem(sortKey,sortButton.value)
  sortGroups();tree();explorer.scrollTop=0
 }
 const folderKey=scope+'.sceneFolders'
 let grouped=localStorage.getItem(folderKey)==='1',activeScene=null
 const foldersButton=$('sceneFolders'),addButton=$('newScript')
 function sceneIds(s){
  if(s.db===4)return [ruErrors?'Предметы':'Items']
  return sceneFiles[s.uid]||[ruErrors?'Без привязки к сцене':'No known scene']
 }
 foldersButton.title=ruErrors?'Группировать по сценам':'Group by scene'
 foldersButton.setAttribute('aria-label',foldersButton.title)
 foldersButton.setAttribute('aria-pressed',String(grouped))
 foldersButton.onclick=()=>{
  grouped=!grouped
  localStorage.setItem(folderKey,grouped?'1':'0')
  foldersButton.setAttribute('aria-pressed',String(grouped))
  reveal()
 }
 addButton.title=ruErrors?'Добавить скрипт':'New script'
 addButton.setAttribute('aria-label',addButton.title)
 addButton.disabled=!availableSlots.length
 addButton.onclick=()=>{
  const modal=document.createElement('dialog')
  modal.className='script-create'
  const title=document.createElement('h3'),search=document.createElement('input'),options=document.createElement('select')
  title.textContent=ruErrors?'Свободные события':'Available events'
  search.placeholder=$('filter').placeholder
  options.size=10
  modal.append(title,search,options)
  const create=btn(modal,ruErrors?'Создать':'Create',()=>{
   const s=availableSlots.find(s=>s.id===options.value)
   if(!s)return
   availableSlots.splice(availableSlots.indexOf(s),1)
   addButton.disabled=!availableSlots.length
   scripts.push(s)
   if(!groups.has(s.uid))groups.set(s.uid,[])
   groups.get(s.uid).push(s)
   sortGroups()
   $('filter').value=''
   problemFilters.clear()
   if(changedOnly)changedFilter.click()
   modal.close()
   open(s);reveal();ed.focus()
  })
  btn(modal,ruErrors?'Отмена':'Cancel',()=>modal.close())
  const choices=[...availableSlots].sort((a,b)=>Number(b.uid===entry.uid)-Number(a.uid===entry.uid)||collator.compare(a.displayName||a.name,b.displayName||b.name))
  search.oninput=()=>{
   const q=search.value.trim().toLowerCase().split(/\s+/)
   options.replaceChildren()
   for(const s of choices){
    const label=[s.displayName,s.name,s.type,s.uid].filter(Boolean).join(' · ')
    const text=[label,...sceneIds(s)].join(' ').toLowerCase()
    if(q.every(t=>text.includes(t)))options.add(new Option(label,s.id))
   }
   create.disabled=!options.length
   options.selectedIndex=0
  }
  options.ondblclick=()=>create.click()
  modal.onkeydown=e=>{if(e.key==='Enter'&&e.target.tagName!=='BUTTON'){e.preventDefault();create.click()}}
  modal.onclose=()=>modal.remove()
  document.body.append(modal);search.oninput();modal.showModal();search.focus()
 }
 function focusRow(row){
  if(!row)return
  explorer.querySelector('[tabindex="0"]')?.setAttribute('tabindex','-1')
  row.tabIndex=0;row.focus({preventScroll:true});row.scrollIntoView({block:'nearest'})
 }
 function sortProblems(list){
  const sign=sortButton.value.endsWith(':desc')?-1:1
  const scores=new Map(list.map(([uid,items])=>[uid,items.reduce(([total,errors],s)=>{
   const [count,bad]=issueCounts(s)
   return [total+count,errors+bad]
  },[0,0])]))
  list.sort(([a],[b])=>{
   const x=scores.get(a),y=scores.get(b)
   return sign*(x[0]-y[0]||x[1]-y[1])
  })
 }
 function tree(refresh=true){
  if(entry&&refresh)refreshErrors(L.analyze(sourceText(),entry))
  rowsById.clear();parentsByUid.clear()
  const terms=$('filter').value.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const fragment=document.createDocumentFragment()
  let count=0
  function row(kind,text,action){
   const b=btn(fragment,'',action)
   b.className=kind;b.tabIndex=-1;b.setAttribute('role','treeitem')
   b.setAttribute('aria-level',String((kind==='event'?2:1)+(grouped&&kind!=='scene'?1:0)))
   const label=document.createElement('span');label.textContent=text;b.append(label)
   return b
  }
  const visible=[]
  for(const [uid,all] of orderedGroups){
   const matches=all.filter(s=>{
    if(!matchesProblem(s)||changedOnly&&!project.has(s.id))return false
    const text=[s.displayName,s.name,s.type,uid,categories.get(uid)?.label,s.db===5?'npc':'item',...(sceneFiles[uid]||[])].join(' ').toLowerCase()
    return terms.every(q=>text.includes(q))
   })
   if(matches.length)visible.push([uid,matches,all])
  }
  if(sortButton.value.startsWith('problems:'))sortProblems(visible)
  count=visible.reduce((n,[,matches])=>n+matches.length,0)
  const folders=new Map()
  if(grouped){
   for(const tuple of visible)for(const id of sceneIds(tuple[1][0])){
    if(!folders.has(id))folders.set(id,[])
    folders.get(id).push(tuple)
   }
  }
  for(const [id,items] of grouped?[...folders].sort(([a],[b])=>collator.compare(a,b)):[[null,visible]]){
   if(grouped){
    const folder=row('scene',id,()=>{
     activeScene=activeScene===id?null:id
     tree();focusRow([...explorer.querySelectorAll('.scene')].find(el=>el.dataset.scene===id))
    })
    folder.dataset.scene=id
    folder.setAttribute('aria-expanded',String(activeScene===id))
    const events=items.flatMap(t=>t[1])
    const meta=document.createElement('small');meta.textContent=events.length;folder.append(meta)
    renderIssues(folder,events)
    if(activeScene!==id)continue
   }
   for(const [uid,matches,all] of items){
   if(all[0].db===5){
    const show=changedOnly||problemFilters.size||terms.length?!folded.has(uid):expanded.has(uid)
    const group=row('npc',all[0].displayName||all[0].name||uid,()=>{
     const set=changedOnly||problemFilters.size||terms.length?folded:expanded
     if(set.has(uid))set.delete(uid);else set.add(uid)
     tree();focusRow(explorer.querySelector('[data-uid="'+uid+'"]'))
    })
    const badge=categories.get(uid)
    if(badge){
     const mark=document.createElement('i')
     mark.className='npc-badge'
     mark.setAttribute('role','img');mark.setAttribute('aria-label',badge.label)
     mark.title=badge.label+' · '+badge.ref
     mark.innerHTML='<svg viewBox="0 0 12 12" fill="'+badge.color+'"><path d="'+badge.path+'"/></svg>'
     group.prepend(mark)
    }
    const collisions=all.filter(s=>originRows[s.id]?.conflict)
    if(collisions.length){
     const n=document.createElement('b')
     n.style.color='var(--origin-conflict)';n.textContent='⚠ '+collisions.length
     n.title=collisions.map(s=>originTitle(originRows[s.id])).join('\n');group.append(n)
    }
    group.dataset.uid=uid
    parentsByUid.set(uid,group)
    group.setAttribute('aria-expanded',String(show))
    const meta=document.createElement('small');meta.textContent=all[0].displayName?all[0].name:uid;group.append(meta)
    group.title=[all[0].displayName,all[0].name,uid,badge?.label].filter(Boolean).join(' · ')
    renderIssues(group,matches)
    if(all.some(currentModChanged))group.classList.add('included')
    if(!show){
     if(all.includes(entry))group.classList.add('active-parent')
     continue
    }
   }
   for(const s of matches){
    const b=row(s.db===5?'event':'item',s.db===5?s.type:s.displayName||s.name,()=>{
     const prev=explorer.querySelector('.current')
     prev?.classList.remove('current');prev?.setAttribute('aria-selected','false')
     explorer.querySelector('.active-parent')?.classList.remove('active-parent')
     b.classList.add('current');b.setAttribute('aria-selected','true')
     focusRow(b)
     if(entry!==s)open(s)
    })
    updateOriginBadge(b,s)
    rowsById.set(s.id,b)
    renderIssues(b,[s])
    const origin=originRows[s.id]
    if(origin?.conflict){
     const conflict=document.createElement('small')
     conflict.textContent=' ⚠'
     conflict.style.color='var(--origin-conflict)'
     conflict.title=originTitle(origin)
     b.append(conflict)
    }
    b.classList.toggle('current',entry===s)
    b.setAttribute('aria-selected',String(entry===s))
   }
  }
  }
  explorer.replaceChildren(fragment)
  $('total').textContent=count
  if(!count){explorer.textContent='No matching scripts';return}
  const active=explorer.querySelector('.current,.active-parent')||explorer.firstElementChild
  active.tabIndex=0
 }
 function reveal(){
  if(grouped&&!sceneIds(entry).includes(activeScene))activeScene=sceneIds(entry)[0]
  expanded.add(entry.uid);folded.clear();tree()
  explorer.querySelector('.current')?.scrollIntoView({block:'nearest'})
 }
 explorer.onkeydown=e=>{
  const b=e.target.closest('button')
  if(!b)return
  const state=b.getAttribute('aria-expanded')
  switch(e.key){
   case 'ArrowDown':focusRow(b.nextElementSibling);break
   case 'ArrowUp':focusRow(b.previousElementSibling);break
   case 'Home':focusRow(explorer.firstElementChild);break
   case 'End':focusRow(explorer.lastElementChild);break
   case 'ArrowRight':
    if(state==='false')b.click()
    else if(state==='true')focusRow(b.nextElementSibling)
    break
   case 'ArrowLeft':
    if(state==='true')b.click()
    else if(b.classList.contains('event')){
     let parent=b.previousElementSibling
     while(parent&&!parent.dataset.uid)parent=parent.previousElementSibling
     focusRow(parent)
    }
    break
   default:return
  }
  e.preventDefault()
 }
 $('collapse').onclick=()=>{
  activeScene=null
  expanded.clear()
  for(const uid of groups.keys())folded.add(uid)
  tree();explorer.scrollTop=0
 }
 $('filter').onkeydown=e=>{
  if(e.key==='ArrowDown'){e.preventDefault();focusRow(explorer.firstElementChild)}
  if(e.key==='Enter')explorer.querySelector('.event,.item')?.click()
 }
 function filterTree(){folded.clear();tree();explorer.scrollTop=0}
 function commands(){
   $('commands').replaceChildren()
   for(const c of L.complete($('find').value)){
     const b=btn($('commands'),c.name,()=>{ed.trigger('api','type',{text:raw?c.op:c.name});ed.focus()})
     const tag=document.createElement('b');tag.textContent=c.op;b.prepend(tag);b.title=L.signature(c)
   }
 }
 ed.onDidChangeCursorPosition(inspect);ed.onDidChangeModelContent(()=>{if(!changing){localStorage.setItem(draft(),JSON.stringify({raw,source:sourceText()}));refreshSource();checkEditedConflict();updateOriginBadge(rowsById.get(entry.id),entry);validate()}})
 $('filter').oninput=filterTree;$('find').oninput=commands;$('count').textContent=api.length;$('total').textContent=scripts.length
 const mode=$('mode')
 function updateMode(){
  $('mode').disabled=false
  $('mode').textContent=raw?'Commands':'Opcodes'
 }
 function alternateText(){
  return sourceText().split('\n').map(line=>{
   const parsed=L.parse(line)
   if(!parsed.entry)return line
   return raw?L.translate(L.format(parsed,false)):L.format(parsed,true)
  }).join('\n')
 }
 function alignView(target,position,offset){
  const lineNumber=position.lineNumber
  target.setPosition({lineNumber,column:Math.min(position.column,target.getModel().getLineMaxColumn(lineNumber))})
  target.setScrollTop(target.getTopForLineNumber(lineNumber)-offset,M.editor.ScrollType.Immediate)
 }
 mode.onclick=()=>{
  const result=L.analyze(sourceText())
  const issue=result.errors.find(e=>e.severity==='error'&&e.code!=='ZZ001')
  if(issue){
   validate()
   ed.revealLineInCenter(issue.line);ed.setPosition({lineNumber:issue.line,column:1});ed.focus()
   $('problems').children[result.errors.indexOf(issue)]?.scrollIntoView({block:'nearest'})
   notice((originRu?'Строка ':'Line ')+issue.line+' · '+issue.message)
   return
  }
  const pos=ed.getPosition(),offset=ed.getTopForLineNumber(pos.lineNumber)-ed.getScrollTop()
  const text=alternateText()
  raw=!raw
  ed.setValue(text)
  alignView(ed,pos,offset)
  updateMode();ed.focus()
 }
 // The preview never writes to the editable model or the project.
 // Source links are possible destinations. The trace is chronological across all actors.
 const historyStack=[],byHash=new Map()
 for(const s of scripts){
  let h=2166136261
  for(const c of s.source.replaceAll('\r',''))h=Math.imul(h^c.charCodeAt(0),16777619)>>>0
  const hash=h.toString(16).padStart(8,'0').toUpperCase()
  if(!byHash.has(hash))byHash.set(hash,[])
  byHash.get(hash).push(s)
 }
 const notice=text=>{$('status').textContent=text;$('status').title=text}
 function visit(script,lineNumber,column=1,remember=true){
  if(remember){
   historyStack.push({script:entry,...ed.getPosition()})
   if(historyStack.length>100)historyStack.shift()
  }
  if(script!==entry){open(script);reveal()}
  ed.setPosition({lineNumber,column})
  ed.revealLineInCenter(ed.getPosition().lineNumber)
  ed.focus()
 }
 function sourceJump(){
  const {lineNumber,column}=ed.getPosition(),lines=ed.getModel().getLinesContent()
  const ctx=L.context(lines[lineNumber-1],column)
  if(ctx?.entry.name==='fight'){
   const outcomes=groups.get(entry.uid).filter(s=>s.db===entry.db&&['Defeated','Victorious'].includes(s.type))
   if(outcomes.length){
    const follow=target=>{visit(target,1);notice('Possible outcome · NPC '+target.type)}
    if(outcomes.length===1)return follow(outcomes[0])
    const picker=document.createElement('dialog')
    picker.textContent='Follow NPC outcome '
    for(const s of outcomes)btn(picker,s.type,()=>{picker.close();follow(s)})
    btn(picker,'Cancel',()=>picker.close())
    picker.onclose=()=>{picker.remove();ed.focus()}
    document.body.append(picker);picker.showModal()
    return
   }
  }
  const key=ctx?.key==='label'?ctx.value:ctx?.parts.find((_,i)=>i&&L.slot(ctx.entry,i-1)==='label')?.value
  if(!key||ctx.entry.name==='label')return notice('Place the cursor on a label reference or fight')
  const matches=[]
  lines.forEach((line,i)=>{
   const p=L.parse(line)
   if(p.entry?.name==='label'&&p.args[0]===key)matches.push(i+1)
  })
  if(matches.length!==1)return notice((matches.length?'Duplicate':'Missing')+' label '+key)
  visit(entry,matches[0]);notice('Label '+key+' · Alt+Left to return')
 }
 let steps=[],cursor=-1,loading=false
 async function step(delta){
  if(loading)return
  if(!steps.length||delta===0){
   loading=true
   try{
    const response=await fetch('/__zz/commands',{headers:{'X-ZZ-Editor':'1'},cache:'no-store'})
    if(!response.ok)throw Error()
    steps=await response.json()
    cursor=steps.length-1
   }catch{return notice('Cannot read System/ZanCommands.log')}
   finally{loading=false}
   if(!steps.length)return notice('No recorded commands in System/ZanCommands.log')
  }else{
   if(cursor+delta<0)return notice('Start of recent trace')
   if(cursor+delta>=steps.length)return notice('Latest step · Ctrl+Alt+End to refresh')
   cursor+=delta
  }
  const [time,hash,n,command]=steps[cursor]
  const title=(cursor+1)+'/'+steps.length+' · '+time+' · '+command
  const targets=byHash.get(hash)||[]
  if(targets.length!==1)return notice(title+' · '+(targets.length?'Shared script':'Unknown script')+' '+hash+' #'+n)
  const target=targets[0]
  const source=target===entry?sourceText():project.get(target.id)?.source??JSON.parse(localStorage.getItem(draft(target))||'null')?.source
  let line=Number(n)
  if(source!=null){
   const code=L.analyze(source)
   if(code.compiled!==target.source.replaceAll('\r',''))return notice(title+' · Edited script, source jump skipped')
   line=source.split('\n').map((s,i)=>s.trim()&&!s.trim().startsWith('//')?i+1:0).filter(Boolean)[line-1]
  }
  if(!line||Number(n)>target.source.trimEnd().split('\n').length)return notice(title+' · Invalid command index')
  visit(target,line)
  notice(title+' · '+target.id)
 }
 async function showCrash(){
  const response=await fetch('/__zz/script-crash',{headers:{'X-ZZ-Editor':'1'}}).catch(()=>null)
  if(!response?.ok)return notice('Could not read the latest crash report')
  const report=await response.json()
  if(!report)return notice('No game crash report in System')
  const dialog=document.createElement('dialog')
  dialog.id='scriptCrash'
  dialog.setAttribute('aria-labelledby','crashTitle')
  const blocks=[]
  function add(parent,tag,cls,value){
   const el=document.createElement(tag)
   el.className=cls
   if(value!=null)el.textContent=value
   parent.append(el)
   return el
  }
  function block(parent,rows){
   const host=add(parent,'div','crashCode')
   blocks.push({host,rows})
  }
  const [title,...details]=report.summary
  const duel=title==='Duel retreat failed'
  const meta=add(dialog,'div','crashMeta')
  add(meta,'span','',report.name+'  ·  '+new Date(report.date).toLocaleString())
  const fault=details.find(line=>/ · 0x[0-9a-f]+$/i.test(line))
  if(fault)add(meta,'code','',fault)
  add(dialog,'h2','',title).id='crashTitle'
  if(duel)add(dialog,'div','crashCause',details[0])
  else for(const text of details)if(text&&text!==fault)add(dialog,'div','crashCause',text)
  if(duel&&report.items.length){
   add(dialog,'h3','','Matching duel scripts')
   for(const row of report.items){
    const group=add(dialog,'div','crashGroup')
    add(group,'strong','',[row.npc,row.uid].filter(Boolean).join(' · '))
    add(group,'span','crashMod',[row.mod,row.version].filter(Boolean).join('  '))
    add(group,'div','crashPath',[row.file,'5-'+row.uid+'-1','Trigger',/^\d{1,4}$/.test(row.arena)?'sd_'+row.arena.padStart(4,'0')+'.scn':'Random arena'].filter(Boolean).join('  ·  '))
    block(group,[{line:row.line,command:'fight.'+row.arena+'.'+row.mode}])
   }
   if(report.more)add(dialog,'div','crashNote','Additional matches · '+report.more)
   add(dialog,'div','crashNote','The stack alone cannot confirm which script ran.')
  }else if(duel)add(dialog,'div','crashNote','No matching script was recorded. See Technical details in Vortex.')
  if(duel)add(dialog,'div','crashRisk','ZZ001 · Check the NPC attack trigger. Use an arena without an escape zone for dialogue duels.')
  add(dialog,'h3','','Last recorded steps')
  if(!report.steps.length)add(dialog,'div','crashNote','No commands were recorded for this crash.')
  let last
  for(const r of report.steps){
   const time=new Date(r.time).toLocaleTimeString()+'.'+String(r.time%1000).padStart(3,'0')
   if(!r.command){
    last=null
    add(dialog,'div','crashRisk',time+'  ·  Retreat camera  ·  '+(r.trigger==='-1'?'No world trigger':'Trigger '+r.trigger))
    continue
   }
   if(!last||last.hash!==r.script){
    const matches=byHash.get(r.script)||[],owner=matches.length===1?matches[0]:null
    const name=owner?[owner.displayName||owner.name,owner.type,r.script].join(' · '):r.script
    const group=add(dialog,'div','crashGroup')
    add(group,'strong','',name)
    last={hash:r.script,rows:[]}
    block(group,last.rows)
   }
   last.rows.push({...r,time})
  }
  const footer=add(dialog,'div','crashFooter')
  let format=raw?'Opcodes':'Readable'
  const controls=add(footer,'div','crashFormats')
  const views=[]
  function refresh(){
   for(const button of controls.children)button.setAttribute('aria-pressed',String(button.textContent===format))
   for(const {view,rows,times} of views){
    const value=rows.map(({command})=>{
     const parsed=L.parse(command)
     if(!parsed.entry)return command
     const numeric=L.format(parsed,true)
     if(format==='Opcodes')return numeric
     if(format==='Numeric')return parsed.entry.name+numeric.slice(parsed.entry.op.length)
     return L.translate(L.format(parsed,false))
    }).map(line=>line.replace(/[\r\n]/g,' ')).join('\n')
    view.setValue(value)
    if(rows[0].time)times.set(rows.map(({time},i)=>({
     range:new M.Range(i+1,1,i+1,view.getModel().getLineMaxColumn(i+1)),
     options:{after:{content:'    '+time,inlineClassName:'crashTime'}}
    })))
    view.layout()
   }
  }
  if(blocks.length)for(const mode of ['Readable','Numeric','Opcodes'])btn(controls,mode,()=>{format=mode;refresh()})
  btn(footer,'Close',()=>dialog.close()).autofocus=true
  dialog.onclose=()=>{
   for(const {view} of views){const model=view.getModel();view.dispose();model.dispose()}
   dialog.remove();ed.focus()
  }
  document.body.append(dialog);dialog.showModal()
  for(const {host,rows} of blocks){
   host.style.height=(rows.length*editorOptions.lineHeight+16)+'px'
   const view=M.editor.create(host,{...editorOptions,readOnly:true,domReadOnly:true,
    ariaLabel:'Recorded script commands',padding:{top:8,bottom:8},folding:false,
    lineNumbers:i=>String(rows[i-1]?.line??''),lineNumbersMinChars:3,
    renderLineHighlight:'none',overviewRulerLanes:0,scrollbar:{handleMouseWheel:false},
    contextmenu:false,links:false,renderValidationDecorations:'off'})
   views.push({view,rows,times:view.createDecorationsCollection()})
   view.onDidContentSizeChange(e=>{if(e.contentHeightChanged)host.style.height=e.contentHeight+'px'})
   host.style.height=view.getContentHeight()+'px'
  }
  refresh()
 }
 const jumps=[
  ['Ctrl+Alt+F8','Show latest game crash',showCrash],
  ['F12','Follow label or fight outcome',sourceJump],
  ['Alt+ArrowLeft','Return to previous location',()=>{
   const p=historyStack.pop()
   if(!p)return notice('No previous location')
   visit(p.script,p.lineNumber,p.column,false);notice('Returned to '+p.script.id)
  }],
  ['Ctrl+Alt+ArrowLeft','Previous recorded command',()=>step(-1)],
  ['Ctrl+Alt+ArrowRight','Next recorded command',()=>step(1)],
  ['Ctrl+Alt+End','Refresh and show latest command',()=>step(0)]
 ]
 jumps.forEach(([key,label,run],i)=>ed.addAction({id:'zan.jump.'+i,label:label+'  ('+key+')',contextMenuGroupId:'navigation',contextMenuOrder:i,run}))
 window.addEventListener('keydown',e=>{
  if(!ed.hasTextFocus()||e.shiftKey||e.metaKey)return
  const jump=jumps.find(([key])=>key===(e.ctrlKey?'Ctrl+':'')+(e.altKey?'Alt+':'')+e.key)
  if(jump){e.preventDefault();e.stopPropagation();jump[2]()}
 },true)
 let preview
 function dismissPreview(){
  if(!preview||preview.host.hidden)return
  preview.host.hidden=true
  mode.classList.remove('previewing')
 }
 window.addEventListener('keydown',e=>{
  if(e.key!=='F4'||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||!ed.hasTextFocus())return
  e.preventDefault();e.stopPropagation()
  if(e.repeat)return
  if(!preview){
   const host=document.createElement('div')
   host.className='script-preview'
   host.setAttribute('aria-hidden','true')
   $('editor').append(host)
   const editor=M.editor.create(host,{...editorOptions,readOnly:true,domReadOnly:true,tabIndex:-1,automaticLayout:false})
   preview={host,editor}
  }
  const {host,editor}=preview
  host.hidden=false
  mode.classList.add('previewing')
  editor.layout()
  editor.setValue(alternateText())
  const pos=ed.getPosition()
  alignView(editor,pos,ed.getTopForLineNumber(pos.lineNumber)-ed.getScrollTop())
 },true)
 window.addEventListener('keyup',e=>{if(e.key==='F4')dismissPreview()},true)
 window.addEventListener('blur',dismissPreview)
 window.addEventListener('pointerdown',dismissPreview,true)
 ed.onDidBlurEditorText(dismissPreview)
 ed.onDidChangeModelContent(dismissPreview)
 $('save').onclick=()=>{
   const out=L.analyze(sourceText());if(out.errors.some(e=>e.severity==='error'))return alert('Resolve errors before exporting')
   const a=document.createElement('a');a.download=entry.id+'.txt';a.href=URL.createObjectURL(new Blob([out.compiled]));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
 }

 function saveScript(){
  const existing=project.get(entry.id)
  if(existing)refreshSource()
  else{
   project.set(entry.id,{id:entry.id,expected:original(entry),source:sourceText()})
   updateProject();tree()
  }
  $('status').textContent='Saved to local project'
  ed.focus()
 }
 $('saveScript').onclick=saveScript
 $('saveScript').disabled=false
 $('removeScript').onclick=()=>{
  if(!project.delete(entry.id))return
  updateProject();tree()
  $('status').textContent='Removed from project'
  ed.focus()
 }
 $('source').onclick=async()=>{
  try{
   const source=manifest()
   const scenes=[]
   for(const {path,data} of await activeProject.scenes()){
    const bytes=new Uint8Array(data),chunks=[]
    for(let i=0;i<bytes.length;i+=32768)chunks.push(String.fromCharCode(...bytes.subarray(i,i+32768)))
    scenes.push({path,base64:btoa(chunks.join(''))})
   }
   const layout=JSON.parse(localStorage.getItem(activeProject.layout)||'null')
   if(mergedSource&&!source.database&&!layout&&!scenes.length){
    download(mergedSource.modId+'.zan.json',new Blob([JSON.stringify(exportMerge(),null,2)]))
    return
   }
   source.studio={id:activeProject.id,layout,scenes,merge:mergedSource||undefined}
   download(activeProject.id+'.zan.json',new Blob([JSON.stringify(source,null,2)]))
  }catch(error){fail(error)}
 }
 async function loadProject(input){
   if(!input?.scripts?.length&&!input?.database&&!input?.studio)throw Error('Empty project')
   if(input.studio?.layout&&input.studio.layout.type!=='window')throw Error('Invalid project layout')
   const merge=input.studio?.merge||(input.version===1&&input.modId&&input.database&&!input.database.revision?input:null)
   if(merge){
    if(input!==merge&&!Array.isArray(input.scripts))throw Error('Missing Studio scripts')
    if(!/^[a-z0-9][a-z0-9.-]{0,63}$/i.test(merge.modId)||merge.scripts?.length)throw Error('Unsupported mixed script patch')
    const patches=readMerge(merge)
    if(input===merge)input={version:1,scripts:patches,studio:{}}
    else if(!input.scripts.every(p=>p&&typeof p.source==='string'&&(scripts.some(s=>s.id===p.id)||patches.some(s=>s.id===p.id))))throw Error('Invalid Studio script')
   }else await compileProject(input,true)
   if((project.size||databaseEdits()||localStorage.getItem(activeProject.layout)||(await activeProject.scenes()).length)&&
      !confirm('Replace saved contents of '+activeProject.name+'? Save project source first to keep changes.'))return
   if(input.studio){
    await activeProject.restore(input.studio.scenes||[])
    if(input.studio.layout)localStorage.setItem(activeProject.layout,JSON.stringify(input.studio.layout))
    else localStorage.removeItem(activeProject.layout)
   }
   if(input.database)localStorage.setItem(databaseKey,JSON.stringify(input.database))
   else localStorage.removeItem(databaseKey)
   if(merge)localStorage.setItem(mergeKey,JSON.stringify(merge))
   else localStorage.removeItem(mergeKey)
   project.clear()
   for(const patch of input.scripts)project.set(patch.id,patch)
   $('filter').value=''
   localStorage.setItem(scope,JSON.stringify([...project]))
   if(input.studio||databaseView||mergedSource||input.scripts.length){location.reload();return}
   open(scripts.find(s=>s.id===input.scripts[0]?.id)||entry);scanErrors();validate();reveal();ed.focus()
 }
 $('example').onclick=()=>fetch('Healing.zan.json').then(r=>r.json()).then(loadProject).catch(fail)
 $('importMod').onclick=()=>{
   const file=document.createElement('input');file.type='file';file.accept='.json'
   file.onchange=async()=>{
    const f=file.files[0];if(!f)return
    try{
     if(f.size>67108864)throw Error('Source too large')
     await loadProject(JSON.parse((await f.text()).replace(/^\uFEFF/,'')))
    }catch(error){
     const message=(ruErrors?'Не удалось открыть ':'Could not open ')+f.name+'\n'+error.message
     fail(message);alert(message)
    }
   }
   file.click()
 }
 $('checkMod').onclick=async()=>{
  try{
   const files=Object.keys(await compileProject(manifest()))
   $('status').textContent=files.length?'Validated · '+files.join(', '):'No changes'
  }catch(error){fail(error)}
 }
 const finalize=$('finalize')
 // Review and package one snapshot of the active project.
 const reviewTree=$('reviewTree'),reviewPane=$('reviewPane'),reviewTitle=$('reviewTitle')
 const tr=(en,ru)=>originRu?ru:en
 const sides=finalize.querySelector('.review-sides').children
 sides[0].textContent=tr('− Before','− До')
 sides[1].textContent=tr('+ After','+ После')
 const modeKey='zz.zipDiffMode'
 const modeGroup=$('diffMode'),split=$('splitDiff'),unified=$('unifiedDiff')
 modeGroup.setAttribute('aria-label',tr('Diff layout','Режим сравнения'))
 split.textContent=tr('Side by side','Рядом')
 unified.textContent=tr('Unified diff','Единый diff')
 function bindDiffMode(diff){
  modeGroup.hidden=false
  function apply(mode){
   const sideBySide=mode==='split'
   split.setAttribute('aria-pressed',String(sideBySide))
   unified.setAttribute('aria-pressed',String(!sideBySide))
   sides[0].parentElement.hidden=!sideBySide
   diff.updateOptions({renderSideBySide:sideBySide})
  }
  split.onclick=unified.onclick=e=>{
   const mode=e.currentTarget===split?'split':'unified'
   localStorage.setItem(modeKey,mode)
   apply(mode)
  }
  apply(localStorage.getItem(modeKey)??(reviewPane.clientWidth<540?'unified':'split'))
 }
 const reviewLimit=16*1024*1024
 let generation=0,releaseView,assetIndex,reviewInput,reviewScenes
 const relativeFile=file=>file.webkitRelativePath.split('/').slice(1).join('/')
 function clearView(){
  generation++
  releaseView?.()
  releaseView=null
  modeGroup.hidden=true
  split.onclick=unified.onclick=null
  sides[0].parentElement.hidden=false
  reviewPane.replaceChildren()
 }
 finalize.addEventListener('close',()=>{
  clearView()
  reviewTree.replaceChildren()
  assetIndex=reviewInput=reviewScenes=null
 })
 function showDiff(before,after,language='plaintext'){
  const models=[before,after].map(value=>M.editor.createModel(value,language))
  const diff=M.editor.createDiffEditor(reviewPane,{
   theme:editorTheme(),automaticLayout:true,readOnly:true,originalEditable:false,
   useInlineViewWhenSpaceIsLimited:false,ignoreTrimWhitespace:false,
   scrollBeyondLastLine:false,minimap:{enabled:false},fontSize:13,lineHeight:20,
   lineNumbersMinChars:3,wordWrap:'on',renderOverviewRuler:false,enableSplitViewResizing:true,
   hideUnchangedRegions:{enabled:true,contextLineCount:3,minimumLineCount:6}
  })
  releaseView=()=>{diff.dispose();models.forEach(m=>m.dispose())}
  bindDiffMode(diff)
  diff.setModel({original:models[0],modified:models[1]})
 }
 const pretty=value=>typeof value==='string'?value:JSON.stringify(value,null,2)
 const displayCode=source=>source.replaceAll('\r','').split('\n').map(line=>{
  const parsed=L.parse(line)
  return parsed.entry?L.format(parsed,false):line
 }).join('\n')
 async function installedFile(path){
  if(/^Configs\/ZanUI\/(Overview|Mods)\.json$/i.test(path)){
   const r=await fetch(path.toLowerCase().endsWith('/mods.json')?'/review-mods-layout':'/overview')
   if(r.ok)return new Blob([pretty(await r.json())])
   return
  }
  const headers={'X-ZZ-Editor':'1'}
  assetIndex??=fetch('/__zz/index',{headers}).then(r=>r.ok?r.json():null)
  const asset=(await assetIndex)?.assets?.find(a=>a.path.toLowerCase()===path.toLowerCase())
  if(!asset||asset.size>reviewLimit)return
  const r=await fetch('/__zz/'+asset.id,{headers})
  if(r.ok)return r.blob()
 }
 function hexWindow(bytes,start){
  const lines=[]
  for(let i=start;i<Math.min(start+512,bytes.length);i+=16){
   lines.push(i.toString(16).padStart(8,'0')+'  '+Array.from(bytes.subarray(i,i+16),b=>b.toString(16).padStart(2,'0')).join(' '))
  }
  return lines.join('\n')
 }
 async function showFile(item,token){
  const after=item.blob
  if(after.size>reviewLimit){
   reviewPane.textContent=tr('Preview limit 16 MiB','Лимит предпросмотра 16 МиБ')+' · '+after.size.toLocaleString()+' B'
   return
  }
  const before=await installedFile(item.path).catch(()=>undefined)
  if(token!==generation)return
  if(!before)reviewTitle.textContent+=' · '+tr('Original unavailable','Исходник недоступен')
  const pair=[before||new Blob(),after]
  if(/\.(bmp|gif|webp|png|jpe?g)$/i.test(item.path)){
   const urls=[]
   releaseView=()=>urls.forEach(url=>URL.revokeObjectURL(url))
   const gallery=document.createElement('div')
   gallery.className='review-images'
   for(const blob of pair){
    const img=document.createElement('img')
    if(blob.size){img.src=URL.createObjectURL(blob);urls.push(img.src)}
    img.alt='—';gallery.append(img)
   }
   reviewPane.append(gallery)
  }else if(/\.(json|txt|ini|cfg|xml|csv|lua|srt|js|md|obj|mtl)$/i.test(item.path)&&Math.max(...pair.map(b=>b.size))<1024*1024){
   const lines=await Promise.all(pair.map(async b=>{
    const value=await b.text()
    if(/\.json$/i.test(item.path))try{return pretty(JSON.parse(value))}catch{ /* Keep malformed text visible. */ }
    return value
   }))
   if(token===generation)showDiff(...lines)
  }else{
   const [a,b]=await Promise.all(pair.map(async blob=>new Uint8Array(await blob.arrayBuffer())))
   if(token!==generation)return
   let i=0
   while(i<a.length&&i<b.length&&a[i]===b[i])i++
   if(i===a.length&&i===b.length){reviewPane.textContent=tr('Identical files','Файлы совпадают');return}
   const start=Math.max(0,Math.floor(i/16)*16-32)
   reviewTitle.textContent+=' · '+(before?a.length:'?')+' → '+b.length+' B · '+tr('Hex preview','Фрагмент HEX')+' @ 0x'+i.toString(16)
   showDiff(hexWindow(a,start),hexWindow(b,start))
  }
 }
 function renderReview(){
  clearView()
  const selected=reviewTree.querySelector('[aria-current]')?.dataset.key
  reviewTree.replaceChildren()
  reviewTitle.textContent=tr('No changes','Нет изменений')
  const directories=new Map(),rows=[]
  function append(item){
   const parts=item.path.split('/')
   const name=item.label||parts.pop()
   let parent=reviewTree,key=''
   for(const part of parts){
    key+='/'+part
    if(!directories.has(key)){
     const section=document.createElement('details'),head=document.createElement('summary')
     head.textContent=part;section.open=true;section.append(head);parent.append(section)
     directories.set(key,section)
    }
    parent=directories.get(key)
   }
   const b=btn(parent,name,async()=>{
    clearView()
    reviewTree.querySelector('[aria-current]')?.removeAttribute('aria-current')
    b.setAttribute('aria-current','true')
    reviewTitle.textContent=b.title
    const token=generation
    try{
     if(item.blob){reviewPane.textContent='…';await showFile(item,token)}
     else{
      if(item.before===undefined)reviewTitle.textContent+=' · '+tr('Original unavailable','Исходник недоступен')
      showDiff(item.before??'',item.after,item.language)
     }
    }catch(error){if(token===generation)reviewPane.textContent=error.message}
   })
   b.dataset.key=item.path+'#'+(item.id||name)
   b.dataset.state=item.state||'•'
   b.title=[item.path,item.label,item.id].filter(Boolean).join(' · ')
   rows.push(b)
  }
  for(const patch of reviewInput.scripts){
   const owner=scripts.find(s=>s.id===patch.id)
   const source=patch.expected??owner?.source
   const result=L.analyze(patch.source,owner)
   const compiled=result.errors.some(e=>e.severity==='error')?patch.source:result.compiled
   append({path:native.filename(owner?.db??Number(patch.id.split('-')[0])),id:patch.id,
    label:owner?[owner.displayName||owner.name,owner.type].join(' · '):patch.id,
    before:source===undefined?undefined:displayCode(source),after:displayCode(compiled),
    language:'zan',state:source===''?'+':'M'})
  }
  for(const r of reviewInput.database?.add||[]){
   append({path:native.filename(r.db),label:r.uid+' · '+r.template,before:'',after:pretty(r.values),language:'json',state:'+'})
   if(r.db===1)append({path:'icons/'+r.uid+'.png',blob:new Blob([Uint8Array.from(atob(reviewInput.database.portraits[r.uid]),c=>c.charCodeAt(0))],{type:'image/png'})})
  }
  for(const c of reviewInput.database?.changes||[]){
   const format=v=>slotId(c)&&Array.isArray(v)?v.join('\n'):pretty(v)
   append({path:native.filename(c.db),label:c.uid+' · '+c.key,before:format(c.expected),after:format(c.value),language:slotId(c)?'zan':'plaintext',state:'M'})
  }
  for(const scene of reviewScenes)append({path:scene.path,blob:new Blob([scene.data])})
  for(const file of $('modFiles').files)append({path:relativeFile(file)||file.name,blob:file})
  $('contents').textContent=tr('Changes','Изменения')+' · '+rows.length
  const firstRow=rows.find(b=>b.dataset.key===selected)||rows[0]
  firstRow?.click()
 }
 $('modFiles').addEventListener('change',renderReview)
 const sourceZip=$('sourceZip')
 const projectId=()=>$('modName').value.trim().toLowerCase().replace(/\s+/g,'-')
 const validId=id=>/^[a-z0-9][a-z0-9.-]{0,63}$/.test(id)&&id!=='zanzarah-mod'
 function changesForBuild(){
  const input=structuredClone(manifest())
  input.scripts=input.scripts.filter(p=>{
   const result=L.analyze(p.source,scripts.find(s=>s.id===p.id))
   return p.expected===undefined||result.errors.some(e=>e.severity==='error')||result.compiled!==p.expected.replaceAll('\r','')
  }).map(({id,source,expected})=>({id,source,expected}))
  if(input.database){
   const {lang,revision,changes}=input.database
   const edits=changes.filter(c=>JSON.stringify(c.expected)!==JSON.stringify(c.value))
    .map(({db,uid,key,expected,value})=>({db,uid,key,expected,value}))
   const {add,portraits}=input.database
   input.database=edits.length||add?.length?{lang,revision,changes:edits,add,portraits}:undefined
  }
  return input
 }
 async function collectResources(input){
  const files=[...(reviewScenes??await activeProject.scenes()),
   ...Array.from($('modFiles').files,file=>({path:relativeFile(file)||file.name,data:file}))]
  const seen=new Set()
  for(const {path,data} of files){
   if(seen.has(path.toLowerCase()))throw Error('Duplicate resource · '+path)
   seen.add(path.toLowerCase())
   $('packageInfo').textContent=path
   const response=await fetch('/resource-delta',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Resource':encodeURIComponent(path)},body:data})
   if(!response.ok)throw Error('Cannot merge · '+path)
   const {error,scene,asset}=await response.json()
   if(error)throw Error(error)
   if(scene)(input.scenes??=[]).push(scene)
   if(asset)(input.assets??=[]).push(asset)
  }
 }
 if(sourceZip){
  const ru=localStorage.getItem('zz.language')==='ru'
  sourceZip.textContent=tr('Build mod ZIP','Собрать ZIP')
  sourceZip.onclick=async()=>{
   sourceZip.disabled=true
   try{
    const modId=projectId()
    if(!validId(modId))throw Error(ru?'Введите уникальный ID латиницей.':'Enter a unique mod ID using Latin letters, digits, dots or hyphens.')
    const input=structuredClone(reviewInput??changesForBuild())
    if(input.database?.changes.some(c=>c.expected===undefined)||input.scripts.some(s=>s.expected===undefined))
     throw Error(ru?'Повторите старые изменения с исходными значениями.':'Recreate legacy edits with original values.')
    await compileProject(input,false,true)
    encodeNewEvents(input)
    await collectResources(input)
    if(!input.scripts.length&&!input.database&&!input.assets&&!input.scenes)throw Error(tr('No changes','Нет изменений'))
    if(input.database)delete input.database.revision
    const zip=new JSZip()
    if(input.database?.add?.length){
     input.icons=input.database.add.filter(r=>r.db===1).map(({uid})=>{
      const file='icons/'+uid+'.png'
      zip.file(file,input.database.portraits[uid],{base64:true,createFolders:false})
      return {db:1,uid,file}
     })
     if(!input.icons.length)delete input.icons
     delete input.database.portraits
    }
    zip.file(modId+'.zan.json',JSON.stringify({...input,modId,release:'1.0.0'},null,2))
    download(modId+'-1.0.0.zip',await zip.generateAsync({type:'blob',compression:'DEFLATE'}))
    finalize.close()
   }catch(error){$('packageInfo').textContent=error.message}
   finally{sourceZip.disabled=false}
  }
 }
 async function describeBuild(){
  const scenes=await activeProject.scenes()
  if(activeProject.id!=='local')$('modName').value=activeProject.id
  reviewInput=changesForBuild()
  reviewScenes=scenes
  $('buildFormat').textContent=localStorage.getItem(activeProject.layout)
   ?tr('Window layouts cannot be merged and are excluded.','Макеты окон не поддерживают слияние и исключены.')
   :''
  $('modFiles').value=''
  $('packageInfo').textContent=''
 }
 $('buildMod').onclick=async()=>{
  if(actions.matches(':popover-open'))actions.hidePopover()
  await describeBuild()
  finalize.showModal()
  renderReview()
 }
 ed.addCommand(M.KeyMod.CtrlCmd|M.KeyCode.KeyS,saveScript)
 const first=scripts.find(s=>s.uid===window.frameElement?.dataset.uid)||scripts.find(s=>project.has(s.id))||scripts.find(s=>s.db===Number(window.frameElement?.dataset.table))||scripts[0]
 if(!first){$('status').textContent='No scripts';if(initialDatabase)displayDatabase(true);return}
 scanErrors();open(first);reveal();commands();ed.focus()
 const unsafe=scripts.find(s=>project.has(s.id)&&errorsById.get(s.id)?.some(e=>e.code==='ZZ001'))
 if(unsafe){
  const issue=errorsById.get(unsafe.id).find(e=>e.code==='ZZ001')
  visit(unsafe,issue.line,1,false)
  $('status').textContent='ZZ001 · '+unsafe.type+' · '+issue.line
  $('problems').querySelector('.crashIssue')?.scrollIntoView({block:'nearest'})
 }
 if(pendingHome||location.search==='?home')goHome()
 if(location.hash==='#localization')showExtra('localization')
 if(initialDatabase)displayDatabase(true)
 stamp('ready')
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  stamp('frame')
  if(!embedded)fetch('/__zz/launch',{headers:{'X-ZZ-Launch':JSON.stringify(timings)}}).catch(()=>{})
 }))
})()

