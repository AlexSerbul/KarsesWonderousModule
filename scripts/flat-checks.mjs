import {MODULE_ID as ID} from "./settings.mjs";
import {auditSenses} from "./stealth-senses.mjs";
import {renderChatResult,attackOutcomeHTML} from './stealth-ui.mjs';
const active = item => !item.isExpired && !item.system?.expired;
const has = (actor, slug) => actor?.hasCondition?.(slug) || actor?.statuses?.has?.(slug);
const items = actor => Array.from(actor?.items?.values?.() ?? Object.values(actor?.itemTypes ?? {}).flat());
const owns = (actor, slug) => items(actor).some(item => active(item) && (item.slug ?? item.system?.slug) === slug);
const effect = (actor, slug) => (actor?.itemTypes?.effect ?? []).some(item => active(item) && (item.slug ?? item.system?.slug) === slug);
const spellBenefit = (actor, slugs, sourceId) => (actor?.itemTypes?.effect ?? []).filter(item => active(item)
  && (slugs.includes(item.slug ?? item.system?.slug)
    || [item.sourceId, item.flags?.core?.sourceId, item._stats?.compendiumSource].some(source => source === `Compendium.pf2e.spell-effects.Item.${sourceId}`))
  // Native RollTwice can consume a benefit before deleting its effect document.
  && !(item.rules?.length && item.rules.every(rule => rule.ignored)));
let providerReady = false;
// Both audited providers use context.domains only for their duplicate targeting
// checks; their unrelated pre-create handlers must continue to run.
const reviewedProviders = new Set(["1.3.11", "1.4.13"]);
export const flatChecksEnabled = () => game.settings.get(ID, "flatCheckEnabled") !== false;

/** A best-applicable-DC calculation, never a sum of unrelated reductions. */
export function targetingFlatDC({actor, target, context = {}, distance = null, systemVersion = globalThis.game?.system?.version ?? "8.7.1"}) {
  const options = new Set(context.options ?? []), domains = new Set(context.domains ?? []);
  const feat = slug => owns(actor, slug) || options.has(`feat:${slug}`);
  const heritage = slug => owns(actor, slug) || options.has(`heritage:${slug}`);
  const opted = slug => options.has(slug) || options.has(`action:${slug}`);
  const strike = ["weapon", "melee"].includes(context.item?.type) || opted("strike");
  const ranged = context.item?.isRanged === true || options.has("item:ranged");
  const melee = context.item?.isMelee === true || options.has("item:melee");
  const detection = context.kwmStealthAttack?.targetState;
  let state = ["unnoticed", "undetected", "hidden", "concealed"].includes(detection) ? detection
    : ["unnoticed", "undetected", "hidden", "concealed"].find(slug => options.has(`target:condition:${slug}`))
    ?? (detection === "observed" ? "observed" : ["undetected", "hidden", "concealed"].find(slug => has(target, slug)) ?? (has(target, "invisible") ? "hidden" : "observed"));
  const noVision = has(actor, "blinded") || (actor?.perception?.hasVision ?? actor?.system?.perception?.vision) === false;
  const nonvisual = context.kwmFlatNonvisual === true;
  if (!nonvisual && noVision
    && ["observed", "concealed"].includes(state)) state = "hidden";
  else if (!nonvisual && has(actor, "dazzled") && state === "observed") state = "concealed";
  if (state === "observed") return {state, dc: 0, baseDC: 0, reasons: [], review: []};
  const concealed = state === "concealed", hidden = state === "hidden";
  let dc = concealed ? 5 : 11;
  if (owns(target, "mist-child") && (concealed || hidden)) dc = concealed ? 6 : 12;
  const baseDC = dc, reasons = [], review = [];
  const reduce = (value, reason) => {if (value < dc) {dc = value; reasons.push(reason);}};
  if (feat("superior-sight")) reduce(0, "Superior Sight");
  if (feat("blind-fight") && (concealed || hidden)) reduce(concealed ? 0 : 5, "Blind-Fight");
  if (feat("keen-eyes") && (concealed || hidden)) reduce(concealed ? 3 : 9, "Keen Eyes");
  if (heritage("liminal-fetchling") && (concealed || state === "undetected")) reduce(concealed ? 3 : 9, "Liminal Fetchling");
  if (heritage("whisper-elf") && (concealed || hidden)) {
    const silent = effect(target, "spell-effect-silence") || effect(target, "silence") || options.has("target:inaudible");
    if (!has(actor, "deafened") && !silent) reduce(concealed ? 3 : 9, "Whisper Elf (audible target assumed)");
    if (!has(actor, "deafened") && !silent && !options.has("target:audible")) review.push("Whisper Elf: confirm target can make sound");
  }
  if (concealed || hidden) {
    if (spellBenefit(actor, ["spell-effect-sure-strike", "spell-effect-true-strike"], "fpGDAz2v5PG0zUSl").length)
      reduce(0, "Sure Strike / True Strike");
    const marked = spellBenefit(actor, ["spell-effect-true-target"], "HuvucQ5nfpuVWNrw").some(item => {
      const marks = (item.system?.rules ?? []).filter(rule => rule.key === "TokenMark" && rule.slug === "true-target" && rule.uuid);
      return marks.length ? marks.some(rule => rule.uuid === context.target?.token?.uuid)
        : options.has("target:mark:true-target");
    });
    if (marked) reduce(0, "True Target (designated creature)");
  }
  if (effect(actor, "effect-cats-eye-elixir") || effect(actor, "cats-eye-elixir")) {
    if (Number.isFinite(distance) && distance <= 30 && (concealed || hidden)) reduce(concealed ? 0 : 5, "Cat's Eye Elixir (within 30 feet)");
    else if (!Number.isFinite(distance)) review.push("Cat's Eye Elixir: range unavailable");
  }
  if (strike && ranged && opted("archers-aim") && (domains.has("bow-group-attack-roll") || domains.has("crossbow-group-attack-roll"))
    && (concealed || hidden)) reduce(concealed ? 0 : 5, "Archer's Aim");
  if (feat("starlit-eyes") && strike && ranged && (concealed || hidden)) {
    const cascade = effect(actor, "stance-arcane-cascade") || options.has("self:effect:arcane-cascade");
    if (cascade) reduce(concealed ? 3 : 9, "Starlit Eyes (Arcane Cascade)");
    else if (Number(systemVersion.split(".")[0]) >= 8) reduce(concealed ? 4 : 10, "Starlit Eyes");
    if (hidden && opted("shooting-star")) reduce(0, "Shooting Star with Starlit Eyes");
  }
  if (strike && opted("blood-in-the-air") && ranged && (concealed || hidden)) {
    reduce(concealed ? 0 : 5, "Blood in the Air"); review.push("Blood in the Air: confirm recent damage to this target");
  }
  if (strike && melee && feat("instinctive-strike") && options.has("kwm:target-detected-by-scent") && (concealed || hidden)) reduce(0, "Instinctive Strike (scent confirmed)");
  if (strike && domains.has("weapon-attack-roll")) {
    for (const [slug, c, h] of [["vigilant-eye-major-weapon", 2, 8], ["vigilant-eye-greater-weapon", 3, 9], ["vigilant-eye-weapon", 4, 10]]) {
      if (options.has(`self:effect:${slug}`)) {
        const source = (actor?.itemTypes?.effect ?? []).find(item => [slug, `effect-${slug}`].includes(item.slug ?? item.system?.slug))?.system?.context?.origin?.item;
        const sourceItem = source ? globalThis.fromUuidSync?.(source) : null;
        if (source && ["weapon", "melee"].includes(sourceItem?.type) && source !== context.item?.uuid) continue;
        reduce(concealed ? c : h, "Vigilant Eye weapon effect");
        if (!source || source !== context.item?.uuid) review.push("Vigilant Eye: confirm this effect belongs to the attacking weapon");
      }
    }
  }
  const environment = [...options].find(option => option.startsWith("kwm:concealment-only:"))?.split(":").at(-1);
  const environmental = {"smoke-sight": ["smoke"], firesight: ["smoke", "fire"], "fire-lung": ["smoke"],
    "cloud-gazer": ["fog", "mist", "clouds"], "ash-piercing-gaze": ["smoke", "mist"], wortwitch: ["foliage"],
    "thickcoat-shoony": ["snow"], "stormtossed-tengu": ["rain", "fog"]};
  for (const [slug, causes] of Object.entries(environmental)) if (owns(actor, slug)) {
    if (concealed && causes.includes(environment)) reduce(0, slug);
    else if (concealed && !environment) review.push(`${slug}: concealment source unconfirmed`);
  }
  if (owns(actor, "murksight") && concealed && ["fog", "mist", "rain", "snow"].includes(environment)
    && options.has("kwm:concealment-nonmagical")) reduce(0, "Murksight");
  if (owns(actor, "storm-born") && context.item?.type === "spell" && concealed && ["rain", "fog", "snow", "weather"].includes(environment)) reduce(0, "Storm Born");
  return {state, dc, baseDC, reasons, review};
}

/** Isolate the provider's duplicate visibility checks, retaining its other pre-create work.
 * In reviewed 1.3.11/1.4.13, FlatAllTargets/FlatAttack alone require context.domains.
 * This view exists only while that provider's listener runs; no document is mutated.
 */
export function wrapAutomationsFlatHook(original) {
  return function(message, ...args) {
    if (message.flags?.pf2e?.context?.isReroll || !message.getFlag?.(ID, "targetingFlat")?.resolved) return original.call(this, message, ...args);
    const flags = {...message.flags, pf2e: {...message.flags.pf2e, context: {...message.flags.pf2e.context, domains: null}}};
    const view = new Proxy(message, {get(target, key) {
      if (key === "flags") return flags;
      const value = Reflect.get(target, key, target); return typeof value === "function" ? value.bind(target) : value;
    }});
    return original.call(this, view, ...args);
  };
}
export function installFlatChecks() {
  Hooks.on('renderChatMessageHTML',(message,html)=>{
    const saved=message.getFlag(ID,'targetingFlat');
    if(!saved?.failed || !saved.outcome || message.getFlag(ID,'mirrorImage')?.outcome || message.flags?.pf2e?.context?.isReroll)return;
    const root=typeof html?.querySelector==='function'?html:html?.[0];if(!root)return;
    const degree=root.querySelector('.target-dc-result .degree-of-success');
    if(degree)degree.innerHTML=`Result: ${attackOutcomeHTML(saved)}`;
    else renderChatResult(root,`<section class="kwm-flat-restored degree-of-success">Result: ${attackOutcomeHTML(saved)}</section>`,'.kwm-flat-restored');
  });
  Hooks.on("preCreateChatMessage", message => {
    const result = message.getFlag?.(ID, "targetingFlat");
    if (result && message.flags?.pf2e?.context?.isReroll) {
      const change = {[`flags.${ID}.targetingFlat.resolved`]: false,
        [`flags.${ID}.mirrorPending`]: false, "flags.pf2e.flatCheck.result": null};
      if (globalThis.document) {
        const fragment = document.createElement("div"); fragment.innerHTML = message.flavor ?? "";
        fragment.querySelectorAll(".kwm-targeting-flat").forEach(node => node.remove());
        change.flavor = `${fragment.innerHTML}<p class="kwm-targeting-flat">Rerolled attack: resolve the targeting flat check again; previous result cleared.</p>`;
      }
      message.updateSource(change);
    }
  });
  Hooks.once("ready", () => {
    providerReady = false;
    const provider = game.modules.get("pf2e-automations");
    if (!provider?.active) {providerReady = !game.modules.get("pf2-flat-check")?.active; return;}
    if (!reviewedProviders.has(provider.version)) {
      if (flatChecksEnabled() && game.user.isGM) ui.notifications.warn(`Targeting flat-check reductions: Automations ${provider.version} has not been adapted; its original checks remain enabled.`);
      return;
    }
    const listeners = Hooks.events?.preCreateChatMessage ?? [];
    const candidates = listeners.filter(entry => /preCreateChatMessage/.test(String(entry.fn)) && /\.listen\(/.test(String(entry.fn)));
    if (candidates.length !== 1) {
      if (flatChecksEnabled() && game.user.isGM) ui.notifications.warn("Flat-check reductions: Automations compatibility listener unavailable; original flat checks retained.");
      return;
    }
    const entry = candidates[0]; Hooks.off("preCreateChatMessage", entry.id);
    Hooks.on("preCreateChatMessage", wrapAutomationsFlatHook(entry.fn)); providerReady = true;
  });
}
export async function prepareTargetingFlat(data, live, roll) {
  if (!flatChecksEnabled() || !providerReady || data.flags?.pf2e?.context?.isReroll) return null;
  const origin = live.origin?.token ?? live.token, target = live.target?.token;
  if (!origin?.actor || !target?.actor) return null;
  let distance = null;
  try {distance = origin.object?.distanceTo?.(target.object) ?? null;} catch { /* Unknown range is not assumed valid. */ }
  const nonvisual = auditSenses(origin, target, {assumeEnvironment: game.settings.get(ID, "stealthSenseEnvironment") === "assume"})
    .some(sense => sense.acuity === "precise" && sense.inRange === true && sense.applicable === true && !sense.uncertain);
  // The roll/message context includes changes made by inner wrappers. The outer
  // Mirror Image/flat-check attempt may still hold the pre-detection context.
  const finalContext=data.flags?.pf2e?.context??{},attack=finalContext.kwmStealthAttack??live.kwmStealthAttack;
  const resolvedContext={...live,options:finalContext.options??live.options,domains:finalContext.domains??live.domains,
    target:live.target,kwmStealthAttack:attack,kwmFlatNonvisual:live.kwmFlatNonvisual===true||nonvisual};
  const result = targetingFlatDC({actor: origin.actor, target: target.actor, context:resolvedContext, distance});
  const suppressLegacy = nonvisual && (has(origin.actor, "blinded") || has(origin.actor, "dazzled")
    || (origin.actor.perception?.hasVision ?? origin.actor.system?.perception?.vision) === false)
    || attack?.targetState === "observed" && ["hidden", "concealed", "invisible", "undetected"].some(slug => has(target.actor, slug));
  if (!result.baseDC && !suppressLegacy) return null;
  const die = result.dc ? await new Roll("1d20").evaluate() : null;
  const failed = die ? die.total < result.dc : false;
  const originalOutcome=live.outcome;
  const snapshot = {...result, resolved: true, failed, die: die?.total ?? null, secret:false,originalOutcome};
  const next = {...data, flags: {...data.flags, [ID]: {...data.flags?.[ID], targetingFlat: snapshot},
    pf2e: {...data.flags.pf2e, context: {...data.flags.pf2e.context}}}};
  if (failed) {
    live.outcome = live.outcome === "criticalFailure" ? "criticalFailure" : "failure";
    next.flags.pf2e.context.outcome = live.outcome;
    next.flags.pf2e.flatCheck = {result: "fail"};
    roll.options.degreeOfSuccess = live.outcome === "criticalFailure" ? 0 : 1; roll.options.damaging = false;
  }
  snapshot.outcome=live.outcome;
  if(Number.isFinite(roll.total)&&Number.isFinite(live.dc?.value))snapshot.margin=roll.total-live.dc.value;
  next.flavor = `${data.flavor ?? ""}<p class="kwm-targeting-flat">${result.dc ? `Target ${result.state}: flat check DC ${result.dc} — ${failed ? "FAILURE" : "SUCCESS"}` : `Target ${result.state}: flat check waived`}${result.reasons.length ? ` (${result.reasons.join("; ")})` : ""}.${result.review.length ? " GM attention: prerequisites need confirmation." : ""}</p>`;
  return {data: next, snapshot, die};
}
export async function postTargetingFlat(prepared, message, speaker) {
  if (!prepared?.die) return;
  const {snapshot, die} = prepared, color = snapshot.failed ? "red" : "green";
  try {await ChatMessage.create({speaker, style: CONST.CHAT_MESSAGE_STYLES.OTHER,
    blind:false, whisper:[], rolls: [die],
    content: `<div><b>Target is ${snapshot.state}</b><br>Flat Check DC is <b>${snapshot.dc}</b>.</div><div class="dice-roll"><div class="dice-result"><h4 class="dice-total" style="color:black;background:${color}">${die.total}</h4><h4 class="dice-total" style="color:${color}">${snapshot.failed ? "FAILURE" : "SUCCESS"}</h4></div></div>`,
    flags: {[ID]: {targetingFlatFor: message.id}}},{rollMode:'publicroll'});}
  catch (error) {console.error(`${ID} | Targeting flat-check card`, error);}
}
