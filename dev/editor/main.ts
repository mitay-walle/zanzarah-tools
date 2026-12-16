import '../../node_modules/aframe/src/style/aframe.css'
import '../../node_modules/aframe/src/style/rStats.css'
import '../../src/index.css'
import { dom } from 'virtual:zanzarah'
import { entity } from './scene'
import './loader'
import { startStudio } from './studio'
import './editor.css'
import { setupViewport } from './viewport'

const root = document.getElementById('root')
if (!root) throw Error('Missing editor root')
const scene = dom('a-scene', { 'vr-mode-ui': { enabled: false } },
  dom('a-sky', { color: '#ccccff' }),
  entity({ grid: true }),
  entity({ camera: true }),
  entity({ fs: true, 'fs-zip': true, 'fs-browser': true, 'fs-dragndrop': { openOnDrop: true } }),
  entity({ id: 'target' }),
)
scene.addEventListener('renderstart', () => { setupViewport(scene); startStudio(scene) }, { once: true })
root.replaceWith(scene)
