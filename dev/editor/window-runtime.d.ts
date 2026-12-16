declare module 'virtual:window-tools' {
 export const available:boolean,style:string
 export function createWindowDesigner(mount:(left:HTMLElement,center:HTMLElement,right:HTMLElement)=>void,openCatalog:(title:string,page:HTMLElement)=>()=>void):{save():void;undo():void;filter(q:string):void}
}
