const http=require('node:http'),path=require('node:path'),fs=require('node:fs')
const root=process.env.ZAN_GAME || require('./db.cjs').root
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
 if(req.url==='/tables/api' && req.method==='POST' && req.headers.host===host &&
    req.headers.origin==='http://'+host && req.headers['content-type']==='application/json' &&
    req.headers['sec-fetch-site']==='same-origin' && Number(req.headers['content-length'])<=4000000){
   let body=''
   req.setEncoding('utf8')
   req.on('data',chunk=>body+=chunk)
   req.on('end',async()=>{
     try{send(res,JSON.stringify(await require('./tables.cjs').handle(root,JSON.parse(body))))}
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
 if(p==='/npc-placements')return send(res,JSON.stringify(require('./arenas.cjs').placements(root,require('./scenes.cjs').split)))
 if(p==='/arenas')return send(res,JSON.stringify(require('./arenas.cjs').scan(root,require('./scenes.cjs').split)))
 if(/^\/table[2456]$/.test(p))return send(res,fs.readFileSync(path.join(root,'Data','_fb0x0'+p.at(-1)+'.fbs')),'application/octet-stream')
 if(p==='/jszip.min.js')return send(res,fs.readFileSync(path.join(__dirname,'node_modules/jszip/dist/jszip.min.js')),'application/javascript')
 if(p==='/data'){const db=require('./db.cjs');return send(res,JSON.stringify({scripts:db.scripts,dialog:db.dialog,api:db.api}))}
 if(p==='/sample')return send(res,fs.readFileSync(path.resolve(__dirname,'../Sample.json'),'utf8').replace(/^\uFEFF/,''))
 if(p==='/overview')return send(res,JSON.stringify(require('./tools.cjs').run('ui_overview')))
 if(hasWorkspace&&p.startsWith('/script-ide/')){
   p=p.slice('/script-ide'.length)
   if(p==='/jszip.min.js')return send(res,fs.readFileSync(path.join(__dirname,'node_modules/jszip/dist/jszip.min.js')),'application/javascript')
   if(p==='/index.html')return send(res,fs.readFileSync(path.join(workspace,'embedded.html')),'text/html')
 }
 if(p==='/'||p==='/index.html')return send(res,artwork.header(fs.readFileSync(path.join(__dirname,'index.html'),'utf8')),'text/html')
 if(!['/studio-theme.css','/reference.js','/reference/zzdocs.json','/tables.html','/tables.js','/tables.css','/index.html','/native.js','/commands.json','/Healing.zan.json','/language.js','/app.js','/designer.js','/designer.css','/mod.css','/style.css'].includes(p)&&!/^\/vs\/[a-z0-9._/-]+$/i.test(p))throw Error()
 let file=p.startsWith('/vs/')?path.resolve(vs,p.slice(4)):path.join(__dirname,p)
 if(p.startsWith('/vs/')&&!file.startsWith(vs+path.sep))throw Error()
 const type={'.json':'application/json','.html':'text/html','.js':'application/javascript','.css':'text/css','.ttf':'font/ttf'}[path.extname(file)]
 if(!type)throw Error()
 send(res,fs.readFileSync(file),type)
 }catch{res.writeHead(404);res.end()}
}).listen(port,'127.0.0.1',()=>{host='127.0.0.1:'+server.address().port;console.log('http://'+host)})

