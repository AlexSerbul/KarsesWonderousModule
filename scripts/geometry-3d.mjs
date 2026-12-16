import {MODULE_ID as ID, COVER_TYPES, DEFAULT_COVER_RULES} from './settings.mjs';
export const SIZE_FEET = Object.freeze({tiny: 1.5, sm: 3, small: 3, med: 5, medium: 5, lg: 10, large: 10, huge: 15, grg: 20, gargantuan: 20});
const doc = token => token?.document ?? token;
export const pointKey3D = p => `${p.x},${p.y},${p.elevation}`;
export function dimensions3D(token, scale = 20, gridSize = scale * 5) {
  const d = doc(token), object = d.object ?? token, actor = d.actor ?? object.actor;
  const size = actor?.system?.traits?.size?.value ?? actor?.size ?? 'med';
  const base = SIZE_FEET[size] ?? 5, custom = {...actor?.getFlag?.(ID, 'dimensions3D'), ...d.getFlag?.(ID, 'dimensions3D')};
  const valid = (n, fallback) => Number.isFinite(Number(n)) && Number(n) > 0 ? Number(n) : fallback;
  const width = valid(custom.width, size === 'grg' || size === 'gargantuan' ? Math.max(20, (object.w ?? 0) / scale) : base);
  const length = valid(custom.length, size === 'grg' || size === 'gargantuan' ? Math.max(20, (object.h ?? 0) / scale) : base);
  const height = valid(custom.height, base), eyes = Math.min(100, valid(custom.eyePercent, 90));
  const committed = [d.x, d.y, d.width, d.height].every(Number.isFinite);
  const center = committed ? {x: d.x + d.width * gridSize / 2, y: d.y + d.height * gridSize / 2} : object.center;
  if (![center.x, center.y, d.elevation ?? 0, scale].every(Number.isFinite) || scale <= 0) throw Error('3D token dimensions unavailable');
  return {width, length, height, eyePercent: eyes, x: center.x, y: center.y, bottom: d.elevation ?? 0,
    left: center.x - width * scale / 2, right: center.x + width * scale / 2,
    top: center.y - length * scale / 2, back: center.y + length * scale / 2};
}
export function deduplicatePoints(points) {
  const unique = new Map();
  for (const p of points) {const key = pointKey3D(p), old = unique.get(key); if (old) old.weight += p.weight ?? 1; else unique.set(key, {...p, weight: p.weight ?? 1});}
  return [...unique.values()];
}
export function sampleCreature3D(dim, {size = 100, x = 0, y = 0} = {}) {
  if (!(size > 0)) throw Error('Invalid grid column size');
  const cuts = (min, max, offset) => {const out = [min]; for (let v = (Math.floor((min - offset) / size) + 1) * size + offset; v < max; v += size) out.push(v); return [...out, max];};
  const xs = cuts(dim.left, dim.right, x), ys = cuts(dim.top, dim.back, y), columns = [], raw = [];
  if ((xs.length - 1) * (ys.length - 1) > 10000) throw Error('3D footprint exceeds 10,000 columns; reduce dimensions');
  const lo = dim.bottom, hi = lo + dim.height;
  for (let i = 1; i < xs.length; i++) for (let j = 1; j < ys.length; j++) {
    const points = [];
    for (const px of [xs[i - 1], xs[i]]) for (const py of [ys[j - 1], ys[j]]) for (const elevation of [lo, hi]) points.push({x: px, y: py, elevation, central: false});
    points.push({x: (xs[i - 1] + xs[i]) / 2, y: (ys[j - 1] + ys[j]) / 2, elevation: (lo + hi) / 2, central: true});
    columns.push(points); raw.push(...points);
  }
  const inset = Math.min(2, (dim.right - dim.left) * .04, (dim.back - dim.top) * .04);
  const eye = lo + dim.height * dim.eyePercent / 100;
  const origins = [{x: dim.x, y: dim.y, elevation: eye, corner: 'center'}, ...[[dim.left + inset, dim.top + inset], [dim.right - inset, dim.top + inset], [dim.right - inset, dim.back - inset], [dim.left + inset, dim.back - inset]].map(([px, py], corner) => ({x: px, y: py, elevation: eye, corner}))];
  return {dim, origins, columns, points: deduplicatePoints(raw), total: raw.length, rawCount: raw.length};
}
export function percentageCategory(percent, rules = DEFAULT_COVER_RULES) {
  const index = percent <= 0 ? 0 : Math.min(5, Math.ceil((percent - 1e-10) / 20));
  return rules[index] in COVER_TYPES ? rules[index] : DEFAULT_COVER_RULES[index];
}
export function intervalCategory(min, max, rules) {
  const values = [min, max];
  for (let edge = 0; edge <= 100; edge += 20) if (edge >= min && edge < max) values.push(edge, Math.min(max, edge + 1e-7));
  const categories = new Set(values.map(v => percentageCategory(v, rules)));
  return categories.size === 1 ? [...categories][0] : null;
}
/** Exact weighted decision, with conservative intervals over every unfinished ray/origin. */
export function sampleVisibility(origins, targets, blocked, {rules = DEFAULT_COVER_RULES, exhaustive = false, any = false,
  preferred = new Set(), classify = null, metrics = {}, zScale = 1} = {}) {
  const total = targets.reduce((s, p) => s + (p.weight ?? 1), 0);
  if (!total || !origins.length) return {status: 'unavailable', reason: 'No safe 3D origins or target points'};
  Object.assign(metrics, {totalWeight: total, uniquePoints: targets.length, rays: 0, classifiedPoints: 0, subdivisions: 0, intervalStops: 0});
  const ordered = targets.slice().sort((a, b) => (preferred.size ? Number(preferred.has(pointKey3D(b))) - Number(preferred.has(pointKey3D(a))) : 0) || Number(!!b.central) - Number(!!a.central)
    || Math.hypot(a.x - origins[0].x, a.y - origins[0].y, (a.elevation - origins[0].elevation) * zScale)
      - Math.hypot(b.x - origins[0].x, b.y - origins[0].y, (b.elevation - origins[0].elevation) * zScale));
  const states = origins.map(origin => ({origin, visible: 0, remaining: total, cursor: 0}));
  const bounds = () => ({min: Math.max(...states.map(s => s.visible)) / total * 100, max: Math.max(...states.map(s => s.visible + s.remaining)) / total * 100});
  const result = (b, type) => ({status: 'calculated', coverType: type, category: COVER_TYPES[type].label, bonus: COVER_TYPES[type].bonus,
    visibilityMin: b.min, visibilityMax: b.max, percentage: b.min === b.max ? b.min : null,
    visible: b.min === b.max ? b.min / 100 * total : null, total, metrics, counts: states.map(s => s.remaining ? null : s.visible)});
  while (states.some(s => s.remaining)) {
    for (const s of states) {
      if (s.cursor >= ordered.length) continue;
      const visit = points => {
        let classification = !exhaustive && classify ? classify(s.origin, points) : null;
        if (classification === true || classification === false) {
          const weight = points.reduce((n, p) => n + (p.weight ?? 1), 0); s.remaining -= weight;
          if (classification) s.visible += weight; metrics.classifiedPoints += points.length;
          if (any && classification) return true;
          return false;
        }
        if (points.length > 1 && classify && !exhaustive) {
          metrics.subdivisions++; const middle = Math.ceil(points.length / 2);
          return visit(points.slice(0, middle)) || visit(points.slice(middle));
        }
        for (const p of points) {
          const visible = !blocked(s.origin, p); metrics.rays++;
          s.remaining -= p.weight ?? 1; if (visible) {s.visible += p.weight ?? 1; preferred.add(pointKey3D(p));}
          if (any && visible) return true;
        }
        return false;
      };
      // A small adaptive region preserves interval checks between work units.
      const batch = ordered.slice(s.cursor, s.cursor + (classify && !exhaustive ? 16 : 1));
      s.cursor += batch.length;
      if (visit(batch) && any) return {visible: true, metrics};
      if (!exhaustive && !any) {
        const b = bounds(), type = intervalCategory(b.min, b.max, rules);
        if (type) {metrics.intervalStops++; return result(b, type);}
      }
    }
  }
  if (any) return {visible: false, metrics};
  const b = bounds(); return result(b, percentageCategory(b.min, rules));
}
/** Segment/vertical-wall intersection, including sealed endpoint contacts and collinear overlaps. */
export function wallIntersection3D(a, b, wall, {includeTargetContact=false}={}) {
  if(wall.ranges){const {ranges,...base}=wall;const hits=ranges.map(range=>wallIntersection3D(a,b,{...base,...range},{includeTargetContact})).filter(t=>t!==null);return hits.length?Math.min(...hits):null;}
  const [x1, y1, x2, y2] = wall.c, dx = b.x - a.x, dy = b.y - a.y, wx = x2 - x1, wy = y2 - y1;
  const cross = (x, y, u, v) => x * v - y * u, denominator = cross(dx, dy, wx, wy), eps = 1e-9;
  let start, end;
  if (Math.abs(denominator) <= eps) {
    if (Math.abs(cross(x1 - a.x, y1 - a.y, dx, dy)) > eps) return null;
    const length = dx * dx + dy * dy;
    if (!length) {if (Math.hypot(a.x - x1, a.y - y1) + Math.hypot(a.x - x2, a.y - y2) > Math.hypot(wx, wy) + eps) return null; start = 0; end = 1;}
    else {const t1 = ((x1 - a.x) * dx + (y1 - a.y) * dy) / length, t2 = ((x2 - a.x) * dx + (y2 - a.y) * dy) / length; start = Math.max(eps, Math.min(t1, t2)); end = Math.min(includeTargetContact?1:1-eps, Math.max(t1, t2));}
  } else {
    const t = cross(x1 - a.x, y1 - a.y, wx, wy) / denominator, u = cross(x1 - a.x, y1 - a.y, dx, dy) / denominator;
    if (t <= eps || (includeTargetContact?t>1+eps:t>=1-eps) || u < -eps || u > 1 + eps) return null; start = end = Math.min(t,1);
  }
  if (start > end) return null;
  const bottom = wall.bottom ?? -Infinity, top = wall.top ?? Infinity, dz = b.elevation - a.elevation;
  if (!dz) return a.elevation >= bottom && a.elevation <= top ? start : null;
  const t1 = (bottom - a.elevation) / dz, t2 = (top - a.elevation) / dz;
  const lo = Math.max(start, Math.min(t1, t2)), hi = Math.min(end, Math.max(t1, t2));
  return lo <= hi ? lo : null;
}
