// Experimental reader. Keep the legacy signed parent field verbatim.
export function readAnimation(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (view.byteLength < 12) throw new RangeError('Truncated SKA header')
  const keyFrameCount = view.getUint32(0, true)
  if (keyFrameCount > Math.floor((view.byteLength - 12) / 36)) {
    throw new RangeError('Truncated SKA keyframes')
  }
  let offset = 12
  function float() {
    const value = view.getFloat32(offset, true)
    offset += 4
    return value
  }
  const keyFrames = Array.from({ length: keyFrameCount }, () => {
    const rotation = [float(), float(), float(), float()]
    const position = [float(), float(), float()]
    const time = float()
    const parent = view.getInt32(offset, true)
    offset += 4
    return { rotation, position, time, parent }
  })
  return { keyFrameCount, flags: view.getInt32(4, true), duration: view.getFloat32(8, true), keyFrames }
}
