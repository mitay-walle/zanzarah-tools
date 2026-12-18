declare const __STUDIO_SCRIPTS__:boolean
declare module 'virtual:zanzarah' {
  type Attributes = Record<string, unknown>
  export interface Scene {
    SceneOrigin?: { origin: [number, number, number] }
    Version?: { author: string, buildVersion: string, date: string, time: string }
    Misc: { sceneFile: string, scenePath: string, texturePath: string }
    Backdrop?: { fileName: string }
    Models_v3?: { models: Attributes[] }
    FOModels_v4?: { models: Attributes[] }
    '3DSamples_v2'?: {samples:Attributes[]}
    Effects?: {effects:Attributes[]}
    Effects_v2?: {effects:Attributes[]}
    DynamicModels?: {models:Attributes[]}
    Behaviours?: {behaviours:{type:number;modelId:number}[]}
    TextureProperties?: {properties:{fileName:string;footstepSound:number}[]}
    WaypointSystem?: {_v5:{_unknownVector1:number[];_unknownArray1:number[];_unknownArray2:number[]}[]}
    Music?:{_unknownValue:number}
    AmbientSound?:{_unknownValue:number}
    Lights?: { lights: Attributes[] }
    Triggers?: { triggers: Attributes[] }
  }
  export function readAsset(name: string, format: 'scn'): Promise<Scene>
  export function readAsset(name: string, format: 'aed'): Promise<Attributes>
  export function dom(name: string, props: Attributes, ...children: HTMLElement[]): HTMLElement
  export function gizmoColor(kind:string):number
  export const CommonPaths: { Worlds:string; StaticModels:string; BackdropModels:string }
  export interface Loader {
    sceneEl: HTMLElement & { systems: { fs:{ includes(options:{url:string}):Promise<boolean> }; selectable: { unselect(): void; getSelectedEntity(): HTMLElement | null } } }
    init(): void
    clear(): void
    loadFile(name: string,signal?:AbortSignal,restore?:boolean): Promise<void>
  }
  export function placementPoint(root:object,camera:object,surface:boolean):number[]
  export function projectFlare(entity:object,camera:object,world:object|null):{x:number;y:number;cos:number;distance:number}|undefined
  export function backdropScene(url:string):Promise<import('./viewport').Object3D & {position:{copy(point:object):void}}>
  export function selectionBounds(root:object):{center:{x:number;y:number;z:number};radius:number}
  export function readBlob(name: string): Promise<Blob>
  export function particleViewport(canvas:HTMLCanvasElement,decode:(file:string)=>Promise<ImageBitmap>,vertex:string,fragment:string,still:boolean):{
    orbit?:import('./navigation').Navigation
    grid?:{visible:boolean}
    batch(image:HTMLCanvasElement,blend:number,positions:Float32Array,offsets:Float32Array,uv:Float32Array,colors:Float32Array):{
      update(count:number):void;dispose():void
    }
    setModel(id:number,name:string,peak?:number,rgba?:number[],blend?:number):Promise<void>
    reset():void
    clear():void
    instance(id:number,x:number,y:number,z:number,size:number,seed:number,age:number,color:number[]):void
    pose(id:number,pose:ReturnType<typeof import('../effects').modelPose>,offset?:number):void
    render(zoom:number,turntable?:{yaw:number;pitch:number}):void
    clearModels():void
  }
  export function previewLoadedModel(model:object,canvas:HTMLCanvasElement):void
  export function actorPreview(model:string,canvas:HTMLCanvasElement,decode:(path:string)=>Promise<ImageBitmap>):Promise<{draw(yaw:number,pitch:number,zoom:number):void;dispose():void}>
  export function modelPreview(name:string,canvas:HTMLCanvasElement,decode:(path:string)=>Promise<ImageBitmap>):Promise<{count:number;textured:boolean}>
  export function download(blob: Blob, name: string): void
  export function savePair(directory: string, name: string, mask: Uint8Array, texture: Uint8Array): Promise<void>
  export function saveFont(name: string, mask: Uint8Array, texture: Uint8Array): Promise<void>
  export function saveMod(scene: Scene, name: string): Promise<void>
  export function sceneBytes(scene: Scene): ArrayBuffer
  export function saveScene(scene: Scene): void
  export interface Component {
    el: HTMLElement
    init(): void
    remove(): void
  }
  export const AFRAME: {
    registerComponent<T extends Component>(name: string, definition: {
      dependencies: string[]
      schema?: Record<string, { type: string }>
      init(this: T): void
      remove(this: T): void
    }): void
    registerSystem(name: 'loader', definition: Omit<Loader, 'sceneEl'> & ThisType<Loader>): void
  }
}
