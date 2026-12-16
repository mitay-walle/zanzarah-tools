const fs=require('node:fs'),path=require('node:path'),{execFile}=require('node:child_process')
const folder=path.resolve(__dirname,'../../',path.basename(path.resolve(__dirname,'..'))==='runtime'?'Artwork':'Studio/Artwork')
const available=fs.existsSync(path.join(folder,'editor.py'))
let busy=false
function route(req,res,host,root,send){
 if(!available||req.headers.host!==host)return false
 if(req.method==='GET' && req.url==='/artwork'){
  send(res,fs.readFileSync(path.join(folder,'editor.html')),'text/html')
  return true
 }
 if(req.method!=='POST'||req.url!=='/artwork/api')return false
 const h=req.headers
 if(h.origin!=='http://'+host||h['sec-fetch-site']!=='same-origin'||h['x-zz-editor']!=='1'||h['content-type']!=='application/json'||!(Number(h['content-length'])<=1572864)||h['transfer-encoding']){
  res.writeHead(403).end();return true
 }
 if(busy){send(res,JSON.stringify({error:'A Studio render is in progress.'}));return true}
 let body=''
 req.setEncoding('utf8')
 req.on('data',part=>body+=part)
 req.on('end',()=>{
  if(busy)return send(res,JSON.stringify({error:'A Studio render is in progress.'}))
  busy=true
  const python=path.join(folder,'.venv','Scripts','python.exe')
  const child=execFile(python,['-X','utf8','editor.py'],{
   cwd:folder,windowsHide:true,env:{...process.env,ZAN_GAME:root},maxBuffer:4194304,timeout:300000
  },(err,stdout,stderr)=>{
   busy=false
   if(err)console.error(stderr||err.message)
   send(res,err?JSON.stringify({error:'Check the Studio Artwork environment and selected game folder.'}):stdout)
  })
  child.stdin.on('error',()=>{})
  child.stdin.end(body)
 })
 return true
}
function header(html){
 if(!available)return html
 return html.replace('<span class="space"></span>','<a href="/artwork" data-view="artwork" class="icon-action">Artwork</a><span class="space"></span>')
}
module.exports={route,header}
