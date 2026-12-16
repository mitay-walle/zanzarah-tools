export type TextureCheck = {width?:number;height?:number;bits?:number;error?:string;unsupportedDDS?:boolean}

export function textureCheck(path:string,bytes:Uint8Array,size:number):TextureCheck {
  const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const u = (at:number) => view.getUint32(at,true)
  const short = (at:number) => view.getUint16(at,true)
  const dds = /\.dds$/i.test(path)
  if (bytes.length < (dds ? 128 : 18) || (dds ? u(0)!==0x20534444 : short(0)!==0x4d42)) {
    return {error:'Invalid image signature or truncated header'}
  }
  if (dds && (u(4)!==124 || u(76)!==32)) return {error:'Invalid DDS header'}
  if (!dds && u(14)<40) return {}
  if (!dds && bytes.length<54) return {error:'Invalid image signature or truncated header'}
  const width = dds ? u(16) : view.getInt32(18,true)
  const height = dds ? u(12) : Math.abs(view.getInt32(22,true))
  const bits = dds ? u(88) : short(28)
  const result:TextureCheck = {width,height,bits}
  if (width<=0 || !height) result.error = 'Invalid texture dimensions'
  else if (!dds && (short(26)!==1 || u(10)<14+u(14) || u(10)>=size)) result.error = 'Invalid BMP pixel offset or planes'
  else if (dds && (u(84) || bits!==32 || u(92)!==0xff0000 || u(96)!==0xff00 || u(100)!==255 ||
    (u(104)!==0xff000000 && u(104)!==0) || ((u(8)&8) && u(20)!==width*4))) result.unsupportedDDS = true
  else if (!dds && (u(30)!==0 || ![8,24,32].includes(bits))) return result
  else if (size < (dds ? 128 : u(10)) + Math.ceil(width*bits/32)*4*height) result.error = 'Truncated texture pixels'
  return result
}
