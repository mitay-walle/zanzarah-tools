// The table links effects but supplies no launch velocity. Use the leading
// flash's hold time as a preview flight time, then let every layer decay.
export function shotTimeline(charge:number, flight:number, hit:number, hold:number) {
  const arrival = Math.min(flight,hold || 200)
  const period = charge+Math.max(1,flight,arrival+hit)
  const frame = (elapsed:number) => {
    const time = elapsed%period-charge
    return [time+charge,time,time-arrival].map((clock,i) => {
      if (clock < 0 || clock >= [charge,flight,hit][i]) return
      const position = (ms:number) => i===0 ? -2 : i===2 ? 2 :
        -2+4*Math.max(0,Math.min(1,ms/arrival))
      return {clock,position,flight:i===1,x:position(clock)}
    })
  }
  return Object.assign(frame,{period,release:charge,arrival:charge+arrival})
}

// Keep the textured core visible on short preview paths. With a 9–15 unit
// texture on a four-unit shot, sampling from V=0 only showed its dark edge.
export function beamUV(span:number,range:number,shift:number) {
  const repeats=span/Math.max(.001,Math.min(4,Math.abs(range)))
  return [0,shift+repeats,1,-repeats]
}

// A fixed sample belongs to a position on the whole shot. Reveal it only
// after the leading edge passes it, including when playback skips frames.
export function beamSample(index:number,count:number,head:number) {
  const x = -2+4*(index+.5)/count
  return x<=head ? x : undefined
}
