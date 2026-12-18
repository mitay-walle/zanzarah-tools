const http=require('node:http'),path=require('node:path'),fs=require('node:fs')
const root=process.env.ZAN_GAME || require('./db.cjs').root
// Author only changes that the installed merge compiler can reproduce exactly.
function sceneDelta(name,base,data){
 const {split,models,combineScenes}=require('./scenes.cjs')
 const old=split(base).rows,rows=split(data).rows
 const edits=[],patches=[]
 function anchors(after,before){
  const anchors=new Map()
  let next
  for(const key of [...after.keys()].reverse()){
   if(before.has(key))next=key
   else anchors.set(key,next)
  }
  return anchors
 }
 const targets=anchors(rows,old)
 for(const key of old.keys())if(!rows.has(key))edits.push({key,value:null})
 for(const [key,b] of rows){
  if(old.get(key)?.equals(b))continue
  const word=i=>b.readUInt32LE(i),vec=(i,n=3)=>Array.from({length:n},(_,k)=>b.readFloatLE(i+4*k))
  const end=48+word(44),shape=['box','sphere','point'][word(4)]
  const value={id:word(0),shape,look:word(8),direction:vec(12),kind:word(24),
   args:[28,32,36,40].map(word),text:b.toString('latin1',48,end),position:vec(end)}
  if(shape==='box')value.end=vec(end+12)
  if(shape==='sphere')value.radius=b.readFloatLE(end+12)
  edits.push({key,before:targets.get(key),value})
 }
 for(const section of ['Models_v3','FOModels_v4']){
  if(!base.includes('['+section+']'))continue
  const {rows:before,layout}=models(base,section),after=models(data,section).rows
  const targets=anchors(after,before)
  for(const [key,{name,body}] of after){
   const prev=before.get(key),values={}
   if(name!==prev?.name)values.name=name
   for(const [field,start,n] of [['position',0,3],['direction',12,3],[layout.vector,24,layout.count]]){
    if(!prev||!body.subarray(start,start+n*4).equals(prev.body.subarray(start,start+n*4)))
     values[field]=Array.from({length:n},(_,k)=>body.readFloatLE(start+k*4))
   }
   const color=body.readUInt32LE(layout.color)
   if(color!==prev?.body.readUInt32LE(layout.color))values.color=color
   if(!prev)values.flags=body.toString('hex',layout.color+4)
   if(Object.keys(values).length)patches.push({section,key,values,...prev?{}:{add:true,before:targets.get(key)}})
  }
 }
 const scene={name,sha256:require('node:crypto').createHash('sha256').update(base).digest('hex')}
 const objects=require('./spatial.cjs').differences(base,data)
 if(objects.length)scene.objects=objects
 if(edits.length)scene.edits=edits
 if(patches.length)scene.models=patches
 const files={}
 if(edits.length||patches.length||objects.length)combineScenes(root,[{modId:'review',scenes:[JSON.parse(JSON.stringify(scene))]}],files,[],()=>base)
 if(!Object.values(files)[0]?.equals(data))throw Error(name+' · Unsupported scene changes. Check triggers, models, lights, sounds and effects.')
 return {scene}
}
function resourceDelta(file,data){
 const scene=/^Resources\/Worlds\/(s[cd]_\d{4}(?: - [\p{L} ]+)?|md_[a-zA-Z0-9_]+)\.scn$/iu.exec(file)
 if(!scene&&!/^Resources\/(?:Textures\/(?:[\w-]+\/)*[\w-]+\.(?:bmp|dds)|Audio\/(?:[\w-]+\/)*[\w-]+\.wav)$/i.test(file))throw Error('Unsupported merge resource: '+file)
 const source=path.join(root,file)
 if(fs.statSync(source).size>33554432)throw Error('Resource exceeds 32 MiB')
 const base=fs.readFileSync(source)
 if(base.equals(data))return {}
 if(scene)return sceneDelta(scene[1],base,data)
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'studio-delta-'))
 try{
  const edited=path.join(dir,'edited'),out=path.join(dir,'out.json')
  fs.writeFileSync(edited,data,{flag:'wx'})
  const compiler=require('./asset-merge.cjs')
  compiler.generate(root,'review',file,edited,out)
  const mod=JSON.parse(fs.readFileSync(out,'utf8')),files={}
  compiler.combine(root,[mod],files,[])
  if(!Object.values(files)[0]?.equals(data))throw Error('Unsupported changes: '+file)
  return {asset:mod.assets[0]}
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
let reported=false
const workspace=path.resolve(__dirname,'../workspace')
const hasWorkspace=fs.existsSync(path.join(workspace,'index.html'))
let indexed=new Map()
const port=Number(process.env.ZAN_STUDIO_PORT || 39745)
let host='127.0.0.1:'+port
const vs=path.join(__dirname,'node_modules/monaco-editor/min/vs')
const send=(res,data,type='application/json')=>{res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'SAMEORIGIN'});res.end(data)}
let designer, monitor
let buildingLocale=false
const dev=path.resolve(__dirname,'../../../zanzarah-tools/dev')
const local=fs.existsSync(path.join(__dirname,'profiler.mjs'))
const profilerPath=local?__dirname:path.join(dev,'editor')
const fairyEngine=()=>require(local?'./fairy-engine.cjs':'../fairy-engine.cjs')
const artwork=require('./artwork.cjs')
const followTabs=process.env.ZAN_STUDIO_LIFETIME==='tabs'
let tabs=0,exitTimer=followTabs?setTimeout(()=>process.exit(0),90000):null
function attachTab(res){
 clearTimeout(exitTimer)
 tabs++
 res.on('close',()=>{
   clearInterval(pulse)
   // Keep reloads and project switches inside the same session.
   if(--tabs===0)exitTimer=setTimeout(()=>process.exit(0),5000)
 })
 const pulse=setInterval(()=>res.write(': alive\n\n'),15000)
 res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'})
 res.write(': connected\n\n')
}
const server=http.createServer((req,res)=>{
 try{
 if(req.url.startsWith('/artwork') && artwork.route(req,res,host,root,send))return
 if(req.url==='/merge')return require('./merge-http.cjs')(req,res,host,root,send)
 if(req.url==='/localization' && req.method==='POST' && req.headers.host===host &&
    req.headers.origin==='http://'+host && req.headers['sec-fetch-site']==='same-origin' &&
    req.headers['content-type']==='application/json' && req.headers['x-zz-editor']==='1' &&
    Number(req.headers['content-length'])<=5242880){
   if(buildingLocale)return res.writeHead(409).end()
   const staging=path.join(process.env.APPDATA,'Vortex-MCP','zanzarahthehiddenportal','mods')
   let body=''
   req.setEncoding('utf8')
   req.on('data',data=>body+=data)
   req.on('end',async()=>{
     if(buildingLocale)return res.writeHead(409).end()
     buildingLocale=true
     try{
       const locale=require('./localize.cjs'),profile=JSON.parse(body)
       if(profile===null)return send(res,JSON.stringify(locale.inventory(staging)))
       if(profile.op==='catalog')return send(res,JSON.stringify(require('./locale-catalog.cjs').read(root,staging)))
       const draft=profile.catalog
       delete profile.catalog
       const subs=profile.subtitles
       if(subs!==undefined && (!subs || typeof subs!=='object' || Array.isArray(subs)))throw Error('Expected subtitle files')
       delete profile.subtitles
       const {bytes}=await locale.compile(staging,profile,subs,draft?{root,draft}:null)
       res.writeHead(200,{'Content-Type':'application/zip','Cache-Control':'no-store'})
       res.end(bytes)
     }catch(e){send(res,JSON.stringify({error:e.code?'Check the installed language packs.':e.message}))}
     finally{buildingLocale=false}
   })
   return
 }
 if(req.url==='/__zz/shadow-benchmark' && req.method==='POST' && req.headers.host===host &&
    req.headers.origin==='http://'+host && req.headers['x-zz-editor']==='1' && req.headers['sec-fetch-site']==='same-origin'){
   const source=local?path.join(__dirname,'profiler.mjs'):path.join(dev,'profiler.ts')
   return import(require('node:url').pathToFileURL(source).href)
    .then(m=>m.shadowBenchmark(path.resolve(root),path.resolve(__dirname,'../Shadow7.exe')))
    .then(data=>send(res,JSON.stringify(data)))
    .catch(error=>res.writeHead(503,{'Content-Type':'application/json'}).end(JSON.stringify({error:String(error)})))
 }
 if(req.url==='/resource-delta'&&req.method==='POST'&&req.headers.host===host&&
    req.headers.origin==='http://'+host&&req.headers['sec-fetch-site']==='same-origin'&&
    req.headers['content-type']==='application/octet-stream'&&Number(req.headers['content-length'])<=33554432){
   const chunks=[]
   req.on('data',chunk=>chunks.push(chunk))
   req.on('end',()=>{
    try{send(res,JSON.stringify(resourceDelta(decodeURIComponent(req.headers['x-resource']),Buffer.concat(chunks))))}
    catch(err){send(res,JSON.stringify({error:err.message}))}
   })
   return
 }
 if(req.url==='/tables/api' && req.method==='POST' && req.headers.host===host &&
    req.headers.origin==='http://'+host && req.headers['content-type']==='application/json' &&
    req.headers['sec-fetch-site']==='same-origin' && Number(req.headers['content-length'])<=4000000){
   let body=''
   req.setEncoding('utf8')
   req.on('data',chunk=>body+=chunk)
   req.on('end',async()=>{
     try{
       const input=JSON.parse(body)
       const fairyBuild=input.mode==='game'&&input.op==='save'&&input.add?.length
       let result=await require('./tables.cjs').handle(root,fairyBuild?{...input,op:'open'}:input)
       if(fairyBuild){
         if(result.revision!==input.revision)throw Error('Database changed. Reopen the project.')
         result=fairyEngine().validate(root,input)
       }
       if(input.op==='open'&&input.mode==='game'){
         try{result.fieldOrigins=require('./merge-http.cjs').fieldOrigins(root)}
         catch(error){console.warn('Field attribution unavailable:',error.message)}
       }
       send(res,JSON.stringify(result))
     }
     catch(err){send(res,JSON.stringify({error:err.message}))}
   })
   return
 }
 if(req.headers.host===host && req.headers.origin==='http://'+host && req.method==='POST' && req.url==='/designer' && req.headers['content-type']==='application/json'){
   if(+req.headers['content-length']>1500000||!req.headers['content-length'])throw Error()
   let body=''
   req.setEncoding('utf8')
   req.on('data',s=>body+=s)
   req.on('end',()=>{
     if(!designer){
       const proc=require('node:child_process').spawn(path.resolve(__dirname,'..','Viewport.exe'),[root],{windowsHide:true})
       designer=proc
       const queue=proc.queue=[]
       require('node:readline').createInterface({input:proc.stdout}).on('line',line=>{const r=queue.shift();if(r)send(r,line)})
       proc.stdin.on('error',()=>{})
       proc.on('error',()=>{})
       proc.on('close',()=>{designer=null;for(const r of queue)send(r,JSON.stringify({error:'Renderer stopped'}))})
     }
     if(designer.queue.length>=12||/[\r\n]/.test(body))return send(res,'{"error":"Invalid request or renderer busy"}')
     designer.queue.push(res);designer.stdin.write(body+'\n')
   })
   return
 }
 if(req.headers.host!==host||req.method!=='GET'||(req.headers.origin&&req.headers.origin!=='http://'+host))throw Error()
 let url=new URL(req.url,'http://'+host),p=url.pathname
 if(p==='/inline-icons'||p==='/zan-ui/inline-icons'){
  if(req.headers['sec-fetch-site']!=='same-origin'||req.headers['x-zz-editor']!=='1')throw Error()
  return send(res,JSON.stringify(require('./inline-icons.cjs').catalog(root)))
 }
 if(p==='/merge-panel.js')return send(res,fs.readFileSync(path.join(__dirname,'merge-panel.js')),'application/javascript')
 if(p==='/locale-panel.js')return send(res,fs.readFileSync(path.join(__dirname,'locale-panel.js')),'application/javascript')
 if(p==='/__zz/session' && followTabs && req.headers['sec-fetch-site']==='same-origin' && req.headers.accept==='text/event-stream')return attachTab(res)
 if(p==='/__zz/launch' && !reported && req.headers['sec-fetch-site']==='same-origin'){
   const times=JSON.parse(req.headers['x-zz-launch'])
   const keys=['navigationStartUtc','response','scripts','commands','tables','catalog','monaco','create','ready','frame']
   if(!keys.every(k=>Number.isSafeInteger(times[k]) && times[k]>=0))throw Error()
   reported=true
   console.log(JSON.stringify(Object.fromEntries(keys.map(k=>[k,times[k]]))))
   res.writeHead(204);return res.end()
 }
 // Top-level Database launches share the Studio shell. Keep embedded requests on the table document.
 if(hasWorkspace&&p==='/tables.html'&&req.headers['sec-fetch-dest']==='document'&&(!url.search||url.search==='?campaign')){
   res.writeHead(302,{Location:'/'+url.search+'#database'});return res.end()
 }
 if(hasWorkspace&&p==='/')return send(res,artwork.header(fs.readFileSync(path.join(__dirname,'index.html'),'utf8').replace('<html ',followTabs?'<html data-session data-workspace ':'<html data-workspace ')),'text/html')
 if(hasWorkspace && (p==='/workspace'||/^\/(assets|ocr)\/[\w.-]+$/.test(p))){
   const file=p==='/workspace'?'index.html':p.slice(1)
   const type={'.html':'text/html','.js':'application/javascript','.css':'text/css','.ico':'image/x-icon','.gz':'application/gzip'}[path.extname(file)]
   if(!type)throw Error()
   return send(res,fs.readFileSync(path.join(workspace,file)),type)
 }
 if(p==='/__zz/script-crash'){
   if(req.headers['x-zz-editor']!=='1'||req.headers['sec-fetch-site']!=='same-origin')return res.writeHead(403).end()
   const diagnostics=require(local?'./diagnostics.js':'../../../vortex-extensions/games/zanzarahthehiddenportal/src/diagnostics.js')
   return diagnostics.traces(root,0).then(async ([trace])=>{
    if(!trace)return send(res,'null')
    const history=new Map(),key=diagnostics.traceKey(trace)
    const file=process.env.LOCALAPPDATA&&path.join(process.env.LOCALAPPDATA,'Vortex','ZanZarah','runtime.jsonl')
    const sources=await diagnostics.contexts(file,root,history)
    const steps=history.get(key)||[]
    const matches=(sources.get(key)||[]).filter(row=>Number.isInteger(row?.line))
    const summary=diagnostics.scriptSummary(trace,matches,s=>s)
    send(res,JSON.stringify({name:trace.name,date:trace.date,summary,items:matches.slice(0,6),more:Math.max(0,matches.length-6),steps:steps.slice(-5)}))
   }).catch(()=>res.writeHead(503).end())
 }
 if(p==='/__zz/commands'){
   if(req.headers['x-zz-editor']!=='1'||req.headers['sec-fetch-site']!=='same-origin')return res.writeHead(403).end()
   let fd
   try{
    fd=fs.openSync(path.join(root,'System','ZanCommands.log'),'r')
    const size=fs.fstatSync(fd).size,buf=Buffer.alloc(Math.min(size,262144))
    const count=fs.readSync(fd,buf,0,buf.length,size-buf.length)
    const rows=[]
    for(const line of buf.toString('utf8',0,count).split(/\r?\n/)){
     const match=/^(\S+) \d+ ([0-9A-F]{8}) ([1-9]\d*) ([\x21-\x7e]{1,512})$/.exec(line)
     if(match)rows.push(match.slice(1))
    }
    return send(res,JSON.stringify(rows))
   }catch(error){
    if(error.code==='ENOENT')return send(res,'[]')
    return res.writeHead(503).end()
   }finally{if(fd!==undefined)fs.closeSync(fd)}
 }
 if(hasWorkspace && p.startsWith('/__zz/') && p!=='/__zz/runtime'){
   if(req.headers['x-zz-editor']!=='1'||req.headers['sec-fetch-site']!=='same-origin')throw Error()
   if(p==='/__zz/index'){
    return require('./assets.cjs').scanAssets({game:root,staging:process.env.APPDATA&&path.join(process.env.APPDATA,'Vortex-MCP','zanzarahthehiddenportal','mods')}).then(({assets,mods})=>{
     indexed=new Map(assets.map(a=>[a.id,a]))
     send(res,JSON.stringify({mods,canLaunch:false,assets:assets.map(({file,offset,...meta})=>meta)}))
    }).catch(()=>res.writeHead(503).end())
   }
   const asset=indexed.get(p.slice('/__zz/'.length))
   if(!asset||fs.realpathSync(asset.file)!==asset.file)throw Error()
   const start=asset.offset
   res.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-store'})
   return fs.createReadStream(asset.file,start===undefined?{}:{start,end:start+asset.size-1}).on('error',()=>res.destroy()).pipe(res)
 }
 if(p==='/profiler.html')return send(res,fs.readFileSync(path.join(profilerPath,'profiler.html')),'text/html')
 if(p==='/__zz/runtime'&&req.headers['x-zz-editor']==='1'&&req.headers['sec-fetch-site']==='same-origin'){
   const source=local?path.join(__dirname,'profiler.mjs'):path.join(dev,'profiler.ts')
   monitor??=import(require('node:url').pathToFileURL(source).href).then(m=>m.runtimeProfiler(path.resolve(root)))
   return monitor.then(m=>m.sample()).then(data=>send(res,JSON.stringify(data))).catch(()=>{res.writeHead(503);res.end()})
 }
 if(/^\/fairy-portrait\/[A-F0-9]{8}$/.test(p)&&req.headers['sec-fetch-site']==='same-origin'){
   const png=fairyEngine().portrait(root,p.slice(-8))
   res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'no-store'});return res.end(png)
 }
 if(p==='/npc-placements'||p==='/script-placements')return send(res,JSON.stringify(require('./arenas.cjs').placements(root,require('./scenes.cjs').split,p==='/script-placements')))
 if(p==='/arenas')return send(res,JSON.stringify(require('./arenas.cjs').scan(root,require('./scenes.cjs').split)))
 if(/^\/table[2456]$/.test(p))return send(res,fs.readFileSync(path.join(root,'Data','_fb0x0'+p.at(-1)+'.fbs')),'application/octet-stream')
 if(p==='/jszip.min.js')return send(res,fs.readFileSync(path.join(__dirname,'node_modules/jszip/dist/jszip.min.js')),'application/javascript')
 if(p==='/markdown-it.js'||p==='/script-ide/markdown-it.js')return send(res,fs.readFileSync(path.join(__dirname,'node_modules/markdown-it/dist/browser/markdown-it.umd.min.js')),'application/javascript')
 if(p==='/data'){const db=require('./db.cjs');return send(res,JSON.stringify({scripts:db.scripts,dialog:db.dialog,api:db.api}))}
 if(p==='/sample')return send(res,fs.readFileSync(path.resolve(__dirname,'../Sample.json'),'utf8').replace(/^\uFEFF/,''))
 if(p==='/review-mods-layout'){
  if(req.headers['sec-fetch-site']!=='same-origin')throw Error()
  const file=path.join(root,'Configs','ZanUI','Mods.json')
  if(!fs.existsSync(file)||fs.realpathSync(file).toLowerCase()!==file.toLowerCase()||fs.statSync(file).size>1048576)return res.writeHead(404).end()
  return send(res,JSON.stringify(JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''))))
 }
 if(p==='/overview')return send(res,JSON.stringify(require('./tools.cjs').run('ui_overview')))
 if(hasWorkspace&&p.startsWith('/script-ide/')){
   p=p.slice('/script-ide'.length)
   if(p==='/jszip.min.js')return send(res,fs.readFileSync(path.join(__dirname,'node_modules/jszip/dist/jszip.min.js')),'application/javascript')
   if(p==='/index.html')return send(res,fs.readFileSync(path.join(workspace,'embedded.html')),'text/html')
 }
 if(p==='/'||p==='/index.html')return send(res,artwork.header(fs.readFileSync(path.join(__dirname,'index.html'),'utf8')),'text/html')
 if(!['/studio-theme.css','/reference.js','/reference/zzdocs.json','/tables.html','/tables.js','/fairies.js','/encounters.js','/tables.css','/index.html','/native.js','/origins.js','/commands.json','/Healing.zan.json','/language.js','/app.js','/designer.js','/designer.css','/mod.css','/style.css'].includes(p)&&!/^\/vs\/[a-z0-9._/-]+$/i.test(p))throw Error()
 let file=p.startsWith('/vs/')?path.resolve(vs,p.slice(4)):path.join(__dirname,p)
 if(p.startsWith('/vs/')&&!file.startsWith(vs+path.sep))throw Error()
 const type={'.json':'application/json','.html':'text/html','.js':'application/javascript','.css':'text/css','.ttf':'font/ttf'}[path.extname(file)]
 if(!type)throw Error()
 send(res,fs.readFileSync(file),type)
 }catch{res.writeHead(404);res.end()}
}).listen(port,'127.0.0.1',()=>{host='127.0.0.1:'+server.address().port;console.log('http://'+host)})

