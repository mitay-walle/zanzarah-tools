/// <reference types="node" />
import { createWorker, OEM, PSM } from 'tesseract.js'
import workerPath from 'tesseract.js/dist/worker.min.js?url'
import corePath from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url'
import { imageBitmap } from './images'

async function start() {
  const worker = await createWorker('eng+rus',OEM.LSTM_ONLY,{workerPath,corePath,langPath:'/ocr',cacheMethod:'none'})
  await worker.setParameters({tessedit_pageseg_mode:PSM.SPARSE_TEXT})
  return worker
}
let engine:ReturnType<typeof start> | undefined
export async function recognize(path:string) {
  const image = await imageBitmap(path)
  const canvas = document.createElement('canvas')
  try {
    if (image.width < 24 || image.height < 8) return ''
    const scale = Math.min(3,1024/Math.max(image.width,image.height))
    canvas.width = image.width*scale+24
    canvas.height = image.height*scale+24
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#777'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(image,12,12,canvas.width-24,canvas.height-24)
  } finally { image.close() }
  const worker = await (engine ??= start())
  const {data} = await worker.recognize(canvas)
  if (data.confidence < 68) return ''
  const letters = data.text.replace(/[^a-zа-яё]/gi,'').toLowerCase()
  if (letters.length >= 12 && /(?:abcde|qwerty|абвгд|йцуке)/.test(letters)) return 'font'
  return /[a-zа-яё]{3,}/i.test(data.text) ? 'UI' : ''
}
