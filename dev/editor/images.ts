import { textureCheck } from '../texture'
import { t } from './locale'
import { download, readBlob, savePair } from 'virtual:zanzarah'

export const isImage = (path:string) => /\.(bmp|png|jpe?g|webp|gif|dds)$/i.test(path)

// Uncompressed bottom-up BGR with DWORD-aligned scanlines.
function bitmap({data,width,height}:ImageData, mask:boolean) {
  const stride = 4*Math.ceil(width*3/4)
  const bytes = new Uint8Array(54+stride*height)
  const header = new DataView(bytes.buffer)
  header.setUint16(0,0x4d42,true)
  header.setUint32(2,bytes.length,true)
  header.setUint32(10,54,true)
  header.setUint32(14,40,true)
  header.setUint32(18,width,true)
  header.setUint32(22,height,true)
  header.setUint16(26,1,true)
  header.setUint16(28,24,true)
  header.setUint32(34,stride*height,true)
  for (let y=0;y<height;y++) {
    let dst = 54+(height-y-1)*stride
    for (let x=0;x<width;x++) {
      const src = (y*width+x)*4
      for (let c=2;c>=0;c--) bytes[dst++] = data[src+(mask ? 3 : c)]
    }
  }
  return bytes
}

export async function convert(path:string,format:string) {
  const base = path.split('/').pop()!.replace(/\.[^.]+$/,'').replace(/[^a-zA-Z0-9_-]/g,'_') || 'texture'
  const source = await imageBitmap(path)
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  try {
    if (source.width*source.height > 16777216) throw Error(t('Image exceeds 16 megapixels'))
    canvas.width = source.width
    canvas.height = source.height
    ctx.drawImage(source,0,0)
  } finally { source.close() }
  if (format === 'bmp' || format === 'pair') {
    const pixels = ctx.getImageData(0,0,canvas.width,canvas.height)
    const rgb = bitmap(pixels,false)
    if (format === 'pair') return savePair('',base,bitmap(pixels,true),rgb)
    download(new Blob([rgb],{type:'image/bmp'}),base + '.bmp')
    return
  }
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve,'image/'+format,.95))
  if (!blob || blob.type !== 'image/'+format) throw Error(t('Unsupported output format'))
  download(blob,base+'.'+format)
}

export async function inspectTexture(path:string) {
  try {
    const blob = await readBlob(path)
    return textureCheck(path,new Uint8Array(await blob.slice(0,128).arrayBuffer()),blob.size)
  } catch { return {error:'Cannot read texture'} }
}

// Retail DDS files store the largest mip first, as little-endian ARGB8888.
export async function imageBitmap(path:string) {
  const blob = await readBlob(path)
  if (!/\.(dds|bmp)$/i.test(path)) return createImageBitmap(blob)
  const header = new Uint8Array(await blob.slice(0,128).arrayBuffer())
  const {width,height,error,unsupportedDDS} = textureCheck(path,header,blob.size)
  if (error) throw Error(t(error))
  if (width && height && width*height>16777216) throw Error(t('Image exceeds 16 megapixels'))
  if (!/\.dds$/i.test(path)) return createImageBitmap(blob)
  if (!width || !height || unsupportedDDS) throw Error(t('Unsupported DDS format'))
  const size = width*height*4
  const pixels = new Uint8ClampedArray(await blob.slice(128,128+size).arrayBuffer())
  const opaque = !header[107]
  for (let i=0;i<size;i+=4) {
    const blue = pixels[i]
    pixels[i] = pixels[i+2]
    pixels[i+2] = blue
    if (opaque) pixels[i+3] = 255
  }
  return createImageBitmap(new ImageData(pixels,width,height))
}

export async function modelTexture(file:string) {
  const image = await imageBitmap(file)
  try { return await createImageBitmap(image,{imageOrientation:'flipY'}) }
  finally { image.close() }
}

