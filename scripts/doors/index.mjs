import {DoorRollBroker} from './player-rolls.mjs';
import {MODULE_ID as ID} from '../settings.mjs';
import {DoorStore} from './store.mjs';
import {DoorService, doorStamp} from './service.mjs';
import {nativeDoorRoll, activeAvoidNotice, doorApproach, installDoorTransport, installDoorClicks, installDoorState} from './platform.mjs';
import {installPeeking} from './peek.mjs';
import {installDoorConfiguration} from './config-ui.mjs';
import {assignKey, createKey} from './keys.mjs';
import {connectSecretDoorStore, discoverSecretDoors, gmDoorMessage, doorSummary} from './detection.mjs';
import {escapeHTML as escape} from '../stealth-ui.mjs';
import {installDoorTraps, installTrapMarkers} from './traps.mjs';
import {hazardPreset,hazardDisableMethods} from './traps.mjs';
import {lockPreset, DEFAULTS} from './rules.mjs';
import {doorActionsHTML,doorMenuHTML,promptDoorRoll,installDoorCheckMessages} from './presentation.mjs';
export function installDoors() {
  if (!CONFIG.Canvas.doorControlClass?.prototype) return;
  const store = new DoorStore(); connectSecretDoorStore(store);
  installDoorState(store);
  const traps=installDoorTraps(store);installTrapMarkers();
  installDoorCheckMessages();
  const service = new DoorService({document: uuid => fromUuid(uuid), scene: () => canvas.scene,
    scale: () => canvas.dimensions.distancePixels, paused: () => game.paused, store, approach: doorApproach,
    roll:(...args)=>args[4].id===game.user.id?nativeDoorRoll(...args):broker.resolve(...args), reusePeek:activeAvoidNotice, assessPeek:(token,wall)=>game.modules.get(ID).api.assessPeek(token,wall), trigger:traps.trigger,
    methods:async config=>config.hazardUuid?hazardDisableMethods(await fromUuid(config.hazardUuid)):[],
    review: (text, _wall, token) => gmDoorMessage(`<p>${escape(text)}</p>`, token)});
  const broker=new DoorRollBroker(service);
  let serverQueue = Promise.resolve();
  const handle = (request, user) => {
    const job = serverQueue.catch(() => {}).then(async () => {
      if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) throw Error('Door authority changed; retry the interaction');
      if (!game.settings.get(ID,'doorsEnabled')) throw Error('Extended doors are disabled');
      if(request?.op==='prepare-roll')return broker.issue(request,user);
      if (['menu','execute'].includes(request?.op)) return service.execute(request, user);
      if (!user?.isGM) throw Error('Door configuration is GM-only');
      if (!['config','save','assign-key','generate-key','remove-key','assign-lock','assign-hazard','clear-lock','clear-hazard'].includes(request?.op) || !Array.isArray(request.walls) || request.walls.length > 200) throw Error('Invalid door configuration request');
      let walls = await Promise.all([...new Set(request.walls)].map(uuid => fromUuid(uuid)));
      if (!walls.length || walls.some(w => w?.documentName !== 'Wall' || !w.door)) throw Error('Choose valid doors');
      if (request.op === 'config') return {configs: await Promise.all(walls.map(async w => ({...await store.get(w),doorDiscovered:w.door!==2,trapDiscovered:!!w.flags?.[ID]?.doorPublic?.trapDiscovered})))};
      if (request.op === 'assign-key') return assignKey(await fromUuid(request.item), walls, store);
      if (request.op === 'generate-key') return createKey(request.input, walls, store);
      if (request.op === 'remove-key') {await store.patch(walls, {keys: request.keys}, {removeKeys:true});return {ok:true};}
      if(request.op==='assign-lock'){
        const item=await fromUuid(request.item);if(item?.documentName!=='Item')throw Error('Drop a PF2e lock item');
        request={...request,patch:{...lockPreset(item),lockUuid:item.uuid,progress:0,forceDC:null}};
      } else if(request.op==='assign-hazard'){
        const actor=await fromUuid(request.item);request={...request,patch:hazardPreset(actor).patch};
      } else if(request.op==='clear-lock' || request.op==='clear-hazard'){
        const kind=request.op==='clear-lock'?'lock':'hazard',configs=await Promise.all(walls.map(w=>store.get(w)));
        walls=walls.filter((_wall,index)=>configs[index][kind+'Uuid']===request.item);
        if(!walls.length)return {ok:true};
        request={...request,patch:kind==='lock'?{lockUuid:'',lockDC:DEFAULTS.lockDC,complexity:DEFAULTS.complexity,progress:0,forceDC:null}
          :{hazardUuid:'',trapDC:null,disableDC:null,disableComplexity:1,disableProgress:0,trapDisabled:false}};
      }
      const {doorDiscovered,trapDiscovered,...configPatch}=request.patch??{};
      for(const value of [doorDiscovered,trapDiscovered])if(value!==undefined&&typeof value!=='boolean')throw Error('Invalid discovery state');
      const records = await store.patch(walls, configPatch);
      for (let i = 0; i < walls.length; i++) {
        const updates = {};
        for (const name of ['peekable','soundproof','broken']) if (Object.hasOwn(configPatch,name)) updates[`flags.${ID}.doorPublic.${name}`] = records[i].config[name];
        if (Object.hasOwn(configPatch,'trapDC') || records[i].config.trapDisabled) updates[`flags.${ID}.doorPublic.trapDiscovered`]=false;
        if(doorDiscovered!==undefined)updates.door=doorDiscovered?1:2;
        if(trapDiscovered!==undefined)updates[`flags.${ID}.doorPublic.trapDiscovered`]=trapDiscovered;
        if(configPatch.broken===true)updates.ds=1;
        if (Object.keys(updates).length) await walls[i].update(updates,{[ID]:{trapHandled:true}});
      }
      return {ok:true};
    });
    serverQueue = job.catch(() => {}); return job;
  };
  const request = installDoorTransport(handle), peek = installPeeking();
  installDoorConfiguration(request);
  let menu = null;
  const close = async () => {const old=menu;menu=null;if(old?.dialog.rendered) await old.dialog.close();};
  const refresh = async () => {
    const current=menu;if(!current || current.busy) return;
    try {
      const result=await request({op:'menu',wall:current.wall.uuid,token:current.token.uuid});
      if(menu!==current) return;
      current.stamp=result.stamp;
      const section=current.dialog.element.querySelector('[data-door-actions]');
      section.innerHTML=doorActionsHTML(result.actions);
      current.dialog.element.querySelector('[data-door-state]').textContent=current.wall.ds===1?'Open':current.wall.ds===2?'Locked':'Closed';
      for(const button of section.querySelectorAll('[data-door-action]')) button.addEventListener('click',async()=>{
        if(current.busy) return;
        current.busy=true;
        section.querySelectorAll('button').forEach(b=>{b.disabled=true;});
        try {
          const action=button.dataset.doorAction;
          const prompt=['peek','pick','force','disable'].includes(action)&&!(action==='peek'&&result.reusePeek)?await promptDoorRoll(action,current.token,result.disableMethods):{};
          if(!prompt || menu!==current){current.busy=false;if(menu===current)await refresh();return;}
          let check={};
          if(['peek','pick','force','disable'].includes(action)&&!(action==='peek'&&result.reusePeek)&&game.users.activeGM?.id!==game.user.id){
            const plan=await request({op:'prepare-roll',wall:current.wall.uuid,token:current.token.uuid,action,method:prompt.method,stamp:current.stamp});
            const rolled=await nativeDoorRoll(action,current.token,current.wall,plan.config,game.user,prompt.method);
            if(!rolled?.message){current.busy=false;if(menu===current)await refresh();return;}
            check={ticket:plan.ticket,check:rolled.message.uuid};
          }
          const response=await request({op:'execute',wall:current.wall.uuid,token:current.token.uuid,action,method:prompt.method,stamp:current.stamp,...check});
          current.busy=false;
          if(response.peek) {await close();await peek.start(response.peek);} else if(menu===current) await refresh();
        } catch(error) {current.busy=false;ui.notifications.warn(error.message);if(menu===current) await refresh();}
      });
    } catch(error) {await close();ui.notifications.warn(error.message);}
  };
  const open = async control => {
    await close(); const wall=control.wall.document;
    if(wall.door===2&&!game.user.isGM) return;
    const controlled=canvas.tokens.controlled.filter(t=>t.actor?.isOfType?.('creature')&&t.actor.isOwner);
    if(controlled.length!==1) return ui.notifications.warn('Control exactly one adjacent creature');
    const token=controlled[0].document;
    const result=await request({op:'menu',wall:wall.uuid,token:token.uuid});
    const dialog=new foundry.applications.api.DialogV2({window:{title:'Door interactions'},position:{width:340},content:doorMenuHTML(wall,token),
      buttons:[{action:'close',label:'Close menu'}],close:()=>{if(menu?.dialog===dialog)menu=null;}});
    menu={wall,token,dialog,stamp:result.stamp};
    dialog.addEventListener('close',()=>{if(menu?.dialog===dialog)menu=null;},{once:true});
    await dialog.render({force:true});await refresh();
  };
  installDoorClicks(open);
  Hooks.on('updateWall',wall=>{if(menu?.wall.uuid===wall.uuid)refresh();});
  Hooks.on('deleteWall',wall=>{if(menu?.wall.uuid===wall.uuid)close();});
  Hooks.on('updateToken',token=>{if(menu?.token.uuid===token.uuid)close();});
  for(const hook of ['createItem','updateItem','deleteItem'])Hooks.on(hook,item=>{if(menu?.token.actor===item.actor)refresh();});
  Hooks.on('canvasTearDown',()=>{close();peek.stop();});
  Hooks.on('updateSetting',setting=>{if((setting.key??setting.id)===ID+'.doorsEnabled'){close();peek.stop();}});
  game.modules.get(ID).api={...game.modules.get(ID).api,doors:{request,discover:discoverSecretDoors,summary:doorSummary,stopPeeking:peek.stop}};
  return {handle,store,service};
}
