import AFRAME from 'aframe/src'
import jBinary from 'jbinary'
import { typeSet as actor } from 'parsers/zanzarah-actor'
import { typeSet as scene } from 'parsers/zanzarah-scene'
import { getRootPath } from 'utils/paths'

import JSZip from 'jszip'
import FileSaver from 'file-saver'
import { serialize, saveFile } from 'utils/files'

export { dom } from 'utils/dom'
import { gizmoColor } from 'utils/gizmo-colors'
export { gizmoColor }
export { CommonPaths } from 'utils/paths'
export { AFRAME }

AFRAME.registerComponent('z-spatial',{
  dependencies:['z-entity'],
  schema:{section:{type:'string'},row:{type:'string'}},
  init(){
    const row=this.data.row
    this.point=row.position||row._unknownVector||row._unknownVectors?.[row.type==='UnknownEffect13'?2:0]
    if(this.point)this.el.object3D.position.fromArray(this.point)
    this.refresh=this.refresh.bind(this)
    this.el.addEventListener('stateadded',this.refresh)
    this.el.addEventListener('stateremoved',this.refresh)
    this.refresh()
  },
  record(){
    const row=structuredClone(this.data.row)
    const point=row.position||row._unknownVector||row._unknownVectors?.[row.type==='UnknownEffect13'?2:0]
    if(point)this.el.object3D.position.toArray(point)
    return row
  },
  clear(){
    const range=this.el.getObject3D('range')
    if(range){
      range.geometry.dispose()
      range.material.dispose()
      this.el.removeObject3D('range')
    }
  },
  refresh(){
    this.clear()
    const {row,section}=this.data
    const T=AFRAME.THREE
    if(row.color)this.el.getObject3D('marker').material.color.fromArray(row.color)
    if(!this.el.is('selected'))return
    const radius=section==='3DSamples_v2'?new Float32Array(new Uint32Array([row._unknownInts[1]]).buffer)[0]:row._unknownFloat
    if(!Number.isFinite(radius)||radius<=0)return
    const mesh=new T.Mesh(new T.SphereBufferGeometry(radius,16,10),new T.MeshBasicMaterial({
      color:row.color?new T.Color().fromArray(row.color):0x60ceca,wireframe:true,transparent:true,opacity:.18,depthWrite:false
    }))
    mesh.userData.editorOverlay=true
    this.el.setObject3D('range',mesh)
  },
  remove(){
    this.el.removeEventListener('stateadded',this.refresh)
    this.el.removeEventListener('stateremoved',this.refresh)
    this.clear()
  }
})

export async function backdropScene(url) {
  const T = AFRAME.THREE
  const scene = new T.Scene()
  const loader = new T.DFFLoader()
  loader.setPath(getRootPath())
  const model = await new Promise((resolve,reject) => loader.load(url,resolve,undefined,reject))
  model.traverse(node => {
    if (!node.material) return
    for (const material of node.material.materials ?? [node.material]) {
      material.side = T.DoubleSide
      material.needsUpdate = true
    }
  })
  scene.add(model)
  return scene
}

export function selectionBounds(root) {
  const T = AFRAME.THREE
  const bounds = new T.Box3()
  const helpers = new T.Box3()
  root.updateMatrixWorld(true)
  function visit(node, helper) {
    if (node.userData.editorGrid || node.userData.editorOverlay && !node.userData.editorGizmo && !helper) return
    helper ||= node.userData.editorGizmo
    if (node.geometry) {
      if (!node.geometry.boundingBox) node.geometry.computeBoundingBox()
      const box = node.geometry.boundingBox
      if (box) (helper ? helpers : bounds).union(box.clone().applyMatrix4(node.matrixWorld))
    }
    for (const child of node.children) if (child.visible) visit(child,helper)
  }
  visit(root,false)
  const box = bounds.isEmpty() ? helpers : bounds
  if (box.isEmpty()) return { center:root.getWorldPosition(),radius:1 }
  return { center:box.getCenter(),radius:box.getSize().length()/2 }
}

export function readBlob(name) {
  return new Promise((resolve, reject) => {
    const loader = new AFRAME.THREE.FileLoader()
    loader.setPath(getRootPath())
    loader.setResponseType('blob')
    loader.load(name, resolve, undefined, reject)
  })
}

export async function readAsset(name, format) {
  const blob = await readBlob(name)
  const binary = await jBinary.load(blob, format === 'scn' ? scene : actor)
  return binary.readAll()
}

export function sceneBytes(data) {
  return serialize(data,scene)
}

export function saveScene(data) {
  saveFile(data, scene, data.Misc.sceneFile + '.scn', 'application/scn')
}

export function download(blob, name) {
  FileSaver.saveAs(blob, name)
}

export async function saveFont(name, mask, texture) {
  return savePair('Resources/Bitmaps/', name, mask, texture)
}

export async function savePair(directory, name, mask, texture) {
  const zip = new JSZip()
  const prefix = directory + name
  zip.file(prefix + 'M.BMP', mask)
  zip.file(prefix + 'T.BMP', texture)
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
  FileSaver.saveAs(blob, 'ZanZarah-' + name + '.zip')
}

export async function saveMod(data, name) {
  const zip = new JSZip()
  zip.file('Resources/Worlds/' + name + '.scn', serialize(data, scene))
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
  FileSaver.saveAs(blob, 'ZanZarah-' + name + '.zip')
}

// Share thumbnail materials with the 3D particle viewport.
let previewRenderer
async function previewMesh(name, decode) {
  const T = AFRAME.THREE
  const loader = new T.DFFLoader()
  const pending = []
  const textures = new Map()
  loader.previewMaterial = (material, color) => {
    if (!color) return
    const base = color.toUpperCase()
    if (!textures.has(base)) {
      textures.set(base, (async () => {
        for (const suffix of ['.DDS','.BMP']) {
          try {
            const path = await loader._resolveTexturePath(name,base+suffix)
            const bitmap = await decode(path)
            const texture = new T.Texture(bitmap)
            texture.flipY = false
            texture.wrapS = texture.wrapT = T.RepeatWrapping
            texture.needsUpdate = true
            return texture
          } catch { /* Missing textures keep the wireframe fallback. */ }
        }
      })())
    }
    pending.push(textures.get(base).then(texture => {
      if (!texture) return
      material.map = texture
      material.alphaTest = .1
      material.vertexColors = T.NoColors
    }))
  }
  const mesh = await loader.loadBlob(await readBlob(name),name)
  await Promise.all(pending)
  const materials = mesh.material.materials
  for (const material of materials) {
    material.side = T.DoubleSide
    if (!material.map) {
      material.wireframe = true
      material.color.setHex(gizmoColor('dff'))
    }
  }
  mesh.geometry.computeBoundingSphere()
  return mesh
}

function disposeMesh(mesh) {
  mesh.geometry.dispose()
  const textures = new Set()
  for (const material of mesh.material.materials) {
    if (material.map) textures.add(material.map)
    material.dispose()
  }
  for (const texture of textures) {
    texture.image.close()
    texture.dispose()
  }
}

// Reuse the loaded geometry and textures. Only the preview transform is independent.
export function previewLoadedModel(model, canvas) {
  const T = AFRAME.THREE
  const mesh = model.clone()
  const bounds = new T.Box3().setFromObject(mesh)
  if (bounds.isEmpty()) return
  const center = bounds.getCenter()
  const span = (bounds.getSize().length() || 1)*.52
  const camera = new T.OrthographicCamera(-span,span,span,-span,.001,span*10)
  camera.position.copy(center).add(new T.Vector3(1,.55,2).multiplyScalar(span*2))
  camera.lookAt(center)
  const scene = new T.Scene()
  scene.add(mesh)
  if (!previewRenderer) previewRenderer = new T.WebGLRenderer({alpha:true,antialias:true})
  previewRenderer.setSize(canvas.width,canvas.height,false)
  previewRenderer.render(scene,camera)
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(previewRenderer.domElement,0,0)
}

// Database turntable uses the actor description, skeleton and the same textures as thumbnails.
export async function actorPreview(model, canvas, decode) {
  if (!/^[\w-]+$/.test(model)) throw Error('Invalid model')
  const pickup = /^itm\d{3}$/i.test(model)
  const base = pickup ? 'Pack/MODELS/MODELS/' : 'Pack/MODELS/ACTORSEX/'
  const actor = pickup ? null : await readAsset(base+model+'.aed','aed').catch(()=>null)
  const load = file => {
    if (!/^[\w-]+\.dff$/i.test(file)) throw Error('Invalid actor mesh')
    return previewMesh(base+file,decode)
  }
  const mesh = await load(actor?.ModelFilename_Body || model+'.dff').catch(error=>{
    if(!pickup) throw error
    return previewMesh('Pack/MODELS/ACTORSEX/'+model+'.dff',decode)
  })
  let wings
  try {
    const bone = mesh.skeleton?.bones[actor?.AttachWingsToBone]
    if (bone && actor?.ModelFilename_Wings) {
      wings = await load(actor.ModelFilename_Wings).catch(()=>null)
      if (wings) bone.add(wings)
    }
    const T = AFRAME.THREE
    const scene = new T.Scene()
    scene.add(mesh)
    const bounds = new T.Box3().setFromObject(mesh)
    if (bounds.isEmpty()) throw Error('Empty model')
    const center = bounds.getCenter()
    const size = bounds.getSize()
    const span = Math.max(size.y,Math.hypot(size.x,size.z),.001)*.56
    const camera = new T.OrthographicCamera(-span,span,span,-span,.0001,span*12)
    if (!previewRenderer) previewRenderer = new T.WebGLRenderer({alpha:true,antialias:true})
    const ctx = canvas.getContext('2d')
    return {
      draw(yaw,pitch,zoom) {
        const radius = span*4
        camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
        camera.position.multiplyScalar(radius).add(center)
        camera.lookAt(center)
        camera.zoom = zoom
        camera.updateProjectionMatrix()
        previewRenderer.setSize(canvas.width,canvas.height,false)
        previewRenderer.render(scene,camera)
        ctx.clearRect(0,0,canvas.width,canvas.height)
        ctx.drawImage(previewRenderer.domElement,0,0)
      },
      dispose() {
        if (wings) disposeMesh(wings)
        disposeMesh(mesh)
      }
    }
  } catch (error) {
    if (wings) disposeMesh(wings)
    disposeMesh(mesh)
    throw error
  }
}

export async function modelPreview(name, canvas, decode) {
  const T = AFRAME.THREE
  const mesh = await previewMesh(name,decode)
  const count = mesh.geometry.attributes.position.count / 3
  const materials = mesh.material.materials
  try {
    const {center,radius} = mesh.geometry.boundingSphere
    const span = (radius || 1)*1.08
    const camera = new T.OrthographicCamera(-span,span,span,-span,.01,span*10)
    camera.position.copy(center).add(new T.Vector3(1,.55,2).multiplyScalar(span*2))
    camera.lookAt(center)
    const scene = new T.Scene()
    scene.add(mesh)
    if (!previewRenderer) previewRenderer = new T.WebGLRenderer({alpha:true,antialias:true})
    previewRenderer.setSize(canvas.width,canvas.height,false)
    previewRenderer.render(scene,camera)
    canvas.getContext('2d').drawImage(previewRenderer.domElement,0,0)
    return {count,textured:materials.some(m => m.map)}
  } finally {
    disposeMesh(mesh)
  }
}

// The preview has its own camera and depth buffer, independent of the edited scene.
export function particleViewport(canvas, decode, vertexShader, fragmentShader, still) {
  const T = AFRAME.THREE
  const renderer = canvas.particleRenderer ??= new T.WebGLRenderer({canvas,antialias:true})
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(45,1,.01,200)
  camera.position.set(1.35,.95,2.4)
  const orbit = still ? null : new T.OrbitControls(camera,canvas)
  let grid
  if (orbit) {
    orbit.enableKeys = false
    orbit.minDistance = .12
    orbit.maxDistance = 60
    grid = new T.GridHelper(60,120,0xaaaaaa,0x888888)
    grid.material.transparent = true
    grid.material.opacity = .16
    grid.material.depthWrite = false
    grid.position.y = -.65
    scene.add(grid)
  } else camera.lookAt(new T.Vector3())
  renderer.setClearColor(0x252525) // Background used by the thumbnail contrast check.
  const models = new Map()
  const requests = new Map()
  function removeModel(id) {
    requests.delete(id)
    const group = models.get(id)
    if (!group) return
    scene.remove(group)
    for (const copy of group.children.slice(1)) {
      for (const material of copy.material.materials) material.dispose()
    }
    disposeMesh(group.children[0])
    models.delete(id)
  }
  async function setModel(id,name,peak,rgba,blend) {
    removeModel(id)
    if (!name) return
    const key = {}
    requests.set(id,key)
    const mesh = await previewMesh(name,decode)
    if (requests.get(id) !== key) return disposeMesh(mesh)
    const group = new T.Group()
    const {center,radius} = mesh.geometry.boundingSphere
    group.add(mesh)
    if (id === -1) {
      mesh.position.copy(center).multiplyScalar(-1)
      group.scale.setScalar(.65/(radius || 1))
      group.position.y = -.65 - new T.Box3().setFromObject(group).min.y
    } else {
      // Keep the effect's model-space pivot and units. Frame the whole
      // animation once, so the camera stays put after the model fades out.
      group.userData.radius = center.length()+radius
      group.userData.extent = group.userData.radius*peak
      group.userData.axis = new T.Vector3()
      group.userData.alpha = rgba[3]/255
      for (const material of mesh.material.materials) {
        material.side = T.FrontSide
        material.transparent = true
        material.depthWrite = false
        material.color.setRGB(rgba[0]/255,rgba[1]/255,rgba[2]/255)
        material.blending = T.CustomBlending
        material.blendSrc = blend === 2 ? T.OneFactor : T.SrcAlphaFactor
        material.blendDst = blend === 1 ? T.OneMinusSrcAlphaFactor : T.OneFactor
      }
    }
    group.visible = id === -1
    models.set(id,group)
    scene.add(group)
  }
  const bounds = new T.Box3()
  const origin = new T.Vector3()
  function include(x,y,z,radius) {
    if (!still || !Number.isFinite(x+y+z+radius)) return
    bounds.expandByPoint(origin.set(x-radius,y-radius,z-radius))
    bounds.expandByPoint(origin.set(x+radius,y+radius,z+radius))
  }
  function batch(image,blend,positions,offsets,uv,colors) {
    const geometry = new T.BufferGeometry()
    const texture = new T.CanvasTexture(image)
    texture.flipY = false
    texture.generateMipmaps = false
    texture.minFilter = T.LinearFilter
    const material = new T.ShaderMaterial({
      vertexShader,fragmentShader,uniforms:{sprite:{value:texture}},
      transparent:true,depthWrite:false,depthTest:true,side:T.DoubleSide,
      blending:T.CustomBlending,blendSrc:blend === 2 ? T.OneFactor : T.SrcAlphaFactor,
      blendDst:blend === 1 ? T.OneMinusSrcAlphaFactor : T.OneFactor,
    })
    for (const [name,data,size] of [['position',positions,3],['offset',offsets,2],['uv',uv,2],['tint',colors,4]]) {
      geometry.addAttribute(name,new T.BufferAttribute(data,size).setDynamic(true))
    }
    const mesh = new T.Mesh(geometry,material)
    mesh.frustumCulled = false
    scene.add(mesh)
    return {
      update(count) {
        mesh.visible = count > 0
        if (!count) return
        if (still) {
          for (let i=0;i<count;i+=6) {
            include(positions[3*i],positions[3*i+1],positions[3*i+2],Math.hypot(offsets[2*i],offsets[2*i+1]))
          }
        }
        geometry.setDrawRange(0,count)
        for (const attribute of Object.values(geometry.attributes)) {
          attribute.updateRange.count = count*attribute.itemSize
          attribute.needsUpdate = true
        }
      },
      dispose() {
        scene.remove(mesh)
        texture.dispose()
        geometry.dispose()
        material.dispose()
      },
    }
  }
  return {
    batch,setModel,orbit,grid,
    reset() { orbit?.reset() },
    clear() {
      bounds.makeEmpty()
      for (const [id,group] of models) if (id !== -1) {
        group.visible = false
        group.userData.used = 0
        for (const child of group.children) child.visible = false
      }
    },
    instance(id,x,y,z,size,seed,age,color) {
      const group = models.get(id)
      if (!group || !size || color[3] < .03) return
      const slot = group.userData.used++
      let mesh = group.children[slot]
      if (!mesh) {
        const first = group.children[0]
        mesh = new T.Mesh(first.geometry,first.material.clone())
        group.add(mesh)
      }
      group.visible = mesh.visible = true
      mesh.position.set(x,y,z)
      mesh.rotation.set(seed+age*Math.PI,seed*1.67,age)
      mesh.scale.setScalar(size)
      for (const material of mesh.material.materials) {
        material.color.setRGB(color[0],color[1],color[2])
        material.opacity = color[3]
      }
      include(x,y,z,size*group.userData.radius)
    },
    pose(id,{scale,axis,angle,opacity},offset=0) {
      const group = models.get(id)
      if (!group || !opacity) return
      include(0,0,0,group.userData.radius*Math.max(...scale))
      group.visible = group.children[0].visible = true
      group.position.x = offset
      group.scale.fromArray(scale)
      const direction = group.userData.axis.fromArray(axis)
      if (direction.lengthSq()) group.quaternion.setFromAxisAngle(direction.normalize(),angle)
      for (const material of group.children[0].material.materials) {
        material.opacity = group.userData.alpha*opacity
      }
    },
    render(zoom,turntable) {
      const w = still ? canvas.width : canvas.clientWidth, h = still ? canvas.height : canvas.clientHeight
      if (!w || !h) return
      if (canvas.width !== w || canvas.height !== h) renderer.setSize(w,h,false)
      camera.aspect = w/h
      if(turntable){
        const {yaw,pitch}=turntable
        camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(8)
        camera.lookAt(origin.set(0,0,0))
      } else if (still) {
        bounds.getCenter(origin)
        const extent = Math.max(...bounds.getSize().toArray())*.5
        const distance = Math.max(.025,extent*2.7)
        camera.position.set(1.35,.95,2.4).setLength(distance).add(origin)
        camera.far = Math.max(200,distance*2)
      }
      let framing = 1
      if (!still) {
        for (const [id,group] of models) if (id !== -1) {
          framing = Math.max(framing,group.userData.extent*1.15/Math.min(1,camera.aspect))
        }
      }
      camera.zoom = zoom
      camera.updateProjectionMatrix()
      orbit?.update()
      if (framing === 1) renderer.render(scene,camera)
      else {
        const position = camera.position.clone()
        camera.position.sub(orbit.target).multiplyScalar(framing).add(orbit.target)
        try { renderer.render(scene,camera) } finally { camera.position.copy(position) }
      }
    },
    clearModels() {
      requests.clear()
      for (const id of models.keys()) removeModel(id)
    },
  }
}

export function placementPoint(root,camera,surface) {
  root.updateMatrixWorld(true)
  camera.updateMatrixWorld(true)
  const T=AFRAME.THREE
  if(surface){
    const world=root.el?.querySelector('[z-world]')?.getObject3D('mesh')
    if(world){
      const ray=new T.Raycaster()
      ray.setFromCamera(new T.Vector2(0,0),camera)
      const hit=ray.intersectObject(world,true)[0]
      if(hit)return root.worldToLocal(hit.point).toArray()
    }
  }
  return root.worldToLocal(camera.localToWorld(new T.Vector3(0,0,-5))).toArray()
}

export function projectFlare(entity,camera,world) {
  const T = AFRAME.THREE
  const p = new T.Vector3().setFromMatrixPosition(entity.matrixWorld)
  const local = p.clone().applyMatrix4(camera.matrixWorldInverse)
  const distance = local.length()
  if (-local.z < camera.near) return
  const cos = Math.min(1,-local.z/distance)
  const {x,y} = p.project(camera)
  if (Math.abs(x)>1 || Math.abs(y)>1) return
  if (world && world.visible) {
    const ray = new T.Raycaster()
    ray.setFromCamera({x,y},camera)
    ray.far = distance - 0.02
    if (ray.intersectObject(world,true).some(hit => {
      const obj = hit.object
      const mat = Array.isArray(obj.material) ? obj.material[hit.face.materialIndex] : obj.material
      return obj.isMesh && obj.visible && !obj.userData.editorOverlay && mat && mat.visible && !mat.transparent
    })) return
  }
  return {x,y,cos,distance}
}
