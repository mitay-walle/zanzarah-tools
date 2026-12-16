// Version 0 stores offsets relative to the end of the variable-length index.
// Each indexed span includes four bytes before and after the asset payload.
export function packIndex(header:Uint8Array,total:number) {
  const view = new DataView(header.buffer,header.byteOffset,header.byteLength)
  let position = 0
  function uint() {
    position += 4
    return view.getUint32(position-4,true)
  }
  const version = uint()
  const count = uint()
  if (version || count > 100000) throw Error('Unsupported PAK index')
  const decoder = new TextDecoder('windows-1252')
  const entries = Array.from({length:count},() => {
    const length = uint()
    if (!length || length > 1024) throw Error('Invalid PAK entry')
    const path = decoder.decode(header.subarray(position,position+length)).replaceAll('\\','/').replace(/^\.\.\/resources\//i,'Resources/')
    position += length
    const offset = uint()
    const size = uint()-8
    if (!path.startsWith('Resources/') || /[:\0]/.test(path) || path.split('/').includes('..') || size <= 0) throw Error('Invalid PAK asset')
    return {path,offset,size}
  })
  for (const entry of entries) {
    entry.offset += position+4
    if (entry.offset+entry.size+4 > total) throw Error('Truncated PAK payload')
  }
  return entries
}
