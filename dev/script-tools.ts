import type { Plugin } from 'vite'
import { existsSync,readFileSync,readdirSync } from 'node:fs'
import { extname,resolve } from 'node:path'

// Both Studio front ends use the same local IDE and compiler. Never bundle game tables.
export function scriptTools():Plugin {
  const root=resolve(import.meta.dirname,'../Studio/IDE')
  const files=new Map<string,string>()
  const monaco='node_modules/monaco-editor'
  for(const name of ['index.html','studio-theme.css','reference.js','app.js','style.css','mod.css','language.js','native.js','designer.css','commands.json','Healing.zan.json','LICENSE-zzio.txt']){
    files.set(name,resolve(root,name))
  }
  files.set('markdown-it.js',resolve(root,'node_modules/markdown-it/dist/browser/markdown-it.umd.min.js'))
  files.set('LICENSE-markdown-it.txt',resolve(root,'node_modules/markdown-it/LICENSE'))
  files.set('jszip.min.js',resolve(root,'node_modules/jszip/dist/jszip.min.js'))
  files.set('LICENSE-jszip.txt',resolve(root,'node_modules/jszip/LICENSE.markdown'))
  files.set('LICENSE-monaco.txt',resolve(root,monaco,'LICENSE'))
  files.set('ThirdPartyNotices.txt',resolve(root,monaco,'ThirdPartyNotices.txt'))
  const vs=resolve(root,monaco,'min/vs')
  files.set('vs/loader.js',resolve(vs,'loader.js'))
  if(existsSync(vs))for(const path of readdirSync(vs,{recursive:true,encoding:'utf8'})){
    const name=path.replaceAll('\\','/')
    if(/^(base|editor)\/.*\.(js|css|ttf)$/.test(name))files.set('vs/'+name,resolve(vs,path))
  }
  const enabled=[...files.values()].every(path=>existsSync(path))
  function read(name:string,file:string){
    const data=readFileSync(file)
    return name==='index.html'?data.toString().replace('<script src="designer.js"></script>',''):data
  }
  return {
    name:'studio-scripts',
    transformIndexHtml(){
      const theme=files.get('studio-theme.css')
      return theme&&existsSync(theme)?[{tag:'style',children:readFileSync(theme,'utf8'),injectTo:'head'}]:[]
    },
    config:()=>({define:{__STUDIO_SCRIPTS__:JSON.stringify(enabled)}}),
    configureServer(server){
      if(!enabled)return
      server.middlewares.use('/script-ide',(req,res,next)=>{
        const name=req.url?.split('?')[0].slice(1)??''
        const file=name==='reference/zzdocs.json'&&existsSync(resolve(root,name))?resolve(root,name):files.get(name)
        if(!file||req.method!=='GET')return next()
        const types:Record<string,string>={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.json':'application/json','.ttf':'font/ttf'}
        res.setHeader('Content-Type',types[extname(name)]??'text/plain')
        res.end(read(name,file))
      })
    },
    generateBundle(){
      if(enabled)for(const [name,file] of files)this.emitFile({type:'asset',fileName:'script-ide/'+name,source:read(name,file)})
    },
  }
}
