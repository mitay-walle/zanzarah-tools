// Little-endian ED combiner layouts. Field offsets relative to each payload.
// Reference: https://github.com/Helco/zzio/tree/master/zzio/effect/parts
const layouts:Record<string,number[]> = {
  // resource, color, name, width, height, rotation, count, tile ID, tile width, tile height
  MovingPlanes:[32,77,81,8,12,24,-1,64,68,72],
  RandomPlanes:[68,120,124,44,48,28,12,100,112,116],
  Models:[40,73,77,-1,-1,8],
  BeamStar:[21,77,81,12,-1,68],
  'Particle Beam':[32,84,88,20,24,-1,8,64,76,80],
  ElectricBolt:[16,68,72,12,-1,-1,-1,48,52,56],
  PlaneBeam:[36,80,84,20,24,32,12,68,72,76],
  Sparks:[16,61,65,8,12,-1,112,48,52,56],
  ParticleCollector:[20,72,76,12,16,-1,0,68,52,56],
  ParticleEmitter:[208,-1,57,112,-1,-1,100,248,240,244],
  Sound:[17,-1,49],
}
export function parseEffect(bytes:Uint8Array) {
  const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const decoder = new TextDecoder('windows-1252')
  let pos = 0
  function uint() {
    pos += 4
    return view.getUint32(pos-4,true)
  }
  function text(at:number,length:number) {
    return decoder.decode(bytes.subarray(at,at+length)).split('\0')[0].trim()
  }
  function layer(kind:string,size:number,start:number) {
    const [resource,color,name,width,height,rotation,count,tile,tw,th] = layouts[kind] ?? []
    const fields = new Map<string,{offset:number;integer:boolean}>()
    function add(label:string,offset:number,integer=false) {
      if (offset >= 0 && offset+4 <= size) fields.set(label,{offset:start+offset,integer})
    }
    if (kind !== 'Sound' && kind !== 'ParticleCollector' && name !== undefined) {
      add('Phase 1 (ms)',0,true)
      // Some retail PlaneBeam payloads contain the debug fill pattern.
      if (kind !== 'PlaneBeam' || view.getUint32(start+4,true) !== 0xcccccccc) add('Phase 2 (ms)',4,true)
    }
    add('Width',width)
    add('Height',height)
    add('Rotation (°/s)',rotation)
    add(['RandomPlanes','ParticleEmitter','Sparks'].includes(kind) ? 'Spawn rate' : 'Count',count,true)
    add('Tile',tile,true)
    if (kind === 'Models') {
      add('Scale speed X',24)
      add('Scale speed Y',28)
      add('Scale speed Z',32)
    }
    if (kind === 'RandomPlanes') add('Life (ms)',52,true)
    const animation:Record<string,[number,number]> = {
      RandomPlanes:[104,108],ParticleEmitter:[252,256],'Particle Beam':[68,72],ParticleCollector:[64,60],
    }
    if (animation[kind]) {
      add('Frames',animation[kind][0],true)
      add('Tile duration (ms)',animation[kind][1],true)
    }
    if (kind === 'ParticleEmitter') {
      add('Lifetime',96)
      add('Speed',104)
      add('Gravity Y',184)
    }
    const value = (key:string,fallback=0) => {
      const field = fields.get(key)
      return field ? field.integer ? view.getUint32(field.offset,true) : view.getFloat32(field.offset,true) : fallback
    }
    const set = (key:string,next:number) => {
      const field = fields.get(key)!
      if (field.integer) view.setUint32(field.offset,next,true)
      else view.setFloat32(field.offset,next,true)
    }
    const str = (offset:number) => offset >= 0 && offset+32 <= size ? text(start+offset,32) : ''
    const number = (offset:number) => offset >= 0 && offset+4 <= size ? view.getUint32(start+offset,true) : 0
    const rgba = kind === 'ParticleEmitter' ? [120,128,136,144].map(i => Math.round(view.getFloat32(start+i,true)*255))
      : color >= 0 && color+4 <= size ? [...bytes.subarray(start+color,start+color+4)] : [255,255,255,255]
    const blendAt:Record<string,number> = {MovingPlanes:128,RandomPlanes:168,Models:124,BeamStar:124,
      'Particle Beam':152,PlaneBeam:116,ParticleEmitter:288}
    const scalar = (offset:number) => offset+4 <= size ? view.getFloat32(start+offset,true) : 0
    return {kind,name:str(name),resource:str(resource),rgba,fields,value,set,tw:number(tw),th:number(th),
      blend:number(blendAt[kind]),scalar,number}

  }
  const parts:ReturnType<typeof layer>[] = []
  let description = ''
  while (pos < bytes.length) {
    const length = uint()
    if (length < 3 || length > 128 || pos+length > bytes.length) throw Error('Invalid ED section')
    const section = text(pos,length)
    pos += length
    if (pos === length+4 && section !== '[Effect Combiner]') throw Error('Invalid ED signature')
    if (section === '[Effect Combiner]') continue
    if (section === '[EOF]') return {description,parts,bytes}
    if (section === '[Effect_Combiner_Description]') { description = text(pos,32); pos += 32 }
    else if (section === '[Effect_Combiner_Parameter]') pos += 5
    else if (section === '[Effect_Combiner_Form]') pos += 36
    else if (section === '[Effect_Combiner_Position]') pos += 24
    else {
      const size = uint()
      if (pos+size > bytes.length || size < 84 || parts.length >= 512) throw Error('Invalid ED payload')
      parts.push(layer(section.slice(1,-1),size,pos))
      pos += size
    }
  }
  throw Error('Missing ED terminator')
}

export type EffectLayer = ReturnType<typeof parseEffect>['parts'][number]

export function emitsModels(part:EffectLayer) {
  return part.kind === 'ParticleEmitter' && part.number(204) === 2
}

// Scale speed is a vector. The signed minSize at 116 is not a world radius.
// Approximate growth during phase one, holding the final size through the fade.
export function modelPose(part:EffectLayer,time:number) {
  const hold = part.value('Phase 1 (ms)')
  const fade = part.value('Phase 2 (ms)')
  const seconds = Math.max(0,Math.min(time,hold))/1000
  const scale = ['X','Y','Z'].map(axis => Math.max(0,1+seconds*part.value('Scale speed '+axis)))
  const opacity = time < hold ? 1 : fade ? Math.max(0,1-(time-hold)/fade) : 0
  return {scale,opacity,axis:[part.scalar(12),part.scalar(16),part.scalar(20)],
    angle:part.value('Rotation (°/s)')*time*Math.PI/180000}
}

export function atlas(part:EffectLayer,ageMs:number) {
  const count = Math.max(1,part.value('Frames',1))
  const interval = part.value('Tile duration (ms)')
  const index = part.value('Tile') + (interval ? Math.floor(ageMs/interval)%count : 0)
  const w = (part.tw || 256)/256, h = (part.th || 256)/256
  const columns = Math.max(1,Math.floor(1/w))
  return [(index%columns)*w,Math.floor(index/columns)*h,w,h]
}

export function duration(part:EffectLayer) {
  const phases = part.value('Phase 1 (ms)')+part.value('Phase 2 (ms)')
  // Constant emitters can have zero-length phases or a spawn interval
  // longer than both phases. Give the preview one full particle lifetime.
  if (part.kind === 'ParticleEmitter' && part.number(276) === 0 && part.value('Spawn rate')) {
    return Math.max(phases,Math.min(60000,1000*(part.value('Lifetime')+1/part.value('Spawn rate'))))
  }
  return phases+
    (part.kind === 'RandomPlanes' ? part.value('Life (ms)')+part.number(56) : 0)
}

export function effectKind(kind:string) {
  return kind.replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/^./,letter => letter.toUpperCase())
}

export function layerName(part:{kind:string;name:string}) {
  const clean = part.name.replace(/[_-]+/g,' ').replace(/([a-z])([A-Z0-9])/g,'$1 $2').trim()
    .replace(/^movining planes/i,'Moving planes').replace(/^sound effect$/i,'Sound')
    .replace(/^(pb|particle b)\b/i,'Particle beam').replace(/^mp(?= |$)/i,'Moving planes')
    .replace(/\b([sml])$/i,(_,size:string) => ({s:'small',m:'medium',l:'large'})[size.toLowerCase()]!)
  if (!clean || clean.toLowerCase() === effectKind(part.kind).toLowerCase()) return ''
  return clean.replace(/^./,letter => letter.toUpperCase())
}

// Keep the original file name as identity. This is a summary of author-provided layer names.
export function effectSummary(bytes:Uint8Array) {
  try {
    const {parts} = parseEffect(bytes)
    const visual = parts.filter(part => part.kind !== 'Sound')
    const names = [...new Set(visual.map(layerName).filter(Boolean))]
    const types = [...new Set((visual.length ? visual : parts).map(part => effectKind(part.kind)))]
    return {names,types}
  } catch { return undefined }
}
