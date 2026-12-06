import {MODULE_ID as ID} from "./settings.mjs";
import {isUnseen} from "./stealth-rules.mjs";

export const INTERNAL_CHANGE = "kwmStealthInternal";
export const isManagedCondition = item => !!item?.getFlag?.(ID, "stealthCondition");
export function hasExternalCondition(actor, slug) {
  if (!actor?.hasCondition?.(slug)) return false;
  const conditions = actor.itemTypes?.condition ?? [];
  if (!conditions.some(item => item.slug === slug && isManagedCondition(item))) return true;
  return conditions.some(item => item.slug === slug && !isManagedCondition(item) && item.active !== false);
}

/** A native condition cannot describe disagreement between observers or linked token copies. */
export function consensusState(subject, stateOf, scenes) {
  const copies = subject.actorLink
    ? Array.from(scenes?.values?.() ?? scenes ?? []).flatMap(scene => Array.from(scene.tokens)).filter(token => token.actorLink && token.actorId === subject.actorId)
    : [subject];
  const states = [];
  for (const token of copies) {
    const data = token.getFlag(ID, "stealth") ?? {};
    if (!Object.keys(data.observers ?? {}).length) return null;
    if(data.active===false&&Object.values(data.observers).every(entry=>entry.revealed))return null;
    const observers = Array.from(token.parent.tokens).filter(observer => observer.id !== token.id && observer.actor?.isOfType?.("creature"));
    if (!observers.length) return null;
    for (const observer of observers) states.push(stateOf(token, observer));
  }
  return states.length && states.every(state => state === states[0]) && (isUnseen(states[0]) || states[0] === "concealed") ? states[0] : null;
}

export async function syncNativeConditions(subject, stateOf, {enabled, scenes, manager}) {
  const actor = subject.actor;
  if (!actor) return;
  const state = enabled ? consensusState(subject, stateOf, scenes) : null;
  const desired = state === "unnoticed" ? ["undetected", "unnoticed"] : state ? [state] : [];
  const conditions = actor.itemTypes?.condition ?? [];
  const stale = conditions.filter(item => isManagedCondition(item) && !desired.includes(item.slug));
  if (stale.length) await actor.deleteEmbeddedDocuments("Item", stale.map(item => item.id), {[INTERNAL_CHANGE]: true});
  for (const slug of desired) {
    if ((actor.itemTypes?.condition ?? []).some(item => item.slug === slug)) continue;
    const condition = manager?.getCondition(slug);
    if (!condition) throw new Error(`Native PF2e ${slug} condition unavailable`);
    const data = condition.toObject(); delete data._id;
    data.system.slug = slug;
    data.flags ??= {}; data.flags[ID] = {...data.flags[ID], stealthCondition: true};
    await actor.createEmbeddedDocuments("Item", [data], {[INTERNAL_CHANGE]: true});
  }
}

/** Native attack options are consumed by PF2e Flat Check 3.2.0/4.0.0. */
export function targetConditionOptions(options, state, {external = false, seeInvisible = false} = {}) {
  const result = new Set(options ?? []);
  if (!external) for (const slug of ["concealed", "hidden", "undetected", "unnoticed"]) result.delete(`target:condition:${slug}`);
  if (seeInvisible) result.delete("target:condition:invisible");
  if (isUnseen(state) || state === "concealed") result.add(`target:condition:${state}`);
  if (state === "unnoticed") result.add("target:condition:undetected");
  return result;
}
