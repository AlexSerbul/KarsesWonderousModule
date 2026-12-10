import {truesightConfirmed} from './truesight-contact.mjs';
import {ensureActivityEffect} from './exploration-compatibility.mjs';
import {afterVisionFrame} from './detection-scheduling.mjs';
import {sensoryPose as visualPose,sensoryContactKey as visualDiscoveryKey} from './sensory-path.mjs';
import {chainMethod} from './wrappers.mjs';
import {beginProfile, finishProfile} from "./detection-debug.mjs";
import {calculateRecord, calculatedState, overrideState, overrideRecord, clearOverrideRecord, correctRecord, obsoleteStealth} from "./detection-records.mjs";
import {applyTakeCover, takeCoverEffects, isNativeCover, coverSelection} from "./take-cover.mjs";
import {prepareScentObserver, scentDetection, scentRules} from "./scent.mjs";
import {visualSeekReach, peekObserves, visionObserves, prepareSeekRoll, seekAction, seekReach} from "./seek.mjs";
import {installDetectionTools} from "./detection-tools.mjs";
import {auditSenses, preparedSenses, formatSense, senseDistance, hasDisappearance, blindedPenaltyRelief, seesInvisibleSense} from "./stealth-senses.mjs";
import {MODULE_ID as ID} from "./settings.mjs";
import {DETECTION_STATES, peekNotice, isUnseen, stealthAction, observerStealthTotal, resolveStealth, stealthAttackDC,knownDegreeAdjustments} from "./stealth-rules.mjs";
import {reportHTML, chatReportHTML, renderChatResult, nativeStealthDetails, bindObserverHover, bindDetectionControls, renderEffectResults, clearLegacyTokenBadge, escapeHTML as escape} from "./stealth-ui.mjs";
import {INTERNAL_CHANGE, hasExternalCondition, syncNativeConditions, targetConditionOptions} from "./stealth-conditions.mjs";
import {cachedExplorationMessage, rememberExplorationCheck, explorationActivity, explorationStarter, stealthInitiative, contextualCheckTotal,explorationBase,explorationEnvironment,explorationCheck} from './exploration-session.mjs';

const get = key => game.settings.get(ID, key);
const stateData = token => token?.document?.getFlag(ID, "stealth") ?? token?.getFlag?.(ID, "stealth") ?? {};
const documentOf = token => token?.document ?? token;
const has = (actor, slug) => !!actor?.hasCondition?.(slug) || !!actor?.statuses?.has?.(slug);
export function seesInvisible(observer, subject) {return seesInvisibleSense(observer, subject);}

function visibilityFloor(state, subject, observer) {
  if (!["observed", "concealed"].includes(state)) return state;
  const invisible = has(subject?.actor, "invisible") || hasDisappearance(subject?.actor);
  const noVision = has(observer?.actor, "blinded") || (observer?.actor?.perception?.hasVision ?? observer?.actor?.system?.perception?.vision) === false;
  if (!invisible && !noVision) return has(subject.actor,'concealed') || has(observer.actor,'dazzled') ? 'concealed' : state;
  if (noVision) {
    const reach = seekReach(observer, subject, {nativeHearing: true});
    if (reach.ceiling === "observed") return "observed";
    return reach.ceiling === "hidden" ? "hidden" : "undetected";
  }
  const senses = sensesFor(observer, subject).filter(sense => sense.type === "scent" || get("stealthSenseReview"));
  const usable = senses.filter(sense => sense.inRange === true && sense.applicable === true && !sense.uncertain);
  if (usable.some(sense => sense.acuity === "precise")) return usable.some(s=>s.acuity==='precise'&&!s.conceals)?'observed':'concealed';
  if (invisible && seesInvisible(observer, subject)) return "concealed";
  return !has(observer?.actor, "deafened") || usable.some(sense => sense.acuity === "imprecise") ? "hidden" : "undetected";
}
const feats = actor => new Set((actor?.itemTypes?.feat ?? []).map(item => item.slug ?? item.system?.slug));
const ability = (actor, slug) => feats(actor).has(slug) || Array.from(actor?.items ?? []).some(item => item.slug === slug);
const levelOf = actor => actor?.level ?? actor?.system?.details?.level?.value;
function visibilityKey(subject, observer) {
  const actor = subject?.actor;
  const effects = (actor?.itemTypes?.effect ?? []).filter(item => !item.isExpired && (item.getFlag?.(ID, "invisibilitySpell")
    || /disappearance/.test(item.slug ?? item.system?.slug ?? ""))).map(item => item.id).sort();
  const conditions = (actor?.itemTypes?.condition ?? []).filter(item => item.slug === "invisible").map(item => item.id).sort();
  return JSON.stringify([!!has(actor, "invisible"), hasDisappearance(actor), effects, conditions,
    !!has(observer?.actor, "blinded"), preparedSenses(observer?.actor).map(sense => [sense.type, sense.acuity, sense.range])]);
}
function effectiveState(state, subject, observer, {ignoreVisibility = false} = {}) {
  if (!ignoreVisibility) state = visibilityFloor(state, subject, observer);
  if (["undetected", "unnoticed"].includes(state) && ability(observer?.actor, "blind-fight")
    && Number.isFinite(levelOf(subject?.actor)) && levelOf(subject.actor) <= levelOf(observer.actor)) {
    const distance = (observer.object ?? observer)?.distanceTo?.(subject.object ?? subject);
    if (Number.isFinite(distance) && distance <= (canvas.grid?.distance ?? 5)) return "hidden";
  }
  return state;
}

export function offGuardDefense(attacker, target, state) {
  if (state === "hidden" && ability(target?.actor, "blind-fight")) return "Blind-Fight";
  if (ability(target?.actor, "deny-advantage") && Number.isFinite(levelOf(attacker?.actor))
    && levelOf(attacker.actor) <= levelOf(target.actor)) return "Deny Advantage";
  if ((target?.actor?.system?.attributes?.immunities ?? []).some(immunity => immunity.type === "off-guard")) return "Off-guard immunity (GM adjudicates exceptions)";
  return null;
}
const authority = () => game.user.isGM && game.users.activeGM?.id === game.user.id;
const creature = actor => !!actor?.isOfType?.("creature");
const reportError = error => console.error(`${ID} | Stealth`, error);
let queue = Promise.resolve();
const enqueue = task => { queue = queue.then(task).catch(reportError); return queue; };
const managementDialogs = new Map();
const assessmentKey = subject => `${subject.parent.id}:${subject.id}`;
const actionDescriptions = new WeakMap();
const pairAssessments=new Map();
const nativeVisualStates=new WeakMap();
/** Only sensory/geometry records may yield to current native sight, never Stealth or GM decisions. */
function automaticVisualAllowed(subject,observer,entry) {
  return get('stealthApplyResults')!==false && canSeeInvisibleRecord(entry) && !entry?.appliedState && !entry?.manualVisibility
    && !(entry?.visualDiscoveryKey===visualDiscoveryKey(subject,observer)&&isUnseen(calculatedState(entry)))
    && !subject.hidden && !has(subject.actor,'invisible') && !hasDisappearance(subject.actor)
    && !subject.hasStatusEffect?.(globalThis.CONFIG?.specialStatusEffects?.BURROW)
    && !has(subject.actor,'burrowing') && !has(observer.actor,'blinded')
    && (observer.actor?.perception?.hasVision??observer.actor?.system?.perception?.vision)!==false
    && !['hidden','undetected','unnoticed'].some(slug=>hasExternalCondition(subject.actor,slug));
}
function currentNativeVisual(subject,observer,entry) {
  const hit=nativeVisualStates.get(subject)?.get(observer);
  if(!hit||hit.entry!==entry||hit.environment!==explorationEnvironment()
    ||hit.source.active===false||hit.source.destroyed||hit.los!==hit.source.los
    ||hit.source._kwmPeekDoor&&!(observer.object?.vision?._kwmPeekSources??[]).includes(hit.source)
    ||hit.pose!==visualPose(subject)+'/'+visualPose(observer)||!automaticVisualAllowed(subject,observer,entry))return null;
  return has(subject.actor,'concealed')||has(observer.actor,'dazzled')?'concealed':'observed';
}
const pairSignature=(subject,observer,message)=>JSON.stringify([explorationEnvironment(),message.id,message.rolls?.[0]?.total,
  stateData(subject).observers?.[observer.id]?.revision,...[subject,observer].map(t=>[
    t.x??t.object?.center?.x,t.y??t.object?.center?.y,t.elevation,t.width,t.height,t.rotation,t.level?.id??t.level,
    scentRules(t.actor),Array.from(t.actor?.statuses??[]),Array.from(feats(t.actor)),
    t.actor?.getStatistic?.('perception')?.dc?.value,t.actor?.getStatistic?.('stealth')?.check?.mod,
    (t.actor?.itemTypes?.effect??[]).map(i=>[i.id,i.isExpired,i.system?.rules])])]);

async function nativeActionDescription(action) {
  const ids = {seek: "BlAOM2X92SI6HMtJ", search: "TiNDYUGlMmxzxBYU", hide: "XMcnh4cSI32tljXa", sneak: "VMozDqMMuK5kpoX4", "avoid-notice": "IE2nThCmoyhQA0Jn"};
  const pack = game.packs?.get("pf2e.actionspf2e");
  if (!pack?.getDocument || !Object.hasOwn(ids, action)) return "";
  if (!actionDescriptions.has(pack)) actionDescriptions.set(pack, new Map());
  const cache = actionDescriptions.get(pack), key = `${game.i18n?.lang ?? "en"}:${action}`;
  if (!cache.has(key)) cache.set(key, (async () => {
    try {
      const item = await pack.getDocument(ids[action]);
      return (await item?.getDescription?.())?.value ?? "";
    } catch (error) {reportError(error); return "";}
  })());
  return cache.get(key);
}

function savedRoll(subject) {
  if(stateData(subject).activity==='avoid-notice' && stateData(subject).phase==='exploration')
    return cachedExplorationMessage(subject,'avoid-notice');
  const pointer = subject.actor?.getFlag?.(ID, "stealthRoll");
  const referenced = [stateData(subject).report, pointer?.report].map(id => game.messages.get(id)).filter(Boolean);
  const candidates = Array.from(game.messages.values()).filter(message => {
    if (!Number.isFinite(message.rolls?.[0]?.total) || !stealthAction({...message.flags?.pf2e?.context, isReroll: false})) return false;
    const report = message.getFlag(ID, "stealthReport");
    if(message.speaker?.scene!==subject.parent.id&&report?.subject!==subject.uuid)return false;
    return referenced.includes(message) || report?.actor === subject.actor.uuid
      || message.speaker?.scene === subject.parent.id && message.speaker?.token === subject.id
      || subject.actorLink && message.speaker?.actor === subject.actor.id;
  });
  return candidates.sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0))[0] ?? referenced.find(message => message.rolls?.length&&message.speaker?.scene===subject.parent.id);
}

function savedAssessment(subject, message) {
  return message?.getFlag(ID, "stealthAssessments")?.[assessmentKey(subject)]
    ?? (message?.getFlag(ID, "stealthReport")?.subject === subject.uuid ? message.getFlag(ID, "stealthReport") : null);
}

/** Detailed state is relative; native condition items are projected only on unanimous results. */
function baseDetectionState(subject, observer) {
  const entry = stateData(subject).observers?.[documentOf(observer)?.id];
  const stored = entry ? entry.appliedState ?? calculatedState(entry) : null;
  if (DETECTION_STATES.includes(stored)) return stored;
  for (const state of ["unnoticed", "undetected", "hidden", "concealed"]) if (hasExternalCondition(subject?.actor, state)) return state;
  return "observed";
}
export function detectionState(subject, observer) {
  subject = documentOf(subject); observer = documentOf(observer);
  const entry = stateData(subject).observers?.[observer?.id];
  const override = overrideState(entry); if (override) return override;
  const visual=currentNativeVisual(subject,observer,entry);if(visual)return visual;
  // Spell-only invisibility is not a successful Hide/Sneak. A stale sensory
  // record must not veto native See Invisibility's filter or attack options.
  if (canSeeInvisibleRecord(entry) && !["hidden", "undetected", "unnoticed"].some(slug => hasExternalCondition(subject.actor, slug))
    && (has(subject.actor, "invisible") || hasDisappearance(subject.actor))
    && seesInvisible(observer, subject) && visualSeekReach(observer, subject)) return truesightConfirmed(observer,subject)?"observed":"concealed";
  if(canSeeInvisibleRecord(entry) && !['hidden','undetected','unnoticed'].some(slug=>hasExternalCondition(subject.actor,slug))
    && peekObserves(observer,subject))return visibilityFloor('observed',subject,observer);
  const ignoreVisibility = entry?.manualVisibility && entry.visibilityKey === visibilityKey(subject, observer);
  // Concealment permits observation. Repair obsolete sensory-only Hidden records,
  // preserving successful Stealth, GM corrections and genuinely unseen conditions.
  if (!ignoreVisibility && canSeeInvisibleRecord(entry)
    && !['hidden','undetected','unnoticed'].some(slug => hasExternalCondition(subject.actor, slug))
    && (has(subject.actor,'concealed') || has(observer.actor,'dazzled'))
    && !has(subject.actor,'invisible') && !hasDisappearance(subject.actor)
    && visualSeekReach(observer,subject)) return 'concealed';
  const state = effectiveState(baseDetectionState(subject, observer), subject, observer, {ignoreVisibility});
  return scentDetection(subject, observer, state, entry, stateData(subject).active === true);
}

export function canSeeInvisibleRecord(entry) {
  return !overrideState(entry) && !entry?.correction?.active && !entry?.stealth?.valid;
}

export function naturalResult(roll) {
  if (Number.isFinite(roll?.naturalResult)) return roll.naturalResult;
  const die = roll?.dice?.find(die => die.faces === 20);
  const active = die?.results?.filter(result => result.active !== false && !result.discarded);
  return active?.length === 1 ? active[0].result : Number.isFinite(die?.total) ? die.total : null;
}

export function sensesFor(observer, subject) {
  return auditSenses(observer, subject, {assumeEnvironment: get("stealthSenseEnvironment") === "assume"});
}

function perceptionDC(observer, subject) {
  const statistic = observer.actor.getStatistic("perception");
  const dc = (statistic?.withRollOptions?.({origin: subject.actor}) ?? statistic)?.dc;
  const relief = has(observer.actor, "blinded") ? blindedPenaltyRelief(dc?.modifiers, sensesFor(observer, subject)) : 0;
  return Number.isFinite(dc?.value) ? dc.value + relief : dc?.value;
}

function encounterFor(subject) {
  return Array.from(game.combats?.values?.() ?? []).find(combat => combat.active !== false
    && Array.from(combat.combatants ?? []).some(entry => entry.token?.uuid === subject.uuid));
}

async function enterEncounter(subject, combat) {
  if (!subject || !combat || combat.active === false || combat.started===false || combat.started==null&&!combat.round) return;
  const current = stateData(subject);
  if (current.activity !== "avoid-notice" || current.phase !== "exploration") return;
  // Change the tracking effect in place: deleting it would invoke Reveal.
  // Do not reroll, recheck cover, or overwrite the GM's per-observer outcomes.
  await subject.setFlag(ID, "stealth", {...current, phase: "combat", encounter: combat.id});
  await syncEffect(subject);
}

async function syncEffect(subject, report) {
  const actor = subject.actor;
  if (!actor) return;
  await syncNativeConditions(subject, detectionState, {enabled: get("stealthEnabled") && get("stealthNativeConditions"),
    scenes: game.scenes, manager: game.pf2e.ConditionManager});
  let effects = (actor.itemTypes.effect ?? []).filter(item => item.getFlag(ID, "stealthToken") === subject.uuid);
  const session = stateData(subject);
  const pendingAvoid=session.activity==='avoid-notice' && explorationCheck(actor,subject.parent?.id,'avoid-notice')?.active===false;
  const tracking = !pendingAvoid && session.active === true && ['hide','sneak','avoid-notice'].includes(session.activity);
  if(pendingAvoid){
    for(const effect of effects)await effect.update({[`flags.${ID}.-=stealthToken`]:null,[`flags.${ID}.-=report`]:null},{[INTERNAL_CHANGE]:true});
    return;
  }
  if (!get("stealthEnabled") || !get("stealthEffect") || !tracking) {
    if (effects.length) await actor.deleteEmbeddedDocuments("Item", effects.map(item => item.id), {[INTERNAL_CHANGE]: true});
    return;
  }
  const avoiding = session.activity === 'avoid-notice' || explorationActivity(actor,'avoid-notice');
  if (avoiding) {
    const activities = (actor.itemTypes.effect ?? []).filter(item => (item.getFlag(ID, "explorationActivity") === "avoid-notice"
      || ['action-effect-avoid-notice','kwm-activity-avoid-notice'].includes(item.slug??item.system?.slug))
      && (!item.getFlag(ID, "stealthToken") || item.getFlag(ID, "stealthToken") === subject.uuid));
    const activity=activities[0];
    if (activity) {
      const old = [...new Set([...effects,...activities])].filter(item => item !== activity);
      if (old.length) await actor.deleteEmbeddedDocuments("Item", old.map(item => item.id), {[INTERNAL_CHANGE]: true, kwmExplorationPreserve: true});
      effects = [activity];
    }
  }
  if (session.phase === 'combat') for (const effect of effects) if (effect.getFlag(ID,'explorationActivity')==='avoid-notice' && effect.system?.rules?.length) {
    await effect.update({'system.rules':[]},{[INTERNAL_CHANGE]:true});
  }
  const name = session.activity === 'avoid-notice' && session.phase === 'exploration' ? 'Avoid Notice' : 'Stealth';
  if (effects.length > 1) await actor.deleteEmbeddedDocuments("Item", effects.slice(1).map(effect => effect.id), {[INTERNAL_CHANGE]: true, kwmExplorationPreserve: true});
  const data = {name, type: "effect", img: "systems/pf2e/icons/conditions/hidden.webp",
    system: {description: {value: "<p>Detection is tracked separately for each scene creature. The GM sees the roll result on this effect. Removing this effect ends Stealth and reveals the character.</p>"},
      duration: {value: -1, unit: "unlimited", expiry: null, sustained: false}, start: {value: game.time.worldTime, initiative: null},
      tokenIcon: {show: true}, rules: []},
    flags: {[ID]: {stealthToken: subject.uuid, report: report ?? stateData(subject).report}}};
  if (effects.length) {
    const effect=effects[0];
    if(effect.getFlag(ID,'stealthToken')!==subject.uuid||effect.getFlag(ID,'report')!==data.flags[ID].report
      ||effect.name!==data.name||effect.system?.description?.value!==data.system.description.value
      ||avoiding&&effect.getFlag(ID,'explorationActivity')!=='avoid-notice')
      await effect.update({[`flags.${ID}.stealthToken`]: subject.uuid, [`flags.${ID}.report`]: data.flags[ID].report,
        name: data.name, "system.description.value": data.system.description.value,
        ...(avoiding ? {[`flags.${ID}.explorationActivity`]:'avoid-notice'} : {})}, {[INTERNAL_CHANGE]: true});
  }
  else {
    if(avoiding && session.phase==='exploration'){data.system.slug='kwm-activity-avoid-notice';data.flags[ID].explorationActivity='avoid-notice';
      data.flags[ID].explorationSource='Compendium.pf2e-automations.effects.Item.N8vpuGy4TzU10y8E';}
    await actor.createEmbeddedDocuments("Item", [data], {[INTERNAL_CHANGE]: true});
  }
}

export function refreshStealth({syncEffects=true}={}) {
  if (!canvas?.ready) return;
  canvas.perception.update({refreshVision: true});
  for (const token of canvas.tokens?.placeables ?? []) {
    clearLegacyTokenBadge(token);
    if (syncEffects && authority()) enqueue(() => {
      const combat = encounterFor(token.document);
      return combat && stateData(token).phase === "exploration" ? enterEncounter(token.document, combat) : syncEffect(token.document);
    });
  }
  return queue;
}

export async function setDetection(subject, observer, state, {manual = true, source = null, apply = true, review = false, reviewFingerprint = null, causes = null} = {}) {
  if (!game.user.isGM) throw new Error("Only a GM may change detection");
  subject = documentOf(subject); observer = documentOf(observer);
  if (!DETECTION_STATES.includes(state) || subject?.parent?.id !== observer?.parent?.id || subject.id === observer.id) {
    throw new Error("Choose two different tokens in the same scene and a valid detection state");
  }
  const current = stateData(subject);
  const previous = current.observers?.[observer.id];
  const entry = manual ? overrideRecord(previous ?? {state: baseDetectionState(subject, observer)}, state) : calculateRecord(previous, state, {source: source ?? "calculation",
    apply, review, reviewFingerprint, invalidateStealth: source === "seek" && state === "observed", causes: causes ?? detectionCauses(subject, observer, state)});
  const observers = {...current.observers, [observer.id]: entry};
  if(!manual&&source==='seek')entry.visualDiscoveryKey=visualDiscoveryKey(subject,observer);
  await subject.setFlag(ID, "stealth", {...current,
    active: current.active === true && ['hide','sneak','avoid-notice'].includes(current.activity), observers});
  await syncEffect(subject);
  return entry;
}

export async function clearDetectionOverrides(subject, observerId = null, calculateCover) {
  if (!game.user.isGM) throw Error("Only a GM may clear detection overrides");
  subject = documentOf(subject);
  const current = stateData(subject), selected = new Set(Object.entries(current.observers ?? {})
    .filter(([id, entry]) => overrideState(entry) && (observerId == null || id === observerId)).map(([id]) => id));
  if (!selected.size) return;
  const source = savedRoll(subject);
  if (source && [...selected].some(id => !current.observers[id].calculated)) await processStealth(source, calculateCover, {subject, recheck: true});
  const updated = stateData(subject), observers = {...updated.observers};
  for (const id of selected) observers[id] = clearOverrideRecord(observers[id]);
  await subject.setFlag(ID, "stealth", {...updated, observers});
  await syncEffect(subject);
  refreshManagementDialog(subject);
}

export async function correctDetection(subject, observer, state, expectedRevision) {
  if (!game.user.isGM) throw Error("Only a GM may correct detection");
  subject = documentOf(subject); observer = documentOf(observer);
  if (subject.parent?.id !== observer.parent?.id) throw Error("Observers must be in the same scene");
  const current = stateData(subject), previous = current.observers?.[observer.id];
  const result = correctRecord(previous, state, expectedRevision);
  if (result.stale) return result;
  await subject.setFlag(ID, "stealth", {...current, observers: {...current.observers, [observer.id]: result.record}});
  await syncEffect(subject); refreshManagementDialog(subject);
  return result;
}

async function dismissDetectionReview(subject, observer, expectedRevision) {
  if (!game.user.isGM) throw Error("Only a GM may dismiss detection reviews");
  subject = documentOf(subject); observer = documentOf(observer);
  const current = stateData(subject), entry = current.observers?.[observer.id];
  if ((entry?.revision ?? 0) !== expectedRevision) return {stale: true};
  if (entry) await subject.setFlag(ID, "stealth", {...current, observers: {...current.observers, [observer.id]: {...entry, review: false, reviewDismissedFingerprint: entry.reviewFingerprint ?? null}}});
  refreshManagementDialog(subject); return {stale: false};
}

async function reveal(subject) {
  subject = documentOf(subject);
  if (!subject || !game.user.isGM) return;
  const current = stateData(subject);
  await subject.setFlag(ID, "stealth", {...current, active: false, observers: Object.fromEntries(Object.keys(current.observers ?? {})
    .map(id => [id, {...calculateRecord(current.observers[id], "observed", {source: "reveal", invalidateStealth: true}), revealed: true}]))});
  await syncEffect(subject);
}

export function currentDetectionRows(subject) {
  if (!game.user.isGM) return [];
  subject = documentOf(subject);
  const current = stateData(subject);
  const source = game.messages.get(current.report) ?? savedRoll(subject);
  const report = savedAssessment(subject, source);
  return Array.from(subject.parent.tokens).filter(observer => observer.id !== subject.id && creature(observer.actor))
    .map(observer => {
      const saved = report?.rows?.find(row => row.observer === observer.id);
      const review = current.observers?.[observer.id]?.review ?? false;
      return {...saved, observer: observer.id, name: observer.name, state: detectionState(subject, observer),
        gmOverride: !!overrideState(current.observers?.[observer.id]),
        calculatedState: calculatedState(current.observers?.[observer.id]),
        causes: current.observers?.[observer.id]?.calculated?.causes ?? [], transition: current.observers?.[observer.id]?.transition,
        managementSenses: preparedSenses(observer.actor).map(sense => ({type: sense.type, label: sense.label ?? sense.type,
          acuity: sense.acuity, range: sense.range, unlimited: sense.range === Infinity || sense.range === null})),
        total: saved?.total ?? "—", dc: saved?.dc ?? "—", cover: saved?.cover ?? null,
        review, status: review ? "review" : "manual", reasons: review ? saved?.reasons ?? [] : []};
    });
}

function managementContent(subject) {
  const source = game.messages.get(stateData(subject).report) ?? savedRoll(subject);
  return reportHTML(subject, "manage", source?.rolls?.[0]?.total ?? source?.getFlag(ID, "stealthReport")?.total ?? null, currentDetectionRows(subject));
}

function bindManagementDialog(subject, dialog) {
  const root = dialog.element;
  if (!root) return;
  bindDetectionControls(root, subject, {
    change: (id, value) => enqueue(async () => {
      await setDetection(subject, subject.parent.tokens.get(id), value);
      refreshManagementDialog(subject);
    }),
    review: () => {const source = game.messages.get(stateData(subject).report) ?? savedRoll(subject); if (source) return game.modules.get(ID).api.openReview(source, null, savedAssessment(subject, source));},
    clearOverride: id => enqueue(() => game.modules.get(ID).api.clearDetectionOverrides(subject, id || null)),
    reveal: () => enqueue(async () => {await reveal(subject); refreshManagementDialog(subject);}),
    update: () => enqueue(async () => {
      const updated = await game.modules.get(ID).api.updateDetection(subject);
      if (updated && updated.uuid !== subject.uuid) {await dialog.close(); await manageDetection(updated);}
      else refreshManagementDialog(subject);
    })
  });
}

function refreshManagementDialog(subject) {
  const dialog = managementDialogs.get(subject.uuid);
  if (!dialog?.rendered) return;
  const section = dialog.element?.querySelector(".kwm-stealth-report");
  if (!section) return;
  section.outerHTML = managementContent(subject);
  bindManagementDialog(subject, dialog);
}

async function manageDetection(subject) {
  if (!game.user.isGM) throw new Error("Only a GM may manage detection");
  subject = documentOf(subject);
  if (!subject?.actor) return;
  for (const observer of subject.parent.tokens) if (observer.id !== subject.id && creature(observer.actor)) await prepareScentObserver(observer, [subject]);
  const previous = managementDialogs.get(subject.uuid);
  if (previous?.rendered) await previous.close();
  const Dialog = foundry.applications.api.DialogV2;
  const dialog = new Dialog({window: {title: `Stealth — ${subject.name}`}, modal: false,
    position: {width: 480, height: "auto"}, classes: [...(Dialog.DEFAULT_OPTIONS?.classes ?? []), "kwm-stealth-manager"], content: managementContent(subject),
    buttons: [{action: "close", label: "Close"}]});
  managementDialogs.set(subject.uuid, dialog);
  dialog.addEventListener("close", () => {if (managementDialogs.get(subject.uuid) === dialog) managementDialogs.delete(subject.uuid);});
  // Await rendering, not dismissal, so overrides do not wait behind an open dialog in the GM queue.
  await dialog.render({force: true});
  bindManagementDialog(subject, dialog);
  return dialog;
}

export function detectionCauses(subject, observer, state, cover = null, rollId = null, senses = []) {
  const causes = [];
  if (rollId) causes.push({type: "stealth", rollId});
  if (has(subject.actor, "invisible") || hasDisappearance(subject.actor)) causes.push({type: "invisibility"});
  if (has(subject.actor, "concealed") || has(observer.actor, "dazzled")) causes.push({type: "concealment"});
  if (has(observer.actor, "blinded") || observer.actor?.perception?.hasVision === false) causes.push({type: "sensory-limitation"});
  if (cover && cover !== "none") causes.push({type: "geometry", cover});
  for (const sense of senses) if (sense.inRange === true && sense.applicable !== false) causes.push({type: sense.acuity === "precise" ? "special-sense" : "sensory-limitation", sense: sense.type, acuity: sense.acuity, range: sense.range, distance: sense.distance, uncertain: !!sense.uncertain});
  if (!causes.length) causes.push({type: state === "observed" ? "visual-observation" : "detection", state});
  return causes;
}
function unstealthedState(subject, observer, cover) {
  const reach = seekReach(observer, subject, {nativeHearing: true});
  if (reach.ceiling) return reach.ceiling;
  return cover === "blocked" ? "undetected" : effectiveState("observed", subject, observer);
}
function visibilityStatusChanged(subject,observer){
  return has(subject.actor,'invisible')||hasDisappearance(subject.actor)||has(subject.actor,'concealed')
    ||has(observer.actor,'blinded')||has(observer.actor,'dazzled')||(observer.actor?.perception?.hasVision??observer.actor?.system?.perception?.vision)===false
    ||['hidden','undetected','unnoticed'].some(state=>hasExternalCondition(subject.actor,state));
}
function sceneObserverState(subject, observer, previous, computed, calculateCover, cover = null) {
  const rank = {observed: 0, concealed: 1, hidden: 2, undetected: 3, unnoticed: 4};
  let entry = computed;
  if (!computed.newAction && canSeeInvisibleRecord(previous)
    && (has(subject.actor,'concealed') || has(observer.actor,'dazzled'))
    && !['hidden','undetected','unnoticed'].some(slug=>hasExternalCondition(subject.actor,slug))) {
    const reach=seekReach(observer,subject,{body3D:true});
    if(reach.nativeVisualState==='concealed') return {...computed,state:'concealed'};
  }
  if(previous&&calculatedState(previous)==='observed'&&!computed.newAction&&!visibilityStatusChanged(subject,observer))
    return {...computed,state:'observed'};
  const discovery = previous?.discoveryState ?? (previous?.source === "seek" ? calculatedState(previous) : null);
  if (previous?.stealth?.valid !== false && discovery && rank[discovery] < rank[computed.state]) entry = {...computed, state: discovery};
  const exceptions = feats(subject.actor);
  if (entry.state!=='observed' && !["legendary-sneak", "very-very-sneaky", "camouflage"].some(feat => exceptions.has(feat)) && visionObserves(observer, subject)) {
    if (cover == null) {try {const result = calculateCover(observer.object, subject.object); if (result.status === "calculated") cover = result.coverType;} catch {}}
    if (["none", "lesser"].includes(cover)) entry = {...entry, state: "observed"};
  }
  return entry;
}

async function processStealth(message, calculateCover, {subject: selected, recheck = false, sceneRecheck = false,force=false,peekWall=null} = {}) {
  const context = message.flags?.pf2e?.context;
  const initiativeSession=stateData(selected ?? fromUuidSync(context?.origin?.token));
  const initiative = stealthInitiative(context) && (explorationActivity(selected?.actor ?? message.actor, 'avoid-notice')
    || initiativeSession.activity==='avoid-notice'&&initiativeSession.active!==false);
  const action = initiative ? 'avoid-notice' : stealthAction({...context, isReroll:false});
  const encounterRoll=initiative&&(!recheck||initiativeSession.phase==='combat');
  if (context?.kwmDoorInteraction && context.kwmDoorInteraction.action !== 'peek') return;
  if(!selected && context?.kwmDoorInteraction?.action==='peek')selected=await fromUuid(context.kwmDoorInteraction.token);
  if (!action || !recheck && message.getFlag(ID, "stealthProcessed") || !get("stealthEnabled")) return;
  const origin = context.origin?.token ? fromUuidSync(context.origin.token) : null;
  const scene = selected?.parent ?? origin?.parent ?? game.scenes.get(message.speaker?.scene);
  const subject = selected ?? origin ?? scene?.tokens.get(message.speaker?.token);
  if(!recheck&&!peekWall&&context?.kwmDoorInteraction?.action==='peek')peekWall=fromUuidSync(context.kwmDoorInteraction.wall);
  const roll = message.rolls?.[0];
  if (!subject?.actor || !Number.isFinite(roll?.total)) {
    ui.notifications.warn("KarsesPF2eStealth&Cover: select the character's scene token before rolling Hide, Sneak, or Avoid Notice.");
    return;
  }
  if(message.author&&!message.author.isGM&&!subject.actor.testUserPermission?.(message.author,'OWNER'))return;
  const profile = beginProfile("stealth-assessment", {subject: subject.id, action});
  const natural = naturalResult(roll);
  const abilities = feats(subject.actor);
  const current = stateData(subject);
  if(action==='avoid-notice'&&!recheck)await rememberExplorationCheck(subject.actor,scene.id,action,message);
  const cached=action==='avoid-notice'?explorationCheck(subject.actor,scene.id,action):null;
  if(!recheck&&cached?.message!==message.id&&(cached?.timestamp??0)>(message.timestamp??0))return;
  const previousAssessment = recheck ? savedAssessment(subject, message) : null;
  const originalBase = context.kwmStealthBase;
  // Exploration can be rolled off-scene, but an available endpoint must obey
  // Sneak's exposure rule. Never infer protection merely from a successful roll.
  const checksCover = action !== "avoid-notice" || !!(subject.object && canvas.scene?.id === scene.id);
  const rows = [];
  const contactChanges={};
  const initiativeCombat=encounterRoll?encounterFor(subject):null;
  for (const observer of scene.tokens) {
    if (observer.id === subject.id || !creature(observer.actor)) continue;
    if(initiativeCombat&&!Array.from(initiativeCombat.combatants??[]).some(c=>c.token?.uuid===observer.uuid))continue;
    const priorRow = previousAssessment?.rows?.find(row => row.observer === observer.id);
    if(recheck&&!force&&priorRow&&pairAssessments.get(subject.uuid+'|'+observer.uuid)===pairSignature(subject,observer,message)){
      rows.push({...priorRow,unchanged:true});continue;
    }
    await prepareScentObserver(observer, [subject],{includeHearing:!!peekWall});
    const contact = action==='avoid-notice' ? seekReach(observer,subject,{body3D:true}) : null;
    // A high cached roll has no effect against an observer with no sensory contact.
    if(contact&&contact.reachable!==true){
      const previous=current.observers?.[observer.id];
      if(previous&&!previous.correction?.active&&!['undetected','unnoticed'].includes(calculatedState(previous))
        &&(calculatedState(previous)!=='observed'||visibilityStatusChanged(subject,observer)))
        contactChanges[observer.id]=calculateRecord(previous,'undetected',{source:'sensory-contact-lost',apply:get('stealthApplyResults')!==false,
          causes:[{type:'sensory-limitation',contact:false}]});
      continue;
    }
    const baseline = recheck && !peekWall ? priorRow?.previous
      ?? (originalBase?.scene === scene.id ? originalBase.observers?.[observer.id] : null)
      ?? ["unnoticed", "undetected", "hidden"].find(state => hasExternalCondition(subject.actor, state))
      ?? (action==='avoid-notice'?baseDetectionState(subject,observer):"observed")
      : baseDetectionState(subject, observer);
    const previous = effectiveState(baseline, subject, observer);
    const issues = [], notes = [];
    let cover = action === "avoid-notice" ? null : "none", dc;
    try {
      dc = perceptionDC(observer, subject);
      if (!Number.isFinite(dc)) issues.push("Perception DC unavailable");
      if (checksCover && (!observer.object || !subject.object || canvas.scene?.id !== scene.id)) issues.push("Open this scene to calculate cover");
      else if (checksCover) {
        const measured = applyTakeCover(calculateCover(observer.object, subject.object), subject, {kind: "stealth"});
        if (measured.status !== "calculated") issues.push("Cover geometry unavailable");
        else cover = measured.coverType === "blocked" ? get("stealthBlockedCover") : measured.coverType;
      }
    } catch { issues.push(checksCover ? "Perception or cover calculation unavailable" : "Perception DC unavailable"); }
    if (!Number.isFinite(natural)) issues.push("Natural d20 result unavailable");
    if (!knownDegreeAdjustments(context.dosAdjustments)) issues.push("Unrecognized degree-of-success adjustments need GM review");
    const modifiers = message.flags?.pf2e?.modifiers ?? [];
    const rollOptions = new Set(context.options ?? []);
    const nativeCover = rollOptions.has("self:cover-level:greater-prone") ? 0
      : rollOptions.has("self:cover-bonus:4") ? 4 : rollOptions.has("self:cover-bonus:2") ? 2 : 0;
    if (checksCover && nativeCover && !["standard", "greater"].includes(cover)) {
      issues.push("Native Cover effect without geometric cover: GM confirms whether it applies against this observer");
    }
    if (modifiers.some(modifier => JSON.stringify(modifier.predicate ?? []).includes("target:"))) {
      issues.push("Target-dependent Stealth modifiers need GM review");
    }
    if (["terrain-stalker", "very-sneaky", "swift-sneak"].some(feat => abilities.has(feat))) notes.push("Movement/terrain feat prerequisites are assumed legal; GM adjudicates");
    const takingCover = takeCoverEffects(subject.actor).length > 0;
    const nativeGreater = (subject.actor.itemTypes?.effect ?? []).some(item => isNativeCover(item) && !item.isExpired && coverSelection(item)?.level === "greater");
    const retainedNativeBonus = takingCover || recheck && !nativeGreater ? 0 : nativeCover;
    const contextualTotal=contextualCheckTotal(subject.actor,'stealth',observer,roll,context);
    const adjusted = checksCover && get("stealthCoverBonuses") ? observerStealthTotal(contextualTotal, modifiers, cover, action==='avoid-notice'?'sneak':action, true, retainedNativeBonus)
      : {total: contextualTotal, coverBonus: 0};
    const senses = sensesFor(observer, subject).filter(sense => sense.type === "scent" || get("stealthSenseReview"));
    // Foil Senses confirms precautions, while the physical applicability of each special sense still needs review.
    if (abilities.has("foil-senses")) notes.push("Foil Senses: precautions taken; no automatic success");
    for (const sense of senses) notes.push(formatSense(sense));
    if (get("stealthSensePrecautions") === "assume") notes.push("GM setting: appropriate special-sense precautions assumed");
    if (senses.some(sense => sense.environmentAssumed && sense.inRange !== false && sense.applicable !== false)) notes.push("GM setting: special-sense environmental requirements assumed");
    if (has(observer.actor, "unconscious") || has(observer.actor, "dead")) issues.push("Incapacitated observer: GM adjudicates awareness");
    if (Object.keys(current.observers ?? {}).length && current.observers[observer.id]?.review) notes.push("Previous detection was flagged for GM attention");
    const noCover = !["standard", "greater", "blocked"].includes(cover);
    if (checksCover && noCover && abilities.has("camouflage") && !["legendary-sneak", "very-very-sneaky"].some(slug => abilities.has(slug))
      && !has(subject.actor, "concealed") && !has(subject.actor, "invisible")) issues.push("Camouflage: confirm natural terrain and choose the appropriate state");
    if (abilities.has("shadow-mark") && ["sneak", "avoid-notice"].includes(action)) notes.push("Shadow Mark: GM verifies any applicable target-specific Perception DC penalty");
    if (get("stealthSenseReview") && String(observer.actor?.perception?.details ?? observer.actor?.system?.perception?.details ?? "").trim()) {
      issues.push("Unstructured special-sense details require GM confirmation");
    }
    if (has(observer.actor, "blinded") && senses.some(sense => sense.acuity === "precise" && sense.inRange === true && sense.applicable === true)) {
      issues.push("Blinded: GM confirms whether the native Perception penalty applies with this other precise sense");
    }
    const result = resolveStealth({action, previous, total: adjusted.total, dc, natural, cover,
      concealed: has(subject.actor, "concealed") || senses.some(s=>s.conceals&&s.inRange===true&&s.applicable===true&&!s.uncertain)
        && !senses.some(s=>s.acuity==='precise'&&!s.conceals&&s.inRange===true&&s.applicable===true&&!s.uncertain) && !visionObserves(observer,subject) || (has(observer.actor, "blinded")
        || (observer.actor?.perception?.hasVision ?? observer.actor?.system?.perception?.vision) === false)
          && !senses.some(sense => sense.acuity === "precise" && sense.inRange === true && sense.applicable === true && !sense.uncertain)
        || has(subject.actor, "invisible") && seesInvisible(observer, subject)&&!truesightConfirmed(observer,subject),
      invisible: (has(subject.actor, "invisible") || hasDisappearance(subject.actor)) && !seesInvisible(observer, subject),
      legendarySneak: abilities.has("legendary-sneak") || abilities.has("very-very-sneaky"), foilSenses: abilities.has("foil-senses"),
      specialSenses: senses, precautions: get("stealthSensePrecautions") === "assume",
      preciseSense: senses.some(sense => sense.acuity === "precise" && sense.inRange === true && sense.applicable === true && !sense.uncertain), issues,degreeAdjustments:context.dosAdjustments});
    const priorStealth=current.observers?.[observer.id]?.stealth;
    const newCachedAction=recheck&&action==='avoid-notice'&&current.report===message.id&&cached?.message===message.id
      &&priorStealth?.rollId!==message.id&&(priorStealth?.valid!==false||(message.timestamp??0)>(priorStealth.invalidatedAt??Infinity));
    if (recheck && !peekWall && !newCachedAction && obsoleteStealth(current.observers?.[observer.id], message.id)) {
      const old = current.observers[observer.id];
      let base = old.correction?.active ? old.correction.state : unstealthedState(subject, observer, cover);
      result.state = base; result.proposedState = base;
      result.reasons = [...(result.reasons ?? []), "Previous Stealth result invalidated for this observer; new Stealth action required"];
    }
    if(peekWall && Number.isInteger(result.degree) && result.degree<2)
      Object.assign(result,peekNotice(result,seekReach(observer,subject,{body3D:true})));
    result.state = effectiveState(result.state, subject, observer);
    if (DETECTION_STATES.includes(result.proposedState)) result.proposedState = effectiveState(result.proposedState, subject, observer);
    const visualBlocked = has(observer.actor, "blinded")
      || (observer.actor?.perception?.hasVision ?? observer.actor?.system?.perception?.vision) === false
      || has(subject.actor, "invisible") && !seesInvisible(observer, subject);
    const usableSenses = senses.filter(sense => sense.inRange === true && sense.applicable === true && !sense.uncertain);
    const outcomeKey = result.status === "review" ? "proposedState" : "state";
    if (result[outcomeKey] === "hidden" && visualBlocked && has(observer.actor, "deafened")
      && !usableSenses.some(sense => ["precise", "imprecise"].includes(sense.acuity))) result[outcomeKey] = "undetected";
    rows.push({...result,newCachedAction, observer: observer.id, name: observer.name, previous: baseline, cover, dc: dc ?? "?",
      total: adjusted.total, senses, coverBonus: adjusted.coverBonus, reasons: [...(result.reasons ?? []), ...notes]});
  }
  const observers = {...current.observers,...contactChanges};
  if(recheck&&!Object.keys(contactChanges).length&&rows.length&&rows.every(row=>row.unchanged)){finishProfile(profile,{pairs:rows.length,cached:true});return;}
  for (const row of rows) {
    if(row.unchanged){delete row.unchanged;continue;}
    const calculated = row.status === "resolved" || Number.isInteger(row.degree) && DETECTION_STATES.includes(row.proposedState);
    const apply = get("stealthApplyResults") && calculated;
    const retained = detectionState(subject, scene.tokens.get(row.observer));
    row.proposed = row.proposedState ?? row.state;
    row.applied = !!apply;
    row.review = row.status === "review" || !apply;
    row.state = apply ? row.proposed : retained;
    const previousEntry = current.observers?.[row.observer];
    const observer = scene.tokens.get(row.observer);
    const reviewFingerprint = JSON.stringify([message.id, row.total, row.dc, row.cover, subject.x, subject.y, observer?.x, observer?.y,
      (row.reasons ?? []).filter(reason => !reason.startsWith("Previous detection") && !reason.startsWith("Previous Stealth result")),
      row.senses?.map(sense => [sense.type, sense.acuity, sense.range, sense.inRange, sense.applicable, sense.uncertain])]);
    const candidate = {state: calculated ? row.proposed : calculatedState(previousEntry), review: row.review,newAction:row.newCachedAction||!!peekWall};
    const calculation = recheck && calculated
      ? sceneObserverState(subject, scene.tokens.get(row.observer), previousEntry, candidate, calculateCover, row.cover) : candidate;
    const observed = calculated && calculation.state === "observed";
    observers[row.observer] = calculateRecord(previousEntry, calculation.state, {source: recheck ? "stealth-update" : "stealth",
      rollId: message.id, newAction: !!peekWall || !recheck || !previousEntry?.stealth?.rollId || row.newCachedAction, naturalObserved: observed, apply: !!apply,
      causes: detectionCauses(subject, scene.tokens.get(row.observer), calculation.state, row.cover, message.id, row.senses), review: row.review, reviewFingerprint});
    row.state = observers[row.observer].state;
    row.review = observers[row.observer].review;
    if (!row.review && row.status === "review") row.status = "resolved";
    row.calculatedState = calculation.state; row.pairRevision = observers[row.observer].revision;
    row.gmOverride = !!overrideState(observers[row.observer]);

    if (!apply) row.reasons = [...(row.reasons ?? []), calculated ? "Automatic application is disabled; current state retained" : "No computable check outcome; current state retained"];
  }
  const data = {subject: subject.uuid, actor: subject.actor.uuid, source: message.id, action, total: roll.total, rows};
  if (!recheck || !message.getFlag(ID, "stealthReport")) {
    const details = nativeStealthDetails(message.flavor ?? "", undefined, await nativeActionDescription(action));
    await message.update({blind: true, whisper: game.users.filter(user => user.isGM).map(user => user.id),
      flavor: `${details.html}${chatReportHTML(subject, action, roll.total, rows, {heading: details.heading})}`,
      [`flags.${ID}.stealthReport`]: {...data, inline: true, heading: details.heading},
      [`flags.${ID}.stealthProcessed`]: message.id,
      "flags.pf2e.context.kwmStealthCard": true,
      "flags.pf2e.context.kwmStealthBase": {scene: scene.id, observers: Object.fromEntries(rows.map(row => [row.observer, row.previous]))}});
  } else {
    await message.setFlag(ID, "stealthAssessments", {...message.getFlag(ID, "stealthAssessments"), [assessmentKey(subject)]: data});
  }
  const combat = encounterFor(subject);
  await subject.setFlag(ID, "stealth", {version: 3, activity: action,
    phase: action === "avoid-notice" && !encounterRoll && !combat?.started ? "exploration" : "combat", encounter: combat?.id ?? null,
    active: true, observers, report: message.id});
  await subject.actor.setFlag(ID, "stealthRoll", {report: message.id, subject: subject.uuid});
  await syncEffect(subject, message.id);
  for(const row of rows){const observer=scene.tokens.get(row.observer);if(observer)pairAssessments.set(subject.uuid+'|'+observer.uuid,pairSignature(subject,observer,message));}
  while(pairAssessments.size>10000)pairAssessments.delete(pairAssessments.keys().next().value);
  finishProfile(profile, {pairs: rows.length});
  return data;
}

async function updateDetection(subject, calculateCover) {
  if (!game.user.isGM) throw new Error("Only a GM may update detection");
  subject = documentOf(subject);
  if (!get("stealthEnabled") || !subject?.actor) return;
  if (canvas.scene?.id !== subject.parent.id) {
    const matches = Array.from(canvas.scene?.tokens ?? []).filter(token => token.actorLink && subject.actorLink && token.actorId === subject.actorId);
    const controlled = canvas.tokens?.controlled?.map(token => token.document).filter(token => matches.includes(token)) ?? [];
    subject = controlled.length === 1 ? controlled[0] : matches.length === 1 ? matches[0] : null;
    if (!subject) {ui.notifications.warn("Open Stealth Managment on the character's token in the current scene before using Update."); return;}
  }
  const source = savedRoll(subject);
  if (!source) {ui.notifications.warn("No saved Hide, Sneak, or Avoid Notice roll is available for this character. Roll the action first."); return;}
  await processStealth(source, calculateCover, {subject, recheck: true,force:true});
  return subject;
}

/** Isolated wrapper: no temporary global actor conditions or roll-state mutation. */
export function wrapStealthRoll(original) {
  return async function (check, context = {}, ...args) {
    if (context.kwmDoorInteraction && context.kwmDoorInteraction.action !== 'peek') return original.call(this, check, context, ...args);
    if (!get("stealthEnabled")) return original.call(this, check, context, ...args);
    const detection = seekAction(context);
    if (detection && get("seekEnabled") !== false) {
      if (!game.users.activeGM) ui.notifications.warn("Seek/Search automation needs an active GM.");
      const prepared = await prepareSeekRoll(context);
      return prepared ? original.call(this, check, prepared, ...args) : null;
    }
    const action = stealthAction(context);
    if (action) {
      if (!game.users.activeGM) ui.notifications.warn("Stealth needs an active GM to resolve observer results.");
      const subject=documentOf(context.origin?.token??context.token);
      return original.call(this, check, {...context,kwmExplorationBase:explorationBase(subject?.actor??context.actor,'stealth',context), rollMode: "blindroll", messageMode: "blind"}, ...args);
    }
    const attacker = context.origin?.token?.object ?? context.token?.object;
    const target = context.target?.token?.object;
    if (context.type !== "attack-roll" || context.isReroll || !attacker) return original.call(this, check, context, ...args);
    const strike = ["weapon", "melee"].includes(context.item?.type) || context.options?.has?.("action:strike")
      || Array.isArray(context.options) && context.options.includes("action:strike");
    const storedState = target ? detectionState(attacker, target) : "observed";
    const sustainedInvisibleSpell = context.item?.type === "spell" && (has(attacker.actor, "invisible") || hasDisappearance(attacker.actor));
    const state = sustainedInvisibleSpell && !strike ? effectiveState("observed", documentOf(attacker), documentOf(target)) : storedState;
    const benefitsFromHidden = strike || sustainedInvisibleSpell;
    const defense = benefitsFromHidden && isUnseen(state) ? offGuardDefense(attacker, target, state) : null;
    const grantOffGuard = benefitsFromHidden && target && isUnseen(state) && get("stealthOffGuard") && !defense;
    const adjusted = grantOffGuard ? stealthAttackDC(context.dc, state, data => new game.pf2e.Modifier(data))
      : {dc: context.dc, applied: 0};
    const targetState = target ? detectionState(target, attacker) : "observed";
    const external = ["concealed", "hidden", "undetected", "unnoticed"].some(slug => hasExternalCondition(target?.actor, slug)
      || hasExternalCondition(context.target?.actor, slug));
    const options = get("stealthNativeConditions") && target
      ? targetConditionOptions(context.options, targetState, {external, seeInvisible: seesInvisible(attacker, target)}) : new Set(context.options ?? []);
    if (grantOffGuard) options.add("target:condition:off-guard");
    const next = {...context, dc: adjusted.dc, options,
      kwmStealthAttack: {subject: attacker.document.uuid, target: target?.document.uuid ?? null,
        offGuard: adjusted.applied, offGuardGranted: !!grantOffGuard, defense,
        targetState, reveal: stateData(attacker).active === true || isUnseen(storedState)
          || Object.values(stateData(attacker).observers ?? {}).some(entry => isUnseen(entry.state))}};
    return original.call(this, check, next, ...args);
  };
}

async function processAttack(message) {
  const snapshot = message.flags?.pf2e?.context?.kwmStealthAttack;
  if (!snapshot || message.flags.pf2e.context.isReroll || message.getFlag(ID, "stealthAttackProcessed") || !get("stealthEnabled")) return;
  const attackingSubject = await fromUuid(snapshot.subject);
  if (snapshot.reveal) {
    const subject = await fromUuid(snapshot.subject);
    await reveal(subject);
  }
  await message.setFlag(ID, "stealthAttackProcessed", true);
}

/** Native checks feed observer records; exploration updates reuse their scene cache. */
export function installStealth({calculateCover}) {
  pairAssessments.clear();
  Hooks.on("preCreateChatMessage", message => {
    if (!get("stealthEnabled")) return;
    const context = message.flags?.pf2e?.context;
    if (stealthAction(context)) message.updateSource({blind: true, whisper: game.users.filter(u => u.isGM).map(u => u.id)});
    if (context?.isReroll && context.kwmStealthCard) {
      const details = nativeStealthDetails(message.flavor ?? "");
      message.updateSource({flavor: details.html,
        blind: true, whisper: game.users.filter(user => user.isGM).map(user => user.id)});
    }
    const attack = context?.kwmStealthAttack;
    if (attack?.offGuardGranted || attack?.defense) message.updateSource({flavor: `${message.flavor ?? ""}<p class="kwm-stealth-attack">${attack.offGuardGranted ? "Off-Guard (Stealth): applies to this attack; circumstance penalties do not stack. " : ""}${attack.defense ? `Stealth off-guard prevented: ${escape(attack.defense)}.` : ""}</p>`});
  });
  Hooks.on("createChatMessage", message => {
    if (!authority() || !get("stealthEnabled")) return;
    return enqueue(async () => {
      await processStealth(message, calculateCover);
      await processAttack(message);
    });
  });
  const render = (message, html) => {
    const root = typeof html?.querySelector==='function' ? html : html?.[0];
    if (!root) return;
    if (!game.user.isGM) return;
    const report = message.getFlag(ID, "stealthReport");
    if (!report) return;
    const subject = fromUuidSync(report.subject);
    const assessment=subject&&message.getFlag(ID,'stealthAssessments')?.[assessmentKey(subject)];
    if(message.flags?.pf2e?.context?.isReroll && assessment?.source!==message.id)return;
    const displayed=message.flags?.pf2e?.context?.isReroll?assessment:report;
    // Reformat saved 0.6.0 reports on display without changing their saved roll data.
    if (subject) renderChatResult(root,chatReportHTML(subject, displayed.action, displayed.total, displayed.rows, {heading: report.heading ?? true}));
    bindObserverHover(root, subject);
  };
  Hooks.on("renderChatMessageHTML", render);
  Hooks.on("renderApplicationV2", renderEffectResults);
  Hooks.on("renderEffectsPanel", renderEffectResults);
  Hooks.on("renderActorSheet", renderEffectResults);
  Hooks.on("renderItemSheet", renderEffectResults);
  const awarenessKeys = new WeakMap();
  const awarenessKey = actor => JSON.stringify([scentRules(actor), Array.from(actor?.statuses ?? []).sort(), Array.from(feats(actor)).sort(),
    (actor?.itemTypes?.condition??[]).map(i=>[i.slug,i.active,i.system?.value]),actor?.perception?.hasVision]);
  for (const scene of game.scenes?.values?.() ?? []) for (const token of scene.tokens) if (token.actor) awarenessKeys.set(token.actor, awarenessKey(token.actor));
  const refreshAwareness = (actor, options = {}) => {
    if (!authority() || options[INTERNAL_CHANGE] || !get("stealthEnabled")) return;
    if (!actor) return;
    const key = awarenessKey(actor), relevant = awarenessKeys.get(actor) !== key;
    awarenessKeys.set(actor, key);
    if(!relevant)return;
    return enqueue(async () => {
      for (const scene of game.scenes.values()) {
        if (!Array.from(scene.tokens).some(token => token.actor === actor || token.actor?.uuid === actor?.uuid)) continue;
        for (const token of scene.tokens) {
          if (!creature(token.actor)) continue;
          const current = stateData(token), observers = {...current.observers};
          let changed = false;
          for (const [id, entry] of Object.entries(observers)) {
            const observer = scene.tokens.get(id);
            if (entry.manualVisibility && entry.visibilityKey !== visibilityKey(token, observer)) {
              observers[id] = {...entry, manualVisibility: false}; changed = true;
            }
            if (!relevant || !entry.calculated || !observer?.actor || scene.id !== canvas.scene?.id
              || !(token.actor === actor || observer.actor === actor)) continue;
            let cover = null;
            try {const geometry = calculateCover(observer.object, token.object); if (geometry.status === "calculated") cover = geometry.coverType;} catch {}
            const basis = entry.stealth?.valid || entry.correction?.active ? effectiveState(calculatedState(entry), token, observer)
              : unstealthedState(token, observer, cover);
            const next = sceneObserverState(token, observer, entry, {state: basis}, calculateCover, cover);
            observers[id] = calculateRecord(entry, next.state, {source: "sense-change", naturalObserved: next.state === "observed",
              causes: detectionCauses(token, observer, next.state, cover, entry.stealth?.rollId)});
            changed = true;
          }
          if (changed) await token.setFlag(ID, "stealth", {...current, observers});
          await syncEffect(token);
          refreshManagementDialog(token);
        }
      }
      if (canvas.ready) canvas.perception.update({refreshVision: true});
      game.pf2e.effectPanel?.refresh?.();
    });
  };
  Hooks.on("createItem", (item, options) => refreshAwareness(item.actor ?? item.parent, options));
  Hooks.on("updateItem", (item, change, options) => refreshAwareness(item.actor ?? item.parent, options));
  Hooks.on("deleteItem", (item, options) => refreshAwareness(item.actor ?? item.parent, options));
  for (const hook of ["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) {
    Hooks.on(hook, (effect, change, options) => refreshAwareness(effect.parent, hook === "updateActiveEffect" ? options : change));
  }
  Hooks.on("updateActor", (actor, change, options) => refreshAwareness(actor, options));
  Hooks.on("deleteItem", (item, options = {}) => {
    if (!authority() || options[INTERNAL_CHANGE]) return;
    const uuid = item.getFlag?.(ID, "stealthToken");
    if (!uuid) return;
    return enqueue(async () => {
      const subject = await fromUuid(uuid);
      if (subject?.actor && stateData(subject).active !== false) await reveal(subject);
    });
  });
  const transitionCombat = combat => {
    if (!authority() || !get("stealthEnabled") || combat.active === false) return;
    return enqueue(async () => {
      for (const combatant of combat.combatants ?? []) await enterEncounter(combatant.token, combat);
    });
  };
  Hooks.on("createCombatant", combatant => {
    if (!authority() || !get("stealthEnabled")) return;
    return enqueue(() => enterEncounter(combatant.token, combatant.parent));
  });
  Hooks.on("createCombat", transitionCombat);
  Hooks.on("updateCombat", (combat, change) => {
    if (Object.hasOwn(change, "active") || Object.hasOwn(change, "round")) return transitionCombat(combat);
  });
  Hooks.on("renderTokenHUD", (hud, html) => {
    if (!game.user.isGM || !get("stealthEnabled")) return;
    const root = html instanceof HTMLElement ? html : html?.[0];
    if (!root || root.querySelector(".kwm-manage-stealth")) return;
    const button = document.createElement("button"); button.type = "button";
    button.className = "control-icon kwm-manage-stealth"; button.title = "Stealth Managment";
    button.setAttribute("aria-label", "Stealth Managment");
    button.dataset.tooltip = "Stealth Managment";
    const icon = document.createElement("img"); icon.src = "icons/svg/eye.svg"; icon.alt = "";
    button.append(icon);
    button.addEventListener("click", event => {event.preventDefault(); event.stopPropagation(); enqueue(() => manageDetection(hud.document ?? hud.object));});
    (root.querySelector(".col.right") ?? root).append(button);
  });
  Hooks.on("refreshToken", clearLegacyTokenBadge);
  Hooks.on("canvasReady", refreshStealth);
  Hooks.on("updateWorldTime",()=>{
    if(!authority())return;
    for(const token of canvas.scene?.tokens??[])if(token.actor&&awarenessKeys.get(token.actor)!==awarenessKey(token.actor))refreshAwareness(token.actor);
  });
  Hooks.on("updateToken", (document, change) => {
    if (!change.flags?.[ID]?.stealth && !Object.hasOwn(change, `flags.${ID}.stealth`)) return;
    if (game.user.isGM) refreshManagementDialog(document);
    if (canvas.ready && document.parent.id === canvas.scene.id) {
      canvas.perception.update({refreshVision: true});
      game.pf2e.effectPanel?.refresh?.();
    }
  });
  const api = game.modules.get(ID);
  const startAvoid=explorationStarter();
  api.api = {...api.api, detectionState, setDetection, reveal, manageDetection, refreshStealth,
    startAvoidNotice: async subject => {
      const token=documentOf(subject);if(!get('stealthEnabled')||!token?.actor||!token.actor.isOwner&&!game.user.isGM)return;
      await ensureActivityEffect(token.actor,'avoid-notice');
      const saved=explorationCheck(token.actor,token.parent.id,'avoid-notice'),current=stateData(token);
      if(saved?.message&&saved.active!==false&&(current.active===false||current.activity!=='avoid-notice'||current.report!==saved.message)){
        await token.setFlag(ID,'stealth',{...current,active:true,activity:'avoid-notice',phase:encounterFor(token)?.started?'combat':'exploration',report:saved.message});
        const message=game.messages.get(saved.message);
        if(authority()&&message)await enqueue(()=>processStealth(message,calculateCover,{subject:token,recheck:true,force:true}));
      }
      return startAvoid(token,'avoid-notice',()=>{
        const statistic=token.actor?.getStatistic?.('stealth')??token.actor?.skills?.stealth;
        return statistic?.check?.roll?.({token,title:'Avoid Notice',extraRollOptions:['action:avoid-notice'],traits:['exploration','secret'],rollMode:'blindroll',messageMode:'blind',skipDialog:false});
      });
    },
    assessPeek: (subject,wall) => enqueue(async()=>{
      if(!authority())throw Error('Peek assessment is GM-only');
      const message=cachedExplorationMessage(subject,'avoid-notice');if(!message)return;
      const data=await processStealth(message,calculateCover,{subject,recheck:true,force:true,peekWall:wall});
      if(data)await ChatMessage.create({content:'<p>Peek Inside — using Avoid Notice</p>'+chatReportHTML(subject,'avoid-notice',data.total,data.rows),blind:true,whisper:game.users.filter(u=>u.isGM).map(u=>u.id)});
    }),
    assessStealth: (message,subject) => enqueue(() => {if(!authority())throw Error('Stealth assessment is GM-only');return processStealth(message,calculateCover,{subject});}),
    correctDetection: (subject, observer, state, expectedRevision) => enqueue(() => correctDetection(subject, observer, state, expectedRevision)),
    dismissDetectionReview: (subject, observer, revision) => enqueue(() => dismissDetectionReview(subject, observer, revision)),
    clearDetectionOverrides: (subject, observerId = null) => clearDetectionOverrides(subject, observerId, calculateCover),
    rerollStealth: async subject => {
      const token=documentOf(subject);if(!token?.actor || !game.user.isGM&&!token.actor.isOwner)return;
      const action=stateData(token).activity;
      if(!['hide','sneak','avoid-notice'].includes(action))return;
      if(action==='avoid-notice')return token.actor.getStatistic('stealth')?.check?.roll?.({token,title:'Avoid Notice',
        extraRollOptions:['action:avoid-notice'],traits:['exploration','secret'],rollMode:'blindroll',messageMode:'blind',skipDialog:false});
      const native=game.pf2e.actions?.get?.(action);
      return native?.use?.({actors:[token.actor],token,rollMode:'blindroll',messageMode:'blind',skipDialog:false});
    },
    updateDetection: subject => updateDetection(subject, calculateCover)};
  // Restrict native detection by observer without ever adding global actor conditions.
  for (const [id, mode] of Object.entries(CONFIG.Canvas.detectionModes)) {
    chainMethod(mode,'testVisibility',`CONFIG.Canvas.detectionModes[${JSON.stringify(id)}].testVisibility`,original=>function (source, modeConfig, test) {
      if (get("stealthEnabled") && has(source?.object?.actor, "blinded")
        && ["basicSight", "lightPerception", "seeInvisibility"].includes(id)) return false;
      if (get("stealthEnabled") && source?.object?.actor && test?.object?.actor) {
        const subject=documentOf(test.object),observer=documentOf(source.object);
        const entry=stateData(subject).observers?.[observer.id];
        if(entry && (isUnseen(calculatedState(entry))||['hidden','undetected','unnoticed'].some(slug=>has(subject.actor,slug)))
          && ['basicSight','lightPerception'].includes(id) && modeConfig?.enabled && test.tests?.length
          && source.los && automaticVisualAllowed(subject,observer,entry)) {
          // Reuse native points/LOS/light/range/Levels checks. Only our stale
          // target-condition veto is omitted; no rays, cover or sensory graphs here.
          const visible=original.call(this,source,modeConfig,{...test,object:null});
          if(visible){
            let entries=nativeVisualStates.get(subject);if(!entries)nativeVisualStates.set(subject,entries=new WeakMap());
            entries.set(observer,{entry,source,los:source.los,environment:explorationEnvironment(),pose:visualPose(subject)+'/'+visualPose(observer)});
            return true;
          }
          nativeVisualStates.get(subject)?.delete(observer);
          return false;
        }
        const state = detectionState(test.object, source.object);
        if (["undetected", "unnoticed"].includes(state) || state === "hidden" && ["basicSight", "lightPerception", "seeInvisibility"].includes(id)) return false;
        if(source._kwmPeekDoor && ['observed','concealed'].includes(state) && ['basicSight','lightPerception','seeInvisibility'].includes(id)) {
          if(test.object.document?.hidden)return false;
          // The already-resolved observer state replaces only a global condition veto.
          // Native light/LOS/range and the doorway's clipped test points still apply.
          return original.call(this,source,modeConfig,{...test,object:null});
        }
      }
      return original.call(this, source, modeConfig, test);
    });
  }
  Hooks.once("ready", () => {
    const flatCheck = game.modules.get("pf2-flat-check");
    const minimum = game.release?.generation >= 14 ? "4.0.0" : "3.2.0";
    if (get("stealthEnabled") && get("stealthNativeConditions") && flatCheck?.active
      && foundry.utils.isNewerVersion(minimum, flatCheck.version)) {
      ui.notifications.warn(`KarsesPF2eStealth&Cover: per-observer flat-check integration requires PF2e Flat Check ${minimum} or newer. Older versions can only read the unanimous native conditions.`);
    }
  });
  installDetectionTools({stateOf: detectionState, applyState: (subject, observer, state, options = {}) => enqueue(() => setDetection(subject, observer, state, {manual: false, source: "seek", ...options})), refresh: refreshStealth,
    describe: nativeActionDescription, naturalResult, recheckScene: ({force=false}={}) => enqueue(async () => {
      if (!game.user.isGM || !canvas.ready || !get("stealthEnabled")) return;
      const scene=canvas.scene,tokens = Array.from(scene.tokens);
      const currentScene=()=>canvas.ready&&canvas.scene===scene;
      await afterVisionFrame();
      if(!currentScene())return;
      // Commit clear visual discoveries first. No sound/scent graph or cover
      // sampling is needed for an ordinary, exposed creature in native sight.
      const visualPairs=new Map();let work=0;
      for(const token of tokens){
        if(!creature(token.actor))continue;
        const data=stateData(token),observers={...data.observers},seen=new Set();let changed=false;
        for(const observer of tokens){
          if(observer===token||!creature(observer.actor))continue;
          if(++work%32===0){await afterVisionFrame();if(!currentScene())return;}
          const previous=observers[observer.id];
          if(!automaticVisualAllowed(token,observer,previous)||!visionObserves(observer,token))continue;
          seen.add(observer.id);
          if(previous && calculatedState(previous)==='observed' && previous.stealth?.valid!==true)continue;
          observers[observer.id]=calculateRecord(previous,'observed',{source:'scene-update',naturalObserved:true,causes:[{type:'visual-observation'}]});changed=true;
        }
        visualPairs.set(token.id,seen);
        if(changed){await token.setFlag(ID,'stealth',{...data,observers});await syncEffect(token);}
      }
      canvas.perception.update({refreshVision:true});
      await afterVisionFrame();
      if(!currentScene())return;
      for (const token of tokens) {
        if (!creature(token.actor)) continue;
        let data = stateData(token);
        const seeded={...data.observers};let added=false;
        for(const observer of tokens)if(observer.id!==token.id&&creature(observer.actor)&&!seeded[observer.id]){
          seeded[observer.id]=calculateRecord({},'unnoticed',{source:'scene-entry',causes:[{type:'unknown'}]});added=true;
        }
        if(added){await token.setFlag(ID,'stealth',{...data,active:data.active??false,observers:seeded});data=stateData(token);}
        const markers = token.actor.itemTypes?.effect ?? [];
        const active = data.active === true || data.active !== false && (data.report || markers.some(item => item.getFlag?.(ID, "stealthToken")));
        const message = active?savedRoll(token):null;
        if (!message && get("stealthApplyResults") !== false) {
          const observers = {...data.observers}; let changed = false;
          for (const [id, previous] of Object.entries(observers)) {
            const observer = canvas.scene.tokens.get(id); if (!observer?.actor || !creature(observer.actor)) continue;
            if(visualPairs.get(token.id)?.has(id))continue;
            if(++work%32===0){await afterVisionFrame();if(!currentScene())return;}
            await prepareScentObserver(observer,[token],{includeHearing:true});
            const reach=seekReach(observer,token,{body3D:true});
            let cover = null;
            const basis = previous.source==='scene-entry'||previous.stealth?.valid===false ? reach.reachable===true ? reach.ceiling : calculatedState(previous)==='unnoticed'?'unnoticed':'undetected' : calculatedState(previous);
            const next = sceneObserverState(token, observer, previous, {state: basis, review: previous.review}, calculateCover, cover);
            if (next.state !== calculatedState(previous)) {observers[id] = calculateRecord(previous, next.state, {source: "scene-update", naturalObserved: next.state === "observed", causes: detectionCauses(token, observer, next.state, cover)}); changed = true;}
          }
          if (changed) {await token.setFlag(ID, "stealth", {...data, observers}); await syncEffect(token);}
        }
        if (message) {
          await processStealth(message, calculateCover, {subject: token, recheck: true, sceneRecheck: true,force});
        }
      }
    })});
}
