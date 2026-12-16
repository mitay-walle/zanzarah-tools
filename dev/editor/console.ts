import { Activity, Copy, Play, Trash2 } from 'lucide'
import { describe, option, t } from './locale'
import { button, node } from './ui'

function format(line:string) {
  const row = node('div','log-line')
  const stack:HTMLElement[] = [row]
  // eslint-disable-next-line no-control-regex -- ANSI SGR starts with the escape character.
  const pattern = /<\/?(?:b|i|u|color(?:=#[a-f0-9]{6}|=[a-z]+)?)>|\x1b\[[0-9;]*m/gi
  let offset = 0
  for (const match of line.matchAll(pattern)) {
    const parent = stack.at(-1)!
    parent.append(line.slice(offset,match.index))
    const token = match[0].toLowerCase()
    offset = match.index+token.length
    if (token.startsWith('</')) {
      if (stack.length > 1) stack.pop()
    } else if (token.startsWith('<')) {
      const span = node('span')
      if (token === '<b>') span.style.fontWeight = 'bold'
      if (token === '<i>') span.style.fontStyle = 'italic'
      if (token === '<u>') span.style.textDecoration = 'underline'
      if (token.startsWith('<color=')) span.style.color = token.slice(7,-1)
      parent.append(span)
      stack.push(span)
    } else {
      stack.splice(1)
      const span = node('span')
      for (const code of token.slice(2,-1).split(';').map(Number)) {
        if (code === 1) span.style.fontWeight = 'bold'
        if (code === 3) span.style.fontStyle = 'italic'
        if (code === 4) span.style.textDecoration = 'underline'
        const color = code >= 90 ? code-90 : code-30
        if (color >= 0 && color < 8) span.style.color = ['var(--muted)','var(--error)','var(--success)','var(--warning)','#729de8','var(--accent)','#42b9c9','var(--text)'][color]
      }
      row.append(span)
      stack.push(span)
    }
  }
  stack.at(-1)!.append(line.slice(offset))
  return row
}

export function studioConsole(status:HTMLElement,show:()=>void) {
  const element = node('section','panel console')
  const log = node('div','scroll')
  log.tabIndex = 0
  log.setAttribute('role','listbox')
  log.setAttribute('aria-multiselectable','true')
  const toolbar = node('div','console-tools')
  const search = node('input')
  search.type = 'search'
  describe(search,'Filter console')
  const level = node('select')
  describe(level,'Log level')
  for (const name of ['All levels','Info','Warning','Error','Success']) level.add(option(name,name))
  const rows = () => [...log.querySelectorAll<HTMLElement>('.log-line:not([hidden])')]
  const selected = () => rows().filter(row => row.ariaSelected === 'true')
  let anchor:HTMLElement | undefined
  let serial = 0
  function reset() {
    log.replaceChildren()
    status.textContent = ''
    delete status.dataset.level
    anchor = undefined
    serial = 0
    copy.disabled = true
  }
  const clear = button('Clear console',Trash2,reset)
  const copy = button('Copy selected lines',Copy,() => {
    const text = selected().map(row => row.textContent).join('\n')
    if (text) navigator.clipboard.writeText(text).catch(error => report(String(error),'Error'))
  })
  copy.disabled = true
  function filter(row:HTMLElement) {
    row.hidden = (level.selectedIndex > 0 && row.dataset.level !== level.value) ||
      !row.textContent?.toLowerCase().includes(search.value.trim().toLowerCase())
    if (row.hidden) row.ariaSelected = 'false'
  }
  function update() {
    for (const row of log.children) filter(row as HTMLElement)
    copy.disabled = !selected().length
  }
  search.oninput = level.onchange = update
  log.onclick = event => {
    const item = (event.target as Element).closest<HTMLElement>('.log-line')
    if (!item) return
    const list = rows()
    const first = anchor && list.includes(anchor) && event.shiftKey ? list.indexOf(anchor) : list.indexOf(item)
    const last = list.indexOf(item)
    const add = event.ctrlKey || event.metaKey
    const toggle = add && !event.shiftKey && item.ariaSelected === 'true'
    list.forEach((row,i) => {
      if (i >= Math.min(first,last) && i <= Math.max(first,last)) row.ariaSelected = String(!toggle)
      else if (!add) row.ariaSelected = 'false'
    })
    if (!event.shiftKey || !anchor) anchor = item
    log.focus({preventScroll:true})
    copy.disabled = !selected().length
  }
  log.onkeydown = event => {
    if (!event.ctrlKey && !event.metaKey) return
    if (event.code === 'KeyA') {
      event.preventDefault()
      for (const row of rows()) row.ariaSelected = 'true'
      copy.disabled = !selected().length
    }
    if (event.code === 'KeyC' && !copy.disabled) {
      event.preventDefault()
      copy.click()
    }
  }
  const profiler = button('Game profiler',Activity,()=>window.open('/profiler.html','_blank','noopener'))
  profiler.hidden = true
  toolbar.append(search,level,profiler,copy,clear)
  element.append(toolbar,log)
  const panel = {element,render() {}}
  describe(status,'Console')
  status.tabIndex = 0
  status.setAttribute('role','button')
  status.onclick = show
  status.onkeydown = event => {
    if (event.key === 'Enter' || event.key === ' ') show()
  }
  function report(message:string,severity?:string) {
    const follow = log.scrollTop + log.clientHeight >= log.scrollHeight - 8
    for (const line of message.split(/\r?\n/)) {
      if (!line) continue
      const row = format(line)
      const text = row.textContent ?? ''
      const kind = severity ?? (/\b(error|failed|fatal|exception|crash)\b|ошибк|exception_[a-z_]+|exception:|error:/i.test(text) ? 'Error'
        : /\bwarn(ing)?\b|предупрежд/i.test(text) ? 'Warning'
        : /\b(success|passed|ready|saved)\b|успеш|готово/i.test(text) ? 'Success' : 'Info')
      status.textContent = text
      status.dataset.level = row.dataset.level = kind
      row.dataset.line = String(++serial)
      row.setAttribute('role','option')
      row.ariaSelected = 'false'
      filter(row)
      log.append(row)
      if (log.childElementCount > 1000) {
        const first = log.firstElementChild!
        first.remove()
        if (first === anchor) anchor = undefined
        if (first.ariaSelected === 'true') copy.disabled = !selected().length
      }
    }
    if (follow) log.scrollTop = log.scrollHeight
  }
  window.addEventListener('error',event => report(event.message,'Error'))
  window.addEventListener('unhandledrejection',event => report(String(event.reason),'Error'))
  let timer = 0
  let generation = 0
  async function request(path:string) {
    const response = await fetch('/__zz/'+path,{
      method:path === 'launch' ? 'POST' : 'GET',headers:{'X-ZZ-Editor':'1'},mode:'same-origin',
    })
    if (!response.ok) throw Error((await response.json() as {error:string}).error)
    return response.json() as Promise<unknown>
  }
  async function poll(id:number) {
    try {
      const lines = await request('logs') as string[]
      if (id !== generation) return
      for (const line of lines) report(line)
      timer = window.setTimeout(() => { void poll(id) },1200)
    } catch (error) {
      if (id === generation) report(String(error))
    }
  }
  function stop() {
    generation++
    window.clearTimeout(timer)
    run.hidden = true
  }
  const run = button('Deploy & Run',Play,() => {
    show()
    const id = ++generation
    window.clearTimeout(timer)
    run.disabled = true
    reset()
    report(t('Deploying enabled Vortex mods…'))
    request('launch').then(value => {
      if (id !== generation) return
      const {profile,result} = value as {profile:string;result:string}
      report(profile+' · '+result)
      void poll(id)
    }).catch(error => report(String(error))).finally(() => { run.disabled = false })
  })
  run.hidden = true
  new MutationObserver(()=>{profiler.hidden=run.hidden}).observe(run,{attributes:true,attributeFilter:['hidden']})
  return {panel,run,report,stop}
}
