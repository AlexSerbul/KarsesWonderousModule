import {MODULE_ID as ID} from "./settings.mjs";
import {DETECTION_STATES, isUnseen, stealthAction, observerStealthTotal, resolveStealth, stealthAttackDC} from "./stealth-rules.mjs";
import {reportHTML, bindDetectionControls, renderEffectResults, clearLegacyTokenBadge, escapeHTML as escape} from "./stealth-ui.mjs";
import {INTERNAL_CHANGE, hasExternalCondition, syncNativeConditions, targetConditionOptions} from "./stealth-conditions.mjs";

const get = key => game.settings.get(ID, key);
const stateData = token => token?.document?.getFlag(ID, "stealth") ?? token?.getFlag?.(ID, "stealth") ?? {};
const documentOf = token => token?.document ?? token;
const has = (actor, slug) => !!actor?.hasCondition?.(slug);
const feats = actor => new Set((actor?.itemTypes?.feat ?? []).map(item => item.slug ?? item.system?.slug));
const ability = (actor, slug) => feats(actor).has(slug) || Array.from(actor?.items ?? []).some(item => item.slug === slug);
const levelOf = actor => actor?.level ?? actor?.system?.details?.level?.value;
function effectiveState(state, subject, observer) {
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

/** Detailed state is relative; native condition items are projected only on unanimous results. */
export function detectionState(subject, observer) {
  const stored = stateData(subject).observers?.[documentOf(observer)?.id]?.state;
  if (DETECTION_STATES.includes(stored)) return effectiveState(stored, subject, observer);
  for (const state of ["unnoticed", "undetected", "hidden"]) if (hasExternalCondition(subject?.actor, state)) return effectiveState(state, subject, observer);
  if (has(subject?.actor, "invisible") && !(observer?.actor?.system?.perception?.senses ?? [])
    .some(sense => ["see-invisibility", "truesight"].includes(sense.type))) return "hidden";
  return "observed";
}

export function naturalResult(roll) {
  if (Number.isFinite(roll?.naturalResult)) return roll.naturalResult;
  const die = roll?.dice?.find(die => die.faces === 20);
  const active = die?.results?.filter(result => result.active !== false && !result.discarded);
  return active?.length === 1 ? active[0].result : Number.isFinite(die?.total) ? die.total : null;
}

export function sensesFor(observer, subject) {
  const senses = [...(observer.actor?.system?.perception?.senses ?? [])];
  if (ability(observer.actor, "true-perception")) senses.push({type: "truesight", acuity: "precise"});
  const distance = observer.object?.distanceTo?.(subject.object);
  return senses.filter(sense => !["darkvision", "greater-darkvision", "low-light-vision"].includes(sense.type))
    .map(sense => ({...sense, label: sense.type, uncertain: sense.type !== "scent",
      inRange: Number.isFinite(distance) && Number.isFinite(sense.range) && sense.range > 0 ? distance <= sense.range : true}));
}

function perceptionDC(observer, subject) {
  const statistic = observer.actor.getStatistic("perception");
  return (statistic?.withRollOptions?.({origin: subject.actor}) ?? statistic)?.dc?.value;
}

function encounterFor(subject) {
  return Array.from(game.combats?.values?.() ?? []).find(combat => combat.active !== false
    && Array.from(combat.combatants ?? []).some(entry => entry.token?.uuid === subject.uuid));
}

async function enterEncounter(subject, combat) {
  if (!subject || !combat || combat.active === false) return;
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
  const effects = (actor.itemTypes.effect ?? []).filter(item => item.getFlag(ID, "stealthToken") === subject.uuid);
  const session = stateData(subject);
  const tracking = session.active === true || session.active !== false
    && Object.values(session.observers ?? {}).some(entry => isUnseen(entry.state));
  if (!get("stealthEnabled") || !get("stealthEffect") || !tracking) {
    if (effects.length) await actor.deleteEmbeddedDocuments("Item", effects.map(item => item.id), {[INTERNAL_CHANGE]: true});
    return;
  }
  const name = session.activity === "avoid-notice" && session.phase === "exploration" ? "Avoid Notice" : "Stealth";
  const data = {name, type: "effect", img: "systems/pf2e/icons/conditions/hidden.webp",
    system: {description: {value: "<p>Detection is tracked separately for each scene creature. The GM sees the roll result on this effect. Removing this effect ends Stealth and reveals the character.</p>"},
      duration: {value: -1, unit: "unlimited", expiry: null, sustained: false}, start: {value: game.time.worldTime, initiative: null},
      tokenIcon: {show: true}, rules: []},
    flags: {[ID]: {stealthToken: subject.uuid, report: report ?? stateData(subject).report}}};
  if (effects.length) await effects[0].update({[`flags.${ID}.report`]: data.flags[ID].report,
    name: data.name, "system.description.value": data.system.description.value});
  else await actor.createEmbeddedDocuments("Item", [data]);
}

export function refreshStealth() {
  if (!canvas?.ready) return;
  canvas.perception.update({refreshVision: true});
  for (const token of canvas.tokens?.placeables ?? []) {
    clearLegacyTokenBadge(token);
    if (authority()) enqueue(() => {
      const combat = encounterFor(token.document);
      return combat && stateData(token).phase === "exploration" ? enterEncounter(token.document, combat) : syncEffect(token.document);
    });
  }
  return queue;
}

export async function setDetection(subject, observer, state) {
  if (!game.user.isGM) throw new Error("Only a GM may change detection");
  subject = documentOf(subject); observer = documentOf(observer);
  if (!DETECTION_STATES.includes(state) || subject?.parent?.id !== observer?.parent?.id || subject.id === observer.id) {
    throw new Error("Choose two different tokens in the same scene and a valid detection state");
  }
  const current = stateData(subject);
  const observers = {...current.observers, [observer.id]: {state, manual: true}};
  await subject.setFlag(ID, "stealth", {...current,
    active: current.active === true || Object.values(observers).some(entry => isUnseen(entry.state)), observers});
  await syncEffect(subject);
}

async function reveal(subject) {
  subject = documentOf(subject);
  if (!subject || !game.user.isGM) return;
  const current = stateData(subject);
  await subject.setFlag(ID, "stealth", {...current, active: false, observers: Object.fromEntries(Object.keys(current.observers ?? {})
    .map(id => [id, {state: has(subject.actor, "invisible") ? "hidden" : "observed", revealed: true}]))});
  await syncEffect(subject);
}

export function currentDetectionRows(subject) {
  if (!game.user.isGM) return [];
  subject = documentOf(subject);
  const current = stateData(subject);
  const report = game.messages.get(current.report)?.getFlag(ID, "stealthReport");
  return Array.from(subject.parent.tokens).filter(observer => observer.id !== subject.id && creature(observer.actor))
    .map(observer => {
      const saved = report?.rows?.find(row => row.observer === observer.id);
      const review = current.observers?.[observer.id]?.review ?? false;
      return {...saved, observer: observer.id, name: observer.name, state: detectionState(subject, observer),
        total: saved?.total ?? "—", dc: saved?.dc ?? "—", cover: saved?.cover ?? null,
        review, status: review ? "review" : "manual", reasons: review ? saved?.reasons ?? [] : []};
    });
}

function managementContent(subject) {
  const report = game.messages.get(stateData(subject).report)?.getFlag(ID, "stealthReport");
  return reportHTML(subject, "manage", report?.total ?? null, currentDetectionRows(subject));
}

function bindManagementDialog(subject, dialog) {
  const root = dialog.element;
  if (!root) return;
  bindDetectionControls(root, subject, {
    change: (id, value) => enqueue(async () => {
      await setDetection(subject, subject.parent.tokens.get(id), value);
      refreshManagementDialog(subject);
    }),
    reveal: () => enqueue(async () => {await reveal(subject); refreshManagementDialog(subject);})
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

async function processStealth(message, calculateCover) {
  const context = message.flags?.pf2e?.context;
  const action = stealthAction(context);
  if (!action || message.getFlag(ID, "stealthProcessed") || !get("stealthEnabled")) return;
  const origin = context.origin?.token ? fromUuidSync(context.origin.token) : null;
  const scene = origin?.parent ?? game.scenes.get(message.speaker?.scene);
  const subject = origin ?? scene?.tokens.get(message.speaker?.token);
  const roll = message.rolls?.[0];
  if (!subject?.actor || !Number.isFinite(roll?.total)) {
    ui.notifications.warn("Karses Wonderful Module: select the character's scene token before rolling Hide, Sneak, or Avoid Notice.");
    return;
  }
  const natural = naturalResult(roll);
  const abilities = feats(subject.actor);
  const current = stateData(subject);
  const checksCover = action !== "avoid-notice";
  const rows = [];
  for (const observer of scene.tokens) {
    if (observer.id === subject.id || !creature(observer.actor)) continue;
    const previous = detectionState(subject, observer);
    const issues = [], notes = [];
    let cover = checksCover ? "none" : null, dc;
    try {
      dc = perceptionDC(observer, subject);
      if (!Number.isFinite(dc)) issues.push("Perception DC unavailable");
      if (checksCover && (!observer.object || !subject.object || canvas.scene?.id !== scene.id)) issues.push("Open this scene to calculate cover");
      else if (checksCover) {
        const measured = calculateCover(observer.object, subject.object);
        if (measured.status !== "calculated") issues.push("Cover geometry unavailable");
        else cover = measured.coverType === "blocked" ? get("stealthBlockedCover") : measured.coverType;
      }
    } catch { issues.push(checksCover ? "Perception or cover calculation unavailable" : "Perception DC unavailable"); }
    if (!Number.isFinite(natural)) issues.push("Natural d20 result unavailable");
    if (context.dosAdjustments && Object.keys(context.dosAdjustments).length) issues.push("Degree-of-success adjustments need GM review");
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
    const adjusted = checksCover && get("stealthCoverBonuses") ? observerStealthTotal(roll.total, modifiers, cover, action, true, nativeCover)
      : {total: roll.total, coverBonus: 0};
    const senses = get("stealthSenseReview") ? sensesFor(observer, subject) : [];
    // Foil Senses confirms precautions, while the physical applicability of each special sense still needs review.
    if (abilities.has("foil-senses")) notes.push("Foil Senses: precautions taken; no automatic success");
    if (has(observer.actor, "unconscious") || has(observer.actor, "dead")) issues.push("Incapacitated observer: GM adjudicates awareness");
    if (Object.keys(current.observers ?? {}).length && current.observers[observer.id]?.review) notes.push("Previous detection was awaiting GM review");
    const noCover = !["standard", "greater", "blocked"].includes(cover);
    if (checksCover && noCover && abilities.has("camouflage")) issues.push("Camouflage: confirm natural terrain and choose the appropriate state");
    if (abilities.has("shadow-mark") && ["sneak", "avoid-notice"].includes(action)) notes.push("Shadow Mark: GM verifies any applicable target-specific Perception DC penalty");
    const result = resolveStealth({action, previous, total: adjusted.total, dc, natural, cover,
      concealed: has(subject.actor, "concealed"), invisible: has(subject.actor, "invisible"),
      legendarySneak: abilities.has("legendary-sneak") || abilities.has("very-very-sneaky"), foilSenses: abilities.has("foil-senses"),
      specialSenses: senses, issues});
    result.state = effectiveState(result.state, subject, observer);
    rows.push({...result, observer: observer.id, name: observer.name, previous, cover, dc: dc ?? "?",
      total: adjusted.total, coverBonus: adjusted.coverBonus, reasons: [...(result.reasons ?? []), ...notes]});
  }
  const observers = {};
  for (const row of rows) {
    const apply = get("stealthApplyResults") && row.status === "resolved";
    observers[row.observer] = {state: apply ? row.state : row.previous, review: !apply};
    if (!apply) {
      row.proposed = row.state; row.state = row.previous; row.review = true;
      row.reasons = [...(row.reasons ?? []), `State unchanged pending GM review${row.status === "resolved" ? `; proposed ${row.proposed}` : ""}`];
    }
  }
  const gmIds = game.users.filter(user => user.isGM).map(user => user.id);
  const report = await ChatMessage.create({speaker: message.speaker, whisper: gmIds, blind: true,
    content: reportHTML(subject, action, roll.total, rows),
    flags: {[ID]: {stealthReport: {subject: subject.uuid, source: message.id, action, total: roll.total, rows}}}});
  const combat = encounterFor(subject);
  await subject.setFlag(ID, "stealth", {version: 3, activity: action,
    phase: action === "avoid-notice" && !combat ? "exploration" : "combat", encounter: combat?.id ?? null,
    active: true, observers, report: report.id});
  await syncEffect(subject, report.id);
  await message.setFlag(ID, "stealthProcessed", report.id);
}

/** Isolated wrapper: no temporary global actor conditions or roll-state mutation. */
export function wrapStealthRoll(original) {
  return async function (check, context = {}, ...args) {
    if (!get("stealthEnabled")) return original.call(this, check, context, ...args);
    const action = stealthAction(context);
    if (action) {
      if (!game.users.activeGM) ui.notifications.warn("Stealth needs an active GM to resolve observer results.");
      return original.call(this, check, {...context, rollMode: "blindroll", messageMode: "blind"}, ...args);
    }
    const attacker = context.origin?.token?.object ?? context.token?.object;
    const target = context.target?.token?.object;
    if (context.type !== "attack-roll" || context.isReroll || !attacker) return original.call(this, check, context, ...args);
    const strike = ["weapon", "melee"].includes(context.item?.type) || context.options?.has?.("action:strike")
      || Array.isArray(context.options) && context.options.includes("action:strike");
    const state = target ? detectionState(attacker, target) : "observed";
    const defense = strike && isUnseen(state) ? offGuardDefense(attacker, target, state) : null;
    const grantOffGuard = strike && target && isUnseen(state) && get("stealthOffGuard") && !defense;
    const adjusted = grantOffGuard ? stealthAttackDC(context.dc, state, data => new game.pf2e.Modifier(data))
      : {dc: context.dc, applied: 0};
    const targetState = target ? detectionState(target, attacker) : "observed";
    const external = ["hidden", "undetected", "unnoticed"].some(slug => hasExternalCondition(target?.actor, slug)
      || hasExternalCondition(context.target?.actor, slug));
    const options = get("stealthNativeConditions") && target
      ? targetConditionOptions(context.options, targetState, {external}) : new Set(context.options ?? []);
    if (grantOffGuard) options.add("target:condition:off-guard");
    const next = {...context, dc: adjusted.dc, options,
      kwmStealthAttack: {subject: attacker.document.uuid, target: target?.document.uuid ?? null,
        offGuard: adjusted.applied, offGuardGranted: !!grantOffGuard, defense,
        targetState, reveal: stateData(attacker).active === true || isUnseen(state)
          || Object.values(stateData(attacker).observers ?? {}).some(entry => isUnseen(entry.state))}};
    return original.call(this, check, next, ...args);
  };
}

async function processAttack(message) {
  const snapshot = message.flags?.pf2e?.context?.kwmStealthAttack;
  if (!snapshot || message.flags.pf2e.context.isReroll || message.getFlag(ID, "stealthAttackProcessed") || !get("stealthEnabled")) return;
  if (snapshot.reveal) {
    const subject = await fromUuid(snapshot.subject);
    await reveal(subject);
  }
  await message.setFlag(ID, "stealthAttackProcessed", true);
}

/** No timers and no movement hooks: only completed rolls and explicit GM changes. */
export function installStealth({calculateCover}) {
  Hooks.on("preCreateChatMessage", message => {
    if (!get("stealthEnabled")) return;
    const context = message.flags?.pf2e?.context;
    if (stealthAction(context)) message.updateSource({blind: true, whisper: game.users.filter(u => u.isGM).map(u => u.id)});
    const attack = context?.kwmStealthAttack;
    if (attack?.offGuardGranted || attack?.defense) message.updateSource({flavor: `${message.flavor ?? ""}<p class="kwm-stealth-attack">${attack.offGuardGranted ? "Off-Guard (Stealth): applies to this Strike; circumstance penalties do not stack. " : ""}${attack.defense ? `Stealth off-guard prevented: ${escape(attack.defense)}.` : ""}</p>`});
  });
  Hooks.on("createChatMessage", message => {
    if (!authority() || !get("stealthEnabled")) return;
    return enqueue(async () => {
      await processStealth(message, calculateCover);
      await processAttack(message);
    });
  });
  const render = (message, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    if (!root) return;
    if (!game.user.isGM) return;
    const report = message.getFlag(ID, "stealthReport");
    if (!report) return;
    if (root.dataset.kwmStealthBound) return;
    root.dataset.kwmStealthBound = "true";
    const subject = fromUuidSync(report.subject);
    // Reformat saved 0.6.0 reports on display without changing their saved roll data.
    const section = root.querySelector(".kwm-stealth-report");
    if (section && subject) section.outerHTML = reportHTML(subject, report.action, report.total, report.rows);
    bindDetectionControls(root, subject, {change: (id, value) => enqueue(async () => {
      const subject = await fromUuid(report.subject);
      const observer = subject?.parent.tokens.get(id);
      await setDetection(subject, observer, value);
      const rows = report.rows.map(row => row.observer === observer.id ? {...row, state: value, status: "resolved", review: false, reasons: ["GM override"]} : row);
      await message.update({content: reportHTML(subject, report.action, report.total, rows), [`flags.${ID}.stealthReport.rows`]: rows});
    }), reveal: () => enqueue(async () => {
      await reveal(await fromUuid(report.subject));
      ui.notifications.info("Stealth ended. Invisible creatures remain hidden.");
    })});
  };
  Hooks.on("renderChatMessage", render);
  Hooks.on("renderChatMessageHTML", render);
  Hooks.on("renderApplicationV2", renderEffectResults);
  Hooks.on("renderEffectsPanel", renderEffectResults);
  Hooks.on("renderActorSheet", renderEffectResults);
  Hooks.on("renderItemSheet", renderEffectResults);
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
  Hooks.on("updateToken", (document, change) => {
    if (!change.flags?.[ID]?.stealth && !Object.hasOwn(change, `flags.${ID}.stealth`)) return;
    if (game.user.isGM) refreshManagementDialog(document);
    if (canvas.ready && document.parent.id === canvas.scene.id) {
      canvas.perception.update({refreshVision: true});
      game.pf2e.effectPanel?.refresh?.();
    }
  });
  const api = game.modules.get(ID);
  api.api = {...api.api, detectionState, setDetection, reveal, manageDetection};
  // Restrict native detection by observer without ever adding global actor conditions.
  for (const [id, mode] of Object.entries(CONFIG.Canvas.detectionModes)) {
    const original = mode.testVisibility;
    mode.testVisibility = function (source, modeConfig, test) {
      if (get("stealthEnabled") && source?.object?.actor && test?.object?.actor) {
        const state = detectionState(test.object, source.object);
        if (["undetected", "unnoticed"].includes(state) || state === "hidden" && ["basicSight", "lightPerception"].includes(id)) return false;
      }
      return original.call(this, source, modeConfig, test);
    };
  }
  Hooks.once("ready", () => {
    const flatCheck = game.modules.get("pf2-flat-check");
    const minimum = game.release?.generation >= 14 ? "4.0.0" : "3.2.0";
    if (get("stealthEnabled") && get("stealthNativeConditions") && flatCheck?.active
      && foundry.utils.isNewerVersion(minimum, flatCheck.version)) {
      ui.notifications.warn(`Karses Wonderful Module: per-observer flat-check integration requires PF2e Flat Check ${minimum} or newer. Older versions can only read the unanimous native conditions.`);
    }
  });
}
