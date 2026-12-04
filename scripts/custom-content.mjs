import {MODULE_ID as ID} from './settings.mjs';
export const DRAGON_PATRON_CONTENT='modules/'+ID+'/content/dragon-patron-form.json';

/** Reserve native world IDs before creating documents so linked effects/grants
 * remain valid, including after a helper is deleted and reimported. */
export function customContentPlan(bundle,existing,randomID) {
  const owned=new Map(existing.filter(item=>item.flags?.[ID]?.customContentKey).map(item=>[item.flags[ID].customContentKey,item]));
  const reserved=bundle.items.map(({key})=>owned.get(key)).find(item=>item?.flags?.[ID]?.customContentIds)?.flags[ID].customContentIds??{};
  const ids={},used=new Set(existing.map(item=>item.id??item._id));
  for(const {key} of bundle.items){
    if(owned.has(key)){ids[key]=owned.get(key).id??owned.get(key)._id;continue;}
    let id=reserved[key];
    if(id&&used.has(id))throw Error('A reserved custom-content ID is occupied by another item. Restore the missing helper or import into a clean world.');
    if(!id){do{id=randomID();}while(used.has(id));}
    ids[key]=id;used.add(id);
  }
  const documents=bundle.items.filter(item=>!owned.has(item.key)).map(({key,data})=>{
    const text=JSON.stringify(data).replace(/@KWM\[([^\]]+)\]/g,(_match,reference)=>{if(!ids[reference])throw Error('Unknown custom-content reference: '+reference);return 'Item.'+ids[reference];});
    const item=JSON.parse(text);item._id=ids[key];item.flags={...item.flags,[ID]:{...item.flags?.[ID],customContentKey:key,customContentIds:ids,customContentVersion:bundle.version}};
    item.ownership={default:2};return item;
  });
  return {documents,ids};
}

let importing=null;
export function importDragonPatronForm() {
  if(!game.user.isGM)throw Error('Only a GM may import custom content');
  if(importing)return importing;
  importing=(async()=>{
    const response=await fetch(DRAGON_PATRON_CONTENT);if(!response.ok)throw Error('Dragon Patron Form content could not be loaded');
    const bundle=await response.json();
    const existing=Array.from(game.items?.values?.()??game.items??[]),plan=customContentPlan(bundle,existing,()=>foundry.utils.randomID());
    if(plan.documents.length){
      let folder=game.folders.find(folder=>folder.type==='Item'&&folder.name==='Karses Custom Content');
      folder??=await Folder.create({name:'Karses Custom Content',type:'Item'});
      await Item.createDocuments(plan.documents.map(item=>({...item,folder:folder.id})),{keepId:true});
    }
    ui.notifications.info(plan.documents.length?'Dragon Patron Form imported into Items → Karses Custom Content.':'Dragon Patron Form is already imported; existing edits were preserved.');
    return game.items.get(plan.ids['dragon-patron-form']);
  })().finally(()=>{importing=null;});
  return importing;
}

export function installCustomContent() {
  const Dialog=globalThis.foundry?.applications?.api?.DialogV2;
  if(!Dialog || !game.settings.registerMenu)return;
  class CustomContentDialog extends Dialog {
    constructor(options={}){super({window:{title:'Custom spell content'},content:'<p><strong>Dragon Patron Form</strong>: an occult-dragon-only Dragon Form variant with 8th- and 10th-rank scaling.</p><p>Import the spell, three ranked form effects and linked Dragon Breath action into Items → Karses Custom Content. Existing imported items and your edits are preserved.</p><p>Homebrew: requires GM approval for your campaign.</p>',
      buttons:[{action:'import',label:'Import Dragon Patron Form',callback:()=>importDragonPatronForm()},{action:'cancel',label:'Close'}],...options});}
  }
  game.settings.registerMenu(ID,'customContent',{name:'Custom spell content',label:'Import Dragon Patron Form',hint:'Import the homebrew spell, matching form effects and linked breath action.',icon:'fa-solid fa-dragon',type:CustomContentDialog,restricted:true});
  const module=game.modules.get(ID);module.api={...module.api,importDragonPatronForm};
}
