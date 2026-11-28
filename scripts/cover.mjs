const ID = "multi-point-token-vision";
const CATEGORIES = ["Blocked line of sight", "Lesser cover", "Cover", "Lesser cover", "No cover", "No cover"];

export function evaluateCover(origins, targets, blocked) {
  if (targets.length !== 5) throw Error("Cover requires five target points");
  if (!origins.length) return {status: "unavailable", reason: "No wall-safe attacker corner"};
  const counts = origins.map(origin => targets.reduce((count, point) => count + (blocked(origin, point) ? 0 : 1), 0));
  const visible = Math.max(...counts);
  return {status: "calculated", visible, total: 5, category: CATEGORIES[visible],
    bestCorner: origins[counts.indexOf(visible)].corner, counts};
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

export function measureCover(attacker, target, {generation, backend, levels, level}) {
  if (generation === 14 && attacker.document.level !== target.document.level) {
    return {status: "unavailable", reason: "Cross-level cover is not supported"};
  }
  const a = tokenPoints(attacker), t = tokenPoints(target);
  const blocked = coverCollision({attacker, target, generation, backend, levels, level});
  // Origin relocation remains at attacker height, using attacker as both endpoints' token context.
  const relocation = coverCollision({attacker, target: attacker, generation, backend, levels, level});
  const origins = a.corners.filter(corner => wallSafeCorner(a.center, corner, relocation));
  return evaluateCover(origins, [t.center, ...t.corners], blocked);
}

/** Runs on the message creator only; no timers, render hooks, movement hooks, or extra chat posts. */
export function attackCoverHook({enabled, resolveTokens, calculate, report}) {
  return function (message) {
    const context = message.flags?.pf2e?.context;
    if (!enabled() || context?.type !== "attack-roll" || message.flags?.[ID]?.cover) return;
    try {
      const pair = resolveTokens(message, context);
      if (!pair) return;
      let result;
      try { result = calculate(pair.attacker, pair.target); }
      catch (error) { report(error); result = {status: "unavailable", reason: "Collision or geometry check failed"}; }
      const text = result.status === "calculated"
        ? `${result.category} — ${result.visible}/5 target points visible (best attacker corner).`
        : `Not calculated — ${result.reason}.`;
      // Categories and unavailable reasons above are module constants, never token/item names or user HTML.
      const safeText = text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
      message.updateSource({
        flavor: `${message.flavor ?? ""}<p class="mpv-cover"><strong>Five-point cover:</strong> ${safeText} <small>Report only; AC unchanged.</small></p>`,
        [`flags.${ID}.cover`]: {...result, attacker: pair.attacker.document.uuid, target: pair.target.document.uuid}
      });
    } catch (error) { report(error); } // Never cancel or modify the attack roll itself.
  };
}
