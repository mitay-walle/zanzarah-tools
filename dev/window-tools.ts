import type { Plugin } from 'vite'
import { createRequire } from 'node:module'
import { existsSync,readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import type { ServerResponse } from 'node:http'

export function windowTools(game?:string):Plugin {
  const folder=resolve(import.meta.dirname,'../Studio')
  const read=(name:string)=>readFileSync(resolve(folder,name),'utf8').replace(/^\uFEFF/,'')
  const name='virtual:window-tools'
  return {
    name:'zan-window-tools',
    resolveId(id){return id===name?'\0'+name:null},
    load(id){
      if(id!=='\0'+name)return null
      if(!existsSync(resolve(folder,'IDE/designer.js')))return 'export const available=false,style="",createWindowDesigner=null'
      for(const file of ['IDE/designer.js','IDE/designer.css'])this.addWatchFile(resolve(folder,file))
      return read('IDE/designer.js')+'\nexport {createWindowDesigner};export const available=true,style='+JSON.stringify(read('IDE/designer.css'))
    },
    configureServer(server){
      if(!game)return
      const root=game
      function worker(){
        const proc=spawn(resolve(folder,'Viewport.exe'),[root],{windowsHide:true})
        const queue:ServerResponse[]=[]
        const lines=createInterface({input:proc.stdout})
        lines.on('line',s=>queue.shift()?.end(s))
        proc.stdin.on('error',()=>{})
        proc.on('error',()=>{})
        proc.on('close',()=>{
          for(const r of queue)r.end(JSON.stringify({error:'Window renderer unavailable'}))
          if(current?.proc===proc)current=undefined
        })
        return {proc,queue}
      }
      let current:ReturnType<typeof worker>|undefined
      server.httpServer?.once('close',()=>current?.proc.kill())
      server.middlewares.use('/zan-ui',(req,res)=>{
        const post=req.url==='/designer'
        if(!/^(?:127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(req.headers.host??'') ||
          req.headers['sec-fetch-site']!=='same-origin'||req.headers['x-zz-editor']!=='1'||
          req.method!==(post?'POST':'GET') || (post && (req.headers.origin!=='http://'+req.headers.host ||
          req.headers['content-type']!=='application/json'||!(Number(req.headers['content-length'])<=1500000)))){
          res.writeHead(403).end();return
        }
        res.setHeader('Content-Type','application/json; charset=utf-8')
        res.setHeader('Cache-Control','no-store')
        if(!post){
          if(req.url==='/sample')res.end(read('Sample.json'))
          else if(req.url==='/inline-icons')res.end(JSON.stringify(createRequire(import.meta.url)(resolve(folder,'IDE/inline-icons.cjs')).catalog(game)))
          else if(req.url==='/overview')res.end(readFileSync(resolve(game,'Configs/ZanUI/Overview.json'),'utf8').replace(/^\uFEFF/,''))
          else res.writeHead(404).end()
          return
        }
        let body=''
        req.setEncoding('utf8')
        req.on('data',s=>body+=s)
        req.on('end',()=>{
          current??=worker()
          if(!body||/[\r\n]/.test(body)||current.queue.length>8){res.writeHead(400).end();return}
          current.queue.push(res)
          current.proc.stdin.write(body+'\n')
        })
      })
    },
  }
}
