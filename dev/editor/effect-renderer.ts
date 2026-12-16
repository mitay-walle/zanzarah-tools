import { beamUV, beamSample, shotTimeline } from '../spell-preview'
import { gridVisible, navigation } from './navigation'
import { atlas, duration, emitsModels, modelPose, parseEffect } from '../effects'
import { particleViewport, readBlob } from 'virtual:zanzarah'
import { imageBitmap, modelTexture } from './images'

// Centers are in world space. Apply the quad offset in camera space before
// projection so billboards retain world size and intersect opaque geometry.
const vertex = `
  attribute vec2 offset;
  attribute vec4 tint;
  varying vec2 texcoord;
  varying vec4 color;
  void main() {
    vec4 center = modelViewMatrix * vec4(position,1.);
    center.xy += offset;
    gl_Position = projectionMatrix * center;
    texcoord = uv;
    color = tint;
  }`
const fragment = `
  uniform sampler2D sprite;
  varying vec2 texcoord;
  varying vec4 color;
  void main() {
    vec4 pixel = texture2D(sprite,fract(texcoord)) * color;
    if (pixel.a < .03) discard;
    gl_FragColor = pixel;
  }`

const corners = [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]
export function effectRenderer(canvas:HTMLCanvasElement,still=false) {
  const view = particleViewport(canvas,modelTexture,vertex,fragment,still)
  if (view.orbit) navigation(canvas,view.orbit,view.reset,1)
  function batch(image:HTMLCanvasElement,blend:number) {
    const capacity = 6*256
    const positions = new Float32Array(3*capacity)
    const offsets = new Float32Array(2*capacity)
    const uv = new Float32Array(2*capacity)
    const colors = new Float32Array(4*capacity)
    return {mesh:view.batch(image,blend,positions,offsets,uv,colors),positions,offsets,uv,colors,count:0}
  }
  const batches = new Map<number,ReturnType<typeof batch>>()
  function draw(layer:number,image:HTMLCanvasElement,blend:number,color:number[],tile:number[],
    x:number,y:number,z:number,w:number,h:number,rotation:number,shape:'sprite'|'ribbon'|'crossSection'='sprite',tailAlpha=color[3]) {
    let data = batches.get(layer)
    if (!data) {
      data = batch(image,blend)
      batches.set(layer,data)
    }
    if (data.count >= 6*256) return
    const c = Math.cos(rotation), s = Math.sin(rotation)
    const beam = shape==='ribbon'
    for (const [u,v] of corners) {
      const n = data.count++
      // Beam ribbons run along world X, with width rotated around that axis.
      const dx = u*w*c-v*h*s, dy = u*w*s+v*h*c
      data.positions[3*n] = beam ? x+v*h : x
      data.positions[3*n+1] = y+(beam ? u*w*c : shape==='crossSection' ? dy : 0)
      data.positions[3*n+2] = z+(beam ? u*w*s : shape==='crossSection' ? dx : 0)
      data.offsets[2*n] = shape==='sprite' ? dx : 0
      data.offsets[2*n+1] = shape==='sprite' ? dy : 0
      data.uv[2*n] = tile[0]+(u+1)*.5*tile[2]
      data.uv[2*n+1] = tile[1]+(1-v)*.5*tile[3]
      data.colors.set(color,n*4)
      if (beam && v<0) data.colors[4*n+3] = tailAlpha
    }
  }
  return {
    draw,setModel:view.setModel,instance:view.instance,pose:view.pose,reset:view.reset,
    clear() {
      view.clear()
      for (const data of batches.values()) data.count = 0
    },
    render(zoom:number,turntable?:{yaw:number;pitch:number}) {
      for (const data of batches.values()) data.mesh.update(data.count)
      if (view.grid) view.grid.visible = gridVisible()
      view.render(zoom,turntable)
    },
    dispose() {
      view.clearModels()
      for (const data of batches.values()) data.mesh.dispose()
      batches.clear()
    },
  }
}

const clamp = (n:number,min:number,max:number) => Math.min(max,Math.max(min,n))
export function particleLayers(effect:ReturnType<typeof parseEffect>,paths:Map<string,string>,renderer:ReturnType<typeof effectRenderer>,baseLayer=0) {
  const sprites = new Map<string,HTMLCanvasElement>()
  const ready = new Set<string>()
  const missing = new Set<string>()
  const loading:Promise<unknown>[] = []
  for (const [i,part] of effect.parts.entries()) {
    if (part.kind === 'Sound' || !part.resource) continue
    const base = part.resource.toLowerCase()
    const mesh = part.kind === 'Models' || emitsModels(part)
    const file = mesh ? paths.get(base+'.dff') : paths.get(base+'.dds') ?? paths.get(base+'.bmp')
    if (!file) { missing.add(base); continue }
    if (mesh) {
      const peak = emitsModels(part) ? Math.max(part.value('Width'),part.scalar(116))
        : Math.max(1,...modelPose(part,part.value('Phase 1 (ms)')).scale)
      loading.push(renderer.setModel(baseLayer+i,file,peak,part.rgba,part.blend).catch(() => { missing.add(base) }))
    } else {
      if (sprites.has(file)) continue
      const canvas = document.createElement('canvas')
      sprites.set(file,canvas)
      loading.push(imageBitmap(file).then(image => {
        canvas.width = image.width
        canvas.height = image.height
        canvas.getContext('2d')!.drawImage(image,0,0)
        image.close()
        ready.add(file)
      }).catch(() => { missing.add(base) }))
    }
  }

  function draw(time:number,length:number,zoom:number,hidden:Set<number>,stage?:{x:number;flight:boolean;position:(ms:number)=>number}) {
    if(!stage)renderer.clear()
    for (const [i,part] of effect.parts.entries()) {
      if (hidden.has(i) || part.kind === 'Sound') continue
      const base = part.resource.toLowerCase()
      if (part.kind === 'Models') {
        if (time < duration(part)) renderer.pose(baseLayer+i,modelPose(part,time),stage?.x)
        continue
      }
      const file = paths.get(base+'.dds') ?? paths.get(base+'.bmp') ?? ''
      const models = emitsModels(part)
      if (!models && !ready.has(file)) continue
      const image = sprites.get(file)!
      const {value,scalar,kind} = part
      const emitter = kind === 'ParticleEmitter'
      const random = kind === 'RandomPlanes'
      const moving = kind === 'MovingPlanes'
      const start = value('Phase 1 (ms)')
      const end = start+value('Phase 2 (ms)')
      if (duration(part) && time > duration(part)) continue
      const life = clamp(random ? value('Life (ms)')/1000 : value('Lifetime',1),.01,60)
      const rate = value('Spawn rate')
      const elapsed = time/1000
      const mode = emitter ? part.number(276) : 0
      const stop = emitter && mode === 0 ? length : mode === 1 ? start : end || length
      const spawnTime = Math.min(time,stop)/1000
      const fadeTime = Math.max(0,spawnTime-start/1000)
      const decay = mode === 2 && end > start ? fadeTime*fadeTime*500/(end-start) : 0
      const spawned = Math.floor(rate*(spawnTime-decay))
      const count = emitter || random ? Math.min(256,Math.floor(rate*life),spawned) : clamp(value('Count',1),0,100)
      const fade = !random && !emitter && end > start && time > start ? (end-time)/(end-start) : 1
      if (stage?.flight && (kind==='BeamStar' || kind==='ElectricBolt')) {
        const star = kind==='BeamStar'
        const mode = star ? part.number(120) : 0
        const planes = star ? 1<<Math.min(2,part.number(8)) : 2
        const tail = mode===2 ? -2+(stage.x+2)*(1-fade) : -2
        const span = stage.x-tail
        if (span<=0) continue
        const color = part.rgba.map(c=>c/255)
        const alpha = color[3]
        const scale = star && planes<4 ? Math.max(0,1+elapsed*scalar(16)) : 1
        const width = value('Width')*scale*.5
        const angle = planes===1 ? 0 : planes<4 ? elapsed*value('Rotation (°/s)')*Math.PI/180 : 0
        const range = star ? scalar(64)+(scalar(116)-scalar(64))*time/Math.max(1,end) : span
        const shift = star ? elapsed*scalar(72) : 0
        const uv = star ? beamUV(span,range,shift) : atlas(part,time)
        color[3] *= mode===2 ? 1 : mode===1 && time>start ? Math.min(1,2*fade) : fade
        const tailAlpha = alpha*(mode===2 ? Math.max(0,1-time/Math.max(1,start)) : fade)
        for(let plane=0;plane<planes;plane++)
          renderer.draw(baseLayer+i,image,part.blend,color,uv,(stage.x+tail)/2,0,0,width,span/2,
            angle+plane*Math.PI/planes,'ribbon',tailAlpha)
        continue
      }
      for (let j=0;j<count;j++) {
        const index = spawned-j
        const seed = index*2.39996+i
        let born = rate ? index/rate : 0
        if (mode === 2 && born > start/1000 && end > start) {
          const tail = (end-start)/1000
          born = end/1000-Math.sqrt(Math.max(0,tail*tail-2*tail*(born-start/1000)))
        }
        const age = emitter || random ? elapsed-born : elapsed
        if ((emitter || random) && (age < 0 || age > life)) continue
        const progress = clamp(age/life,0,1)
        let w = value('Width',.3), h = value('Height',w)
        let x = 0, y = 0, z = 0
        if (moving) {
          const target = scalar(20)
          const scale = 1+age*scalar(16)
          const size = Math.max(0,target > w ? Math.min(scale,target) : Math.max(scale,target))
          w *= size
          h *= size
          x = scalar(136)
          y = scalar(124)
        } else if (random) {
          x = Math.cos(seed)*scalar(20)/2
          y = Math.sin(seed)*scalar(24)/2+scalar(164)
          const scale = 1+age*scalar(36)*(scalar(60)+scalar(64))/2
          w *= Math.max(0,scale)
          h *= Math.max(0,scale)
        } else if (emitter) {
          w = h = Math.max(0,w+(scalar(116)-w)*progress)*.5
          const elevation = clamp(Math.sin(seed*1.67)+scalar(108),-1,1)
          const horizontal = Math.sqrt(1-elevation*elevation)
          const distance = age*value('Speed')
          const gravity = 4.9*age*age
          x = Math.cos(seed)*(scalar(268)+horizontal*distance)+gravity*scalar(180)
          z = Math.sin(seed)*(scalar(268)+horizontal*distance)+gravity*scalar(188)
          y = elevation*(scalar(272)+distance)+gravity*value('Gravity Y')
        } else if (kind === 'PlaneBeam') {
          // Space successive planes along the beam instead of accumulating
          // their additive contributions on one identical quad.
          const phase = ((j+.5)/count+time*scalar(120))%1
          const scale = Math.max(0,1+scalar(28)*time*phase)
          z = (phase-.5)*Math.max(w,h)*2
          w *= scale*.5
          h *= scale*.5
        } else if (kind === 'Particle Beam') {
          // A beam contains separate sprites. Approximate its cross section
          // with a deterministic disk until the game trajectory is known.
          const phase = (j+.5)/count
          const angle = j*2.39996+i+(part.number(120) === 1 ? elapsed : 0)
          const radius = Math.sqrt(phase)*.5
          x = Math.cos(angle)*radius*scalar(128)
          y = Math.sin(angle)*radius*scalar(132)
          z = elapsed*scalar(136)
          w *= .5
          h *= .5
        } else if (/Beam|Bolt/.test(kind)) h = .95
        const color = part.rgba.map((c,k) => emitter ? clamp(c/255+(scalar(124+k*8)-c/255)*progress,0,1) : c/255)
        color[3] *= fade*(random ? 1-progress : 1)
        if (stage?.flight && (kind==='Particle Beam' || kind==='PlaneBeam')) {
          const sample = beamSample(j,count,stage.x)
          if (sample===undefined) continue
          // Preview transverse spread as a percentage of the four-unit path.
          const spread = x*.04
          y *= .04
          const drift = kind==='Particle Beam' ? z : 0
          x = clamp(sample+drift,-2,stage.x)
          z = spread
        } else if (stage) {
          x += emitter || random ? stage.position(born*1000) : stage.x
        }
        if (models) {
          renderer.instance(baseLayer+i,x,y,z,w*2,seed,age,color)
          continue
        }
        const rotation = value('Rotation (°/s)')*(kind === 'PlaneBeam' ? j+age : age)*Math.PI/180
        const uv = atlas(part,age*1000)
        renderer.draw(baseLayer+i,image,part.blend,color,uv,x,y,z,w,h,rotation,
          stage?.flight && kind==='PlaneBeam' ? 'crossSection' : 'sprite')
        if (moving && !(part.number(120)&255)) renderer.draw(baseLayer+i,image,part.blend,color,uv,x,y,z,w,h,-rotation)
      }
    }
    if(!stage)renderer.render(zoom)
  }
  return {draw,missing,loaded:Promise.all(loading)}
}

// The spell table has two references. Each elemental family has a cast and an impact file.
const spellStage=document.createElement('canvas')
spellStage.width=spellStage.height=512
export async function spellPreview(missile:number,impact:number,files:string[],canvas:HTMLCanvasElement){
  const paths=new Map(files.map(file=>[file.split('/').pop()!.toLowerCase(),file]))
  const ids=[impact>0?impact:-1,missile>=0?1000+missile:-1,impact>0?2000+impact:-1]
  const renderer=effectRenderer(spellStage,true)
  const hidden=new Set<number>()
  const stages=await Promise.all(ids.map(async(id,index)=>{
    const file=paths.get('e'+String(id).padStart(4,'0')+'.ed')
    if(!file)return
    try {
      const fx=parseEffect(new Uint8Array(await (await readBlob(file)).arrayBuffer()))
      const layers=particleLayers(fx,paths,renderer,index*512)
      await layers.loaded
      const hold=fx.parts.find(p=>p.kind==='MovingPlanes')?.value('Phase 1 (ms)') ?? 0
      const charge=Math.min(1000,Math.max(0,...fx.parts.map(p=>p.value('Phase 1 (ms)'))))
      return {layers,hold,charge,length:Math.max(1,...fx.parts.map(duration))}
    }catch{return}
  }))
  if(!stages.some(Boolean)){renderer.dispose();throw Error('Missing spell effects')}
  const ctx=canvas.getContext('2d')!
  const frame=shotTimeline(stages[0]?.charge??0,stages[1]?.length??0,stages[2]?.length??0,stages[1]?.hold??0)
  return {
    animated:true,timeline:frame,
    label:stages.map((s,i)=>s?['Charge','Flight','Impact'][i]:'').filter(Boolean).join(' · '),
    draw(yaw:number,pitch:number,zoom:number,elapsed=0){
      const shot=frame(elapsed)
      renderer.clear()
      stages.forEach((stage,i)=>{
        const pose=shot[i]
        if(stage && pose) stage.layers.draw(pose.clock,stage.length,1,hidden,pose)
      })
      renderer.render(zoom,{yaw,pitch})
      ctx.drawImage(spellStage,0,0,canvas.width,canvas.height)
    },
    dispose:renderer.dispose
  }
}

// A single offscreen renderer serves the visible rows. No animation loop or
// camera listeners are needed for these snapshots.
let still:ReturnType<typeof effectRenderer> | undefined
let queue = Promise.resolve()
export function particleStill(canvas:HTMLCanvasElement,path:string,paths:Map<string,string>) {
  const job = queue.then(async () => {
    const effect = parseEffect(new Uint8Array(await (await readBlob(path)).arrayBuffer()))
    const renderer = still ??= effectRenderer(stillCanvas,true)
    try {
      const layers = particleLayers(effect,paths,renderer)
      await layers.loaded
      const length = Math.max(1,...effect.parts.map(duration))
      const earliest = Math.min(...effect.parts.map(duration).filter(ms => ms > 0))
      const time = Math.min(500,earliest*.65,length*.4)
      canvas.width = canvas.height = 192
      const output = canvas.getContext('2d')!
      const hidden = new Set<number>()
      // Retry sparse frames after spawn and during the fade. A distant
      // beam may also dwarf the central effect, so try a closer crop last.
      let best = 0
      const frames = [[time,1],[length*.72,1],[length*.12,1],[length*.47,1],[time,3],[time,8]]
      if (effect.parts.length === 1 && effect.parts[0].kind === 'ParticleEmitter') {
        const rate = effect.parts[0].value('Spawn rate')
        if (rate > 0) {
          const first = Math.min(length,1750/rate)
          frames.push([first,1],[first,3])
        }
      }
      for (const [at,zoom] of frames) {
        layers.draw(at,length,zoom,hidden)
        const pixels = sample.getContext('2d',{willReadFrequently:true})!
        pixels.drawImage(stillCanvas,0,0)
        const data = pixels.getImageData(0,0,192,192).data
        let score = 0
        for (let i=0;i<data.length;i+=4) {
          const delta = Math.max(Math.abs(data[i]-37),Math.abs(data[i+1]-37),Math.abs(data[i+2]-37))
          if (delta > 4) score += Math.min(1,delta/40)
        }
        if (score > best) {
          output.drawImage(stillCanvas,0,0)
          best = score
        }
        if (score >= 360) break
      }
      return best > 0
    } finally { renderer.dispose() }
  })
  queue = job.then(() => {},() => {})
  return job
}
const sample = document.createElement('canvas')
sample.width = sample.height = 192
const stillCanvas = document.createElement('canvas')
stillCanvas.width = stillCanvas.height = 192
