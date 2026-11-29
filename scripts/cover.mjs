import {applyTakeCover, attackIsRanged} from "./take-cover.mjs";
import {MODULE_ID as ID, COVER_TYPES, DEFAULT_COVER_RULES, coverRule} from "./settings.mjs";

export function evaluateCover(origins, targets, blocked, rules = DEFAULT_COVER_RULES) {
  if (targets.length !== 5) throw Error("Cover requires five target points");
  if (!origins.length) return {status: "unavailable", reason: "No wall-safe attacker corner"};
  const counts = origins.map(origin => targets.reduce((count, point) => count + (blocked(origin, point) ? 0 : 1), 0));
  const visible = Math.max(...counts);
  const rule = coverRule(visible, rules);
  return {status: "calculated", visible, total: 5, category: rule.label, coverType: rule.type,
    bonus: rule.bonus, bestCorner: origins[counts.indexOf(visible)].corner, counts};
}

export function tokenPoints(token) {
  const {x, y} = token.center;
  const w = token.w, h = token.h;
  const elevation = token.losHeight ?? token.vision?.elevation ?? token.document.elevation ?? 0;
  if (![x, y, w, h, elevation].every(Number.isFinite) || w <= 0 || h <= 0) throw Error("Token geometry unavailable");
  const inset = Math.min(Math.min(w, h) / 4, Math.max(2, Math.min(w, h) * 0.04));
  const center = {x, y, elevation};
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy], corner) => ({
    x: x + sx * (w / 2 - inset), y: y + sy * (h / 2 - inset), elevation, corner
  }));
  return {center, corners};
}

export function wallSafeCorner(center, corner, blocked) {
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const a = {...center, x: center.x - dx, y: center.y - dy};
    const b = {...center, x: center.x + dx, y: center.y + dy};
    if (blocked(a, b) || blocked(b, a)) return false;
  }
  for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const end = {...corner, x: corner.x + dx, y: corner.y + dy};
    if (blocked(center, end) || blocked(end, center)) return false;
  }
  return true;
}

/** Test up to the target's near surface: an exact wall contact is not an intervening wall. */
export function targetRayEnd(origin, target) {
  const distance = Math.hypot(target.x - origin.x, target.y - origin.y);
  if (!distance) return {...target};
  const fraction = 1 - Math.min(1, distance / 2) / distance;
  return {...target,
    x: origin.x + (target.x - origin.x) * fraction,
    y: origin.y + (target.y - origin.y) * fraction,
    elevation: origin.elevation + (target.elevation - origin.elevation) * fraction};
}

/** Keep relaxed samples inside the actual token footprint and at the same height. */
export function marginPoint(point, token, dx, dy) {
  const left = token.center.x - token.w / 2, top = token.center.y - token.h / 2;
  const edge = Math.min(1, token.w / 4, token.h / 4);
  return {...point,
    x: Math.max(left + edge, Math.min(left + token.w - edge, point.x + dx)),
    y: Math.max(top + edge, Math.min(top + token.h - edge, point.y + dy))};
}

export function relaxedMargin(attacker, target, gridSize) {
  const size = Number.isFinite(gridSize) && gridSize > 0 ? gridSize
    : Math.min(attacker.w, attacker.h, target.w, target.h);
  const footprintLimit = Math.min(attacker.w, attacker.h, target.w, target.h) * 0.1;
  return Math.min(20, footprintLimit, Math.max(2, size * 0.1));
}

/** Explicit endpoints keep Levels' 3D tests at the actual corner, not token center. */
export function coverCollision({attacker, target, generation, backend, levels, level}) {
  if (levels) {
    if (typeof levels.testCollision !== "function") throw Error("Levels collision API unavailable");
    return (a, b) => {
      const result = levels.testCollision(
        {x: a.x, y: a.y, z: a.elevation}, {x: b.x, y: b.y, z: b.elevation},
        "sight", {source: attacker, target});
      if (result === undefined) throw Error("Levels collision result unavailable");
      return !!result;
    };
  }
  if (typeof backend?.testCollision !== "function") throw Error("Sight collision API unavailable");
  if (generation === 14 && !level) throw Error("Scene level unavailable");
  const config = {type: "sight", mode: "any", useThreshold: false, source: attacker.vision};
  if (generation === 14) Object.assign(config, {level, tMin: 0, tMax: 1});
  return (a, b) => {
    const collision = backend.testCollision(a, b, config);
    if (typeof collision !== "boolean") throw Error("Unexpected collision result");
    return collision;
  };
}

export function measureCover(attacker, target, {generation, backend, levels, level, rules = DEFAULT_COVER_RULES,
  mode = "strict", gridSize}) {
  if (generation === 14 && attacker.document.level !== target.document.level) {
    return {status: "unavailable", reason: "Cross-level cover is not supported"};
  }
  const a = tokenPoints(attacker), t = tokenPoints(target);
  const blocked = coverCollision({attacker, target, generation, backend, levels, level});
  // Origin relocation remains at attacker height, using attacker as both endpoints' token context.
  const relocation = coverCollision({attacker, target: attacker, generation, backend, levels, level});
  const origins = a.corners.filter(corner => wallSafeCorner(a.center, corner, relocation));
  const targetPoints = [t.center, ...t.corners];
  const trace = (origin, point) => blocked(origin, targetRayEnd(origin, point));
  const baseline = evaluateCover(origins, targetPoints, trace, rules);
  if (mode !== "relaxed") return {...baseline, calculationMode: "strict"};
  const margin = relaxedMargin(attacker, target, gridSize);
  let best = {...baseline, calculationMode: "relaxed", marginPixels: margin,
    strictVisible: baseline.visible ?? null, sampleOffset: {x: 0, y: 0}};
  if (best.visible === 5) return best;
  // One consistent translation per trial, shared by all five target points.
  // Each trial still chooses ONE attacker corner; never union rays from different trials.
  for (const [sx, sy] of [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const distance = Math.hypot(sx, sy);
    const dx = sx * margin / distance, dy = sy * margin / distance;
    const candidates = a.corners.map(point => marginPoint(point, attacker, dx, dy))
      .filter(corner => wallSafeCorner(a.center, corner, relocation));
    const samples = targetPoints.map(point => marginPoint(point, target, dx, dy));
    const trial = evaluateCover(candidates, samples, trace, rules);
    if (trial.status === "calculated" && (best.status !== "calculated" || trial.visible > best.visible)) {
      best = {...trial, calculationMode: "relaxed", marginPixels: margin,
        strictVisible: baseline.visible ?? null, sampleOffset: {x: dx, y: dy}};
      if (best.visible === 5) break;
    }
  }
  return best;
}

/** A per-attack native statistic view lets PF2e render its own adjusted-AC tooltip. */
export function coverStatisticView(statistic, bonus, createModifier) {
  const modifiers = statistic.modifiers.map(modifier => {
    if (!modifier.enabled || modifier.type !== "circumstance" || modifier.modifier <= 0) return modifier;
    const copy = typeof modifier.clone === "function" ? modifier.clone() : {...modifier};
    copy.enabled = false;
    return copy;
  });
  const cover = createModifier({slug: "multi-point-cover", label: "Cover", modifier: bonus, type: "circumstance"});
  cover.enabled = true;
  modifiers.push(cover);
  // Preserve instanceof StatisticDifficultyClass for PF2e's native renderer.
  // No constructor or shared actor/statistic is mutated.
  const view = Object.create(statistic);
  Object.defineProperty(view, "modifiers", {value: modifiers, writable: true, configurable: true, enumerable: true});
  return view;
}

/** Replace the selected Take Cover fallback only in this contextual AC, retaining independent bonuses. */
function replaceTakeCoverFallback(dc, result, createModifier) {
  const sources = new Set(result.takeCover.sources), modifiers = dc.statistic.modifiers;
  const origin = modifier => modifier.source ?? modifier.rule?.item?.uuid;
  const selected = modifier => sources.has(origin(modifier));
  const oldBonus = Math.max(0, ...modifiers.filter(m => m.enabled && m.type === "circumstance" && m.modifier > 0).map(m => m.modifier));
  const copies = modifiers.map(modifier => typeof modifier.clone === "function" ? modifier.clone() : {...modifier});
  for (let i = 0; i < copies.length; i++) if (selected(modifiers[i])) copies[i].enabled = false;
  const cover = createModifier ? createModifier({slug: "multi-point-cover", label: "Cover", modifier: result.bonus, type: "circumstance"})
    : {slug: "multi-point-cover", label: "Cover", modifier: result.bonus, type: "circumstance"};
  const candidates = copies.filter((m, i) => !selected(modifiers[i]) && !m.ignored && m.type === "circumstance" && m.modifier > 0);
  if (result.bonus > 0) candidates.push(cover);
  const best = candidates.reduce((a, b) => !a || b.force || !a.force && b.modifier >= a.modifier ? b : a, null);
  for (const modifier of copies) if (modifier.type === "circumstance" && modifier.modifier > 0) modifier.enabled = modifier === best;
  cover.enabled = cover === best; copies.push(cover);
  const newBonus = best?.modifier ?? 0, delta = newBonus - oldBonus;
  const statistic = Object.create(dc.statistic);
  Object.defineProperty(statistic, "modifiers", {value: copies, enumerable: true});
  return {dc: {...dc, statistic, value: dc.value + delta}, application: {mode: "automatic", bonus: result.bonus,
    added: delta, existingCircumstance: oldBonus, nativeCoverReplaced: true, dcBefore: dc.value, dcAfter: dc.value + delta}};
}

/** Adjust only this attack's AC/DC; native PF2e remains responsible for degree of success. */
export function adjustCoverDC(dc, result, automatic, createModifier) {
  const bonus = result.status === "calculated"
    ? (Object.hasOwn(COVER_TYPES, result.coverType) ? COVER_TYPES[result.coverType] : coverRule(result.visible)).bonus : 0;
  const isAC = ["ac", "armor"].includes(dc?.slug ?? dc?.statistic?.parent?.slug);
  if (!automatic || !isAC || !Number.isFinite(dc?.value) || result.status !== "calculated") {
    return {dc, application: {mode: "report", bonus, added: 0}};
  }
  // Existing active circumstance bonuses already contribute to the contextual AC.
  // Replace their benefit only if geometric cover is stronger, never sum the bonuses.
  const modifiers = dc.statistic?.modifiers;
  if (!Array.isArray(modifiers)) {
    return {dc, application: {mode: "report", bonus, added: 0, reason: "AC modifier breakdown unavailable"}};
  }
  if (result.takeCover?.sources?.length) return replaceTakeCoverFallback(dc, result, createModifier);
  const existing = Math.max(0, ...modifiers.filter(m => m.enabled && m.type === "circumstance")
    .map(m => Number(m.modifier)).filter(Number.isFinite));
  const added = Math.max(0, bonus - existing);
  const statistic = added > 0 && typeof createModifier === "function"
    ? coverStatisticView(dc.statistic, bonus, createModifier) : dc.statistic;
  return {dc: {...dc, statistic, value: dc.value + added}, application: {mode: "automatic", bonus,
    existingCircumstance: existing, added, dcBefore: dc.value, dcAfter: dc.value + added}};
}

/** At the Check.roll entry point: calculate once before native evaluation, not after the dice. */
export function preRollCover({original, enabled, automatic, resolveTokens, calculate, report, createModifier}) {
  return function (check, context = {}, ...args) {
    let next = context;
    if (enabled() && context.type === "attack-roll" && !context.isReroll && !context.mpvCover) {
      try {
        const pair = resolveTokens(context);
        if (pair) {
          let result;
          try { result = calculate(pair.attacker, pair.target); }
          catch (error) { report(error); result = {status: "unavailable", reason: "Collision or geometry check failed"}; }
          result = applyTakeCover(result, pair.target, {kind: "attack", ranged: attackIsRanged(context)});
          const {dc, application} = adjustCoverDC(context.dc, result, automatic(), createModifier);
          next = {...context, dc, mpvCover: {...result, application,
            attacker: pair.attacker.document.uuid, target: pair.target.document.uuid}};
        }
      } catch (error) { report(error); }
    }
    // Keep caller DC, actor AC, target statistic, callbacks and roll return values intact.
    return original.call(this, check, next, ...args);
  };
}

/** Message snapshot/rendering only when the roll already supplied a cover result. */
export function attackCoverHook({enabled, resolveTokens, calculate, report}) {
  return function (message) {
    const context = message.flags?.pf2e?.context;
    if (!enabled() || context?.type !== "attack-roll" || message.flags?.[ID]?.cover) return;
    try {
      let result = context.mpvCover;
      if (!result) {
        const pair = resolveTokens(message, context);
        if (!pair) return;
        try { result = calculate(pair.attacker, pair.target); }
        catch (error) { report(error); result = {status: "unavailable", reason: "Collision or geometry check failed"}; }
        result = applyTakeCover(result, pair.target, {kind: "attack", ranged: attackIsRanged(context)});
        result = {...result, attacker: pair.attacker.document.uuid, target: pair.target.document.uuid};
      }
      const modeLabel = result.calculationMode === "relaxed" ? "; relaxed cover" : "";
      const text = result.status === "calculated"
        ? `${result.category} — ${result.visible}/5 target points visible (best attacker corner${modeLabel}).${result.takeCover ? ` Take Cover: ${COVER_TYPES[result.takeCover.from].label} → ${result.category}.` : ""}`
        : `Not calculated — ${result.reason}.`;
      // Categories and unavailable reasons above are module constants, never token/item names or user HTML.
      const safeText = text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
      const applied = result.application;
      const applicationText = applied?.mode === "automatic"
        ? `Cover +${applied.bonus} AC; applied ${applied.added >= 0 ? "+" : ""}${applied.added} to this attack after existing circumstance bonuses.`
        : `Report only; AC unchanged.${applied?.reason ? ` ${applied.reason}.` : ""}`;
      const safeApplicationText = applicationText.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
      message.updateSource({
        flavor: `${message.flavor ?? ""}<p class="mpv-cover"><strong>Five-point cover:</strong> ${safeText} <small>${safeApplicationText}</small></p>`,
        [`flags.${ID}.cover`]: result
      });
    } catch (error) { report(error); } // Never cancel or modify the attack roll itself.
  };
}
