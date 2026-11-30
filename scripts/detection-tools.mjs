import {MODULE_ID as ID} from "./settings.mjs";
import {visionObserves, prepareVisualSeek, seekAction, seekReach, inSeekArea, resolveSeek} from "./seek.mjs";
import {chatReportHTML, nativeStealthDetails, bindObserverHover} from "./stealth-ui.mjs";
import {blindedPenaltyRelief} from "./stealth-senses.mjs";
import {prepareScentObserver} from "./scent.mjs";
const get = key => game.settings.get(ID, key);
const authority = () => game.user.isGM && game.users.activeGM?.id === game.user.id;
let queue = Promise.resolve();
const enqueue = task => queue = queue.then(task).catch(error => console.error(ID + " | Detection", error));
const keyOf = token => token.parent.id + ":" + token.id;

export function installDetectionTools({stateOf, applyState, refresh, recheckScene, describe, naturalResult}) {
  async function process(message, {subject = null, recheck = false} = {}) {
    const context = message.flags?.pf2e?.context ?? {}, action = seekAction({...context, isReroll: recheck ? false : context.isReroll});
    if (!get("stealthEnabled") || !action || get("seekEnabled") === false || action === "search" && get("searchEnabled") === false
      || !recheck && message.getFlag(ID, "seekProcessed")) return;
    const seeker = subject ?? (context.kwmSeekSubject ? await fromUuid(context.kwmSeekSubject) : null)
      ?? game.scenes.get(message.speaker?.scene)?.tokens.get(message.speaker?.token);
    const roll = message.rolls?.[0];
    if (!seeker?.actor || !Number.isFinite(roll?.total) || seeker.parent.id !== canvas.scene?.id) return;
    let area = context.kwmSeekArea;
    if (action === "search" && (recheck || !area)) area = {scene: seeker.parent.id, ...seeker.object.center, radius: Number(get("searchRadius")) || 30};
    if (action === "seek" && get("seekMode") !== "relaxed" && !area) {ui.notifications.warn("Strict Seek requires its placed area before rolling."); return;}
    const previousReport = message.getFlag(ID, "seekAssessments")?.[keyOf(seeker)] ?? message.getFlag(ID, "seekReport");
    const rows = [];
    const targets = Array.from(seeker.parent.tokens).filter(target => target.id !== seeker.id && target.actor?.isOfType?.("creature"));
    prepareVisualSeek(seeker);
    const sensoryTargets = targets.filter(target => inSeekArea(target, area) !== false && !visionObserves(seeker, target));
    if (sensoryTargets.length) await prepareScentObserver(seeker, sensoryTargets, {includeHearing: true});
    for (const target of targets) {
      const creature = !!target.actor?.isOfType("creature"), membership = inSeekArea(target, area);
      if (membership === false) continue;
      const prior = previousReport?.scene === seeker.parent.id ? previousReport.rows?.find(row => row.observer === target.id) : null;
      const previous = recheck && prior ? prior.previous : creature ? stateOf(target, seeker) : "undetected";
      // A dialog may have stayed open across movement or a door change: use the prepared current cache.
      const reach = seekReach(seeker, target);
      if (reach.reachable === false) continue;
      const issues = membership === null ? ["Search-area membership unavailable"] : [];
      if (reach.review || reach.reachable === null) issues.push(...reach.reasons);
      let dc;
      try {
        const statistic = target.actor?.getStatistic?.("stealth") ?? target.actor?.skills?.stealth;
        dc ??= (statistic?.withRollOptions?.({origin: seeker.actor}) ?? statistic)?.dc?.value;
      } catch { /* Missing DC is reported below. */ }
      if (!Number.isFinite(dc)) issues.push("Native Stealth DC unavailable");
      if (!Number.isFinite(naturalResult(roll))) issues.push("Natural d20 result unavailable");
      if (Object.values(context.dosAdjustments ?? {}).some(value => Array.isArray(value) ? value.length > 0 : value && typeof value === "object" ? Object.keys(value).length > 0 : !!value)) issues.push("Degree-of-success adjustments need GM confirmation");
      if (message.flags?.pf2e?.modifiers?.some(modifier => modifier.enabled !== false && !modifier.ignored && JSON.stringify(modifier.predicate ?? []).includes("target:"))) issues.push("Target-dependent Perception modifiers require GM confirmation");
      if (!reach.nativeVisualState && String(seeker.actor.perception?.details ?? seeker.actor.system?.perception?.details ?? "").trim()) issues.push("Unstructured Perception senses require GM confirmation");
      const current = stateOf(target, seeker);
      const relief = seeker.actor.hasCondition?.("blinded") || seeker.actor.statuses?.has?.("blinded")
        ? blindedPenaltyRelief(message.flags?.pf2e?.modifiers, reach.senses ?? []) : 0;
      if (relief) issues.push("Native Blinded penalty recalculated for a precise nonvisual sense; other status penalties retained");
      const total = roll.total + relief;
      const result = resolveSeek({previous, current, total, dc, natural: naturalResult(roll), ceiling: reach.ceiling, issues});
      const computed = result.proposedState ?? result.state;
      const calculated = result.status === "resolved" || Number.isInteger(result.degree) && result.proposedState != null;
      // An explicit Seek contests the stored state, including a GM's initial placement.
      // Passive scent movement still preserves manual overrides in scentDetection.
      const apply = calculated && get("stealthApplyResults") !== false;
      if (creature && apply && computed !== current) await applyState(target, seeker, computed);
      rows.push({...result, state: apply ? computed : current, applied: apply, review: result.status === "review" || !apply, observer: target.id, uuid: target.uuid, name: target.name,
        previous, dc, dcLabel: "Stealth DC", total, senses: reach.senses, reasons: [...(result.reasons ?? []), ...reach.reasons]});
    }
    const data = {source: message.id, subject: seeker.uuid, actor: seeker.actor.uuid, scene: seeker.parent.id, action, rows, total: roll.total, area};
    if (!recheck) {
      const details = nativeStealthDetails(message.flavor ?? "", undefined, await describe(action));
      await message.update({blind: true, whisper: game.users.filter(user => user.isGM).map(user => user.id),
        flavor: details.html + chatReportHTML(seeker, action, roll.total, rows, {heading: details.heading}),
        ["flags." + ID + ".seekReport"]: data, ["flags." + ID + ".seekProcessed"]: true});
    } else await message.setFlag(ID, "seekAssessments", {...message.getFlag(ID, "seekAssessments"), [keyOf(seeker)]: data});
    if (action === "search") await seeker.actor.setFlag(ID, "searchRoll", {message: message.id, active: true});
    game.pf2e.effectPanel?.refresh?.();
    return data;
  }
  async function updateSearch(subject) {
    if (!get("stealthEnabled") || !game.user.isGM || !subject?.actor) return;
    const pointer = subject.actor.getFlag(ID, "searchRoll");
    const candidates = Array.from(game.messages.values()).filter(message => seekAction({...message.flags?.pf2e?.context, isReroll: false}) === "search"
      && (message.id === pointer?.message || message.flags?.pf2e?.context?.kwmSeekSubject === subject.uuid
        || subject.actorLink && message.speaker?.actor === subject.actor.id));
    const message = candidates.sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0))[0] ?? game.messages.get(pointer?.message);
    if (!message) {ui.notifications.warn("Roll Search for this character first. Update never rolls new dice."); return;}
    return process(message, {subject, recheck: true});
  }
  async function rollSearch(subject) {
    subject = subject?.document ?? subject;
    if (!get("stealthEnabled") || get("searchEnabled") === false || get("seekEnabled") === false) return;
    if (!subject?.actor?.isOwner && !game.user.isGM) return;
    const statistic = subject?.actor?.getStatistic("perception");
    if (!statistic?.check?.roll) {ui.notifications.warn("Select a character with native Perception first."); return;}
    return statistic.check.roll({token: subject, extraRollOptions: ["action:search"], traits: ["concentrate", "exploration", "secret"],
      title: "Search", rollMode: "blindroll", messageMode: "blind"});
  }
  let updating = false;
  async function updateScene() {
    if (!game.user.isGM || updating || !canvas.ready) return;
    updating = true;
    try {
      await recheckScene();
      for (const token of canvas.scene.tokens) if (token.actor?.getFlag?.(ID, "searchRoll")?.active) await updateSearch(token);
      await refresh();
      ui.notifications.info("Stealth system updated for this scene using saved checks. No new dice rolled.");
    } finally {updating = false;}
  }
  Hooks.on("preCreateChatMessage", message => {
    if (get("seekEnabled") === false) return;
    const context = message.flags?.pf2e?.context;
    if (context?.isReroll && context.kwmDetectionAction) {
      const details = nativeStealthDetails(message.flavor ?? "");
      message.updateSource({flavor: details.html + '<p class="kwm-reroll-review">Use Update on this kept reroll to apply its results. No additional die will be rolled.</p>',
        blind: true, whisper: game.users.filter(user => user.isGM).map(user => user.id)});
      return;
    }
    if (!seekAction(context)) return;
    message.updateSource({blind: true, whisper: game.users.filter(user => user.isGM).map(user => user.id)});
  });
  Hooks.on("createChatMessage", message => {if (authority() && get("stealthEnabled")) return enqueue(() => process(message));});
  const reportSubject = report => {
    if (report.action === "search" && canvas.ready) {
      const current = Array.from(canvas.scene.tokens).filter(token => token.actor?.uuid === report.actor);
      const selected = (canvas.tokens?.controlled ?? []).map(token => token.document).filter(token => current.includes(token));
      if (selected.length === 1) return selected[0];
      if (current.length === 1) return current[0];
    }
    return fromUuidSync(report.subject);
  };
  const render = (message, html) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    if (!root) return;
    const report = message.getFlag(ID, "seekReport");
    const reroll = message.flags?.pf2e?.context?.isReroll;
    if (report && game.user.isGM) {
      const subject = reportSubject(report), section = root.querySelector(".kwm-stealth-report");
      const data = message.getFlag(ID, "seekAssessments")?.[subject ? keyOf(subject) : ""] ?? report;
      const updated = subject && message.getFlag(ID, "seekAssessments")?.[keyOf(subject)];
      if (subject && (!reroll || updated?.source === message.id)) {
        const summary = chatReportHTML(subject, data.action, data.total, data.rows);
        if (section) section.outerHTML = summary;
        else root.querySelector(".dice-roll")?.insertAdjacentHTML("beforebegin", summary);
      }
      if (subject) bindObserverHover(root, subject);
    }
    const searchCard = message.item?.slug === "search" || report?.action === "search" || reroll && report?.action === "seek";
    const subject = report?.subject ? reportSubject(report) : game.scenes.get(message.speaker?.scene)?.tokens.get(message.speaker?.token);
    if (!get("stealthEnabled") || get("searchEnabled") === false && report?.action !== "seek" || !searchCard || !subject || !(subject.actor.isOwner || game.user.isGM) || root.querySelector(".kwm-search-controls")) return;
    const controls = document.createElement("div"); controls.className = "kwm-search-controls";
    if (!report) {
      const roll = document.createElement("button"); roll.textContent = "Roll Search"; roll.type = "button";
      roll.addEventListener("click", () => rollSearch(subject)); controls.append(roll);
    }
    if (game.user.isGM) {
      const update = document.createElement("button"); update.textContent = report?.action === "seek" ? "Update Seek" : "Update Search"; update.type = "button";
      update.addEventListener("click", () => enqueue(() => report?.action === "seek" ? process(message, {subject, recheck: true}) : updateSearch(subject))); controls.append(update);
    }
    (root.querySelector(".message-content") ?? root).append(controls);
  };
  Hooks.on("renderChatMessage", render); Hooks.on("renderChatMessageHTML", render);
  Hooks.on("getSceneControlButtons", controls => {
    if (!game.user.isGM) return;
    const token = Array.isArray(controls) ? controls.find(group => ["token", "tokens"].includes(group.name)) : controls.tokens ?? controls.token;
    if (!token) return;
    const tool = {name: "kwm-update-stealth", title: "Update Stealth System", icon: "fa-solid fa-eye", visible: true,
      button: true, order: 99, onChange: () => enqueue(updateScene)};
    if (Array.isArray(token.tools)) {tool.onClick = tool.onChange; if (!token.tools.some(item => item.name === tool.name)) token.tools.push(tool);}
    else {(token.tools ??= {})[tool.name] = tool;}
  });
  Hooks.on("updateActor", (actor, change) => {
    // An exploration list change is not a request to roll any activity. In particular,
    // adding Scout alongside Search must not reroll Search or reapply other activities.
    // Only explicit action rolls and Update controls resolve detection.
    if (!authority() || !Object.hasOwn(change, "system.exploration") && !Object.hasOwn(change.system ?? {}, "exploration")) return;
    const pointer = actor.getFlag?.(ID, "searchRoll");
    if (!pointer?.active) return;
    const active = (actor.system?.exploration ?? []).some(id => actor.items?.get?.(id)?.slug === "search");
    if (!active) return enqueue(() => actor.setFlag(ID, "searchRoll", {...pointer, active: false}));
  });
  const module = game.modules.get(ID);
  module.api = {...module.api, rollSearch, updateSearch: subject => enqueue(() => updateSearch(subject)), updateScene: () => enqueue(updateScene)};
  return {process, updateSearch, updateScene};
}
