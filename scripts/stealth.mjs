import {MODULE_ID as ID} from "./settings.mjs";
import {DETECTION_STATES, isUnseen, stealthAction, observerStealthTotal, resolveStealth, stealthAttackDC} from "./stealth-rules.mjs";

const escape = value => String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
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

/** Conditions remain relative to a scene token, never applied globally to the actor. */
export function detectionState(subject, observer) {
  const stored = stateData(subject).observers?.[documentOf(observer)?.id]?.state;
  if (DETECTION_STATES.includes(stored)) return effectiveState(stored, subject, observer);
  for (const state of ["unnoticed", "undetected", "hidden"]) if (has(subject?.actor, state)) return effectiveState(state, subject, observer);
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

async function syncEffect(subject, report) {
  const actor = subject.actor;
  if (!actor) return;
  const effects = (actor.itemTypes.effect ?? []).filter(item => item.getFlag(ID, "stealthToken") === subject.uuid);
  if (!get("stealthEnabled") || !get("stealthEffect") || !Object.values(stateData(subject).observers ?? {}).some(entry => isUnseen(entry.state))) {
    if (effects.length) await actor.deleteEmbeddedDocuments("Item", effects.map(item => item.id));
    return;
  }
  const data = {name: "Stealth — observer-specific", type: "effect", img: "systems/pf2e/icons/conditions/hidden.webp",
    system: {description: {value: "<p>Detection is tracked separately for each scene creature by Karses Wonderful Module. The GM can inspect the secret report. This marker grants no global Hidden condition.</p>"},
      duration: {value: -1, unit: "unlimited", expiry: null, sustained: false}, start: {value: game.time.worldTime, initiative: null},
      tokenIcon: {show: true}, rules: []},
    flags: {[ID]: {stealthToken: subject.uuid, report: report ?? stateData(subject).report}}};
  if (effects.length) await effects[0].update({[`flags.${ID}.report`]: data.flags[ID].report});
  else await actor.createEmbeddedDocuments("Item", [data]);
}

export function refreshStealth() {
  if (!canvas?.ready) return;
  canvas.perception.update({refreshVision: true});
  for (const token of canvas.tokens?.placeables ?? []) {
    if (!get("stealthEnabled") || !get("stealthEffect")) {
      token._kwmStealthBadge?.destroy(); delete token._kwmStealthBadge;
    }
    if (authority()) enqueue(() => syncEffect(token.document));
  }
}

export async function setDetection(subject, observer, state) {
  if (!game.user.isGM) throw new Error("Only a GM may change detection");
  subject = documentOf(subject); observer = documentOf(observer);
  if (!DETECTION_STATES.includes(state) || subject?.parent?.id !== observer?.parent?.id || subject.id === observer.id) {
    throw new Error("Choose two different tokens in the same scene and a valid detection state");
  }
  const current = stateData(subject);
  await subject.setFlag(ID, "stealth", {...current, observers: {...current.observers,
    [observer.id]: {state, manual: true}}});
  await syncEffect(subject);
}

async function reveal(subject) {
  subject = documentOf(subject);
  if (!subject || !game.user.isGM) return;
  const current = stateData(subject);
  if (!Object.keys(current.observers ?? {}).length) return;
  await subject.setFlag(ID, "stealth", {...current, observers: Object.fromEntries(Object.keys(current.observers)
    .map(id => [id, {state: has(subject.actor, "invisible") ? "hidden" : "observed", revealed: true}]))});
  await syncEffect(subject);
}

function reportHTML(subject, action, total, rows) {
  const title = action === "manage" ? "Detection" : action === "hide" ? "Hide" : "Sneak";
  return `<section class="kwm-stealth-report"><h3>${title} — ${escape(subject.name)}${Number.isFinite(total) ? `: ${total}` : ""}</h3>
    <p>All scene creatures. Sneak uses the current position; legal movement and maintained cover are assumed. No movement is tracked.</p>
    <table><thead><tr><th>Observer</th><th>Check / DC</th><th>Detection</th></tr></thead><tbody>${rows.map(row =>
      `<tr><td>${escape(row.name)}</td><td>${escape(row.total)} / ${escape(row.dc)}<br><small>${escape(row.cover)}${row.coverBonus ? ` (+${row.coverBonus})` : ""}</small></td>
      <td><select data-kwm-observer="${escape(row.observer)}">${DETECTION_STATES.map(state => `<option value="${state}"${row.state === state ? " selected" : ""}>${state}</option>`).join("")}</select>
      ${row.status === "review" ? `<strong>GM review required</strong>` : ""}<small>${escape((row.reasons ?? [row.reason]).filter(Boolean).join("; "))}</small></td></tr>`).join("")}</tbody></table>
    <p>Hidden: knows the square; DC 11 flat check. Undetected: location unknown; GM selects the square and resolves the check secretly. Unnoticed also means unaware.</p>
    <p>Changing a dropdown updates detection immediately. Concealment must be represented by a condition; lighting-only concealment is not inferred. Seek, speech, non-roll actions, and situational exceptions remain GM-controlled.</p>
    <button type="button" data-kwm-reveal>Reveal character</button></section>`;
}

async function manageDetection(subject) {
  if (!game.user.isGM) throw new Error("Only a GM may manage detection");
  subject = documentOf(subject);
  if (!subject?.actor) return;
  const rows = Array.from(subject.parent.tokens).filter(observer => observer.id !== subject.id && creature(observer.actor))
    .map(observer => ({observer: observer.id, name: observer.name, state: detectionState(subject, observer),
      total: "—", dc: "—", cover: "GM control", status: "manual", reasons: []}));
  return ChatMessage.create({speaker: ChatMessage.getSpeaker({token: subject}),
    whisper: game.users.filter(user => user.isGM).map(user => user.id), blind: true,
    content: reportHTML(subject, "manage", null, rows),
    flags: {[ID]: {stealthReport: {subject: subject.uuid, action: "manage", total: null, rows}}}});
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
    ui.notifications.warn("Karses Wonderful Module: select the character's scene token before rolling Hide or Sneak.");
    return;
  }
  const natural = naturalResult(roll);
  const abilities = feats(subject.actor);
  const current = stateData(subject);
  const rows = [];
  for (const observer of scene.tokens) {
    if (observer.id === subject.id || !creature(observer.actor)) continue;
    const previous = detectionState(subject, observer);
    const issues = [], notes = [];
    let cover = "none", dc;
    try {
      dc = perceptionDC(observer, subject);
      if (!Number.isFinite(dc)) issues.push("Perception DC unavailable");
      if (!observer.object || !subject.object || canvas.scene?.id !== scene.id) issues.push("Open this scene to calculate cover");
      else {
        const measured = calculateCover(observer.object, subject.object);
        if (measured.status !== "calculated") issues.push("Cover geometry unavailable");
        else cover = measured.coverType === "blocked" ? get("stealthBlockedCover") : measured.coverType;
      }
    } catch { issues.push("Perception or cover calculation unavailable"); }
    if (!Number.isFinite(natural)) issues.push("Natural d20 result unavailable");
    if (context.dosAdjustments && Object.keys(context.dosAdjustments).length) issues.push("Degree-of-success adjustments need GM review");
    const modifiers = message.flags?.pf2e?.modifiers ?? [];
    const rollOptions = new Set(context.options ?? []);
    const nativeCover = rollOptions.has("self:cover-level:greater-prone") ? 0
      : rollOptions.has("self:cover-bonus:4") ? 4 : rollOptions.has("self:cover-bonus:2") ? 2 : 0;
    if (nativeCover && !["standard", "greater"].includes(cover)) {
      issues.push("Native Cover effect without geometric cover: GM confirms whether it applies against this observer");
    }
    if (modifiers.some(modifier => JSON.stringify(modifier.predicate ?? []).includes("target:"))) {
      issues.push("Target-dependent Stealth modifiers need GM review");
    }
    if (["terrain-stalker", "very-sneaky", "swift-sneak"].some(feat => abilities.has(feat))) notes.push("Movement/terrain feat prerequisites are assumed legal; GM adjudicates");
    const adjusted = get("stealthCoverBonuses") ? observerStealthTotal(roll.total, modifiers, cover, action, true, nativeCover)
      : {total: roll.total, coverBonus: 0};
    const senses = get("stealthSenseReview") ? sensesFor(observer, subject) : [];
    // Foil Senses confirms precautions, while the physical applicability of each special sense still needs review.
    if (abilities.has("foil-senses")) notes.push("Foil Senses: precautions taken; no automatic success");
    if (has(observer.actor, "unconscious") || has(observer.actor, "dead")) issues.push("Incapacitated observer: GM adjudicates awareness");
    if (Object.keys(current.observers ?? {}).length && current.observers[observer.id]?.review) notes.push("Previous detection was awaiting GM review");
    const noCover = !["standard", "greater", "blocked"].includes(cover);
    if (noCover && abilities.has("camouflage")) issues.push("Camouflage: confirm natural terrain and choose the appropriate state");
    if (abilities.has("shadow-mark") && action === "sneak") notes.push("Shadow Mark: GM verifies any encounter-start Perception DC penalty");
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
      row.proposed = row.state; row.state = row.previous;
      row.reasons = [...(row.reasons ?? []), `State unchanged pending GM review${row.status === "resolved" ? `; proposed ${row.proposed}` : ""}`];
    }
  }
  const gmIds = game.users.filter(user => user.isGM).map(user => user.id);
  const report = await ChatMessage.create({speaker: message.speaker, whisper: gmIds, blind: true,
    content: reportHTML(subject, action, roll.total, rows),
    flags: {[ID]: {stealthReport: {subject: subject.uuid, source: message.id, action, total: roll.total, rows}}}});
  await subject.setFlag(ID, "stealth", {version: 1, observers, report: report.id});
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
    const blindFight = ability(attacker.actor, "blind-fight");
    const flatDC = targetState === "hidden" ? blindFight ? 5 : 11
      : isUnseen(targetState) ? 11 : has(target?.actor, "concealed") && !blindFight ? 5 : 0;
    const options = new Set(context.options ?? []);
    if (grantOffGuard) options.add("target:condition:off-guard");
    const next = {...context, dc: adjusted.dc, options,
      kwmStealthAttack: {subject: attacker.document.uuid, target: target?.document.uuid ?? null,
        offGuard: adjusted.applied, offGuardGranted: !!grantOffGuard, defense, flatDC: get("stealthFlatChecks") ? flatDC : 0,
        targetState, reveal: isUnseen(state) || Object.values(stateData(attacker).observers ?? {}).some(entry => isUnseen(entry.state))}};
    return original.call(this, check, next, ...args);
  };
}

async function processAttack(message) {
  const snapshot = message.flags?.pf2e?.context?.kwmStealthAttack;
  if (!snapshot || message.flags.pf2e.context.isReroll || message.getFlag(ID, "stealthAttackProcessed") || !get("stealthEnabled")) return;
  if (snapshot.flatDC) {
    const roll = await new Roll("1d20").evaluate();
    const success = roll.total >= snapshot.flatDC;
    const secret = ["undetected", "unnoticed"].includes(snapshot.targetState);
    const gmIds = game.users.filter(user => user.isGM).map(user => user.id);
    const whisper = secret ? gmIds : [...(message.whisper ?? [])];
    const blind = secret || message.blind;
    await roll.toMessage({speaker: message.speaker,
      whisper, blind,
      content: `<p><strong>Stealth flat check: DC ${snapshot.flatDC}</strong> — ${success ? "Success" : "Failure: attack has no effect"}.</p>${secret ? "<p>GM: verify the guessed square before resolving the attack.</p>" : ""}`,
      flags: {[ID]: {stealthFlatCheck: {attack: message.id, dc: snapshot.flatDC, success}}}},
      {rollMode: blind ? "blindroll" : whisper.length ? "gmroll" : "publicroll",
        messageMode: blind ? "blind" : whisper.length ? "gm" : "public"});
    // Never disclose secret success/failure on the player's original attack message.
    if (!secret) await message.setFlag(ID, "stealthFlatCheck", {dc: snapshot.flatDC, success});
  }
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
    if (attack?.offGuardGranted || attack?.flatDC || attack?.defense) message.updateSource({flavor: `${message.flavor ?? ""}<p class="kwm-stealth-attack">${attack.offGuardGranted ? "Off-Guard (Stealth): applies to this Strike; circumstance penalties do not stack. " : ""}${attack.defense ? `Stealth off-guard prevented: ${escape(attack.defense)}. ` : ""}${attack.flatDC ? "Stealth flat check required; see follow-up result before applying damage." : ""}</p>`});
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
    const flat = message.getFlag(ID, "stealthFlatCheck");
    if (flat && !flat.success && !root.querySelector(".kwm-flat-failure")) {
      const notice = document.createElement("p"); notice.className = "kwm-flat-failure";
      notice.textContent = "Stealth flat check failed: this attack has no effect. Do not apply damage.";
      root.append(notice);
    }
    if (!game.user.isGM) return;
    const report = message.getFlag(ID, "stealthReport");
    if (!report) return;
    if (root.dataset.kwmStealthBound) return;
    root.dataset.kwmStealthBound = "true";
    root.querySelectorAll("[data-kwm-observer]").forEach(select => select.addEventListener("change", () => enqueue(async () => {
      const subject = await fromUuid(report.subject);
      const observer = subject?.parent.tokens.get(select.dataset.kwmObserver);
      await setDetection(subject, observer, select.value);
      const rows = report.rows.map(row => row.observer === observer.id ? {...row, state: select.value, status: "resolved", reasons: ["GM override"]} : row);
      await message.update({content: reportHTML(subject, report.action, report.total, rows), [`flags.${ID}.stealthReport.rows`]: rows});
    })));
    root.querySelector("[data-kwm-reveal]")?.addEventListener("click", () => enqueue(async () => {
      await reveal(await fromUuid(report.subject));
      ui.notifications.info("Stealth ended. Invisible creatures remain hidden.");
    }));
  };
  Hooks.on("renderChatMessage", render);
  Hooks.on("renderChatMessageHTML", render);
  Hooks.on("renderTokenHUD", (hud, html) => {
    if (!game.user.isGM || !get("stealthEnabled")) return;
    const root = html instanceof HTMLElement ? html : html?.[0];
    if (!root || root.querySelector(".kwm-manage-stealth")) return;
    const button = document.createElement("button"); button.type = "button";
    button.className = "control-icon kwm-manage-stealth"; button.title = "Manage observer-specific stealth";
    button.textContent = "Stealth";
    button.addEventListener("click", event => {event.preventDefault(); event.stopPropagation(); enqueue(() => manageDetection(hud.document ?? hud.object));});
    (root.querySelector(".col.right") ?? root).append(button);
  });
  const badge = token => {
    if (!game.user.isGM) return;
    const state = stateData(token);
    const total = game.messages.get(state.report)?.getFlag(ID, "stealthReport")?.total;
    const visible = get("stealthEnabled") && get("stealthEffect") && Number.isFinite(total)
      && Object.values(state.observers ?? {}).some(entry => isUnseen(entry.state));
    if (!visible) { token._kwmStealthBadge?.destroy(); delete token._kwmStealthBadge; return; }
    if (!token._kwmStealthBadge || token._kwmStealthBadge.destroyed) {
      const text = `Stealth ${total}`;
      const style = {fontSize: 16, fill: 0xffffff, fontWeight: "bold"};
      const label = Number.parseInt(PIXI.VERSION) >= 8 ? new PIXI.Text({text, style}) : new PIXI.Text(text, style);
      label.anchor.set(0.5, 1); token.addChild(label); token._kwmStealthBadge = label;
    }
    token._kwmStealthBadge.text = `Stealth ${total}`;
    token._kwmStealthBadge.position.set(token.w / 2, 0);
  };
  Hooks.on("refreshToken", token => { if (game.user.isGM) badge(token); });
  Hooks.on("canvasReady", () => { refreshStealth(); if (game.user.isGM) for (const token of canvas.tokens.placeables) badge(token); });
  Hooks.on("updateToken", (document, change) => {
    if (!change.flags?.[ID]?.stealth && !Object.hasOwn(change, `flags.${ID}.stealth`)) return;
    if (canvas.ready && document.parent.id === canvas.scene.id) {
      canvas.perception.update({refreshVision: true});
      if (document.object && game.user.isGM) badge(document.object);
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
    if (get("stealthEnabled") && game.modules.get("pf2-flat-check")?.active && get("stealthFlatChecks")) {
      ui.notifications.warn("Karses Wonderful Module: disable one flat-check automation to avoid duplicate checks with PF2e Flat Check.");
    }
  });
}
