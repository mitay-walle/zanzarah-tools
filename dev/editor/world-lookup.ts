import {readAsset} from 'virtual:zanzarah'
import {triggerReference,type Trigger} from '../triggers'

type Index=Map<string,Set<string>>
export function worldLookup(files:()=>string[],open:(path:string)=>void){
  let current:string[]|undefined
  let pending:Promise<{index:Index;failed:number}>|undefined
  async function scan(paths:string[]){
    const index:Index=new Map()
    let failed=0
    const queue=paths.filter(path=>/\.scn$/i.test(path))
    async function worker(){
      while(queue.length && current===paths){
        const path=queue.shift()!
        function add(key:string){
          if(!index.has(key))index.set(key,new Set())
          index.get(key)!.add(path)
        }
        try{
          const scene=await readAsset(path,'scn')
          for(const data of scene.Triggers?.triggers??[]){
            const trigger=data as unknown as Trigger
            if(trigger.kind===3 || trigger.kind===8)add('npc:'+triggerReference(trigger))
            if(trigger.kind===8)add('encounter:'+trigger.params[3])
            if(trigger.kind===30)add('item:'+trigger.params[0])
          }
          for(const group of [scene.Models_v3,scene.FOModels_v4]){
            for(const model of group?.models??[]){
              const name=String(model.fileName).split(/[\\/]/).pop()!.toLowerCase().replace(/\.dff$/,'')
              add('mesh:'+name)
            }
          }
        }catch{failed++}
      }
    }
    await Promise.all([worker(),worker(),worker(),worker()])
    return {index,failed}
  }
  return {
    async findWorlds(keys:string[]){
      const paths=files()
      if(paths!==current){current=paths;pending=scan(paths)}
      const {index,failed}=await pending!
      if(paths!==files())throw Error('Asset list changed. Try again.')
      const matches:Record<string,string[]>=Object.create(null)
      for(const key of keys)for(const path of index.get(key)??[]){
        (matches[path]??=[]).push(key)
      }
      return {paths:Object.keys(matches).sort(),matches,failed}
    },
    openWorld(path:string){
      if(!files().includes(path)||!path.toLowerCase().endsWith('.scn'))throw Error('Scene unavailable')
      open(path)
    }
  }
}
