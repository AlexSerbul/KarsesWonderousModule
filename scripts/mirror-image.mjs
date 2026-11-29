import {MODULE_ID as ID} from "./settings.mjs";
import {escapeHTML as escape} from "./stealth-ui.mjs";
import {flatChecksEnabled, prepareTargetingFlat, postTargetingFlat} from "./flat-checks.mjs";

const EFFECT_ID = "0PO5mFRhh9HxGAtv";
const outcomes = ["criticalFailure", "failure", "success", "criticalSuccess"];
const attempts = new Map();
const enabled = () => game.settings.get(ID, "mirrorImageEnabled") !== false;
const condition = (actor, slug) => actor?.hasCondition?.(slug) || actor?.statuses?.has?.(slug);
export function automationsFlatChecks() {
  const module = game.modules?.get("pf2e-automations");
  if (!module?.active || module.version !== "1.3.11") return false;
  return ["all", "attack"].includes(game.settings.get("pf2e-automations", "flatCheck"));
}
const labels = {criticalFailure: "Critical Miss", failure: "Miss", success: "Hit", criticalSuccess: "Critical Hit"};
export function mirrorTransitionHTML(result) {
  const label = outcome => `<span class="kwm-mirror-outcome ${outcome}">${labels[outcome] ?? "Pending"}</span>`;
  const changed = result.originalOutcome !== result.outcome;
  const margin = Number.isFinite(result.margin) ? ` by ${result.margin >= 0 ? "+" : ""}${result.margin}` : "";
  return `<span class="kwm-mirror-transition">${changed ? `<s>${label(result.originalOutcome)}</s> → ` : ""}${label(result.outcome)}${margin}</span>`;
}
export function mirrorChanceCardHTML(result) {
  const protection = result.imageHit, color = protection ? "green" : "red";
  const range = result.realMaximum === 1 ? "1" : `1–${result.realMaximum}`;
  return `<div><b>Mirror Image</b><br>Creature hit on ${range}.</div><div class="dice-roll"><div class="dice-result">
    <h4 class="dice-total" style="color:black;background:${color}">${Number(result.die)}</h4>
    <h4 class="dice-total" style="color:${color}">${protection ? "IMAGE HIT" : "CREATURE HIT"}</h4>
    </div></div>`;
}
export function mirrorEffect(actor) {
  return (actor?.itemTypes?.effect ?? []).find(item => !item.isExpired && !item.system?.expired
    && (String(item.sourceId ?? item._stats?.compendiumSource ?? item.flags?.core?.sourceId ?? "").includes(EFFECT_ID)
      || ["spell-effect-mirror-image", "mirror-image"].includes(item.slug ?? item.system?.slug))
    && item.system?.badge?.type === "counter" && Number.isInteger(item.system.badge.value) && item.system.badge.value > 0);
}
export function mirrorChance(images) {
  if (![1, 2, 3].includes(images)) throw Error("Unsupported Mirror Image counter");
  return {formula: images === 3 ? "1d4" : "1d6", realMaximum: images === 3 ? 1 : images === 2 ? 2 : 3};
}
export function mirrorResult(images, outcome, die = null) {
  const chance = mirrorChance(images);
  if (!outcomes.includes(outcome)) throw Error("Unknown attack outcome");
  const faces = images === 3 ? 4 : 6;
  if (["success", "criticalSuccess"].includes(outcome) && (!Number.isInteger(die) || die < 1 || die > faces)) {
    throw Error("Invalid Mirror Image chance result");
  }
  const imageHit = outcome === "failure" || ["success", "criticalSuccess"].includes(outcome) && die > chance.realMaximum;
  const blocked = imageHit && outcome !== "criticalSuccess";
  const resolved = imageHit ? outcome === "criticalSuccess" ? "success" : "failure" : outcome;
  return {imagesBefore: images, imagesAfter: images - Number(imageHit), imageHit, blocked,
    originalOutcome: outcome, outcome: resolved, die, ...chance};
}
export async function resolveMirror(actor, outcome, rollDie = async formula => new Roll(formula).evaluate()) {
  const effect = mirrorEffect(actor);
  if (!effect) return null;
  const images = effect.system.badge.value;
  if (![1, 2, 3].includes(images)) return {review: "Mirror Image counter must be between 1 and 3; resolve manually."};
  const dieRoll = ["success", "criticalSuccess"].includes(outcome) ? await rollDie(mirrorChance(images).formula) : null;
  const result = mirrorResult(images, outcome, dieRoll?.total);
  if (result.imageHit) {
    if (result.imagesAfter === 0) await effect.delete();
    else await effect.update({"system.badge.value": result.imagesAfter});
  }
  return {...result, chanceRoll: dieRoll?.toJSON() ?? null};
}

/** Serialize counter reads/writes on the active GM, including simultaneous attacks. */
export function mirrorCoordinator({resolve, user, users, fromUUID, emit, timeout = 10000}) {
  let queue = Promise.resolve();
  const requests = new Map(), completed = new Map();
  const authoritative = () => user().id === users().activeGM?.id;
  const handle = async packet => {
    if (packet?.type === "mirror-result" && packet.recipient === user().id) {
      const pending = requests.get(packet.requestId);
      if (pending) {clearTimeout(pending.timer); requests.delete(packet.requestId); pending.resolve(packet.result);}
      return;
    }
    if (packet?.type !== "mirror-request" || !authoritative()) return;
    const task = async () => {
      if (!enabled()) return null;
      const requester = users().get(packet.requester), origin = await fromUUID(packet.origin), target = await fromUUID(packet.target);
      if (!requester || !origin?.actor || !target?.actor || origin.parent?.id !== target.parent?.id
        || !origin.actor.testUserPermission(requester, "OWNER") || !outcomes.includes(packet.outcome)) return null;
      // Actor identity and outcome are checked here; no client-provided image count or item update is trusted.
      return resolve(target.actor, packet.outcome);
    };
    let promise = completed.get(packet.requestId);
    if (!promise) {
      promise = queue.then(task).catch(error => {console.error(`${ID} | Mirror Image`, error); return {review: "Mirror Image could not resolve; GM review needed."};});
      queue = promise; completed.set(packet.requestId, promise);
      if (completed.size > 500) completed.delete(completed.keys().next().value);
    }
    emit({type: "mirror-result", requestId: packet.requestId, recipient: packet.requester, result: await promise});
  };
  const request = packet => {
    if (requests.has(packet.requestId)) return requests.get(packet.requestId).promise;
    if (!users().activeGM) return Promise.resolve({review: "No active GM; resolve Mirror Image manually."});
    let resolve;
    const promise = new Promise(done => {resolve = done;});
    const timer = setTimeout(() => {requests.delete(packet.requestId); resolve({review: "No GM response; resolve Mirror Image manually."});}, timeout);
    requests.set(packet.requestId, {resolve, timer, promise});
    if (authoritative()) {
      // Socket broadcasts exclude their sender on some Foundry transports.
      const localEmit = async () => {await handle(packet);};
      localEmit();
    } else emit(packet);
    return promise;
  };
  return {handle, request};
}

export function wrapMirrorRoll(original) {
  return async function(check, context = {}, ...args) {
    if ((!enabled() && !flatChecksEnabled()) || context.type !== "attack-roll" || context.isReroll || context.createMessage === false) return original.call(this, check, context, ...args);
    const next = {...context, kwmMirrorAttempt: foundry.utils.randomID()};
    attempts.set(next.kwmMirrorAttempt, next);
    try {return await original.call(this, check, next, ...args);}
    finally {attempts.delete(next.kwmMirrorAttempt);}
  };
}

export function mirrorHTML(result) {
  if (result.review) return `<p class="kwm-mirror-image"><strong>Mirror Image:</strong> ${escape(result.review)}</p>`;
  if (result.flatFailed) return `<p class="kwm-mirror-image"><strong>Mirror Image:</strong> Hidden/concealed flat check failed. No Mirror Image roll; no image destroyed.</p>`;
  const text = result.originalOutcome === "criticalFailure" ? "Critical miss: no image destroyed."
    : result.imageHit ? result.blocked ? "Image destroyed; attack has no effect on the creature."
      : "Image destroyed; critical hit becomes a normal hit." : "The attack hits the real creature.";
  return `<p class="kwm-mirror-image"><strong>Mirror Image:</strong> ${text} ${result.imagesAfter}/3 images remain.</p>`;
}

/** Runs before the native message is created, so callbacks see the resolved degree. */
export function wrapMirrorMessage(original, {request, postChance, flatChecks = automationsFlatChecks}) {
  return async function(data = {}, options = {}) {
    const context = data.flags?.pf2e?.context, live = attempts.get(context?.kwmMirrorAttempt);
    if (!live || options.create === false || context.type !== "attack-roll" || context.isReroll) return original.call(this, data, options);
    const targeting = await prepareTargetingFlat(data, live, this);
    if (targeting) {
      const originalOutcome = context.outcome;
      data = targeting.data;
      if (targeting.snapshot.failed) {
        const result = {originalOutcome, outcome: live.outcome, margin: Number.isFinite(this.total) && Number.isFinite(context.dc?.value) ? this.total - context.dc.value : null};
        if (globalThis.document) {
          const fragment = document.createElement("div"); fragment.innerHTML = data.flavor ?? "";
          const degree = fragment.querySelector(".target-dc-result .degree-of-success");
          if (degree) degree.innerHTML = `Result: ${mirrorTransitionHTML(result)}`;
          const notes = context.notes ?? [];
          fragment.querySelectorAll(".roll-note").forEach((node, index) => {
            if (notes[index]?.outcome?.length && !notes[index].outcome.includes(live.outcome)) node.remove();
          });
          data.flavor = fragment.innerHTML;
        }
        data.flags.pf2e.context.notes = (context.notes ?? []).filter(note => !note.outcome?.length || note.outcome.includes(live.outcome));
        const message = await original.call(this, data, options);
        await postTargetingFlat(targeting, message, data.speaker); return message;
      }
    }
    const publish = async (value, opts) => {
      const message = await original.call(this, value, opts);
      if (targeting) await postTargetingFlat(targeting, message, value.speaker);
      return message;
    };
    if (!enabled()) return publish(data, options);
    const target = live.target?.token, origin = live.origin?.token ?? live.token;
    const targetActor = target?.actor ?? live.target?.actor;
    if (!mirrorEffect(targetActor) || !outcomes.includes(context.outcome)) return publish(data, options);
    const attacker = origin?.actor ?? live.actor;
    if (condition(attacker, "blinded") || (attacker?.perception?.hasVision ?? attacker?.system?.perception?.vision) === false) return publish(data, options);
    const rollOptions = new Set(context.options ?? []);
    const flatCheck = ["concealed", "hidden", "undetected", "unnoticed", "invisible"].some(slug => rollOptions.has(`target:condition:${slug}`));
    const nativeFlatCheck = ["concealed", "hidden", "undetected", "invisible"].some(slug => condition(targetActor, slug))
      || condition(attacker, "dazzled");
    const margin = Number.isFinite(this.total) && Number.isFinite(context.dc?.value) ? this.total - context.dc.value : null;
    const packet = {type: "mirror-request", requestId: live.kwmMirrorAttempt, requester: game.user.id,
      origin: origin?.uuid, target: target?.uuid, outcome: context.outcome};
    if (!targeting && (flatCheck || nativeFlatCheck) && flatChecks() && origin?.uuid && target?.uuid) {
      return resolveAfterFlat.call(this, original, data, options, {live, context, packet, margin, request, postChance});
    }
    let result;
    if (!targeting && (flatCheck || nativeFlatCheck)) result = {review: "Automatic ordering needs PF2e Automations 1.3.11 with attack/all flat checks enabled. Resolve the target's flat check first, then Mirror Image manually. No image consumed."};
    else if (!origin?.uuid || !target?.uuid) result = {review: "Attack needs scene tokens; resolve Mirror Image manually."};
    else result = await request({type: "mirror-request", requestId: live.kwmMirrorAttempt, requester: game.user.id,
      origin: origin.uuid, target: target.uuid, outcome: context.outcome});
    if (!result) return publish(data, options);
    result = {...result, margin};
    const next = {...data, flags: {...data.flags, [ID]: {...data.flags?.[ID], mirrorImage: result},
      pf2e: {...data.flags.pf2e, context: {...context}}}};
    if (!result.review) {
      live.outcome = result.outcome;
      this.options.degreeOfSuccess = outcomes.indexOf(result.outcome);
      if (result.blocked) this.options.damaging = false;
      next.flags.pf2e.context.outcome = result.outcome;
      // Keep the original attack total and AC. Adjust only the displayed result.
      if (result.outcome !== context.outcome && globalThis.document) {
        const fragment = document.createElement("div"); fragment.innerHTML = data.flavor ?? "";
        const degree = fragment.querySelector(".target-dc-result .degree-of-success");
        if (degree) {degree.innerHTML = `Result: ${mirrorTransitionHTML(result)}`;}
        // Retain native unconditional notes; discard notes specific to the superseded degree.
        const notes = context.notes ?? [];
        fragment.querySelectorAll(".roll-note").forEach((note, index) => {
          if (notes[index]?.outcome?.length && !notes[index].outcome.includes(result.outcome)) note.remove();
        });
        next.flags.pf2e.context.notes = notes.filter(note => !note.outcome?.length || note.outcome.includes(result.outcome));
        next.flavor = fragment.innerHTML;
      }
    }
    next.flavor = `${next.flavor ?? data.flavor ?? ""}${mirrorHTML(result)}`;
    const message = await publish(next, options);
    if (result.chanceRoll) {
      try {await postChance(result.chanceRoll, message, data.speaker, result);}
      catch (error) {console.error(`${ID} | Mirror Image chance card`, error);}
    }
    return message;
  };
}

/** PF2e Automations resolves its flat check synchronously during preCreateChatMessage.
 * Publish a pending result without hit/damage cues, then use that exact message's flags.
 * Keep native Check.roll waiting so its callback/afterRoll rules see the final outcome.
 */
async function resolveAfterFlat(original, data, options, {live, context, packet, margin, request, postChance}) {
  const originalDegree = this.options.degreeOfSuccess, originalDamaging = this.options.damaging;
  this.options.degreeOfSuccess = null; this.options.damaging = false;
  const pending = {...data, flags: {...data.flags, [ID]: {...data.flags?.[ID], mirrorPending: true},
    pf2e: {...data.flags.pf2e, context: {...context, outcome: null}}}};
  let message;
  try {message = await original.call(this, pending, options);}
  catch (error) {this.options.degreeOfSuccess = originalDegree; this.options.damaging = originalDamaging; throw error;}
  if (!message?.update) {this.options.degreeOfSuccess = originalDegree; this.options.damaging = originalDamaging; return message;}
  const failed = message.flags?.pf2e?.flatCheck?.result === "fail";
  let result = failed ? {flatFailed: true, blocked: true, originalOutcome: context.outcome,
    outcome: context.outcome === "criticalFailure" ? "criticalFailure" : "failure"}
    : await request(packet);
  result = {...(result ?? {review: "Mirror Image effect no longer present; original attack retained."}), margin};
  const outcome = result.review ? context.outcome : result.outcome;
  live.outcome = outcome;
  this.options.degreeOfSuccess = outcomes.indexOf(outcome);
  this.options.damaging = result.blocked ? false : originalDamaging;
  // Rebuild from the original native card, preserving tags, AC, totals and visibility attributes.
  const fragment = document.createElement("div"); fragment.innerHTML = message.flavor ?? data.flavor ?? "";
  const degree = fragment.querySelector(".target-dc-result .degree-of-success");
  if (degree && outcome !== context.outcome) degree.innerHTML = `Result: ${mirrorTransitionHTML(result)}`;
  const notes = context.notes ?? [];
  fragment.querySelectorAll(".roll-note").forEach((node, index) => {
    if (notes[index]?.outcome?.length && !notes[index].outcome.includes(outcome)) node.remove();
  });
  await message.update({flavor: `${fragment.innerHTML}${mirrorHTML(result)}`, rolls: [this.toJSON()],
    [`flags.${ID}.mirrorPending`]: false, [`flags.${ID}.mirrorImage`]: result,
    "flags.pf2e.context.outcome": outcome,
    "flags.pf2e.context.notes": notes.filter(note => !note.outcome?.length || note.outcome.includes(outcome))});
  if (result.chanceRoll) {
    try {await postChance(result.chanceRoll, message, data.speaker, result);}
    catch (error) {console.error(`${ID} | Mirror Image chance card`, error);}
  }
  return message;
}

export function installMirrorImage() {
  Hooks.on("preCreateChatMessage", message => {
    if (!message.flags?.pf2e?.context?.isReroll || !message.getFlag(ID, "mirrorImage")) return;
    const fragment = document.createElement("div"); fragment.innerHTML = message.flavor ?? "";
    fragment.querySelectorAll(".kwm-mirror-image").forEach(node => node.remove());
    const result = {review: "Rerolled attack: resolve Mirror Image manually and correct its counter for the kept result. No additional image consumed."};
    message.updateSource({flavor: `${fragment.innerHTML}${mirrorHTML(result)}`, [`flags.${ID}.mirrorImage`]: result});
  });
  Hooks.once("ready", () => {
    const channel = `module.${ID}`;
    let coordinator;
    coordinator = mirrorCoordinator({resolve: resolveMirror, user: () => game.user, users: () => game.users,
      fromUUID: uuid => fromUuid(uuid), emit: packet => {
        if (packet.type === "mirror-result" && packet.recipient === game.user.id) coordinator.handle(packet);
        else game.socket.emit(channel, packet);
      }});
    game.socket.on(channel, packet => coordinator.handle(packet));
    const RollClass = CONFIG.Dice.rolls.find(cls => cls.name === "CheckRoll");
    if (!RollClass) {ui.notifications.warn("Mirror Image attack integration unavailable; use native effect manually."); return;}
    RollClass.prototype.toMessage = wrapMirrorMessage(RollClass.prototype.toMessage, {
      request: coordinator.request,
      postChance: (rollData, message, speaker, result) => ChatMessage.create({speaker,
        content: mirrorChanceCardHTML(result), style: CONST.CHAT_MESSAGE_STYLES.OTHER,
        rolls: [Roll.fromData(rollData)], blind: !!message?.blind, whisper: message?.whisper ?? [],
        flags: {[ID]: {mirrorChanceFor: message?.id, mirrorChanceResult: result, mirrorCompact: true}}})
    });
  });
  const render = (message, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    const chance = message.getFlag(ID, "mirrorChanceResult");
    if (chance && !message.getFlag(ID, "mirrorCompact") && root) {
      const content = root.querySelector(".message-content");
      if (content) content.innerHTML = mirrorChanceCardHTML(chance);
    }
    const result = message.getFlag(ID, "mirrorImage");
    if (message.getFlag(ID, "mirrorPending")) {
      const degree = root?.querySelector(".target-dc-result .degree-of-success");
      if (degree) degree.textContent = "Result: resolving flat check and Mirror Image…";
    }
    if ((!result?.blocked && !message.getFlag(ID, "mirrorPending")) || message.flags?.pf2e?.context?.isReroll) return;
    // A redirected hit/ordinary miss has no failure damage or other effect on the creature.
    root?.querySelectorAll('[data-action="strike-damage"], [data-action="strike-critical"], [data-action="spell-damage"]')
      .forEach(button => {button.disabled = true; button.title = "Mirror Image: creature unaffected";});
  };
  Hooks.on("renderChatMessage", render); Hooks.on("renderChatMessageHTML", render);
}
