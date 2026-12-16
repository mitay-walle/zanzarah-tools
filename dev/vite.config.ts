import {scriptTools} from './script-tools.ts'
import {windowTools} from './window-tools.ts'
import { localAssets } from './local-assets.ts'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { build } from 'esbuild'
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const here = import.meta.dirname
const repo = resolve(here, '..')
const local = loadEnv('development',join(here,'editor'),'ZZ_')

// A-Frame 0.6 patches the mutable CommonJS THREE singleton. Keep the existing
// plugins, JSX and binary parsers in one module in both serve and build mode.
function legacyRuntime(): Plugin {
  const name = 'virtual:zanzarah'
  const inputs = new Set<string>()
  return {
    name: 'zanzarah-runtime',
    handleHotUpdate({file,server}) {
      if (!inputs.has(resolve(file))) return
      const runtime = server.moduleGraph.getModuleById('\0'+name)
      if (runtime) server.moduleGraph.invalidateModule(runtime)
      server.ws.send({type:'full-reload'})
      return []
    },
    enforce: 'pre',
    transform(code, id) {
      if (id.endsWith('/aframe/src/style/aframe.css')) return code.replace(/^\/\/.*$/gm, '')
      return null
    },
    resolveId(id) { return id === name ? '\0' + id : null },
    async load(id) {
      if (id !== '\0' + name) return
      const registrations = ['components', 'systems', 'three'].flatMap(folder =>
        readdirSync(join(repo, 'src', folder)).sort()
          .filter(file => file.endsWith('.js') && file !== 'index.js' &&
            !['systems/loader.js', 'components/gui-scene.js', 'components/gui-main.js'].includes(folder + '/' + file))
          .map(file => 'import "./src/' + folder + '/' + file + '"')
      )
      const result = await build({
        absWorkingDir: repo, write: false, bundle: true, metafile: true,
        stdin: { contents: [...registrations, 'export * from "./dev/editor/runtime.js"'].join('\n'), resolveDir: repo },
        format: 'esm', platform: 'browser', mainFields: ['browser', 'main'],
        nodePaths: [join(repo, 'src'), join(here, 'node_modules')],
        preserveSymlinks: true,
        alias: {
          'webvr-polyfill': 'webvr-polyfill/src/main',
          jszip: 'jszip/dist/jszip.min.js',
          path: 'path-browserify',
        },
        loader: { '.js': 'jsx', '.css': 'empty' }, jsxFactory: 'dom',
        define: { global: 'globalThis', 'process.env.NODE_ENV': '"production"' },
        // Both pinned UMD wrappers assume a non-strict top-level function.
        plugins: [{
          name: 'legacy-strict-mode',
          setup(builder) {
            // The browser owns parentNode. A-Frame 0.6 also tracks parentEl.
            builder.onLoad({ filter: /aframe[\\/]src[\\/]core[\\/]a-entity\.js$/ }, ({ path }) => ({
              contents: readFileSync(path, 'utf8').replace('this.parentEl = this.parentNode = null;', 'this.parentEl = null;'),
            }))
            builder.onLoad({ filter: /[\\/]dist[\\/](browser|node)[\\/]j(binary|dataview)\.js$/ }, ({ path }) => ({
              contents: readFileSync(path, 'utf8').replace(/(var (?:global|b)\s*=\s*)this;/, '$1globalThis;'),
            }))
          },
        }],
        inject: [join(here, 'editor/globals.js')],
      })
      for (const file of Object.keys(result.metafile.inputs)) {
        if (file.includes('node_modules') || file === '<stdin>') continue
        const input = resolve(repo,file)
        inputs.add(input)
        this.addWatchFile(input)
      }
      return result.outputFiles[0].text
    },
  }
}

// Keep recognition offline. Tesseract appends fixed language filenames.
function ocrData(): Plugin {
  const files = ['eng','rus'].map(lang => ({
    url:'ocr/'+lang+'.traineddata.gz',
    path:join(here,'node_modules/@tesseract.js-data',lang,'4.0.0_best_int',lang+'.traineddata.gz'),
  }))
  return {
    name:'local-ocr',
    configureServer(server) {
      server.middlewares.use((req,res,next) => {
        const file = files.find(item => req.url === '/'+item.url)
        if (!file) return next()
        const {path} = file
        res.setHeader('Content-Type','application/octet-stream')
        res.end(readFileSync(path))
      })
    },
    generateBundle() {
      for (const {url,path} of files) this.emitFile({type:'asset',fileName:url,source:readFileSync(path)})
    },
  }
}

export default defineConfig({
  root: join(here, 'editor'),
  publicDir: false,
  cacheDir: join(repo, 'tmp/vite'),
  server: { fs: { allow: [repo] } },
  build: { outDir: join(repo, 'dist'), emptyOutDir: true },
  plugins: [scriptTools(),windowTools(local.ZZ_GAME_ROOT),ocrData(),legacyRuntime(), localAssets({game:local.ZZ_GAME_ROOT,staging:local.ZZ_VORTEX_STAGING,mod:local.ZZ_MOD_ROOT})],
})

