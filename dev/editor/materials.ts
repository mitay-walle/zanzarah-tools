import { previewLoadedModel } from 'virtual:zanzarah'
import { edit, type Entity } from './history'
import { describe, option, t } from './locale'
import { suggestions } from './shader-help'
import { node } from './ui'

interface Surface {
  name:string
  alphaTextureName?:string
  color:{getHexString():string;set(value:string):void}
  wireframe:boolean
  editorUnlit?:boolean
  alphaTest:number
  opacity:number
  transparent:boolean
  depthWrite:boolean
  needsUpdate:boolean
}

interface Model {
  model?:{traverse(visit:(object:{material?:{materials?:Surface[]}})=>void):void}
}

function surfaces(el:Entity) {
  const components = el.components as Record<string,Model>
  const model = (components['dff-model'] ?? components['bsp-model'])?.model
  const slots = new Set<Surface>()
  model?.traverse(object => {
    for (const material of object.material?.materials ?? []) slots.add(material)
  })
  return [...slots]
}

export function materials(el:Entity,host:HTMLElement) {
  const slots = surfaces(el)
  if (!slots.length) return false
  const components = el.components as Record<string,Model>
  const model = (components['dff-model'] ?? components['bsp-model'])?.model
  const preview = node('details','asset-preview model-preview')
  preview.open = localStorage.getItem('zz.model-preview') !== 'closed'
  const canvas = node('canvas')
  canvas.width = canvas.height = 384
  preview.append(node('summary','','Preview'),canvas)
  function paint() {
    if (!preview.open || !preview.isConnected || !model) return
    previewLoadedModel(model,canvas)
  }
  preview.ontoggle = () => {
    localStorage.setItem('zz.model-preview',preview.open ? 'open' : 'closed')
    requestAnimationFrame(paint)
  }
  const shader = node('details','shader')
  shader.open = localStorage.getItem('zz.shader') === 'open'
  shader.ontoggle = () => localStorage.setItem('zz.shader',shader.open ? 'open' : 'closed')
  const panel = node('details','materials')
  panel.open = localStorage.getItem('zz.materials') !== 'closed'
  panel.ontoggle = () => localStorage.setItem('zz.materials',panel.open ? 'open' : 'closed')
  const select = node('select')
  describe(select,'Material')
  slots.forEach((slot,i) => select.add(new Option((i+1)+' · '+(slot.name || t('Material')),String(i))))
  const key = 'zz.material.'+(el.dataset.asset || slots[0].name)
  const saved = Number(localStorage.getItem(key))
  if (slots[saved]) select.selectedIndex = saved
  const fields = node('div')
  panel.append(node('summary','','Materials'),select,fields,node('small','hint','Material changes are preview only.'))
  host.append(panel,preview,shader)
  function show() {
    const index = select.selectedIndex
    const slot = slots[index]
    fields.replaceChildren()
    const field = (name:string,control:HTMLElement) => {
      const row = node('label','row',name)
      row.append(control)
      fields.append(row)
    }
    if (slot.alphaTextureName) field('Alpha texture',node('span','',slot.alphaTextureName))
    const color = node('input')
    color.type = 'color'
    color.value = '#'+slot.color.getHexString()
    field('Tint',color)
    const blend = node('select')
    blend.add(option('Opaque','opaque'))
    blend.add(option('Normal alpha','alpha'))
    blend.value = slot.transparent ? 'alpha' : 'opaque'
    field('Blend mode',blend)
    const opacity = node('input')
    opacity.type = 'range'
    opacity.min = '0'
    opacity.max = '1'
    opacity.step = '0.01'
    opacity.value = String(slot.opacity)
    field('Opacity',opacity)
    const mode = node('select')
    describe(mode,'Shader')
    mode.add(option('Original','original'))
    mode.add(option('Unlit','unlit'))
    mode.add(option('Wireframe','wireframe'))
    mode.value = slot.wireframe ? 'wireframe' : slot.editorUnlit ? 'unlit' : 'original'
    const cutoff = node('input')
    cutoff.type = 'range'
    cutoff.min = '0'
    cutoff.max = '1'
    cutoff.step = '0.01'
    cutoff.value = String(slot.alphaTest)
    const threshold = node('label','row','Alpha cutoff')
    const value = node('output','',cutoff.value)
    threshold.append(cutoff,value)
    describe(cutoff,'Alpha cutoff')
    cutoff.oninput = () => { value.value = cutoff.value }
    shader.replaceChildren(node('summary','','Shader'),mode,threshold)
    const before = {color:color.value,opacity:slot.opacity,transparent:slot.transparent,depthWrite:slot.depthWrite,
      mode:mode.value,cutoff:slot.alphaTest}
    const change = () => {
      const transparent = blend.value === 'alpha'
      const next = {color:color.value,opacity:opacity.valueAsNumber,transparent,depthWrite:!transparent,mode:mode.value,cutoff:cutoff.valueAsNumber}
      edit(el,next.mode !== before.mode || next.cutoff !== before.cutoff ? 'Shader' : 'Material',before,next,(target,value) => {
        function apply() {
          const material = surfaces(target)[index]
          if (!material) return
          material.color.set(value.color)
          material.opacity = value.opacity
          material.transparent = value.transparent
          material.depthWrite = value.depthWrite
          material.wireframe = value.mode === 'wireframe'
          material.editorUnlit = value.mode === 'unlit'
          material.alphaTest = value.cutoff
          material.needsUpdate = true
        }
        if (surfaces(target).length) apply()
        else target.addEventListener('model-loaded',apply,{once:true})
      })
    }
    const kind = components['bsp-model'] ? 'BSP' : 'DFF'
    const choices = suggestions(slot.alphaTextureName ? 'Alpha' : kind,{
      mode:mode.value,blend:blend.value,opacity:slot.opacity,cutoff:slot.alphaTest
    })
    const filter = node('input')
    filter.type = 'search'
    filter.placeholder = kind+' · '+t('Shader examples')
    filter.setAttribute('aria-label',t('Shader examples'))
    const matches = node('select')
    matches.setAttribute('aria-label',t('Suggestions'))
    const help = node('p','hint')
    const values = node('code')
    const use = node('button','','Preview')
    function explain() {
      const current = choices[Number(matches.value)]
      use.disabled = !matches.options.length
      if (use.disabled) {
        help.textContent = t('No matches')
        values.textContent = ''
        return
      }
      const v = current.value
      help.textContent = t(current.help)
      values.textContent = [v.mode,v.blend,t('Opacity')+' '+v.opacity,t('Alpha cutoff')+' '+v.cutoff].join(' · ')
    }
    function suggest() {
      matches.replaceChildren()
      choices.forEach((choice,i)=>{
        const label = choice.target+' · '+t(choice.label)
        if ([label,choice.label,t(choice.help),choice.value.mode,choice.value.blend].join(' ').toLowerCase().includes(filter.value.trim().toLowerCase()))
          matches.add(new Option(label,String(i)))
      })
      explain()
    }
    matches.onchange = explain
    filter.oninput = suggest
    filter.onkeydown = e=>{
      if (e.key==='Enter') use.click()
      if (e.key==='ArrowDown' || e.key==='ArrowUp') {
        e.preventDefault()
        matches.selectedIndex = Math.max(0,Math.min(matches.length-1,matches.selectedIndex+(e.key==='ArrowDown'?1:-1)))
        explain()
      }
    }
    use.onclick = ()=>{
      const v = choices[Number(matches.value)].value
      mode.value = v.mode
      blend.value = v.blend
      opacity.valueAsNumber = v.opacity
      cutoff.valueAsNumber = v.cutoff
      value.value = cutoff.value
      change()
    }
    suggest()
    shader.append(filter,matches,help,values,node('br'),use,node('small','hint','Material changes are preview only.'))
    mode.onchange = cutoff.onchange = color.onchange = blend.onchange = change
    opacity.onchange = () => {
      if (opacity.valueAsNumber < 1) blend.value = 'alpha'
      change()
    }
  }
  select.onchange = () => { localStorage.setItem(key,select.value); show() }
  show()
  return true
}
