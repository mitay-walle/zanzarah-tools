const steps = [
  7,8,9,10,11,12,13,14,16,17,19,21,23,25,28,31,34,37,41,45,50,55,60,66,73,80,88,97,
  107,118,130,143,157,173,190,209,230,253,279,307,337,371,408,449,494,544,598,658,
  724,796,876,963,1060,1166,1282,1411,1552,1707,1878,2066,2272,2499,2749,3024,3327,
  3660,4026,4428,4871,5358,5894,6484,7132,7845,8630,9493,10442,11487,12635,13899,
  15289,16818,18500,20350,22385,24623,27086,29794,32767
]
const adjust = [-1,-1,-1,-1,2,4,6,8]

// Chrome can play PCM directly. Expand Microsoft IMA blocks only for preview.
export function playableWav(source: ArrayBuffer) {
  const view = new DataView(source)
  const u32 = (at:number) => view.getUint32(at,true)
  const u16 = (at:number) => view.getUint16(at,true)
  if (source.byteLength < 12 || view.getUint32(0)!==0x52494646 || view.getUint32(8)!==0x57415645) return source
  let fmt=0, data=0, size=0, frames=0
  for(let at=12;at+8<=source.byteLength;){
    const length=u32(at+4), start=at+8
    if(start+length>source.byteLength) break
    switch(view.getUint32(at)){
      case 0x666d7420: if(length>=16) fmt=start; break // fmt
      case 0x66616374: if(length>=4) frames=u32(start); break // fact
      case 0x64617461: data=start; size=length; break // data
    }
    at=start+length+(length&1)
  }
  if(!fmt || u16(fmt)!==17) return source
  const channels=u16(fmt+2), rate=u32(fmt+4), block=u16(fmt+12), group=4*channels
  if(!data || !rate || channels<1 || channels>2 || block<group || block%group || u16(fmt+14)!==4)
    throw Error('Invalid IMA WAV')
  const count=(bytes:number)=>bytes<group ? 0 : 1+Math.floor((bytes-group)/group)*8
  const available=Math.floor(size/block)*count(block)+count(size%block)
  frames=Math.min(frames||available,available)
  const bytes=frames*channels*2
  if(!frames || bytes>256*1024*1024) throw Error('Invalid IMA WAV duration')
  const pcm=new DataView(new ArrayBuffer(44+bytes))
  pcm.setUint32(0,0x52494646)
  pcm.setUint32(4,36+bytes,true)
  pcm.setUint32(8,0x57415645)
  pcm.setUint32(12,0x666d7420)
  pcm.setUint32(16,16,true)
  pcm.setUint16(20,1,true)
  pcm.setUint16(22,channels,true)
  pcm.setUint32(24,rate,true)
  pcm.setUint32(28,rate*channels*2,true)
  pcm.setUint16(32,channels*2,true)
  pcm.setUint16(34,16,true)
  pcm.setUint32(36,0x64617461)
  pcm.setUint32(40,bytes,true)
  let frame=0
  for(let at=data;frame<frames;at+=block){
    const n=Math.min(frames-frame,count(Math.min(block,data+size-at)))
    for(let c=0;c<channels;c++){
      const header=at+4*c
      let value=view.getInt16(header,true), index=view.getUint8(header+2)
      if(index>88) throw Error('Invalid IMA WAV step')
      let dest=44+2*(frame*channels+c)
      pcm.setInt16(dest,value,true)
      // Eight samples per channel, low nibble first.
      for(let i=0;i<n-1;i++){
        const packed=view.getUint8(header+group*(1+(i>>3))+((i&7)>>1))
        const code=(packed>>((i&1)*4))&15
        const step=steps[index]
        const delta=(step>>3)+(code&1?step>>2:0)+(code&2?step>>1:0)+(code&4?step:0)
        value=Math.max(-32768,Math.min(32767,value+(code&8?-delta:delta)))
        index=Math.max(0,Math.min(88,index+adjust[code&7]))
        dest+=channels*2
        pcm.setInt16(dest,value,true)
      }
    }
    frame+=n
  }
  return pcm.buffer
}
