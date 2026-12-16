export type Target = 'BSP' | 'DFF' | 'Alpha'
export interface Settings {mode:string;blend:string;opacity:number;cutoff:number}
export function suggestions(target:Target, initial:Settings) {
  const opaque = {mode:'original',blend:'opaque',opacity:1,cutoff:0}
  const masked = {...opaque,cutoff:0.5}
  const glass = {...opaque,blend:'alpha',opacity:0.45}
  const unlit = {...opaque,mode:'unlit'}
  const options = [
    {label:'World surface',target:'BSP',value:opaque,help:'Solid walls and terrain write depth and hide objects behind them.'},
    {label:'Actor texture',target:'DFF',value:{...initial,mode:'unlit'},help:'Inspect the model texture without lighting. Keep its current transparency.'},
    {label:'Cutout',target:'Alpha',value:masked,help:'Discard pixels below 50% alpha. Use for leaves and fences with a mask.'},
    {label:'Glass',target:'DFF',value:glass,help:'Blend at 45% opacity without writing depth. Overlapping surfaces may sort differently.'},
    {label:'Unlit surface',target:'BSP',value:unlit,help:'Compare the base texture with the lit world. This does not emit light.'},
    {label:'Wireframe',target:'Mesh',value:{...initial,mode:'wireframe'},help:'Inspect triangles and seams while keeping the current opacity.'}
  ]
  return options.sort((a,b)=>Number(b.target===target)-Number(a.target===target))
}
