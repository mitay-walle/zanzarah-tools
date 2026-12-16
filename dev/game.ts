import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { open, realpath } from 'node:fs/promises'
import { join } from 'node:path'

const logs = ['Trace_0.log','ZZVideo.log','Logs/LOGFILE.TXT','Logs/NETLOG.TXT','Logs/USERLOG.TXT']
type Cursor = {size:number;mtime:number;ino:number;tail:Buffer}
function logReader(root:string) {
  const cursors = new Map<string,Cursor>()
  async function tail(reset=false) {
    const lines:string[] = []
    const base = await realpath(root)
    for (const name of logs) {
      const file = join(base,'System',name)
      if (await realpath(file).catch(() => '') !== file) continue
      const handle = await open(file,'r')
      try {
        const {size,mtimeMs,ino} = await handle.stat()
        const previous = cursors.get(name)
        if (!reset && previous?.size === size && previous.mtime === mtimeMs && previous.ino === ino) continue
        const read = async (position:number,length:number) => {
          const {buffer,bytesRead} = await handle.read(Buffer.alloc(length),0,length,position)
          return buffer.subarray(0,bytesRead)
        }
        let offset = 0
        if (!reset && previous && previous.ino === ino && size >= previous.size &&
            previous.tail.equals(await read(previous.size-previous.tail.length,previous.tail.length))) offset = previous.size
        const end = Math.min(128,size)
        cursors.set(name,{size,mtime:mtimeMs,ino,tail:await read(size-end,end)})
        if (reset || offset === size) continue
        offset = Math.max(offset,size-65536)
        const bytes = await read(offset,size-offset)
        let message = bytes.toString()
        if (message.includes('\ufffd')) message = new TextDecoder('windows-1251').decode(bytes)
        for (const line of message.split(/\r?\n/).filter(Boolean).slice(-200)) lines.push(name+'  '+line)
      } finally { await handle.close() }
    }
    return lines
  }
  return tail
}

const gameId = 'zanzarahthehiddenportal'
type Status = {activeGame?:{id:string;path:string};activeProfile?:{id:string;name:string};needToDeploy:boolean;openDialogs:number}
export function gameRunner(root:string) {
  const read = logReader(root)
  let running = false
  let started = false
  async function tail(reset=false) {
    return reset || started ? read(reset) : []
  }
  async function launch() {
    if (running) throw Error('Deployment in progress')
    const token = process.env.VORTEX_MCP_TOKEN
    if (!token) throw Error('VORTEX_MCP_TOKEN unavailable')
    running = true
    const client = new Client({name:'zanzarah-editor',version:'1'})
    try {
      await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:47923/mcp'),{
        requestInit:{headers:{Authorization:'Bearer '+token},redirect:'error'},
      }))
      async function call(name:string,args:Record<string,string> = {}) {
        const response = await client.callTool({name,arguments:args})
        const [part] = response.content as {text:string}[]
        if (response.isError) throw Error(part.text)
        return part.text
      }
      async function status() {
        const current = JSON.parse(await call('get_status')) as Status
        if (current.activeGame?.id !== gameId || !current.activeProfile ||
            await realpath(current.activeGame.path) !== await realpath(root)) throw Error('Select this ZanZarah installation in Vortex')
        if (current.openDialogs) throw Error('Resolve the open Vortex dialog first')
        return {profile:current.activeProfile,pending:current.needToDeploy}
      }
      const {profile} = await status()
      await call('deploy_mods',{profileId:profile.id})
      const after = await status()
      if (after.pending || after.profile.id !== profile.id) throw Error('Check deployment and profile in Vortex')
      await tail(true)
      const result = await call('launch_game',{gameId})
      started = true
      return {profile:profile.name,result}
    } finally {
      running = false
      await client.close()
    }
  }
  return {launch,tail}
}
