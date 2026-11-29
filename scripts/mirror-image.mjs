import {MODULE_ID as ID} from "./settings.mjs";
import {escapeHTML as escape} from "./stealth-ui.mjs";

const EFFECT_ID = "0PO5mFRhh9HxGAtv";
const outcomes = ["criticalFailure", "failure", "success", "criticalSuccess"];
const attempts = new Map();
const enabled = () => game.settings.get(ID, "mirrorImageEnabled") !== false;
const condition = (actor, slug) => actor?.hasCondition?.(slug) || actor?.statuses?.has?.(slug);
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
  const request = packet => new Promise(resolve => {
    const timer = setTimeout(() => {requests.delete(packet.requestId); resolve({review: "No GM response; resolve Mirror Image manually."});}, timeout);
    requests.set(packet.requestId, {resolve, timer});
    if (authoritative()) {
      // Socket broadcasts exclude their sender on some Foundry transports.
      const localEmit = async () => {await handle(packet);};
      localEmit();
    } else emit(packet);
  });
  return {handle, request};
}

export function wrapMirrorRoll(original) {
  return async function(check, context = {}, ...args) {
    if (!enabled() || context.type !== "attack-roll" || context.isReroll || context.createMessage === false) return original.call(this, check, context, ...args);
    const next = {...context, kwmMirrorAttempt: foundry.utils.randomID()};
    attempts.set(next.kwmMirrorAttempt, next);
    try {return await original.call(this, check, next, ...args);}
    finally {attempts.delete(next.kwmMirrorAttempt);}
  };
}

export function mirrorHTML(result) {
  if (result.review) return `<p class="kwm-mirror-image"><strong>Mirror Image:</strong> ${escape(result.review)}</p>`;
  const text = result.originalOutcome === "criticalFailure" ? "Critical miss: no image destroyed."
    : result.imageHit ? result.blocked ? "Image destroyed; attack has no effect on the creature."
      : "Image destroyed; critical hit becomes a normal hit." : "The attack hits the real creature.";
  return `<p class="kwm-mirror-image"><strong>Mirror Image:</strong> ${text} ${result.imagesAfter}/3 images remain.${result.die == null ? "" : ` Chance: ${result.die} (${result.formula}; ${result.realMaximum === 1 ? "1" : `1–${result.realMaximum}`} hits the creature).`}</p>`;
}

/** Runs before the native message is created, so callbacks see the resolved degree. */
export function wrapMirrorMessage(original, {request, postChance}) {
  return async function(data = {}, options = {}) {
    const context = data.flags?.pf2e?.context, live = attempts.get(context?.kwmMirrorAttempt);
    if (!enabled() || !live || options.create === false || context.type !== "attack-roll" || context.isReroll) return original.call(this, data, options);
    const target = live.target?.token, origin = live.origin?.token ?? live.token;
    const targetActor = target?.actor ?? live.target?.actor;
    if (!mirrorEffect(targetActor) || !outcomes.includes(context.outcome)) return original.call(this, data, options);
    const attacker = origin?.actor ?? live.actor;
    if (condition(attacker, "blinded") || (attacker?.perception?.hasVision ?? attacker?.system?.perception?.vision) === false) return original.call(this, data, options);
    const rollOptions = new Set(context.options ?? []);
    const flatCheck = ["concealed", "hidden", "undetected", "unnoticed", "invisible"].some(slug => rollOptions.has(`target:condition:${slug}`));
    let result;
    if (flatCheck) result = {review: "Resolve the target's flat check first, then Mirror Image manually. No image consumed."};
    else if (!origin?.uuid || !target?.uuid) result = {review: "Attack needs scene tokens; resolve Mirror Image manually."};
    else result = await request({type: "mirror-request", requestId: live.kwmMirrorAttempt, requester: game.user.id,
      origin: origin.uuid, target: target.uuid, outcome: context.outcome});
    if (!result) return original.call(this, data, options);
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
        if (degree) {degree.textContent = result.blocked ? "Image hit — creature unaffected" : "Hit (Mirror Image)"; degree.className = `result degree-of-success ${result.outcome}`;}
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
    const message = await original.call(this, next, options);
    if (result.chanceRoll) {
      try {await postChance(result.chanceRoll, message, data.speaker);}
      catch (error) {console.error(`${ID} | Mirror Image chance card`, error);}
    }
    return message;
  };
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
      postChance: (rollData, message, speaker) => ChatMessage.create({speaker, flavor: "<strong>Mirror Image — chance roll</strong>",
        rolls: [Roll.fromData(rollData)], blind: !!message?.blind, whisper: message?.whisper ?? [],
        flags: {[ID]: {mirrorChanceFor: message?.id}}})
    });
  });
  const render = (message, html) => {
    const result = message.getFlag(ID, "mirrorImage");
    if (!result?.blocked || message.flags?.pf2e?.context?.isReroll) return;
    const root = html instanceof HTMLElement ? html : html?.[0];
    // A redirected hit/ordinary miss has no failure damage or other effect on the creature.
    root?.querySelectorAll('[data-action="strike-damage"], [data-action="strike-critical"], [data-action="spell-damage"]')
      .forEach(button => {button.disabled = true; button.title = "Mirror Image: creature unaffected";});
  };
  Hooks.on("renderChatMessage", render); Hooks.on("renderChatMessageHTML", render);
}
