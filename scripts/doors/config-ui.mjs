import {MODULE_ID as ID} from '../settings.mjs';
import {itemIdentities,configPatch} from './rules.mjs';
import {generatedKey} from './keys.mjs';
import {escapeHTML as escape} from '../stealth-ui.mjs';
const common = (configs, key) => configs.every(c => JSON.stringify(c[key]) === JSON.stringify(configs[0][key])) ? configs[0][key] : null;
const editorBooleans=new Set(['peekable','soundproof','jammed','broken','doorDiscovered','trapDiscovered']);
const editorNumbers=new Set(['secretDC','lockDC','forceDC','complexity','progress']);
/** Only explicitly edited door/lock fields; hazard DCs cannot enter this patch. */
export function doorEditorPatch(fields){
  const patch={};
  for(const {key,value} of fields){
    if(editorBooleans.has(key)){if(value==='')continue;if(typeof value!=='boolean')throw Error(`Invalid ${key}`);patch[key]=value;}
    else if(editorNumbers.has(key)){
      if(value===''&&!['secretDC','forceDC'].includes(key))throw Error(`Enter a value for ${key}`);
      patch[key]=value;
    }else throw Error(`Not an editable door/lock field: ${key}`);
  }
  const {doorDiscovered,trapDiscovered,...config}=patch;
  return {...configPatch(config),...(doorDiscovered!==undefined?{doorDiscovered}:{}),...(trapDiscovered!==undefined?{trapDiscovered}:{})};
}
export async function keyDialog() {
  const seed = generatedKey();
  return foundry.applications.api.DialogV2.wait({window: {title: 'Generate door key'}, content: `<div class="form-group"><label>Name</label><input name="keyName" value="${escape(seed.name)}"></div><div class="form-group"><label>Description</label><textarea name="keyDescription">${escape(seed.description)}</textarea></div><div class="form-group"><label>Image</label><input name="keyImage" value="${escape(seed.img)}"><button type="button" data-key-image>Browse</button></div>`,
    buttons: [{action: 'create', label: 'Create and assign key', default: true, callback: (_event, _button, dialog) => ({name: dialog.element.querySelector('[name="keyName"]').value,
      description: dialog.element.querySelector('[name="keyDescription"]').value, img: dialog.element.querySelector('[name="keyImage"]').value})}, {action: 'cancel', label: 'Cancel'}],
    render: (_event, dialog) => dialog.element.querySelector('[data-key-image]').addEventListener('click', () => {
      const Picker = foundry.applications.apps?.FilePicker?.implementation ?? globalThis.FilePicker;
      new Picker({type: 'image', current: seed.img, callback: path => {dialog.element.querySelector('[name="keyImage"]').value = path;}}).browse();
    }), close: () => null});
}
export function doorConfigHTML(configs, count) {
  const dc=common(configs,'secretDC');
  const toggle=(key,label)=>{const value=common(configs,key);return `<div class="form-group"><label>${label}</label><select data-door-field="${key}"><option value="" ${value==null?'selected':''}>Mixed — unchanged</option><option value="true" ${value===true?'selected':''}>Yes</option><option value="false" ${value===false?'selected':''}>No</option></select></div>`;};
  const number=(key,label,{min=0,max=100,hint=''}={})=>{const value=common(configs,key),mixed=configs.some(c=>c[key]!==configs[0][key]);return `<div class="form-group"><label>${label}</label><input data-door-field="${key}" type="number" min="${min}" max="${max}" step="1" value="${value??''}" placeholder="${mixed?'Mixed — unchanged':hint}"></div>`;};
  const checkbox=(key,label,hint)=>{const value=common(configs,key);return `<div class="form-group"><label>${label}</label><input type="checkbox" data-door-field="${key}" data-door-mixed="${value==null}" ${value===true?'checked':''}><p class="hint">${hint}${value==null?' Mixed — unchanged until edited.':''}</p></div>`;};
  return `<legend>Door setup${count>1?` · ${count} doors`:''}</legend>
    <div class="form-group"><label>Door Stealth DC</label><input data-door-field="secretDC" type="number" min="0" max="100" value="${dc??''}" placeholder="${configs.some(c=>c.secretDC!==configs[0].secretDC)?'Mixed — unchanged':'Blank: no secret-door check'}"></div>
    <div class="kwm-door-drops">${[['hazard','Hazard','fa-exclamation-triangle','Drop a hazard Actor'],['key','Keys','fa-key','Drop key Items'],['lock','Lock','fa-lock','Drop a PF2e lock Item']].map(([kind,label,icon,hint])=>`<section class="kwm-door-slot"><div class="kwm-door-drop" data-door-drop="${kind}" tabindex="0"><i class="fas ${icon}" inert></i><strong>${label}</strong><span>${hint}</span></div><div data-door-links="${kind}" class="kwm-door-links"></div></section>`).join('')}</div>
    <details class="kwm-door-advanced"><summary>Advanced · door &amp; lock</summary>
      <p class="hint">Manual values override the assigned lock preset. Assigning a new lock loads its defaults. Hazard and trap DCs are unchanged.</p>
      <fieldset><legend>Lock checks</legend>${number('lockDC','Lock DC')}${number('forceDC','Force Open DC',{hint:'Blank: use current Lock DC'})}${number('complexity','Required lock successes',{min:1,max:1000})}</fieldset>
      <fieldset><legend>Lock state</legend>${number('progress','Lock-picking successes',{max:1000})}${toggle('jammed','Jammed lock')}</fieldset>
      <fieldset><legend>Door behavior</legend>${toggle('peekable','Peekable')}${toggle('soundproof','Soundproof')}${checkbox('broken','Broken','Broken doors remain open and cannot close or lock. Clear to repair.')}</fieldset>
      <fieldset><legend>Discovery</legend><p class="hint">Door Stealth DC is configured above. Discovery changes do not alter DCs, locks or assigned keys.</p>${checkbox('doorDiscovered','Door discovered','Clear to make the door secret; check to reveal it as a regular door.')}${checkbox('trapDiscovered','Trap discovered','Show or hide the party trap marker. Does not arm, disable or change the hazard.')}</fieldset>
    </details>
    <div class="kwm-door-config-footer"><button type="button" data-generate-key><i class="fas fa-key" inert></i> Generate Key</button><button type="button" data-save-doors>Save</button></div><p data-door-status role="status"></p>`;
}
export function installDoorConfiguration(request) {
  const render=async(app,html,_context,options={})=>{
    if(!game.user.isGM || !game.settings.get(ID,'doorsEnabled'))return;
    const root=html?.nodeType===1?html:html?.[0],primary=app.document;
    if(!root || !primary?.door || root.querySelector('.kwm-doors-config'))return;
    const supplied=options.walls??app.options?.walls;
    const selected=(supplied??canvas.walls.controlled?.map(w=>w.document)??[]).filter(w=>w.door&&w.parent.id===primary.parent.id);
    const walls=selected.some(w=>w.id===primary.id)?[...new Map([primary,...selected].map(w=>[w.id,w])).values()]:[primary];
    const ids=walls.map(w=>w.uuid),result=await request({op:'config',walls:ids});
    if(!root.isConnected || root.querySelector('.kwm-doors-config'))return;
    const box=document.createElement('fieldset');box.className='kwm-doors-config';box.innerHTML=doorConfigHTML(result.configs,walls.length);
    (root.querySelector('form')??root).append(box);
    const status=text=>{box.querySelector('[data-door-status]').textContent=text;};
    const safe=fn=>async event=>{event?.preventDefault();event?.stopPropagation();try{await fn(event);}catch(error){ui.notifications.error(error.message);}};
    const dirty=new Set();let saving=null;
    const fields=Array.from(box.querySelectorAll('[data-door-field]'));
    for(const input of fields)if(input.type==='checkbox')input.indeterminate=input.dataset.doorMixed==='true';
    for(const input of fields)for(const event of ['input','change'])input.addEventListener(event,()=>dirty.add(input.dataset.doorField));
    const save=async()=>{
      if(saving)return saving;if(!dirty.size)return;
      const read=input=>input.type==='checkbox'?input.checked:editorBooleans.has(input.dataset.doorField)?input.value===''?'':input.value==='true':input.value;
      const values=new Map(fields.filter(input=>dirty.has(input.dataset.doorField)).map(input=>[input,read(input)]));
      const patch=doorEditorPatch([...values].map(([input,value])=>({key:input.dataset.doorField,value})));
      saving=request({op:'save',walls:ids,patch}).then(async()=>{
        for(const [input,value] of values)if(read(input)===value)dirty.delete(input.dataset.doorField);
        for(const key of ['door','ds'])if(key==='door'&&Object.hasOwn(patch,'doorDiscovered')||key==='ds'&&patch.broken){const input=root.querySelector(`[name="${key}"]`);if(input)input.value=String(primary[key]);}
        await refresh();status('Door settings saved.');
      }).finally(()=>{saving=null;});
      return saving;
    };
    box.querySelector('[data-save-doors]').addEventListener('click',safe(save));
    const form=root.matches?.('form')?root:root.querySelector('form');let resubmitting=false;
    form?.addEventListener('submit',async event=>{if(resubmitting||!dirty.size)return;event.preventDefault();event.stopImmediatePropagation();
      try{await save();resubmitting=true;form.requestSubmit(event.submitter??undefined);}catch(error){ui.notifications.error(error.message);}},true);
    let generation=0;
    const refresh=async()=>{
      const revision=++generation,fresh=await request({op:'config',walls:ids});
      const groups={hazard:[],key:[],lock:[]};
      for(const kind of ['hazard','lock']){
        for(const uuid of new Set(fresh.configs.map(c=>c[kind+'Uuid']).filter(Boolean))){
          let doc;try{doc=await fromUuid(uuid);}catch{}
          groups[kind].push({uuid,name:doc?.name??`${kind==='lock'?'Lock':'Hazard'} (unavailable)`,ids:[uuid]});
        }
        if(fresh.configs.some(c=>!c[kind+'Uuid'] && (kind==='hazard'?c.trapDC!=null:c.lockDC!==20)))groups[kind].push({uuid:'',name:kind==='hazard'?'Existing trap (unlinked)':'Existing lock (unlinked)',ids:[]});
      }
      const remaining=new Set(fresh.configs.flatMap(c=>c.keys));
      for(const item of game.items){const matches=[...itemIdentities(item)].filter(id=>remaining.has(id));if(!matches.length)continue;
        groups.key.push({uuid:item.uuid,name:item.name,ids:matches});matches.forEach(id=>remaining.delete(id));}
      for(const id of remaining){let doc;try{if(/^(Item\.|Actor\.|Compendium\.)/.test(id))doc=await fromUuid(id);}catch{}
        if(doc){const matches=[...itemIdentities(doc)].filter(key=>remaining.has(key));matches.forEach(key=>remaining.delete(key));groups.key.push({uuid:doc.uuid,name:doc.name,ids:matches});}
        else {remaining.delete(id);groups.key.push({uuid:null,name:'Key (original unavailable)',ids:[id]});}}
      if(revision!==generation||!box.isConnected)return;
      for(const input of fields){const key=input.dataset.doorField;if(dirty.has(key))continue;
        const value=common(fresh.configs,key);
        if(input.type==='checkbox'){input.checked=value===true;input.indeterminate=value==null;}
        else input.value=value==null?'':String(value);
      }
      for(const kind of ['hazard','key','lock']){
        const list=box.querySelector(`[data-door-links="${kind}"]`);list.replaceChildren();
        for(const group of groups[kind]){
          const row=document.createElement('div');row.className='kwm-door-linked';
          const link=document.createElement(group.uuid?'a':'span');link.textContent=group.name;
          if(group.uuid){link.className='content-link';link.dataset.link='';link.dataset.uuid=group.uuid;link.dataset.type=kind==='hazard'?'Actor':'Item';link.draggable=true;
            link.addEventListener('dragstart',event=>event.dataTransfer.setData('text/plain',JSON.stringify({type:link.dataset.type,uuid:group.uuid})));
            link.addEventListener('click',safe(async()=>{const doc=await fromUuid(group.uuid);doc?.sheet?.render(true);}));}
          const remove=document.createElement('button');remove.type='button';remove.className='kwm-door-remove';remove.title=`Remove ${kind} from selected doors`;remove.setAttribute('aria-label',remove.title);remove.innerHTML='<i class="fas fa-times" inert></i>';
          remove.addEventListener('click',safe(async()=>{await request({op:kind==='key'?'remove-key':'clear-'+kind,walls:ids,keys:group.ids,item:group.uuid});await refresh();status('Assignment removed from selected doors.');}));
          row.append(link,remove);list.append(row);
        }
        if(!groups[kind].length){const empty=document.createElement('span');empty.className='kwm-door-empty';empty.textContent='None assigned';list.append(empty);}
      }
      if(fresh.configs.some(c=>c.trapDC!=null&&!c.hazardUuid || c.lockDC!==20&&!c.lockUuid))status('Existing unlinked trap/lock settings are preserved. Drop a document to replace them.');
    };
    for(const zone of box.querySelectorAll('[data-door-drop]')){
      zone.addEventListener('dragover',event=>{event.preventDefault();event.stopPropagation();zone.classList.add('is-dragover');});
      zone.addEventListener('dragleave',()=>zone.classList.remove('is-dragover'));
      zone.addEventListener('drop',safe(async event=>{zone.classList.remove('is-dragover');const data=JSON.parse(event.dataTransfer.getData('text/plain')),kind=zone.dataset.doorDrop;
        if(!data.uuid || data.type!==(kind==='hazard'?'Actor':'Item'))throw Error(kind==='hazard'?'Drop a PF2e hazard Actor':'Drop an Item into this box');
        await request({op:'assign-'+kind,walls:ids,item:data.uuid});await refresh();status(`${kind==='key'?'Key':kind==='lock'?'Lock':'Hazard'} assigned to selected doors.`);
      }));
    }
    box.querySelector('[data-generate-key]').addEventListener('click',safe(async()=>{const data=await keyDialog();if(!data||data==='cancel')return;
      const key=await request({op:'generate-key',walls:ids,input:data});await refresh();status(`${key.name} created and assigned.`);}));
    await refresh();
  };
  Hooks.on('renderWallConfig',(app,html,context,options)=>render(app,html,context,options).catch(error=>ui.notifications.error(error.message)));
}
