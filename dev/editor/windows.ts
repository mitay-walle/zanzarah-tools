import {createWindowDesigner,style} from 'virtual:window-tools'
import {node} from './ui'

export function windowDesigner(openCatalog:(title:string,element:HTMLElement)=>()=>void){
  function slot(role:string){
    const host=node('div','window-'+role)
    host.style.cssText='display:flex;flex:1;min-width:0;min-height:0;height:100%;flex-direction:column'
    const shadow=host.attachShadow({mode:'open'})
    const css=node('style')
    css.textContent=style+`
      :host{--green:var(--accent);font:13px "Segoe UI",sans-serif;color:var(--text)}
      *{box-sizing:border-box}
      .catalog-page{color:var(--text)}
      #design{display:flex;flex:1;min-height:0;flex-direction:column}
      aside,section{display:flex;flex-direction:column;flex:1;min-height:0;min-width:0}
      button,select,input{font:inherit;color:inherit;background:var(--bg);border:0;border-radius:0;outline:none}
      button{cursor:pointer}button:hover{background:var(--hover)}
      h3{margin:0;padding:6px;color:var(--accent);font-size:13px}
      #nodes .chosen,.chosen,#test,.tools button:last-child:not(#remove){background:var(--selected);color:var(--accent)}
      #nodes button:hover{background:var(--hover)}
      #props input{color:inherit}#props{padding:0 3px 14px}
      #props h4,#note,#props p{color:var(--muted)}
      .space{flex:1}#design nav,.tools{padding:3px;gap:4px}
      #design nav button{padding:4px 6px}
      #design #stage{background:var(--bg)}
      #design h3 b{margin-left:6px}
    `
    const body=node('div');body.id='design';shadow.append(css,body)
    host.addEventListener('keydown',e=>{if((e.composedPath()[0] as HTMLElement).matches('input,textarea,select'))e.stopPropagation()})
    return {host,body}
  }
  const hierarchy=slot('tree'),viewport=slot('viewport'),inspector=slot('inspector')
  const actions=createWindowDesigner((left,center,right)=>{
    left.querySelector('h3')?.remove()
    hierarchy.body.append(left);viewport.body.append(center);inspector.body.append(right)
  },(title,page)=>{
    const catalog=slot('catalog')
    catalog.body.replaceWith(page)
    return openCatalog(title,catalog.host)
  })
  return {...actions,element:viewport.host,inspector:inspector.host,tree(list:HTMLElement,q:string){
    list.replaceChildren(hierarchy.host);actions.filter(q)
  }}
}
