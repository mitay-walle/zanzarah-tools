import { gridButton } from './navigation'
import { effectRenderer, particleLayers } from './effect-renderer'
import { duration, effectKind, emitsModels, layerName, parseEffect } from '../effects'
import { Download, Eye, EyeOff, Focus, Layers, VolumeX, Pause, Play, RotateCcw } from 'lucide'
import { readBlob, download } from 'virtual:zanzarah'
import { history } from './history'
import { describe, option, t } from './locale'
import { button, icon, node } from './ui'

type Effect = ReturnType<typeof parseEffect>

export function effectEditor(report:(message:string)=>void,showInspector:(path:string)=>void) {
  const opened = new Map<string,Effect>()
  const stage = node('canvas')
  let viewport:ReturnType<typeof effectRenderer> | undefined
  let reference = ''
  let magnification = '1'
  let revision = 0
  let cleanup = () => {}
  let current: {path:string; fields:HTMLElement; save:HTMLButtonElement; tree:(list:HTMLElement,query:string)=>void; translate:()=>void; refresh:()=>void} | undefined
  function inspector(path:string) {
    if (current?.path !== path) return
    current.translate()
    return current.fields
  }
  function close() {
    revision++
    cleanup()
    cleanup = () => {}
    current = undefined
  }
  function reset() { close(); opened.clear(); reference = '' }
  async function load(path:string,files:string[]) {
    close()
    const id = revision
    const effect = opened.get(path) ?? parseEffect(new Uint8Array(await (await readBlob(path)).arrayBuffer()))
    if (revision !== id) return
    opened.set(path,effect)
    const panel = node('section','effect-editor')
    const toolbar = node('div','effect-bar')
    const renderer = viewport ??= effectRenderer(stage)
    describe(stage,'Particles')
    stage.className = 'particle-viewport'
    const fields = node('div','effect-fields')
    const parameters = node('div','effect-parameters')
    const caption = node('strong')
    const model = node('select')
    describe(model,'Reference model')
    model.add(option('No reference model',''))
    const paths = new Map(files.map(file => [file.split('/').pop()!.toLowerCase(),file]))
    for (const file of files) if (/\.dff$/i.test(file)) model.add(new Option(file.split('/').pop(),file))
    const setReference = () => {
      reference = model.value
      renderer.setModel(-1,reference).catch(error => report(String(error)))
    }
    model.onchange = setReference
    if (reference && files.includes(reference)) {
      model.value = reference
      setReference()
    }
    const status = node('small','hint','Approximate preview · sound muted')
    const {draw,missing} = particleLayers(effect,paths,renderer)
    let index = Math.max(0,effect.parts.findIndex(part => part.kind !== 'Sound'))
    const selectionKey = 'zz.layer.'+path
    const savedLayer = Number(localStorage.getItem(selectionKey) ?? -1)
    if (effect.parts[savedLayer]) index = savedLayer
    function label(i:number) {
      const part = effect.parts[i]
      const name = layerName(part)
      return (i+1)+'. '+(name ? name+' · ' : '')+t(effectKind(part.kind))
    }
    function translate() { caption.textContent = effect.parts[index] ? label(index) : t('Particles') }
    function tree(list:HTMLElement,query:string) {
      list.replaceChildren(node('strong','particle-root',path.split('/').pop()))
      const picks:HTMLButtonElement[] = []
      effect.parts.forEach((part,i) => {
        const title = label(i)
        if (!title.toLowerCase().includes(query)) return
        const row = node('div','tree-row particle-layer')
        const sound = part.kind === 'Sound'
        const pick = button(title,sound ? VolumeX : Layers,() => {
          index = i
          localStorage.setItem(selectionKey,String(i))
          controls()
          showInspector(path)
          for (const item of picks) item.parentElement?.setAttribute('aria-selected',String(item === pick))
          pick.focus()
        })
        pick.className = 'pick'
        pick.append(node('span','',title))
        pick.removeAttribute('title')
        pick.onkeydown = event => {
          if (!['ArrowUp','ArrowDown'].includes(event.key)) return
          event.preventDefault()
          event.stopPropagation()
          picks[picks.indexOf(pick)+(event.key === 'ArrowUp' ? -1 : 1)]?.click()
        }
        picks.push(pick)
        row.setAttribute('aria-selected',String(i === index))
        row.append(pick)
        if (!sound) {
          const eye = button('Hide object',Eye,() => {
            if (!hidden.delete(i)) hidden.add(i)
            updateEye()
          })
          function updateEye() {
            describe(eye,hidden.has(i) ? 'Show object' : 'Hide object')
            eye.replaceChildren(icon(hidden.has(i) ? EyeOff : Eye))
          }
          updateEye()
          row.append(eye)
        }
        list.append(row)
      })
      if (!picks.length) list.append(node('div','empty','No matches'))
    }
    let playing = true
    let time = 0
    const slider = node('input')
    slider.type = 'range'
    slider.min = '0'
    slider.step = '1'
    describe(slider,'Particle time')
    const clock = node('output')
    const play = button('Pause',Pause,() => setPlaying(!playing))
    function setPlaying(active:boolean) {
      playing = active
      describe(play,active ? 'Pause' : 'Play')
      play.replaceChildren(icon(active ? Pause : Play))
    }
    slider.oninput = () => { setPlaying(false); time = Number(slider.value) }
    const hidden = new Set<number>()
    function controls() {
      translate()
      const part = effect.parts[index]
      if (!part) return
      parameters.replaceChildren()
      if (part.resource) {
        const resource = node('div','row hint',part.kind === 'Sound' ? 'Sound' : part.kind === 'Models' || emitsModels(part) ? 'Model' : 'Texture')
        resource.append(node('span','',part.resource))
        if (part.kind === 'Sound') parameters.append(resource)
        else {
          const material = node('details','materials')
          material.open = localStorage.getItem('zz.particle-material') !== 'closed'
          material.ontoggle = () => localStorage.setItem('zz.particle-material',material.open ? 'open' : 'closed')
          const mode = node('div','row','Blend mode')
          mode.append(node('span','',['Additive alpha','Normal alpha','Additive'][part.blend] ?? String(part.blend)))
          const example = ['Glow · alpha controls added light','Smoke · alpha blends with the background','Spark · overlapping sprites add light'][part.blend]
          material.append(node('summary','','Material'),resource,mode)
          if (example) material.append(node('small','hint',example))
          parameters.append(material)
        }
      }
      const labels:Record<string,string> = {
        'Tile':'First tile','Frames':'Frame count','Tile duration (ms)':'Frame time (ms)',
        'Lifetime':'Lifetime (s)','Life (ms)':'Lifetime (ms)',
      }
      if (part.kind === 'MovingPlanes') {
        labels['Phase 1 (ms)'] = 'Hold (ms)'
        labels['Phase 2 (ms)'] = 'Fade (ms)'
      }
      if (part.kind === 'ParticleEmitter') {
        labels.Width = 'Particle size'
        labels.Speed = 'Initial speed'
        if (part.number(276) === 2) {
          labels['Phase 1 (ms)'] = 'Emission (ms)'
          labels['Phase 2 (ms)'] = 'Fade (ms)'
        }
      }
      for (const [key,field] of part.fields) {
        const caption = labels[key] ?? key
        const input = node('input')
        input.type = 'number'
        input.step = field.integer ? '1' : 'any'
        if (field.integer) { input.min = '0'; input.max = '4294967295' }
        describe(input,caption)
        input.value = String(Number(part.value(key).toPrecision(7)))
        input.onchange = () => {
          const before = part.value(key)
          const next = input.valueAsNumber
          if (!input.checkValidity() || !Number.isFinite(Math.fround(next))) { input.value = String(before); return }
          const apply = (value:number) => {
            part.set(key,value)
            if (current?.path === path && opened.get(path) === effect) current.refresh()
          }
          part.set(key,next)
          history.record({label:caption,undo:() => apply(before),redo:() => apply(next)})
        }
        const label = node('label','row',caption)
        label.append(input)
        parameters.append(label)
      }
    }
    const save = button('Export ED',Download,() => {
      download(new Blob([effect.bytes.slice()]),path.split('/').pop()!)
    },true)
    const speed = node('select')
    describe(speed,'Playback speed')
    for (const rate of [.25,.5,1,2,4]) speed.add(new Option(rate+'×',String(rate)))
    speed.value = '1'
    const zoom = node('input')
    describe(zoom,'Preview zoom')
    zoom.type = 'range'
    zoom.min = '0.1'
    zoom.max = '3'
    zoom.step = '0.05'
    zoom.value = magnification
    zoom.oninput = () => { magnification = zoom.value }
    const resetCamera = button('Reset particle camera',Focus,() => {
      renderer.reset()
      magnification = zoom.value = '1'
    })
    controls()
    toolbar.append(play,button('Restart',RotateCcw,() => { time = 0; setPlaying(true) }),speed,slider,clock,gridButton(),resetCamera)
    const preview = node('details','effect-settings')
    preview.open = localStorage.getItem('zz.effect-settings') === 'true'
    preview.ontoggle = () => localStorage.setItem('zz.effect-settings',String(preview.open))
    const zoomLabel = node('label','row','Preview zoom')
    zoomLabel.append(zoom)
    preview.append(node('summary','','Preview settings'),model,zoomLabel,status)
    const heading = node('div','row')
    heading.append(caption,save)
    fields.append(heading,parameters,preview)
    current = {path,fields,save,tree,translate,refresh:controls}
    panel.append(stage,toolbar)
    let last = performance.now()
    let animation = 0
    function frame(now:number) {
      animation = requestAnimationFrame(frame)
      const delta = now-last
      last = now
      if (!stage.isConnected || !stage.clientWidth) return
      const length = Math.max(1,...effect.parts.map(duration))
      if (playing) time = (time+delta*Number(speed.value))%length
      slider.max = String(length)
      slider.value = String(time)
      clock.value = (time/1000).toFixed(2)+' s'
      draw(time,length,Number(zoom.value),hidden)
      if (missing.size) status.textContent = t('Missing preview assets')+' · '+[...missing].join(', ')
    }
    animation = requestAnimationFrame(frame)
    cleanup = () => { cancelAnimationFrame(animation); renderer.dispose(); fields.remove(); panel.remove() }
    return panel
  }
  return {load,close,reset,inspector,save:() => current?.save.click(), hierarchy:() => current?.tree}
}
