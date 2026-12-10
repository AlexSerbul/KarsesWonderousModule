import {cachedExplorationMessage,explorationCheck,explorationActivity} from '../exploration-session.mjs';
import {installGMRequests} from '../gm-requests.mjs';
import {MODULE_ID as ID} from '../settings.mjs';
import {doorPoint, matchesDoorClick} from './rules.mjs';
import {hazardDisableMethods} from './traps.mjs';
import {recordDoorCheck} from './presentation.mjs';
const scopes = new Map();
const outcomes = ['criticalFailure', 'failure', 'success', 'criticalSuccess'];
const doorRollMode = action => action === 'peek' ? {rollMode:'blindroll',messageMode:'blind'} : {rollMode:'publicroll',messageMode:'public'};
export function activeAvoidNotice(token) {
  const session=token.getFlag?.(ID,'stealth');
  if(explorationCheck(token.actor,token.parent?.id,'avoid-notice')?.active===false)return false;
  if(!explorationActivity(token.actor,'avoid-notice') && (!session?.active || session.activity!=='avoid-notice'))return false;
  const message=cachedExplorationMessage(token,'avoid-notice')??game.messages?.get(session?.report);
  return Number.isFinite(message?.rolls?.[0]?.total);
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
    const client=scope.ticket?{dc:null,kwmDoorTicket:scope.ticket,kwmDoorAdjustments:(context.dosAdjustments??[]).map(a=>({adjustments:a.adjustments,predicate:a.predicate?Array.from(a.predicate):[],...(a.options?{options:Array.from(a.options)}:{})}))}:{};
    return original.call(this, check, {...context,...client, kwmDoorInteraction: scope, ...doorRollMode(scope.action), skipDialog: false}, undefined, ...args.slice(1));
  };
}
export async function nativeDoorRoll(action, token, wall, config, user, methodId) {
  const slug = {pick: 'pick-a-lock', force: 'force-open', peek: 'hide', disable:'disable-device'}[action];
  const native = game.pf2e.actions?.get?.(slug);
  if (scopes.has(token.actor.uuid)) throw Error('A door check is already running for this creature');
  const client=!!config.clientTicket;
  const dc = client?null:action==='force' ? config.forceDC??config.lockDC : action==='pick' ? config.lockDC : action === 'disable' ? config.disableDC : null;
  const modifiers = action === 'force' && config.jammed ? [new game.pf2e.Modifier({slug: 'door-jammed', label: 'Jammed door', modifier: -2, type: 'circumstance'})] : [];
  scopes.set(token.actor.uuid, {action, wall: wall.uuid, token: token.uuid, requester: user.id,ticket:config.clientTicket});
  try {
    const hazard=!client&&action==='disable' && config.hazardUuid ? await fromUuid(config.hazardUuid) : null;
    if(action==='disable'&&config.hazardUuid&&hazard?.type!=='hazard')throw Error('The linked hazard is unavailable. Reassign it before disabling.');
    if(action==='disable' && (hazard?.type==='hazard'||client&&config.clientMethod)){
      const methods=client?[config.clientMethod]:hazardDisableMethods(hazard),method=methodId?methods.find(m=>m.id===methodId):methods.length===1?methods[0]:null;
      if(!method)throw Error(methods.length?'Choose one of this hazard’s disabling methods':'This hazard has no supported inline skill check. Open its sheet to resolve disabling.');
      const statistic=token.actor.getStatistic?.(method.skill)??token.actor.skills?.[method.skill];
      if(!statistic?.check?.roll)throw Error('Native hazard skill check unavailable');
      if(Number.isFinite(statistic.rank)&&statistic.rank<method.minRank)throw Error('This creature does not meet the hazard’s skill proficiency requirement');
      if(method.skill==='thievery'&&native?.use){
        const results=await native.use({actors:[token.actor],target:hazard,difficultyClass:client?undefined:{value:method.dc,visible:false},rollOptions:['door:disable',...(config.clientOptions??[])],...doorRollMode(action),skipDialog:false});
        const result=Array.isArray(results)?results[0]:results;if(!result?.roll)return null;
        const degree=outcomes.indexOf(result.outcome);if(!client&&degree<0)throw Error('Native hazard check returned no degree of success; trap unchanged');
        if(!client)await recordDoorCheck(result.message,{name:hazard.name,hazardUuid:hazard.uuid,total:result.roll.total,dc:method.dc,degree,action});
        return {...result,degree,disableDC:method.dc};
      }
      let message,outcome;
      const roll=await statistic.check.roll({token,target:hazard,dc:client?undefined:{value:method.dc,visible:false},title:client?'Disable door trap':`Disable ${hazard.name}`,
        extraRollOptions:['door:disable',...(config.clientOptions??[]),...(method.skill==='thievery'?['action:disable-a-device']:[])],traits:method.traits,...doorRollMode(action),skipDialog:false,
        callback:(_roll,result,created)=>{outcome=result;message=created;}});
      if(!roll)return null;
      const degree=Number.isInteger(roll.degreeOfSuccess)?roll.degreeOfSuccess:outcomes.indexOf(outcome);
      if(!client&&(degree<0||degree>3))throw Error('Native hazard check returned no degree of success; trap unchanged');
      if(!client)await recordDoorCheck(message,{name:hazard.name,hazardUuid:hazard.uuid,total:roll.total,dc:method.dc,degree,action});
      return {roll,message,degree,disableDC:method.dc};
    }
    if(action==='disable' && dc==null&&!client)throw Error('No disabling DC is configured. Assign a hazard with a supported disabling check.');
    if (!native?.use) throw Error(`Native PF2e ${slug} action unavailable`);
    const results = await native.use({actors: [token.actor], target: hazard?.type==='hazard'?hazard:null, modifiers,
      difficultyClass: dc == null ? undefined : {value: dc, visible: false},
      rollOptions: [`door:${action}`,...(config.clientOptions??[])], ...doorRollMode(action),skipDialog:false});
    const result = Array.isArray(results) ? results[0] : results;
    if (!result?.roll) return null;
    const degree = outcomes.indexOf(result.outcome);
    if (dc != null && degree < 0) throw Error('Native action returned no degree of success; door unchanged');
    if(!client&&action==='peek' && result.message)await game.modules?.get(ID)?.api?.assessStealth?.(result.message,token);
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
/** Shared GM-authorized request service, retaining existing door packet names. */
export function installDoorTransport(handle) {return installGMRequests({handle,requestFlag:'doorRequest',replyType:'kwm-door-result',label:'Door interaction'});}
