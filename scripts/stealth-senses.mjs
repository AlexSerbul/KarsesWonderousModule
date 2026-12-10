import {truesightConfirmed,truesightVisual} from './truesight-contact.mjs';
import {MODULE_ID as ID} from "./settings.mjs";
import {lookupScent} from "./scent.mjs";
import {sensoryPath} from './sensory-path.mjs';

/** Use the native generation's direction option without touching deprecated v14 getters. */
export function reversedSoundDirection() {
  if (Number(globalThis.game?.release?.generation) >= 14) {
    return {edgeDirectionMode: globalThis.CONST?.EDGE_DIRECTION_MODES?.REVERSED};
  }
  return {wallDirectionMode: globalThis.foundry?.canvas?.geometry?.PointSourcePolygon?.WALL_DIRECTION_MODES?.REVERSED};
}

/** Prepared PF2e senses, measured in native token/grid distance (including token size/elevation). */
const VISUAL = new Set(["darkvision", "greater-darkvision", "low-light-vision", "see-invisibility"]);
const PRECISE = new Set([...VISUAL, "echolocation", "infrared-vision", "truesight"]);
const KNOWN = new Set(["scent", "echolocation", "infrared-vision", "lifesense", "bloodsense", "electromagnetic-sense", "magicsense", "motion-sense", "spiritsense", "thoughtsense", "tremorsense", "truesight", "wavesense"]);
const ACUITIES = new Set(["precise", "imprecise", "vague"]);
const doc = token => token?.document ?? token;
const has = (actor, slug) => !!actor?.hasCondition?.(slug) || !!actor?.statuses?.has?.(slug);
export function preparedSenses(actor) {
  return Array.from(actor?.perception?.senses?.values?.() ?? actor?.system?.perception?.senses ?? []);
}
export function hearingSense(actor){
  if(has(actor,'deafened')||actor?.perception?.hasHearing===false)return null;
  const explicit=preparedSenses(actor).filter(s=>s.type==='hearing'&&(s.range===Infinity||Number.isFinite(s.range)&&s.range>=0));
  return {type:'hearing',acuity:'imprecise',range:explicit.length?Math.max(...explicit.map(s=>s.range)):30};
}
export function senseDistance(observer, subject) {
  try {
    const distance = (observer?.object ?? observer)?.distanceTo?.(subject?.object ?? subject);
    return Number.isFinite(distance) && distance >= 0 ? distance : null;
  } catch {return null;}
}
/** One shared, range-aware See the Unseen check for state updates and Seek. */
export function seesInvisibleSense(observer, subject) {
  observer = doc(observer); subject = doc(subject);
  if (has(observer?.actor, "blinded") || (observer?.actor?.perception?.hasVision ?? observer?.actor?.system?.perception?.vision) === false) return false;
  const distance = senseDistance(observer?.object, subject?.object);
  if(truesightConfirmed(observer,subject)&&distance!==null&&distance<=60)return true;
  const inRange = range => range == null || range === Infinity || Number.isFinite(range) && range >= 0 && distance !== null && distance <= range;
  if (preparedSenses(observer?.actor).some(s => s.type === "see-invisibility" && inRange(s.range))) return true;
  return Object.entries(observer?.detectionModes ?? {}).some(([key, mode]) => (mode.id ?? key) === "seeInvisibility" && mode.enabled && inRange(mode.range));
}

/** Remove only the inapplicable native Blinded status penalty, retaining other status penalties. */
export function blindedPenaltyRelief(modifiers, senses) {
  if (!senses.some(sense => sense.acuity === "precise" && sense.inRange === true && sense.applicable === true && !sense.uncertain)) return 0;
  const eligible = (modifiers ?? []).filter(modifier => modifier.type === "status" && modifier.modifier < 0 && !modifier.ignored);
  const blinded = modifier => modifier.slug === "blinded" || modifier.rule?.item?.slug === "blinded"
    || String(modifier.source ?? "").endsWith(".XgEqL1kFApUbl5Z2");
  if (!eligible.some(modifier => modifier.enabled !== false && blinded(modifier))) return 0;
  const before = Math.min(0, ...eligible.filter(modifier => modifier.enabled !== false).map(modifier => modifier.modifier));
  const after = Math.min(0, ...eligible.filter(modifier => !blinded(modifier)).map(modifier => modifier.modifier));
  return Math.max(0, after - before);
}
function effect(actor, slug) {
  return (actor?.itemTypes?.effect ?? []).some(item => !item.isExpired && !item.system?.expired
    && [slug, "spell-effect-" + slug, "effect-" + slug].includes(item.slug ?? item.system?.slug));
}
export function hasDisappearance(actor) {
  return (actor?.itemTypes?.effect ?? []).some(item => !item.isExpired && !item.system?.expired
    && (item.getFlag?.(ID, "disappearanceSpell") || ["kwm-disappearance", "spell-effect-disappearance", "disappearance"].includes(item.slug ?? item.system?.slug)));
}
function trait(actor, value) {return actor?.traits?.has?.(value) || actor?.system?.traits?.value?.includes(value);}
const immune=(actor,type)=>(actor?.system?.attributes?.immunities??[]).some(i=>(typeof i==='string'?i:i.type)===type&&!(i.exceptions?.length));
const hasFeat=(actor,slug)=>(actor?.itemTypes?.feat??[]).some(item=>(item.slug??item.system?.slug)===slug);
const essenceOverride=actor=>hasFeat(actor,'the-immortal-attains-the-summit')?'living':hasFeat(actor,'the-bitter-scholars-promotion')?'undead':null;

/** Unknown range/physical applicability stays explicit. Never replace missing native distance with a guessed ray. */
export function auditSenses(observer, subject, {assumeEnvironment = false,visualContact} = {}) {
  observer = doc(observer); subject = doc(subject);
  const distance = senseDistance(observer?.object, subject?.object);
  const senses = preparedSenses(observer?.actor);
  if ((observer?.actor?.itemTypes?.feat ?? []).some(item => item.slug === "true-perception") && !senses.some(s => s.type === "truesight")) {
    senses.push({type: "truesight", acuity: "precise", range: 60});
  }
  return senses.filter(sense => !VISUAL.has(sense.type)&&sense.type!=='hearing').map(sense => {
    const acuity = PRECISE.has(sense.type) ? "precise" : ACUITIES.has(sense.acuity) ? sense.acuity : null;
    const rangeValue = sense.type === "truesight" && sense.range == null ? 60 : sense.range;
    const unlimited = rangeValue === Infinity || rangeValue === null;
    const range = Number.isFinite(rangeValue) && rangeValue >= 0 ? rangeValue : null;
    const scent = sense.type === "scent" ? lookupScent(observer, subject, sense) : undefined;
    const inRange = scent !== undefined ? scent?.reachable ?? null : unlimited ? true : range !== null && distance !== null ? distance <= range : null;
    const reasons = [];
    if (sense.type === "scent" && scent === null) reasons.push("Scent path cache unavailable; run Seek or Update on this scene");
    let applicable = true, environmental = false, alwaysReview = false;
    if (sense.type === "scent" && (trait(subject?.actor, "incorporeal") || effect(subject?.actor, "negate-aroma"))) applicable = false;
    else if (sense.type === "echolocation" && has(observer?.actor, "deafened")) applicable = false;
    else if (["infrared-vision", "truesight"].includes(sense.type) && has(observer?.actor, "blinded")) applicable = false;
    else if (sense.type === "lifesense") {
      const mode = essenceOverride(subject.actor)??subject?.actor?.modeOfBeing;
      if (mode === "construct") applicable = false;
      else if (!["living", "undead"].includes(mode)) {applicable = null; reasons.push("Life essence of target unavailable");}
    } else if(sense.type==='thoughtsense'){
      if(trait(subject.actor,'mindless')||immune(subject.actor,'mental'))applicable=false;
      else if(subject.actor?.type==='hazard'){environmental=true;reasons.push('Confirm a thinking creature is present');}
    } else if(sense.type==='bloodsense'){
      environmental=true;reasons.push(immune(subject.actor,'bleed')?'Confirm blood presence; Bleed immunity alone does not establish whether a creature has blood':'Confirm that the target has blood');
    } else if(sense.type==='spiritsense'){
      if(essenceOverride(subject.actor))applicable=true;
      else if(subject.actor?.modeOfBeing==='construct'||trait(subject.actor,'construct')||trait(subject.actor,'mindless'))applicable=false;
      else if(subject.actor?.type==='hazard')applicable=!!trait(subject.actor,'haunt');
      else if(!['living','undead'].includes(subject.actor?.modeOfBeing)){environmental=true;reasons.push('Confirm spiritual essence');}
    } else if (sense.type === "truesight") {
      const illusion = (subject?.actor?.itemTypes?.effect ?? []).some(item => !item.isExpired && trait(item, "illusion"));
      if (!has(subject?.actor, "invisible") && !hasDisappearance(subject?.actor) && !has(subject?.actor, "concealed") && !illusion) applicable = false;
      const confirmed=truesightConfirmed(observer,subject);
      const visible=visualContact??truesightVisual(observer,subject);
      if(confirmed&&visible){environmental=false;reasons.push("GM counteract confirmed this magical appearance");}
      else if(confirmed&&visualContact===false)applicable=false;
      else{environmental=true;reasons.push("Truesight requires GM resolution of counteract and magical effects");}
    } else if (sense.type !== "scent" && sense.type !== "echolocation" && sense.type!=='infrared-vision') {
      environmental = true;
      reasons.push(sense.type === "tremorsense" ? "Confirm moving on the same solid surface"
        : sense.type === "wavesense" ? "Confirm shared water and movement"
        : "Confirm this sense's target and environmental requirements");
    }
    if(sense.type==='tremorsense'){
      const airborne=[globalThis.CONFIG?.specialStatusEffects?.FLY,globalThis.CONFIG?.specialStatusEffects?.HOVER].filter(Boolean);
      if(airborne.some(status=>observer.hasStatusEffect?.(status)||subject.hasStatusEffect?.(status)))applicable=false;
    }
    if (sense.type === "echolocation" && (effect(observer?.actor, "silence") || effect(subject?.actor, "silence"))) {
      applicable=false;
    }
    const pathType=sense.type==='echolocation'?'sound':['infrared-vision','lifesense','spiritsense','thoughtsense','bloodsense','truesight'].includes(sense.type)?'sight':null;
    if(pathType&&applicable!==false&&inRange===true){
      const clear=sensoryPath(observer,subject,pathType,{direction:pathType==='sound'?reversedSoundDirection():{},visual:['infrared-vision','truesight'].includes(sense.type)});
      if(clear===false)applicable=false;
      else if(clear===null){environmental=true;alwaysReview=true;reasons.push(`Confirm an unobstructed ${pathType==='sound'?'sound':'physical'} path`);}
    }
    const suppressedBy = hasDisappearance(subject?.actor) && acuity === "precise" && sense.type !== "truesight" && applicable !== false ? "Disappearance" : null;
    if (suppressedBy) applicable = false;
    // A prepared sense is authoritative, but range and unknown physical requirements are not invented.
    if (inRange === null) reasons.push(range === null && !unlimited ? "Sense range unavailable" : "Native token distance unavailable");
    if (acuity === null) reasons.push("Sense acuity unavailable");
    if (!KNOWN.has(sense.type)) reasons.push("Unrecognized special-sense rules need GM confirmation");
    const uncertain = alwaysReview || !KNOWN.has(sense.type) || applicable === null || inRange === null || acuity === null
      || environmental && (sense.type === "truesight" || !assumeEnvironment);
    const eclipsed=sense.type==='lifesense'&&(subject.actor?.itemTypes?.feat??[]).some(item=>(item.slug??item.system?.slug)==='eclipsed-vitality');
    return {type: sense.type, label: typeof sense.label === "string" && sense.label ? sense.label : sense.type,
      ...(scent !== undefined ? {propagated: true, pathCost: scent?.cost ?? null, visualLOS: scent?.visualLOS ?? false} : {}),
      acuity, range, unlimited, distance: scent !== undefined ? scent?.distance ?? distance : distance, inRange, applicable, uncertain, suppressedBy, seekPossible: !!suppressedBy && !uncertain && inRange === true, requiresPrecautions: sense.type !== "truesight"&&!eclipsed,conceals:eclipsed,
      reasons: applicable === false && !suppressedBy || inRange === false ? [] : reasons,
      environmentAssumed: environmental && assumeEnvironment && sense.type !== "truesight"};
  });
}

export function formatSense(sense) {
  const distance = sense.distance === null ? "distance unknown" : "distance " + sense.distance;
  const range = sense.unlimited ? "unlimited range" : sense.range === null ? "range unknown" : "range " + sense.range;
  const status = sense.suppressedBy ? "blocked by " + sense.suppressedBy : sense.applicable === false ? "not applicable" : sense.inRange === false ? "out of range"
    : sense.inRange === null ? "range unconfirmed" : "in range";
  return sense.label + " (" + (sense.acuity ?? "unknown acuity") + "; " + range + "; " + distance + "; " + status + ")";
}
