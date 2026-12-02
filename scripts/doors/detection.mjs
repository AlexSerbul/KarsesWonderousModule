import {MODULE_ID as ID} from '../settings.mjs';
import {inSeekArea, visualSeekReach} from '../seek.mjs';
import {degreeOfSuccess} from '../stealth-rules.mjs';
import {prepareScentObserver, lookupHearing} from '../scent.mjs';
import {oppositeTargets} from './platform.mjs';
import {escapeHTML as escape} from '../stealth-ui.mjs';
import {naturalResult as natural} from '../stealth.mjs';
const has = (actor, condition) => !!actor?.hasCondition?.(condition) || !!actor?.statuses?.has?.(condition);
export function doorSummary(rows) {
  return rows.length ? `<section class="kwm-door-results">${rows.map(row => `<p><strong>${escape(row.name)}</strong>: ${escape(row.text)}</p>`).join('')}</section>` : '';
}
export async function gmDoorMessage(content, token) {
  return ChatMessage.create({content, speaker: ChatMessage.getSpeaker({token}), blind: true,
    whisper: game.users.filter(user => user.isGM).map(user => user.id)});
}
export async function detectPeek(result, token, wall) {
  const api = game.modules.get(ID).api, rows = [];
  // Reuse the existing observer hearing cache and door policy. No second
  // propagation algorithm or special door-listening exception is needed.
  for (const observer of oppositeTargets(wall, token, Array.from(token.parent.tokens)).filter(t => t.actor?.isOfType?.('creature'))) {
    if (has(observer.actor, 'dead')) continue;
    await prepareScentObserver(observer, [token], {includeHearing:true});
    if (!lookupHearing(observer, token)?.reachable) continue;
    const statistic = observer.actor.getStatistic('perception');
    const dc = (statistic?.withRollOptions?.({origin: token.actor}) ?? statistic)?.dc?.value;
    if (!Number.isFinite(dc)) {rows.push({name:observer.name,text:'GM review: native opposing DC unavailable'}); continue;}
    const previous = api.detectionState(token, observer), degree = degreeOfSuccess(result.roll.total, dc, natural(result.roll));
    if (degree < 2 && ['undetected','unnoticed'].includes(previous)) await api.setDetection(token, observer, 'hidden',
      {manual:false,source:'door-peek',causes:[{type:'door-peek',wall:wall.uuid}]});
    rows.push({name:observer.name,text:`${result.roll.total} vs Perception DC ${dc}: ${degree >= 2 ? 'peek unnoticed' : 'peek may be noticed; position located by hearing'}`});
  }
  if (rows.length) await gmDoorMessage(doorSummary(rows), token);
}
let storeOf = null;
export function connectSecretDoorStore(store) {storeOf = store;}
export async function discoverSecretDoors({seeker, roll, area}) {
  if (!game.user.isGM || !storeOf || !game.settings.get(ID, 'doorsEnabled')) return [];
  const rows = [];
  for (const wall of seeker.parent.walls) {
    if (!wall.door) continue;
    const config = await storeOf.get(wall);
    const checks=[];
    if(wall.door===2 && config.secretDC!=null) checks.push({kind:'secret',dc:config.secretDC});
    if(config.trapDC!=null && !config.trapDisabled && !wall.flags?.[ID]?.doorPublic?.trapDiscovered) checks.push({kind:'trap',dc:config.trapDC});
    if(!checks.length) continue;
    const center = {x: (wall.c[0] + wall.c[2]) / 2, y: (wall.c[1] + wall.c[3]) / 2};
    const sample = {parent: wall.parent, level: seeker.level, object: {center, w: 2, h: 2}};
    if (inSeekArea(sample, area) !== true || !visualSeekReach(seeker, sample)) continue;
    const updates={};
    for(const check of checks){
      const degree = degreeOfSuccess(roll.total, check.dc, natural(roll));
      if(degree>=2){if(check.kind==='secret')updates.door=1;else updates[`flags.${ID}.doorPublic.trapDiscovered`]=true;}
      rows.push({name:check.kind==='secret'?'Secret door':'Door trap',wall:wall.uuid,total:roll.total,dc:check.dc,degree,
        text:`${roll.total} vs Stealth DC ${check.dc}: ${degree>=2 ? check.kind==='secret'?'discovered; converted to a regular door':'trap discovered; party marker added':'not discovered'}`});
    }
    if(Object.keys(updates).length)await wall.update(updates);
  }
  return rows;
}
