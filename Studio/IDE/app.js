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
 const name=id==='local'?'Local mod':id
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
  const fields=JSON.parse(localStorage.getItem(scope+'.database')||'null')?.changes?.length||0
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
  for(const project of projects)el('select').add(new Option(project==='local'?'Local mod':project,project,false,project===id))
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
let scriptErrorCount=0
function errorLabel(count){
 return localStorage.getItem('zz.language')==='ru'?'Ошибок в скриптах · '+count:count+' script error'+(count===1?'':'s')
}
function markScriptsTab(doc){
 for(const tab of doc.querySelectorAll('header.studio-header [data-view="scripts"]'))markTab(tab)
}
function markTab(tab){
 if(!tab.dataset.baseLabel)tab.dataset.baseLabel=tab.getAttribute('aria-label')||tab.textContent
 const badge=tab.querySelector('.scriptErrorCount')
 if(!scriptErrorCount){
  badge?.remove()
  tab.setAttribute('aria-label',tab.dataset.baseLabel)
  return
 }
 const label=errorLabel(scriptErrorCount)
 const mark=badge||tab.ownerDocument.createElement('b')
 mark.className='scriptErrorCount'
 mark.textContent=String(scriptErrorCount)
 mark.setAttribute('aria-hidden','true')
 mark.title=label
 tab.setAttribute('aria-label',tab.dataset.baseLabel+' · '+label)
 if(!badge)tab.append(mark)
}
const studioTitle='ZanZarah Studio 1.7.22'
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
 try{data=native.catalog(tables,new Set(mergedSource?.database.changes.map(slotId)))
  for(const row of mergedSource?.database.add||[])if(row.db===6&&typeof row.values?.text==='string')data.dialog[row.uid]=row.values.text
  stamp('catalog')}catch(error){$('name').textContent=String(error);$('status').textContent='Unsupported database';if(initialDatabase)displayDatabase(true);return}
 await editorLoaded
 function firstLevel(owner=entry){
  const family=groups.get(owner.uid).filter(s=>s.db===5)
  const init=family.find(s=>s.type==='Init')
  if(!init)return
  return L.firstFairyLevel(sourceFor(init),family.filter(s=>s!==init).map(sourceFor))
 }
 const [rows,placements]=await Promise.all(['/arenas','/npc-placements'].map(url=>fetch(url).then(r=>r.ok?r.json():null).catch(()=>null)))
 const arenas=arenaHints(rows||[],localStorage.getItem('zz.language')==='ru',(owner=entry)=>placements?.[owner.uid]||[],firstLevel)
 const {scripts,api,dialog}=data,L=language(api,dialog,arenas),M=monaco
 const scope=activeProject.scope
 const project=new Map(JSON.parse(localStorage.getItem(scope)||'[]'))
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
  return output
 }
 async function compileProject(input,importing=false){
  if(!importing){
   for(const patch of input.scripts){
    const owner=scripts.find(s=>s.id===patch.id)
    if(!owner)continue
    const issue=L.analyze(patch.source,owner).errors.find(e=>e.code==='ZZ001'&&e.severity==='error')
    if(issue)throw Error(patch.id+' · Line '+issue.line+' · '+issue.message)
   }
   if(mergedSource)throw Error('Save project source to export the editable Vortex patch.')
  }
  if(input?.version!==1||!Array.isArray(input.scripts))throw Error('Invalid Studio project')
  const output={},base={...tables}
  if(input.database){
   const {lang,revision,changes}=input.database
   if(!Array.isArray(changes)||!changes.length||!['ru','en'].includes(lang)||typeof revision!=='string')throw Error('Invalid database edits')
   const response=await fetch('/tables/api',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({op:'save',mode:'game',lang,revision,changes})})
   if(!response.ok)throw Error('Database validation failed')
   const result=await response.json()
   if(!result.files||result.error)throw Error(result.error||'No database output')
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
 M.languages.setMonarchTokensProvider('zan',{tokenizer:{root:[[/\/\/.*/,'comment'],[/^.[\w]*/,'keyword'],[/\./,'delimiter'],[/[a-fA-F0-9]{5,8}/,'string'],[/-?\d+/,'number']]}})
 M.editor.defineTheme('studio',{base:'vs-dark',inherit:true,rules:[{token:'keyword',foreground:'84dec8'},{token:'string',foreground:'e8bd89'},{token:'number',foreground:'aea5ff'}],colors:{'editor.background':'#10141c','editor.lineHighlightBackground':'#182430','editorLineNumber.foreground':'#65738c'}})
 const editorTheme=()=>document.documentElement.dataset.theme==='light'?'vs':'studio'
 window.addEventListener('storage',e=>{if(e.key==='zz.theme')M.editor.setTheme(editorTheme())})
 const editorOptions={language:'zan',theme:editorTheme(),fontSize:embedded?14:16,lineHeight:embedded?21:26,padding:{top:16},automaticLayout:true,minimap:{enabled:false},scrollBeyondLastLine:false,wordBasedSuggestions:'off',wordWrap:'on',quickSuggestions:{other:true,strings:true,comments:false}}
 const ed=M.editor.create($('editor'),editorOptions)
 stamp('create')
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
 const exampleSource=s=>s.source.trim().split('\n').map(line=>{
  const parsed=L.parse(line)
  return parsed.entry?L.format(parsed,false):line
 }).join('\n')
 const docs=document.createElement('dialog')
 docs.id='docs'
 docs.innerHTML='<div><input type="search" placeholder="Search events, commands and zzdocs" aria-label="Search reference"><a href="https://helco.github.io/zzdocs/" target="_blank" rel="noopener">Helco / zzdocs ↗</a><button aria-label="Close reference">×</button></div><div><div class="pages"></div><article></article></div>'
 document.body.append(docs)
 const search=docs.querySelector('input'),pages=docs.querySelector('.pages'),article=docs.querySelector('article')
 docs.querySelector('button').onclick=()=>docs.close()
 docs.onclose=()=>ed.focus()
 let snapshot
 function showReference(){
  const p=ed.getPosition(),cmd=L.parse(ed.getModel().getLineContent(p.lineNumber)).entry
  const type=entry.type
  const add=(tag,text,parent=article)=>{
   const el=document.createElement(tag);el.textContent=text;parent.append(el);return el
  }
  function showPage(id){
   const page=studioReference.read(snapshot,id)
   article.replaceChildren()
   const link=add('a',id+' ↗');link.href=page.source;link.target='_blank';link.rel='noopener'
   let code=false
   for(const line of page.markdown.split('\n')){
    if(line.startsWith('~~~')||line.startsWith('```')){code=!code;continue}
    const heading=!code&&line.match(/^#+\s+(.+)/)
    if(heading){add('h3',heading[1]);continue}
    const row=add(code||line.startsWith('|')?'pre':'div','')
    for(const part of line.split(/(\[[^\]]+\]\([^)]+\))/)){
     const m=part.match(/^\[(.+)\]\(([^#)]+\.md)(?:#.*)?\)$/)
     const path=m&&decodeURI(new URL(m[2],'https://local/'+id).pathname.slice(1))
     if(path&&Object.hasOwn(snapshot.pages,path))add('button',m[1],row).onclick=()=>showPage(path)
     else row.append(part)
    }
   }
   article.scrollTop=0
  }
  function showEvent(event,command){
   article.replaceChildren()
   add('h2',event);add('p',studioReference.events[event])
   const list=examples.get(event)
   const sample=list?.get(command)??list?.values().next().value
   if(sample){
    add('strong',(sample.displayName||sample.name)+' · '+sample.id)
    add('pre',exampleSource(sample)).className='sample'
    add('p','Installed game example. Check IDs and labels before reusing it.')
   }
   if(command){
    const c=api.find(a=>a.name===command)
    add('h3',L.signature(c))
    add('p',L.explain(c.name,1,sourceText,scripts,scene)?.detail||'Opcode '+c.op)
    if(!list?.has(command))add('p','No example of this command in this event.')
   }
   article.scrollTop=0
  }
  function filter(){
   const q=search.value.trim().toLowerCase()
   pages.replaceChildren()
   const result=snapshot?studioReference.search(snapshot,q):[]
   const row=(name,fn)=>{add('button',name,pages).onclick=fn}
   for(const t of Object.keys(studioReference.events))if(t.toLowerCase().includes(q))row(t+' · example',()=>showEvent(t))
   for(const {id} of result)row(id.replace(/\.md$/,''),()=>showPage(id))
   if(q)for(const a of L.complete(q))row(a.name+' · API',()=>showEvent(type,a.name))
   if(!snapshot)add('p','Offline pages unavailable. Open zzdocs above.',pages)
   if(!pages.querySelector('button'))add('p','No matches',pages)
  }
  search.value='';search.oninput=filter
  filter();showEvent(type,cmd?.name)
  function context(){
   if(search.value||!docs.open)return
   filter()
   const id='internal/script commands/'+cmd?.name+'.md'
   if(snapshot&&Object.hasOwn(snapshot.pages,id)){
    const b=add('button',cmd.name+' · zzdocs',pages);b.onclick=()=>showPage(id);pages.prepend(b)
    add('button','Read '+cmd.name+' in zzdocs').onclick=b.onclick
   }
  }
  docs.showModal();search.focus()
  if(snapshot)context()
  else fetch('reference/zzdocs.json').then(r=>r.json()).then(data=>{snapshot=data;context()}).catch(()=>{})
 }
 $('reference').onclick=showReference
 ed.addCommand(M.KeyCode.F1,showReference)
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
 ed.addAction({id:'zan.change',label:'Change',contextMenuGroupId:'1_modification',contextMenuOrder:0,
  keybindings:[M.KeyMod.Alt|M.KeyCode.Enter],run:change})
 M.editor.registerCommand('zan.quickChange',change)
 M.languages.registerCodeActionProvider('zan',{provideCodeActions(model,range){
  const token=tokenAt(model.getLineContent(range.startLineNumber),range.startColumn)
  const actions=token?[{title:'Change',kind:'quickfix',isPreferred:true,command:{id:'zan.quickChange',title:'Change'}}]:[]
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
     doc=studioReference.events[entry.type]+'\n\n'+sample.name+' · '+sample.id+'\n'+exampleSource(sample).slice(0,600)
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
    return {contents:[{value:L.signature(ctx.entry)+'  ·  F1'},{value:tip?.detail||''},...(sample?[{value:entry.type+' · '+sample.name+'\n\n    '+exampleSource(sample).slice(0,400).replaceAll('\n','\n    ')}]:[])]}
   }
   if(ctx?.key==='encounterType')return {contents:[{value:'0 · SingleOpponent  \n1 · MultipleOpponents'},{value:arenas.describe(ctx.parts[1]?.value,ctx.value)}]}
   if(ctx?.key==='arena')return {contents:[{value:arenas.describe(ctx.value,ctx.parts[2]?.value)}]}
   if(ctx?.key!=='dialogUID')return
   const id=L.ids.get(ctx.value)
   if(!id)return
   const part=ctx.parts[ctx.i+1]
   return {range:new M.Range(pos.lineNumber,part.from+1,pos.lineNumber,part.end+1),contents:[{value:id}]}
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
 function validate(){
   const out=L.analyze(sourceText()),problems=$('problems')
   refreshErrors(out)
   M.editor.setModelMarkers(ed.getModel(),'zan',out.errors.map(e=>({message:e.message,severity:e.severity==='error'?8:4,startLineNumber:e.line,endLineNumber:e.line,startColumn:1,endColumn:ed.getModel().getLineMaxColumn(e.line)})))
   problems.replaceChildren()
   out.errors.forEach(e=>{
    const row=btn(problems,'Line '+e.line+'    '+e.message,()=>{ed.revealLineInCenter(e.line);ed.setPosition({lineNumber:e.line,column:1})})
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
 const errorsById=new Map(),rowsById=new Map(),parentsByUid=new Map()
 const ruErrors=localStorage.getItem('zz.language')==='ru'
 const nextError=document.createElement('button')
 nextError.id='scriptErrors'
 nextError.className='scriptErrorCount'
 nextError.hidden=true
 let changedOnly=false
 const changedFilter=activeProject.filter(document,'scripts',on=>{changedOnly=on;folded.clear();tree();explorer.scrollTop=0})
 $('total').after(nextError,changedFilter)
 function sourceFor(s){
  if(s===entry)return sourceText()
  return project.get(s.id)?.source??JSON.parse(localStorage.getItem(draft(s))||'null')?.source??s.source
 }
 function indexErrors(s,analysis){
  const errors=(analysis||L.analyze(sourceFor(s),s)).errors.filter(e=>e.severity==='error')
  if(errors.length)errorsById.set(s.id,errors)
  else errorsById.delete(s.id)
 }
 function countFor(s){return errorsById.get(s.id)?.length||0}
 function renderErrorBadge(row,count){
  if(!row)return
  let mark=row.querySelector('.scriptErrorCount')
  if(!count){mark?.remove();return}
  if(!mark){
   mark=document.createElement('b')
   mark.className='scriptErrorCount'
   row.append(mark)
  }
  mark.textContent=String(count)
  mark.title=errorLabel(count)
  mark.setAttribute('aria-label',mark.title)
 }
 function refreshErrors(out){
  const family=groups.get(entry.uid)
  for(const s of family){
   if(s===entry)indexErrors(s,out)
   else if(entry.type==='Init'||entry.db===5&&s.type==='Trigger')indexErrors(s)
   renderErrorBadge(rowsById.get(s.id),countFor(s))
  }
  renderErrorBadge(parentsByUid.get(entry.uid),family.reduce((sum,s)=>sum+countFor(s),0))
  const count=Array.from(errorsById.values()).reduce((sum,list)=>sum+list.length,0)
  const shown=changedOnly?[...project.keys()].reduce((sum,id)=>sum+(errorsById.get(id)?.length||0),0):count
  nextError.hidden=!shown
  nextError.textContent=String(shown)
  nextError.title=errorLabel(shown)+' · '+(ruErrors?'Перейти к следующей ошибке':'Go to next error')
  nextError.setAttribute('aria-label',nextError.title)
  if(count!==scriptErrorCount){
   scriptErrorCount=count
   for(const doc of [document,workspace?.contentDocument,databaseView?.querySelector('iframe')?.contentDocument])if(doc)markScriptsTab(doc)
  }
 }
 function scanErrors(){
  errorsById.clear()
  for(const s of scripts)indexErrors(s)
 }
 nextError.onclick=()=>{
  const locations=scripts.filter(s=>!changedOnly||project.has(s.id)).flatMap(s=>(errorsById.get(s.id)||[]).map(e=>({s,line:e.line})))
  const current=scripts.indexOf(entry),line=ed.getPosition().lineNumber
  const next=locations.find(x=>x.s===entry?x.line>line:scripts.indexOf(x.s)>current)||locations[0]
  if(!next)return
  if(changedOnly&&!project.has(next.s.id))changedFilter.click()
  $('filter').value=''
  if(next.s===entry)reveal()
  visit(next.s,next.line)
 }
 const sortButton=$('sortScripts'),sortKey=scope+'.scriptOrder'
 const collator=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'})
 const sortFields={
  name:['Name',s=>s.displayName||s.name],
  code:['Internal name',s=>s.name],
  category:['Category',s=>s.db===4?'Item':categories.get(s.uid)?.label||'NPC'],
  uid:['UID',s=>parseInt(s.uid,16)]
 }
 for(const [field,[label]] of Object.entries(sortFields)){
  sortButton.add(new Option(label+' ↑',field+':asc'))
  sortButton.add(new Option(label+' ↓',field+':desc'))
 }
 sortButton.value=localStorage.getItem(sortKey)||'game'
 if(!sortButton.value)sortButton.value='game'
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
  sortButton.parentElement.classList.toggle('sorted',!!key)
 }
 sortGroups()
 sortButton.onchange=()=>{
  localStorage.setItem(sortKey,sortButton.value)
  sortGroups();tree();explorer.scrollTop=0
 }
 function focusRow(row){
  if(!row)return
  explorer.querySelector('[tabindex="0"]')?.setAttribute('tabindex','-1')
  row.tabIndex=0;row.focus({preventScroll:true});row.scrollIntoView({block:'nearest'})
 }
 function tree(){
  if(entry)refreshErrors(L.analyze(sourceText(),entry))
  rowsById.clear();parentsByUid.clear()
  const terms=$('filter').value.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const fragment=document.createDocumentFragment()
  let count=0
  function row(kind,text,action){
   const b=btn(fragment,'',action)
   b.className=kind;b.tabIndex=-1;b.setAttribute('role','treeitem')
   b.setAttribute('aria-level',kind==='event'?'2':'1')
   const label=document.createElement('span');label.textContent=text;b.append(label)
   return b
  }
  for(const [uid,all] of orderedGroups){
   const matches=all.filter(s=>{
    if(changedOnly&&!project.has(s.id))return false
    const text=[s.displayName,s.name,s.type,uid,categories.get(uid)?.label,s.db===5?'npc':'item'].join(' ').toLowerCase()
    return terms.every(q=>text.includes(q))
   })
   if(!matches.length)continue
   count+=matches.length
   if(all[0].db===5){
    const show=changedOnly||terms.length?!folded.has(uid):expanded.has(uid)
    const group=row('npc',all[0].displayName||all[0].name||uid,()=>{
     const set=changedOnly||terms.length?folded:expanded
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
    group.dataset.uid=uid
    parentsByUid.set(uid,group)
    group.setAttribute('aria-expanded',String(show))
    const meta=document.createElement('small');meta.textContent=all[0].displayName?all[0].name:uid;group.append(meta)
    group.title=[all[0].displayName,all[0].name,uid,badge?.label].filter(Boolean).join(' · ')
    renderErrorBadge(group,all.reduce((sum,s)=>sum+countFor(s),0))
    if(all.some(s=>project.has(s.id)))group.classList.add('included')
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
    rowsById.set(s.id,b)
    renderErrorBadge(b,countFor(s))
    b.classList.toggle('included',project.has(s.id))
    b.classList.toggle('current',entry===s)
    b.setAttribute('aria-selected',String(entry===s))
   }
  }
  explorer.replaceChildren(fragment)
  $('total').textContent=count
  if(!count){explorer.textContent='No matching scripts';return}
  const active=explorer.querySelector('.current,.active-parent')||explorer.firstElementChild
  active.tabIndex=0
 }
 function reveal(){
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
 ed.onDidChangeCursorPosition(inspect);ed.onDidChangeModelContent(()=>{if(!changing){localStorage.setItem(draft(),JSON.stringify({raw,source:sourceText()}));refreshSource();validate()}})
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
  if(result.errors.some(e=>e.severity==='error'&&e.code!=='ZZ001'))return alert('Resolve the errors before converting.')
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
  ['F8','Show latest game crash',showCrash],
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
 const sourceZip=$('sourceZip')
 if(sourceZip){
  const ru=localStorage.getItem('zz.language')==='ru'
  sourceZip.textContent=ru?'Патч для Vortex':'Build Vortex patch'
  sourceZip.onclick=async()=>{
   sourceZip.disabled=true
   try{
    if((await activeProject.scenes()).length)throw Error('Use Build mod ZIP to include saved scenes.')
    if($('modFiles').files.length||$('includeLayout').checked)throw Error(ru?'Уберите дополнительные файлы и макет.':'Remove extra files and layout before exporting a patch.')
    const modId=$('modName').value.trim().toLowerCase().replace(/\s+/g,'-')
    if(!/^[a-z0-9][a-z0-9.-]{0,63}$/.test(modId)||modId==='zanzarah-mod')throw Error(ru?'Введите уникальный ID латиницей.':'Enter a unique mod ID using Latin letters, digits, dots or hyphens.')
    const input=manifest()
    if(input.database?.changes.some(c=>c.expected===undefined)||input.scripts.some(s=>s.expected===undefined))
     throw Error(ru?'Повторите старые изменения с исходными значениями.':'Recreate legacy edits with original values.')
    const files=await compileProject(input)
    if(!Object.keys(files).length)throw Error(ru?'Нет изменений':'No changes')
    const zip=new JSZip()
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
  const input=manifest()
  const scripts=input.scripts.length,fields=input.database?.changes.length||0
  $('contents').textContent=scripts+(scripts===1?' script':' scripts')+' · '+fields+(fields===1?' database field':' database fields')+' · Scenes '+scenes.length
  $('layoutRow').hidden=embedded||!localStorage.getItem(activeProject.layout)
  $('includeLayout').checked=!$('layoutRow').hidden
  if(!embedded && $('layoutTarget'))$('layoutTarget').value=localStorage.getItem(activeProject.layout)?.includes('"preference:')?'Mods.json':'Overview.json'
  $('modFiles').value=''
  $('packageInfo').textContent=''
 }
 $('buildMod').onclick=async()=>{
  await describeBuild()
  finalize.showModal()
 }
 $('packageMod').onclick=async()=>{
  const name=$('modName').value.trim()
  const files=Array.from($('modFiles').files)
  const layout=$('includeLayout').checked?localStorage.getItem(activeProject.layout):null
  $('packageMod').disabled=true
  try{
   if(!name||/[\\/:*?"<>|]/.test(name))throw Error('Enter a valid mod name')
   $('packageInfo').textContent='Validating project…'
   const input=manifest()
   const output=await compileProject(input)
   const zip=new JSZip(),paths=new Set()
   const add=(path,data)=>{
    const key=path.toLowerCase()
    if(paths.has(key))throw Error('Duplicate mod file · '+path)
    paths.add(key);zip.file(path,data)
   }
   for(const [path,data] of Object.entries(output))add(path,data)
   for(const {path,data} of await activeProject.scenes())add(path,data)
   if(layout){
    const target=$('layoutTarget')?.value==='Mods.json'?'Mods.json':'Overview.json'
    const keys=new Set()
    function verify(node){
     if(node.onChange?.startsWith('preference:')){
      if(target!=='Mods.json'||node.type!=='toggle'||!/^preference:(SkipIntro|AutoLoadSlot1|InvertAmyY)$/.test(node.onChange)||keys.has(node.onChange))
       throw Error('Use a unique supported preference on a Mods.json toggle')
      keys.add(node.onChange)
     }
     node.children?.forEach(verify)
    }
    verify(JSON.parse(layout))
    add('Configs/ZanUI/'+target,layout)
   }
   for(const file of files){
    const parts=file.webkitRelativePath.split('/').slice(1)
    if(!parts.length||parts.some(part=>!part||part==='.'||part==='..'||/[\\:]/.test(part))||
       !/^(resources|data|configs|system)$/i.test(parts[0]))
      throw Error('Choose a mod folder containing game paths only · '+file.webkitRelativePath)
    add(parts.join('/'),file)
   }
   if(!paths.size)throw Error('No changed files to package')
   download(name+'.zip',await zip.generateAsync({type:'blob',compression:'DEFLATE'}))
   $('status').textContent='Built '+name+'.zip · '+paths.size+' files'
   finalize.close()
  }catch(error){$('packageInfo').textContent=error.message}
  finally{$('packageMod').disabled=false}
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

