import {MODULE_ID as ID} from '../settings.mjs';
import {DoorStore} from './store.mjs';
import {DoorService, doorStamp} from './service.mjs';
import {matchesDoorClick} from './rules.mjs';
import {nativeDoorRoll, doorApproach, installDoorTransport} from './platform.mjs';
import {installPeeking} from './peek.mjs';
import {installDoorConfiguration} from './config-ui.mjs';
import {assignKey, createKey} from './keys.mjs';
import {connectSecretDoorStore, detectPeek, discoverSecretDoors, gmDoorMessage, doorSummary} from './detection.mjs';
import {escapeHTML as escape} from '../stealth-ui.mjs';
import {installDoorTraps, installTrapMarkers} from './traps.mjs';
const LABELS = {open:'Open', close:'Close', peek:'Peek Inside', pick:'Pick a Lock', force:'Force Open', lock:'Lock', unlock:'Unlock',disable:'Disable a Device'};
export function installDoors() {
  if (!CONFIG.Canvas.doorControlClass?.prototype) return;
  const store = new DoorStore(); connectSecretDoorStore(store);
  const traps=installDoorTraps(store);installTrapMarkers();
  const service = new DoorService({document: uuid => fromUuid(uuid), scene: () => canvas.scene,
    scale: () => canvas.dimensions.distancePixels, paused: () => game.paused, store, approach: doorApproach,
    roll: nativeDoorRoll, detect: detectPeek, trigger:traps.trigger,
    review: (text, _wall, token) => gmDoorMessage(`<p>${escape(text)}</p>`, token)});
  let serverQueue = Promise.resolve();
  const handle = (request, user) => {
    const job = serverQueue.catch(() => {}).then(async () => {
      if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) throw Error('Door authority changed; retry the interaction');
      if (!game.settings.get(ID,'doorsEnabled')) throw Error('Extended doors are disabled');
      if (['menu','execute'].includes(request?.op)) return service.execute(request, user);
      if (!user?.isGM) throw Error('Door configuration is GM-only');
      if (!['config','save','assign-key','generate-key','remove-key'].includes(request?.op) || !Array.isArray(request.walls) || request.walls.length > 200) throw Error('Invalid door configuration request');
      const walls = await Promise.all([...new Set(request.walls)].map(uuid => fromUuid(uuid)));
      if (!walls.length || walls.some(w => w?.documentName !== 'Wall' || !w.door)) throw Error('Choose valid doors');
      if (request.op === 'config') return {configs: await Promise.all(walls.map(w => store.get(w)))};
      if (request.op === 'assign-key') return assignKey(await fromUuid(request.item), walls, store);
      if (request.op === 'generate-key') return createKey(request.input, walls, store);
      if (request.op === 'remove-key') {await store.patch(walls, {keys: request.keys}, {removeKeys:true});return {ok:true};}
      const records = await store.patch(walls, request.patch);
      for (let i = 0; i < walls.length; i++) {
        const updates = {};
        for (const name of ['peekable','soundproof']) if (Object.hasOwn(request.patch,name)) updates[`flags.${ID}.doorPublic.${name}`] = records[i].config[name];
        if (Object.hasOwn(request.patch,'trapDC') || records[i].config.trapDisabled) updates[`flags.${ID}.doorPublic.trapDiscovered`]=false;
        if (Object.keys(updates).length) await walls[i].update(updates);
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
      section.innerHTML=result.actions.map(action=>`<button type="button" data-door-action="${action}">${LABELS[action]}</button>`).join('');
      for(const button of section.querySelectorAll('[data-door-action]')) button.addEventListener('click',async()=>{
        if(current.busy) return;
        current.busy=true;
        section.querySelectorAll('button').forEach(b=>{b.disabled=true;});
        try {
          const response=await request({op:'execute',wall:current.wall.uuid,token:current.token.uuid,action:button.dataset.doorAction,stamp:current.stamp});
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
    const dialog=new foundry.applications.api.DialogV2({window:{title:'Door interactions'},content:'<section data-door-actions></section>',
      buttons:[{action:'close',label:'Close menu'}],close:()=>{if(menu?.dialog===dialog)menu=null;}});
    menu={wall,token,dialog,stamp:result.stamp};
    dialog.addEventListener('close',()=>{if(menu?.dialog===dialog)menu=null;},{once:true});
    await dialog.render({force:true});await refresh();
  };
  const proto=CONFIG.Canvas.doorControlClass.prototype;
  for(const name of ['_onMouseDown','_onRightDown']) {
    const wrapper=function(wrapped,event,...args){
      if(!game.settings.get(ID,'doorsEnabled')||!matchesDoorClick(event,game.settings.get(ID,'doorClick'))) return wrapped(event,...args);
      event.stopPropagation();open(this).catch(error=>ui.notifications.warn(error.message));
    };
    if(globalThis.libWrapper?.register)libWrapper.register(ID,`CONFIG.Canvas.doorControlClass.prototype.${name}`,wrapper,'WRAPPER');
    else {const original=proto[name];proto[name]=function(...args){return wrapper.call(this,original.bind(this),...args);};}
  }
  Hooks.on('updateWall',wall=>{if(menu?.wall.uuid===wall.uuid)refresh();});
  Hooks.on('deleteWall',wall=>{if(menu?.wall.uuid===wall.uuid)close();});
  Hooks.on('updateToken',token=>{if(menu?.token.uuid===token.uuid)close();});
  for(const hook of ['createItem','updateItem','deleteItem'])Hooks.on(hook,item=>{if(menu?.token.actor===item.actor)refresh();});
  Hooks.on('canvasTearDown',()=>{close();peek.stop();});
  Hooks.on('updateSetting',setting=>{if((setting.key??setting.id)===ID+'.doorsEnabled'){close();peek.stop();}});
  game.modules.get(ID).api={...game.modules.get(ID).api,doors:{request,discover:discoverSecretDoors,summary:doorSummary,stopPeeking:peek.stop}};
  return {handle,store,service};
}
