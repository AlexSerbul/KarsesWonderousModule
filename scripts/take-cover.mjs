import {MODULE_ID as ID, COVER_TYPES} from "./settings.mjs";
const COVER_ID = "I9lfZUiCwMiGogVi";
const tagging = new WeakMap();
const enabled = () => globalThis.game?.settings?.get(ID, "takeCoverEnabled") !== false;
const active = item => !item.isExpired && !item.system?.expired;
const doc = token => token?.document ?? token;
export function isNativeCover(item) {
  return item?.type === "effect" && (String(item.sourceId ?? item._stats?.compendiumSource ?? item.flags?.core?.sourceId ?? "").includes(COVER_ID)
    || item.slug === "cover" && item.system?.rules?.some(rule => rule.key === "ChoiceSet" && rule.flag === "cover"));
}
export function coverSelection(item) {
  return item.flags?.pf2e?.rulesSelections?.cover ?? item.flags?.system?.rulesSelections?.cover
    ?? item.system?.rules?.find(rule => rule.key === "ChoiceSet" && rule.flag === "cover")?.selection ?? null;
}
export function takeCoverEffects(actor) {
  if (!enabled() || actor?.hasCondition?.("unconscious")) return [];
  return (actor?.itemTypes?.effect ?? []).filter(item => active(item) && item.getFlag?.(ID, "takeCover") && coverSelection(item));
}
export function attackIsRanged(context) {
  const options = new Set(context?.options ?? []);
  return context?.item?.isRanged === true || options.has("item:ranged");
}
/** The selected native Cover is a fallback; calculated directional cover follows Take Cover's rules. */
export function applyTakeCover(result, subject, {kind = "attack", ranged = false} = {}) {
  const actor = subject?.actor ?? doc(subject)?.actor, effects = takeCoverEffects(actor);
  if (!effects.length || result.status !== "calculated") return result;
  const from = result.coverType;
  if (!Object.hasOwn(COVER_TYPES, from) || from === "blocked") return result;
  const prone = !!actor.hasCondition?.("prone");
  const feature = effects.some(effect => ["standard", "greater"].includes(coverSelection(effect)?.level));
  let to = from;
  if (from === "standard" || from === "greater") to = "greater";
  else if (kind === "attack" && ranged && prone) to = "greater";
  else if (feature) to = "standard";
  return {...result, coverType: to, category: COVER_TYPES[to].label, bonus: COVER_TYPES[to].bonus,
    takeCover: {from, to, sources: effects.map(effect => effect.uuid),
      reason: from === "none" || from === "lesser" ? feature ? "Native selection confirms a nearby cover feature" : prone && ranged ? "Prone against a ranged attack" : "Lesser/no cover alone does not qualify" : "Standard cover improves to greater"}};
}

export async function tagTakeCover(item) {
  if (!enabled() || !isNativeCover(item) || !coverSelection(item) || !item.actor?.isOwner) return;
  const actor = item.actor;
  const task = (tagging.get(actor) ?? Promise.resolve()).catch(() => {}).then(async () => {
    if (!(actor.itemTypes?.effect ?? []).some(other => other.id === item.id)) return;
    await item.setFlag(ID, "takeCover", {active: true});
    const old = (actor.itemTypes?.effect ?? []).filter(other => other.id !== item.id && other.getFlag?.(ID, "takeCover"));
    if (old.length) await actor.deleteEmbeddedDocuments("Item", old.map(other => other.id));
  });
  tagging.set(actor, task);
  try {return await task;} finally {if (tagging.get(actor) === task) tagging.delete(actor);}
}
export async function endTakeCover(actor) {
  const ids = (actor?.itemTypes?.effect ?? []).filter(item => item.getFlag?.(ID, "takeCover")).map(item => item.id);
  if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids);
}
/** The original action creates the native ChoiceSet effect before this wrapper tags it. */
export function wrapTakeCoverUse(original) {
  return async function(...args) {
    const results = await original.apply(this, args);
    if (enabled()) for (const result of Array.isArray(results) ? results : []) if (result.effect) await tagTakeCover(result.effect);
    return results;
  };
}
export function installTakeCover() {
  const localOwner = (actor, userId) => !!actor?.isOwner && (!userId || game.user.id === userId);
  Hooks.once("ready", () => {
    const action = game.pf2e.actions?.get?.("take-cover");
    if (action?.use) action.use = wrapTakeCoverUse(action.use);
  });
  Hooks.on("createItem", (item, _options, userId) => {
    if (!enabled() || !localOwner(item.actor, userId) || !isNativeCover(item)) return;
    const origin = item.system?.context?.origin?.item;
    if (origin && globalThis.fromUuidSync?.(origin)?.slug === "take-cover") return tagTakeCover(item);
  });
  Hooks.on("updateToken", (token, change, _options, userId) => {
    if (!enabled() || !localOwner(token.actor, userId) || !["x", "y", "elevation", "level"].some(key => Object.hasOwn(change, key))) return;
    return endTakeCover(token.actor);
  });
  Hooks.on("createChatMessage", (message, _options, userId) => {
    const context = message.flags?.pf2e?.context;
    if (!enabled() || context?.isReroll) return;
    const options = new Set(context?.options ?? []);
    const attack = context?.type === "attack-roll" || options.has("item:trait:attack") || options.has("trait:attack")
      || context?.traits?.some(trait => (trait.slug ?? trait) === "attack")
      || message.item?.system?.traits?.value?.includes("attack");
    const actor = message.actor ?? message.speakerActor;
    if (attack && localOwner(actor, userId)) return endTakeCover(actor);
  });
  const unconscious = (actor, userId) => {if (enabled() && localOwner(actor, userId) && actor?.hasCondition?.("unconscious")) return endTakeCover(actor);};
  Hooks.on("createItem", (item, _options, userId) => {if (item.slug === "unconscious") return unconscious(item.actor, userId);});
  Hooks.on("updateActor", (actor, _change, _options, userId) => unconscious(actor, userId));
}
