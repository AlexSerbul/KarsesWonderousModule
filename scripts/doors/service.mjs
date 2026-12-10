import {MODULE_ID as ID} from '../settings.mjs';
import {actionsFor, adjacent, possessesKey, thievesToolkit, lockOutcome, forceOutcome, disableOutcome, DOOR} from './rules.mjs';

export const doorStamp = wall => JSON.stringify([wall.uuid, wall.door, wall.ds, wall.c, wall._stats?.modifiedTime]);
/** Authority-side policy, injectable for tests and future module separation. */
export class DoorService {
  constructor(adapters) {Object.assign(this, adapters);}
  async resolve(request, user) {
    if (!user?.active) throw Error('User is not connected');
    const wall = await this.document(request.wall), token = await this.document(request.token);
    if (wall?.documentName !== 'Wall' || token?.documentName !== 'Token' || !wall.door
      || wall.parent?.id !== token.parent?.id || wall.parent?.id !== this.scene().id) throw Error('Door and token must be on the viewed scene');
    if (!token.actor?.isOfType?.('creature') || !user.isGM && !token.actor.testUserPermission(user, 'OWNER')) throw Error('You must own the interacting creature');
    if (!user.isGM && wall.door === DOOR.SECRET) throw Error('Door unavailable');
    if (!user.isGM && (!user.can('WALL_DOORS') || this.paused())) throw Error('Door interaction is not permitted');
    if (!adjacent(wall, token, this.scale()) || !await this.approach(wall, token)) throw Error('Move next to the door on the same accessible level');
    let config = await this.store.get(wall);
    if(wall.ds===DOOR.LOCKED && config.progress>=config.complexity){
      await this.store.patch([wall],{progress:0});config=await this.store.get(wall);
    }
    const actions = actionsFor(wall, config, {isGM: user.isGM, inReach: true, hasTools:!!thievesToolkit(token.actor),hasKey: possessesKey(token.actor, config.keys),trapFound:!!wall.flags?.[ID]?.doorPublic?.trapDiscovered});
    return {wall, token, config, actions};
  }
  async execute(request, user) {
    if (!['menu', 'execute'].includes(request.op)) throw Error('Invalid door operation');
    const before = await this.resolve(request, user), {wall, token, config, actions} = before;
    if (request.op === 'menu') return {actions, stamp: doorStamp(wall), reusePeek:actions.includes('peek') && !!await this.reusePeek?.(token), disableMethods: actions.includes('disable') && this.methods
      ? (await this.methods(config)).map(({id,skill,minRank})=>({id,skill,minRank})) : []};
    if(request.action==='pick' && !thievesToolkit(token.actor))throw Error("A usable thieves' toolkit is required in inventory");
    if (!actions.includes(request.action) || request.stamp !== doorStamp(wall)) throw Error('Door changed; reopen the interaction menu');
    if (['open', 'close', 'lock', 'unlock'].includes(request.action)) {
      const states = {open: DOOR.OPEN, close: DOOR.CLOSED, lock: DOOR.LOCKED, unlock: DOOR.CLOSED};
      if(request.action==='open')await this.trigger(wall,{user:user.id,token,opening:true});
      await wall.update({ds: states[request.action]}, {sound: true,[ID]:{trapHandled:request.action==='open'}});
      if (request.action === 'lock' || request.action === 'unlock') await this.store.patch([wall], {progress: 0});
      return {ok: true};
    }
    const result = request.action==='peek' && await this.reusePeek?.(token) ? {reusedStealth:true}
      : await this.roll(request.action, token, wall, config, user, request.method,request);
    if (!result) return {cancelled: true};
    if(result.reusedStealth)await this.assessPeek?.(token,wall);
    // Rolling can leave a dialog open. Revalidate ownership, adjacency, key and state.
    const after = await this.resolve(request, user);
    if (request.stamp !== doorStamp(wall) || after.config.revision !== config.revision || !after.actions.includes(request.action)) {
      await this.review('Door or creature changed while rolling; no door change applied', wall, token); return {cancelled: true};
    }
    if (request.action === 'pick') {
      const outcome = lockOutcome(config, result.degree);
      await this.store.patch([wall], {progress: outcome.progress});
      if (outcome.unlocked) await wall.update({ds: DOOR.CLOSED}, {sound: true});
      if (outcome.toolkitBroken) await this.review('Critical failure: toolkit broken; repair or replacement picks required', wall, token);
    } else if (request.action === 'disable') {
      if (!Number.isFinite(result.disableDC ?? config.disableDC)) {await this.review('No hazard disabling DC available; open the linked hazard to resolve it',wall,token);return {ok:true};}
      const outcome = disableOutcome(config,result.degree);
      await this.store.patch([wall],{disableProgress:outcome.progress,trapDisabled:outcome.disabled});
      if (outcome.disabled) await wall.update({'flags.multi-point-token-vision.doorPublic.trapDiscovered':false});
      else if (config.disableComplexity == null) await this.review('Disabling progress recorded; GM must configure required successes for this hazard',wall,token);
      if (outcome.triggered) await this.trigger(wall,{user:user.id,token,reason:'Critical failure to Disable a Device'});
    } else if (request.action === 'force') {
      const outcome = forceOutcome(config, result.degree);
      await this.store.patch([wall], {broken: outcome.broken, jammed: outcome.jammed});
      if (outcome.opened) {
        await this.trigger(wall,{user:user.id,token,opening:true});
        await wall.update({ds: DOOR.OPEN,[`flags.${ID}.doorPublic.broken`]:outcome.broken}, {sound: true,[ID]:{trapHandled:true}});
      }
    } else if (request.action === 'peek') {
      return {ok: true, peek: {wall: wall.uuid, token: token.uuid, stamp: doorStamp(wall)}};
    }
    return {ok: true};
  }
}
