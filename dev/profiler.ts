import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createHash } from 'node:crypto'
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'

interface Sample {
  pid:number
  start:string
  time:number
  cpu:number
  memory:number
  threads:number
  handles:number
}

export function usage(previous:Sample|undefined, next:Sample) {
  if (!previous || previous.pid !== next.pid || previous.start !== next.start ||
      previous.time >= next.time || previous.cpu > next.cpu) return null
  return Math.round(1000*(next.cpu-previous.cpu)/(next.time-previous.time))/10
}

// One read-only process monitor per local server. No supplied command or PID.
const script = `
$targets = 'zanthp.exe','zanzarah.exe' | ForEach-Object {Join-Path $env:ZZ_SYSTEM $_}
$owner = Get-Process -Id $env:ZZ_OWNER
while (!$owner.HasExited) {
 $game = Get-Process -Name zanthp,zanzarah -ErrorAction SilentlyContinue |
   Where-Object { $targets -contains $_.Path } | Sort-Object { if ($_.ProcessName -eq 'zanthp') { 0 } else { 1 } } | Select-Object -First 1
 if ($game) {
   @{pid=$game.Id;start=$game.StartTime.ToUniversalTime().ToString('o');
     time=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds();cpu=$game.TotalProcessorTime.TotalMilliseconds;
     memory=$game.WorkingSet64;threads=$game.Threads.Count;handles=$game.HandleCount} | ConvertTo-Json -Compress
 } else { 'null' }
 Start-Sleep -Milliseconds 1000
}`

export function runtimeProfiler(root:string) {
  let worker:ReturnType<typeof spawn>|undefined
  let idle:NodeJS.Timeout|undefined
  let last:Sample|undefined
  let current:(Sample & {percent:number|null})|undefined
  let error=''
  function stop() {
    clearTimeout(idle)
    worker?.kill()
    worker=last=current=undefined
  }
  function sample() {
    if (process.platform !== 'win32') throw Error('Windows is required for process sampling')
    if (!worker) {
      const exe=join(process.env.SystemRoot ?? 'C:/Windows','System32/WindowsPowerShell/v1.0/powershell.exe')
      const child=worker=spawn(exe,['-NoLogo','-NoProfile','-NonInteractive','-Command',script],{
        env:{SystemRoot:process.env.SystemRoot,ZZ_OWNER:String(process.pid),ZZ_SYSTEM:join(root,'System')},windowsHide:true,stdio:['ignore','pipe','ignore'],
      })
      createInterface({input:child.stdout}).on('line',line=>{
        if (worker!==child) return
        try {
          const value=JSON.parse(line) as Sample|null
          current=value ? {...value,percent:usage(last,value)} : undefined
          last=value ?? undefined
        } catch { error='Invalid profiler sample' }
      })
      const failed=()=>{ if (worker===child) {stop();error='Game monitor stopped'} }
      child.once('error',failed)
      child.once('close',failed)
    }
    clearTimeout(idle)
    idle=setTimeout(stop,6000)
    idle.unref()
    if (error) { const message=error;error='';throw Error(message) }
    return {sample:current ?? null}
  }
  return {sample,stop}
}

// The selected game supplies only the verified x86 wrapper and its settings.
// Neither the browser nor the selected game supplies the benchmark executable.
let benchmarking=false
export async function shadowBenchmark(root:string,helper:string) {
  if (process.platform !== 'win32') throw Error('This benchmark requires Windows.')
  if (benchmarking) throw Error('A shadow benchmark is already running.')
  benchmarking=true
  let work:string|undefined
  try {
    work=await mkdtemp(join(tmpdir(),'Studio-DirectDraw-'))
    const hashes:Record<string,string>={}
    const allowed:Record<string,string>={
      'DDraw.dll':'b348598a1e95a2d664f516fddde6bc31786204d4f68dd3710514704a9385e30a',
      'D3DImm.dll':'bc246a5c542f565bf4bd865d24c1bde84ad32c7dd3c2ec3866799dc96cd6b396',
    }
    for (const name of [...Object.keys(allowed),'dgVoodoo.conf']) {
      const file=await readFile(join(root,'System',name)).catch(()=>{throw Error('Missing System/'+name)})
      hashes[name]=createHash('sha256').update(file).digest('hex')
      if (allowed[name] && hashes[name]!==allowed[name]) throw Error('Unverified '+name+'. This test supports the checked x86 dgVoodoo 2.87.6 pair.')
      await writeFile(join(work,name),file)
    }
    const exe=join(work,'Shadow7.exe')
    await copyFile(helper,exe)
    const {stdout}=await promisify(execFile)(exe,[],{cwd:work,windowsHide:true,timeout:90000,maxBuffer:16384,encoding:'utf8'})
    const rows=stdout.trim().split(/\r?\n/).slice(1).map(line=>line.split(',').map(Number))
    if (rows.length!==18 || rows.some(row=>row.length!==10 || !row.every(Number.isFinite))) throw Error('Incomplete Direct3D 7 results.')
    return {rows,hashes,wrapper:'dgVoodoo 2.87.6 x86',time:new Date().toISOString()}
  } finally {
    benchmarking=false
    if (work) await rm(work,{recursive:true,force:true,maxRetries:3})
  }
}
