import {MODULE_ID as ID} from './settings.mjs';
let environmentVersion=0;
export const explorationEnvironment=()=>environmentVersion;
export const invalidateExplorationEnvironment=()=>++environmentVersion;

export const explorationActivity = (actor, action) => (actor?.system?.exploration ?? []).some(id => {
  const item = actor.items?.get?.(id); return (item?.slug ?? item?.system?.slug) === action;
}) || (actor?.itemTypes?.effect ?? []).some(item => !item.isExpired && item.getFlag?.(ID, 'explorationActivity') === action);

/** Pointers contain no secret totals or target identities. Results stay in private native messages. */
export function explorationCheck(actor, scene, action) {
  const saved = actor?.getFlag?.(ID, 'explorationChecks')?.[scene]?.[action];
  if (saved) return saved;
  const legacy = actor?.getFlag?.(ID, action === 'search' ? 'searchRoll' : 'stealthRoll');
  const message = globalThis.game?.messages?.get?.(legacy?.message ?? legacy?.report);
  return message?.speaker?.scene === scene && (action === 'search' ||
    message.flags?.pf2e?.context?.options?.includes('action:avoid-notice'))
    ? {...legacy, message: message.id, scene} : null;
}

export async function rememberExplorationCheck(actor, scene, action, message) {
  if (!actor?.setFlag || !message?.id) return;
  const previous = explorationCheck(actor, scene, action);
  if (previous?.message === message.id) return;
  if ((previous?.timestamp ?? 0) > (message.timestamp ?? 0)) return;
  // A dotted flag update preserves other scenes/activities when clients act concurrently.
  const value = {message: message.id, scene, timestamp: message.timestamp ?? Date.now(), active: true, generation: previous?.generation ?? 0};
  await actor.update({[`flags.${ID}.explorationChecks.${scene}.${action}`]: value}, {kwmExplorationInternal: true});
}

export function cachedExplorationMessage(subject, action) {
  const pointer = explorationCheck(subject?.actor, subject?.parent?.id, action);
  if(pointer?.active===false)return null;
  const message = globalThis.game?.messages?.get?.(pointer?.message);
  return message?.speaker?.scene === subject?.parent?.id ? message : null;
}

/** Stopping an activity ends its cached activation without undoing prior discoveries. */
export async function stopExplorationCheck(actor,action) {
  const checks=actor?.getFlag?.(ID,'explorationChecks')??{};
  const change={};
  for(const [scene,entries] of Object.entries(checks)) {
    const pointer=entries[action];
    if(pointer && pointer.active!==false)change[`flags.${ID}.explorationChecks.${scene}.${action}`]={...pointer,active:false,generation:(pointer.generation??0)+1};
  }
  if(Object.keys(change).length)await actor.update(change,{kwmExplorationInternal:true});
}

export const stopSearchCheck=actor=>stopExplorationCheck(actor,'search');

/** Repeated activation shares one pending native check. Explicit rerolls bypass this cache. */
export function explorationStarter() {
  const pending = new Map(), completed = new Map();
  return async (subject, action, roll) => {
    const pointer = explorationCheck(subject.actor, subject.parent.id, action);
    const key = `${subject.actor.uuid}:${subject.parent.id}:${action}:${pointer?.generation??0}`;
    if (pending.has(key)) return pending.get(key);
    if (pointer?.message && pointer.active!==false) return pointer;
    if (completed.has(key)) return completed.get(key);
    const job = (async () => {
      const message = await roll();
      // Native Statistic.check.roll returns a roll, not its message. The GM's
      // createChatMessage consumer records the authoritative scene pointer.
      if(message) {completed.set(key,message); if(completed.size>1000)completed.delete(completed.keys().next().value);}
      return message;
    })();
    pending.set(key, job);
    try {return await job;} finally {pending.delete(key);}
  };
}

/** Native initiative options identify the statistic actually rolled, not actor preference. */
export function stealthInitiative(context) {
  const options = new Set(context?.options ?? []);
  return context?.type === 'initiative' && (options.has('stealth') || options.has('skill:stealth'));
}

/** Re-evaluate native target predicates/stacking with the cached die and chosen roll options. */
export function contextualCheckTotal(actor, statisticName, target, roll, context = {}) {
  const statistic = actor?.getStatistic?.(statisticName);
  if (!statistic?.withRollOptions || !Number.isFinite(roll?.total)) return roll?.total;
  const extraRollOptions = [...(context.options ?? [])].filter(option => !option.startsWith('target:'));
  try {
    const base = context.kwmExplorationBase ?? statistic.withRollOptions({extraRollOptions}).check?.mod;
    const targetActor=target.actor??target;
    const contextual=extraRollOptions.filter(option=>option!=='trap-finder');
    if((targetActor.system?.traits?.value??[]).includes('trap')&&(actor.itemTypes?.feat??[]).some(f=>f.slug==='trap-finder'))contextual.push('trap-finder');
    const next = statistic.withRollOptions({target: targetActor, extraRollOptions:contextual}).check?.mod;
    return Number.isFinite(base) && Number.isFinite(next) ? roll.total + next - base : roll.total;
  } catch {return roll.total;}
}
export function explorationBase(actor,name,context){
  try{return actor?.getStatistic?.(name)?.withRollOptions?.({target:context.target?.actor,extraRollOptions:[...(context.options??[])]})?.check?.mod;}
  catch{return undefined;}
}

export function hazardSearchRank(hazard){
  const details=hazard?.system?.attributes?.stealth?.details??'';
  const text=String(details.value??details).replace(/<[^>]*>/g,'');
  const name=text.match(/\((trained|expert|master|legendary)\)/i)?.[1]?.toLowerCase();
  return ({trained:1,expert:2,master:3,legendary:4})[name]??0;
}
export function canSearchHazard(actor,hazard){
  return Number(actor?.perception?.rank??actor?.getStatistic?.('perception')?.rank??actor?.system?.perception?.rank??0)>=hazardSearchRank(hazard);
}
