import { maxSaveBytes, readSaveState, type SaveState } from './save-state.ts'
import { effectSummary } from './effects.ts'
import { packIndex } from './pack.ts'
import { runtimeProfiler, shadowBenchmark } from './profiler.ts'
import { gameRunner } from './game.ts'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { open, readFile, readdir, realpath, stat } from 'node:fs/promises'
import { basename, join, relative, isAbsolute, resolve, sep } from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'

type Config = { game?:string; staging?:string; mod?:string }
type Deployment = { gameId:string; targetPath:string; stagingPath:string; files:{relPath:string;source:string}[] }
const allowed = /\.(?:scn|aed|dff|bsp|ska|ed|obj|mtl|bmp|dds|png|jpe?g|gif|webp|wav|fbs|fbe|zza|zsub|raw)$/i
const key = (name:string) => name.replace(/\\/g,'/').toLowerCase()
function inside(root:string,path:string) {
  const part = relative(root,path)
  return !isAbsolute(part) && part !== '..' && !part.startsWith('..'+sep)
}

export async function scanAssets(config:Config) {
  const assets = new Map<string,{id:string;path:string;file:string;replaces?:{pack?:string;source?:string};effect?:ReturnType<typeof effectSummary>;pack?:string;offset?:number;source:string;size:number;lastModified:number}>()
  const deployed = new Map<string,string>()
  const mods = new Set<string>()
  const game = config.game && await realpath(config.game)
  const staging = config.staging && await realpath(config.staging).catch(() => undefined)
  if (game) {
    await stat(join(game,'System','zanthp.exe'))
    const json = await readFile(join(game,'vortex.deployment.root.json'),'utf8').catch(() => '')
    if (json) {
      const manifest = JSON.parse(json) as Deployment
      if (manifest.gameId === 'zanzarahthehiddenportal' && key(resolve(manifest.targetPath)) === key(game) &&
          staging && key(resolve(manifest.stagingPath)) === key(staging)) {
        for (const {relPath,source} of manifest.files) {
          if (!source || /[\\/:]/.test(source) || source === '.' || source === '..') continue
          deployed.set(key(relPath),source)
          mods.add(source)
        }
      }
    }
  }
  async function walk(root:string,folder:string,mod:boolean) {
    const directory = join(root,folder)
    if (!inside(root,await realpath(directory))) return
    for (const entry of await readdir(directory,{withFileTypes:true})) {
      const name = join(folder,entry.name)
      if (entry.isDirectory()) {
        if (!entry.name.startsWith('.')) await walk(root,name,mod)
        continue
      }
      if (!allowed.test(name)) continue
      const file = await realpath(join(root,name)).catch(() => undefined)
      if (!file) continue
      const source = mod ? basename(root) : deployed.get(key(name)) ?? ''
      if (!inside(root,file)) {
        if (!staging || mod || !source || !inside(staging,file) ||
            key(file) !== key(join(staging,source,name))) continue
      }
      const info = await stat(file)
      if (!info.isFile()) continue
      const id = createHash('sha256').update(file).digest('hex')
      const effect = /\.ed$/i.test(name) && info.size <= 262144
        ? await readFile(file).then(effectSummary,() => undefined) : undefined
      const prior = assets.get(key(name))
      let replaces
      if (source && prior) {
        replaces = prior.source === source ? prior.replaces : {pack:prior.pack,source:prior.source}
      } else if (source && !mod && (await stat(join(root,name+'.vortex_backup')).catch(() => undefined))?.isFile()) {
        replaces = {}
      }
      assets.set(key(name),{id,effect,replaces,path:name.split(sep).join('/'),file,source,size:info.size,lastModified:info.mtimeMs})
    }
  }
  if (game) {
    const resources = join(game,'Resources')
    for (const pack of (await readdir(resources)).filter(name => /\.pak$/i.test(name)).sort()) {
      const file = join(resources,pack)
      if (await realpath(file) !== file) continue
      const handle = await open(file,'r')
      try {
        const {size,mtimeMs} = await handle.stat()
        const {buffer,bytesRead} = await handle.read(Buffer.alloc(Math.min(size,8*1024*1024)),0,Math.min(size,8*1024*1024),0)
        for (const entry of packIndex(buffer.subarray(0,bytesRead),size)) {
          const id = createHash('sha256').update(file+'/'+entry.path).digest('hex')
          assets.set(key(entry.path),{...entry,id,file,source:'',pack,lastModified:mtimeMs})
        }
      } catch (error) {
        console.warn('Skipping unreadable pack',pack,error)
      } finally { await handle.close() }
    }
    await walk(game,'Resources',false)
    if (await stat(join(game,'Data')).catch(() => false)) await walk(game,'Data',false)
  }
  if (config.mod) await walk(await realpath(config.mod),'',true)
  return {assets:[...assets.values()],mods:[...mods].sort()}
}

async function saveStates(game?:string) {
  const saves:SaveState[] = []
  if (!game) return saves
  const root = await realpath(game)
  const dir = join(root,'Save')
  if (await realpath(dir).catch(() => '') !== dir) return saves
  for (const slot of (await readdir(dir).catch(() => [])).sort()) {
    if (!/^_\d{4}\.dat$/i.test(slot)) continue
    const path = join(dir,slot)
    try {
      if (await realpath(path)!==path) continue
      const info = await stat(path)
      if (info.isFile() && info.size<=maxSaveBytes) saves.push(readSaveState(slot,await readFile(path)))
    } catch { console.warn('Skipped unreadable save',slot) }
  }
  return saves
}

// Serve only indexed assets to the local editor. Never accept a path from the browser.
export function localAssets(config:Config): Plugin {
  return {
    name:'zanzarah-local-assets',
    configureServer(server) {
      const game = config.game && gameRunner(config.game)
      const profiler = config.game && runtimeProfiler(resolve(config.game))
      if (profiler) server.httpServer?.once('close',profiler.stop)
      let files = new Map<string,{file:string;offset?:number;size:number}>()
      async function handle(req:IncomingMessage,res:ServerResponse) {
        res.setHeader('Cache-Control','no-store')
        res.setHeader('X-Content-Type-Options','nosniff')
        const benchmark = req.url === '/shadow-benchmark'
        const launch = req.url === '/launch' || benchmark
        if (req.method !== (launch ? 'POST' : 'GET') || (launch && req.headers.origin !== 'http://'+req.headers.host) || req.headers['sec-fetch-site'] !== 'same-origin' ||
            req.headers['x-zz-editor'] !== '1' || !/^(?:127\.0\.0\.1|localhost|\[::1\]):\d+$/.test(req.headers.host ?? '') ||
            !['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')) {
          res.writeHead(403).end()
          return
        }
        try {
          if (benchmark) {
            if (!config.game) { res.writeHead(503).end();return }
            res.setHeader('Content-Type','application/json')
            try {
              res.end(JSON.stringify(await shadowBenchmark(resolve(config.game),resolve(import.meta.dirname,'../Studio/Shadow7.exe'))))
            } catch (error) { res.writeHead(503).end(JSON.stringify({error:String(error)})) }
            return
          }
          if (profiler && req.url === '/runtime') {
            res.setHeader('Content-Type','application/json')
            res.end(JSON.stringify(profiler.sample()))
            return
          }
          if (game && (launch || req.url === '/logs')) {
            res.setHeader('Content-Type','application/json')
            try {
              res.end(JSON.stringify(launch ? await game.launch() : await game.tail()))
            } catch (error) {
              res.writeHead(503).end(JSON.stringify({error:String(error)}))
            }
            return
          }
          if (req.url === '/index') {
            const [{assets,mods},saves] = await Promise.all([scanAssets(config),saveStates(config.game)])
            files = new Map(assets.map(asset => [asset.id,asset]))
            res.setHeader('Content-Type','application/json')
            res.end(JSON.stringify({mods,saves,canLaunch:Boolean(game),assets:assets.map(({id,path,source,pack,size,lastModified,effect,replaces}) => ({id,path,source,pack,size,lastModified,effect,replaces}))}))
            return
          }
          const asset = files.get(req.url?.slice(1) ?? '')
          if (!asset || await realpath(asset.file) !== asset.file) {
            res.writeHead(404).end()
            return
          }
          res.setHeader('Content-Type','application/octet-stream')
          const start = asset.offset
          createReadStream(asset.file,start === undefined ? {} : {start,end:start+asset.size-1}).on('error',() => res.destroy()).pipe(res)
        } catch (error) {
          console.warn('Local workspace unavailable',error)
          res.writeHead(503).end()
        }
      }
      server.middlewares.use('/__zz',(req,res) => { void handle(req,res) })
    },
  }
}
