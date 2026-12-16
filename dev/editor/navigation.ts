import { Grid3x3 } from 'lucide'
import { button } from './ui'
import type { Vector } from './history'

interface Point extends Vector {
  set(x:number,y:number,z:number):void
}
export interface Navigation {
  object:{position:Point}
  target:Point
  enabled:boolean
  mouseButtons:{PAN:number; ZOOM:number}
  update():void
}

let showGrid = localStorage.getItem('zz.grid') !== 'off'
export function gridVisible() { return showGrid }
export function gridButton() {
  const toggle = button('Grid',Grid3x3,() => {
    showGrid = !showGrid
    localStorage.setItem('zz.grid',showGrid ? 'on' : 'off')
    for (const item of document.querySelectorAll('.grid-toggle')) item.setAttribute('aria-pressed',String(showGrid))
  })
  toggle.className = 'grid-toggle'
  toggle.setAttribute('aria-pressed',String(showGrid))
  return toggle
}

// Move the orbit target with the camera while flying. Releasing RMB
// returns control to OrbitControls without changing the viewing direction.
export function navigation(canvas:HTMLCanvasElement,orbit:Navigation,focus:()=>void,speed:number,signal?:AbortSignal) {
  const p = orbit.object.position
  const t = orbit.target
  const keys = new Set<string>()
  let pointer = -1
  let last = 0
  let animation = 0
  let boost = false
  canvas.tabIndex = -1
  orbit.mouseButtons.PAN = 1
  orbit.mouseButtons.ZOOM = 2
  function stop() {
    cancelAnimationFrame(animation)
    keys.clear()
    pointer = -1
    delete canvas.dataset.flying
    canvas.style.cursor = ''
  }
  function move(now:number) {
    if (!canvas.isConnected || !canvas.clientWidth || !orbit.enabled || pointer < 0) return stop()
    const step = Math.min(.05,(now-last)/1000)*speed*(boost ? 4 : 1)
    last = now
    const key = (code:string) => Number(keys.has('Key'+code))
    const forward = key('W')-key('S'), right = key('D')-key('A'), up = key('E')-key('Q')
    const x = t.x-p.x, y = t.y-p.y, z = t.z-p.z
    const distance = Math.hypot(x,y,z) || 1
    const horizontal = Math.hypot(x,z) || 1
    const amount = step/Math.max(1,Math.hypot(forward,right,up))
    const dx = (forward*x/distance-right*z/horizontal)*amount
    const dy = (forward*y/distance+up)*amount
    const dz = (forward*z/distance+right*x/horizontal)*amount
    p.set(p.x+dx,p.y+dy,p.z+dz)
    t.set(t.x+dx,t.y+dy,t.z+dz)
    orbit.update()
    animation = requestAnimationFrame(move)
  }
  canvas.addEventListener('pointerdown',event => {
    if (!orbit.enabled) return
    canvas.focus({preventScroll:true})
    if (event.button !== 2 || event.altKey || pointer >= 0) return
    event.preventDefault()
    pointer = event.pointerId
    canvas.setPointerCapture(pointer)
    canvas.dataset.flying = 'true'
    canvas.style.cursor = 'move'
    boost = event.shiftKey
    last = performance.now()
    animation = requestAnimationFrame(move)
  },{signal})
  canvas.addEventListener('pointermove',event => {
    if (event.pointerId !== pointer) return
    const x = t.x-p.x, y = t.y-p.y, z = t.z-p.z
    const radius = Math.hypot(x,y,z)
    const yaw = Math.atan2(x,-z)+event.movementX*.004
    const pitch = Math.max(-1.569,Math.min(1.569,Math.atan2(y,Math.hypot(x,z))-event.movementY*.004))
    const flat = radius*Math.cos(pitch)
    t.set(p.x+flat*Math.sin(yaw),p.y+radius*Math.sin(pitch),p.z-flat*Math.cos(yaw))
    orbit.update()
  },{signal})
  canvas.addEventListener('wheel',event => {
    if (pointer < 0) return
    event.stopImmediatePropagation()
    event.preventDefault()
    speed = Math.max(.02,Math.min(500,speed*Math.pow(1.25,-Math.sign(event.deltaY))))
  },{capture:true,passive:false,signal})
  canvas.addEventListener('keydown',event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (event.code === 'KeyF') focus()
    else if (event.code === 'Escape') stop()
    else if (pointer >= 0 && /^Key[WASDQE]$/.test(event.code)) keys.add(event.code)
    else { boost = event.shiftKey; return }
    boost = event.shiftKey
    event.preventDefault()
    event.stopPropagation()
  },{signal})
  canvas.addEventListener('keyup',event => { keys.delete(event.code); boost = event.shiftKey },{signal})
  canvas.addEventListener('lostpointercapture',stop,{signal})
  canvas.addEventListener('pointercancel',stop,{signal})
  canvas.addEventListener('blur',stop,{signal})
  window.addEventListener('blur',stop,{signal})
  signal?.addEventListener('abort',stop)
}
