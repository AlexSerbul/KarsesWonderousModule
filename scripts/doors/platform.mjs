import {MODULE_ID as ID} from '../settings.mjs';
import {doorPoint, matchesDoorClick} from './rules.mjs';
import {hazardDisableMethods} from './traps.mjs';
import {recordDoorCheck} from './presentation.mjs';
const scopes = new Map();
const outcomes = ['criticalFailure', 'failure', 'success', 'criticalSuccess'];
const doorRollMode = action => action === 'peek' ? {rollMode:'blindroll',messageMode:'blind'} : {rollMode:'publicroll',messageMode:'public'};
export function activeAvoidNotice(token) {
  const session=token.getFlag?.(ID,'stealth');
  if(!session?.active || session.activity!=='avoid-notice')return false;
  const message=game.messages?.get(session.report);
  return Number.isFinite(message?.rolls?.[0]?.total) && !message.flags?.pf2e?.context?.isReroll;
}
export function installDoorClicks(open) {
  const proto=CONFIG.Canvas.doorControlClass.prototype;
  for(const name of ['_onMouseDown','_onRightDown']) {
    const wrapper=function(wrapped,event,...args){
      const enabled=game.settings.get(ID,'doorsEnabled');
      if(!enabled||!matchesDoorClick(event,game.settings.get(ID,'doorClick'))){
        if(enabled && this.wall?.document?.flags?.[ID]?.doorPublic?.broken){
          event.stopPropagation();return ui.notifications.warn('This door is broken open. Repair it before closing or locking it.');
        }
        return wrapped(event,...args);
      }
      event.stopPropagation();
      return open(this).catch(error=>ui.notifications.warn(error.message));
    };
    // Modifier-click consumes the event instead of opening the native door.
    // WRAPPER would unregister itself on that intentional no-chain branch.
    if(globalThis.libWrapper?.register)libWrapper.register(ID,`CONFIG.Canvas.doorControlClass.prototype.${name}`,wrapper,'MIXED');
    else {const original=proto[name];proto[name]=function(...args){return wrapper.call(this,original.bind(this),...args);};}
  }
}
export function installDoorState(store) {
  Hooks.on('preUpdateWall',(wall,changes)=>{
    if(game.settings.get(ID,'doorsEnabled') && wall.flags?.[ID]?.doorPublic?.broken && Object.hasOwn(changes,'ds') && Number(changes.ds)!==1){
      ui.notifications.warn('This door is broken open. Repair it before closing or locking it.');return false;
    }
  });
  Hooks.on('updateWall',(wall,changes)=>{
    if(!game.user.isGM || game.users.activeGM?.id!==game.user.id || !game.settings.get(ID,'doorsEnabled') || Number(changes.ds)!==2)return;
    return store.get(wall).then(config=>config.progress ? store.patch([wall],{progress:0}) : null).catch(error=>console.error(ID+' | Reset lock progress',error));
  });
  const sync=async()=>{
    if(!game.user.isGM || game.users.activeGM?.id!==game.user.id || !game.settings.get(ID,'doorsEnabled') || !canvas.ready)return;
    if(!game.journal.find(journal=>journal.getFlag(ID,'doorVault')))return;
    for(const wall of canvas.scene.walls){if(!wall.door)continue;const config=await store.get(wall);
      if(!!wall.flags?.[ID]?.doorPublic?.broken!==config.broken)await wall.update({[`flags.${ID}.doorPublic.broken`]:config.broken,...(config.broken?{ds:1}:{})});
    }
  };
  Hooks.on('canvasReady',()=>sync().catch(error=>console.error(ID+' | Door state',error)));
}
export function wrapDoorRoll(original) {
  return function(check, context = {}, ...args) {
    const scope = scopes.get(context.actor?.uuid ?? context.origin?.actor?.uuid);
    if (!scope) return original.call(this, check, context, ...args);
    // Legacy Check.roll merges its event after context; remove that quick-roll
    // input so it cannot overwrite an explicit dialog or visibility choice.
    return original.call(this, check, {...context, kwmDoorInteraction: scope, ...doorRollMode(scope.action), skipDialog: false}, undefined, ...args.slice(1));
  };
}
export async function nativeDoorRoll(action, token, wall, config, user, methodId) {
  const slug = {pick: 'pick-a-lock', force: 'force-open', peek: 'hide', disable:'disable-device'}[action];
  const native = game.pf2e.actions?.get?.(slug);
  if (scopes.has(token.actor.uuid)) throw Error('A door check is already running for this creature');
  const dc = ['pick','force'].includes(action) ? config.lockDC : action === 'disable' ? config.disableDC : null;
  const modifiers = action === 'force' && config.jammed ? [new game.pf2e.Modifier({slug: 'door-jammed', label: 'Jammed door', modifier: -2, type: 'circumstance'})] : [];
  scopes.set(token.actor.uuid, {action, wall: wall.uuid, token: token.uuid, requester: user.id});
  try {
    const hazard=action==='disable' && config.hazardUuid ? await fromUuid(config.hazardUuid) : null;
    if(action==='disable'&&config.hazardUuid&&hazard?.type!=='hazard')throw Error('The linked hazard is unavailable. Reassign it before disabling.');
    if(action==='disable' && hazard?.type==='hazard'){
      const methods=hazardDisableMethods(hazard),method=methodId?methods.find(m=>m.id===methodId):methods.length===1?methods[0]:null;
      if(!method)throw Error(methods.length?'Choose one of this hazard’s disabling methods':'This hazard has no supported inline skill check. Open its sheet to resolve disabling.');
      const statistic=token.actor.getStatistic?.(method.skill)??token.actor.skills?.[method.skill];
      if(!statistic?.check?.roll)throw Error('Native hazard skill check unavailable');
      if(Number.isFinite(statistic.rank)&&statistic.rank<method.minRank)throw Error('This creature does not meet the hazard’s skill proficiency requirement');
      if(method.skill==='thievery'&&native?.use){
        const results=await native.use({actors:[token.actor],target:hazard,difficultyClass:{value:method.dc,visible:false},rollOptions:['door:disable'],...doorRollMode(action),skipDialog:false});
        const result=Array.isArray(results)?results[0]:results;if(!result?.roll)return null;
        const degree=outcomes.indexOf(result.outcome);if(degree<0)throw Error('Native hazard check returned no degree of success; trap unchanged');
        await recordDoorCheck(result.message,{name:hazard.name,hazardUuid:hazard.uuid,total:result.roll.total,dc:method.dc,degree,action});
        return {...result,degree,disableDC:method.dc};
      }
      let message,outcome;
      const roll=await statistic.check.roll({token,target:hazard,dc:{value:method.dc,visible:false},title:`Disable ${hazard.name}`,
        extraRollOptions:['door:disable',...(method.skill==='thievery'?['action:disable-a-device']:[])],traits:method.traits,...doorRollMode(action),skipDialog:false,
        callback:(_roll,result,created)=>{outcome=result;message=created;}});
      if(!roll)return null;
      const degree=Number.isInteger(roll.degreeOfSuccess)?roll.degreeOfSuccess:outcomes.indexOf(outcome);
      if(degree<0||degree>3)throw Error('Native hazard check returned no degree of success; trap unchanged');
      await recordDoorCheck(message,{name:hazard.name,hazardUuid:hazard.uuid,total:roll.total,dc:method.dc,degree,action});
      return {roll,message,degree,disableDC:method.dc};
    }
    if(action==='disable' && dc==null)throw Error('No disabling DC is configured. Assign a hazard with a supported disabling check.');
    if (!native?.use) throw Error(`Native PF2e ${slug} action unavailable`);
    const results = await native.use({actors: [token.actor], target: hazard?.type==='hazard'?hazard:null, modifiers,
      difficultyClass: dc == null ? undefined : {value: dc, visible: false},
      rollOptions: [`door:${action}`], ...doorRollMode(action),skipDialog:false});
    const result = Array.isArray(results) ? results[0] : results;
    if (!result?.roll) return null;
    const degree = outcomes.indexOf(result.outcome);
    if (dc != null && degree < 0) throw Error('Native action returned no degree of success; door unchanged');
    if(action==='peek' && result.message)await game.modules?.get(ID)?.api?.assessStealth?.(result.message,token);
    if(action!=='peek'&&Number.isFinite(dc))await recordDoorCheck(result.message,{name:hazard?.name??'Door',hazardUuid:hazard?.uuid,total:result.roll.total,dc,degree,action});
    return {...result, degree};
  } finally {scopes.delete(token.actor.uuid);}
}
export function doorApproach(wall, token) {
  const level = token.level?.id ?? token.level;
  if (wall.levels?.size && level && !wall.levels.has(level)) return false;
  const center = token.object.center, p = doorPoint(wall, center), delta = Math.hypot(center.x - p.x, center.y - p.y);
  const near = delta ? {x: p.x + (center.x - p.x) / delta * 2, y: p.y + (center.y - p.y) / delta * 2} : p;
  const backend = CONFIG.Canvas.polygonBackends.move;
  return backend.testCollision({...center, elevation: token.elevation}, {...near, elevation: token.elevation},
    {type: 'move', mode: 'any', source: token.object.vision, level: token.object.vision?.level ?? canvas.level}) === false;
}
/** Socket notifications carry only sanitized replies; requests use server-authored ChatMessage hooks. */
export function installDoorTransport(handle) {
  const pending = new Map(), processed = new Set(), channel = `module.${ID}`;
  let queue = Promise.resolve();
  const activeGM = () => game.user.isGM && game.users.activeGM?.id === game.user.id;
  const request = async payload => {
    if (activeGM()) return handle(payload, game.user);
    if (!game.users.activeGM) throw Error('An active GM is required for door interactions');
    const id = foundry.utils.randomID();
    const promise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {pending.delete(id); reject(Error('Door request timed out'));}, 120000);
      pending.set(id, {resolve, reject, timer});
    });
    try {await ChatMessage.create({content: 'Door interaction request', blind: true,
      whisper: game.users.filter(user => user.isGM).map(user => user.id), flags: {[ID]: {doorRequest: {id, payload}}}});}
    catch (error) {const job = pending.get(id); clearTimeout(job?.timer); pending.delete(id); job?.reject(error);}
    return promise;
  };
  Hooks.on('createChatMessage', (message, _options, creatorId) => {
    const packet = message.getFlag(ID, 'doorRequest');
    if (!activeGM() || typeof packet?.id !== 'string' || packet.id.length > 100 || processed.has(message.id)) return;
    processed.add(message.id); if (processed.size > 1000) processed.delete(processed.values().next().value);
    const user = game.users.get(creatorId);
    queue = queue.catch(() => {}).then(async () => {
      let reply;
      try {
        if (!activeGM()) throw Error('Door authority changed; retry the interaction');
        if (!user?.active || message.author?.id !== creatorId || !message.blind || !message.whisper?.length || !message.whisper.every(id => game.users.get(id)?.isGM)) throw Error('Invalid door request author or recipients');
        reply = {value: await handle(packet.payload, user)};
      } catch (error) {reply = {error: error.message};}
      game.socket.emit(channel, {type: 'kwm-door-result', id: packet.id, user: creatorId, ...reply});
      await message.delete();
    });
  });
  Hooks.once('ready', () => game.socket.on(channel, packet => {
    if (packet?.type !== 'kwm-door-result' || packet.user !== game.user.id) return;
    const job = pending.get(packet.id); if (!job) return;
    clearTimeout(job.timer); pending.delete(packet.id); packet.error ? job.reject(Error(packet.error)) : job.resolve(packet.value);
  }));
  Hooks.on('renderChatMessageHTML', (message, html) => {if (message.getFlag(ID, 'doorRequest')) (html?.[0] ?? html).hidden = true;});
  return request;
}
