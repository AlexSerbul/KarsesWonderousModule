import {cacheSample} from "./detection-debug.mjs";
const EPS = 1e-7;
export const roundScentDistance = value => Number.isFinite(value) ? Math.floor((value + EPS) / 5) * 5 : value;
const key = (i, j) => `${i},${j}`;
export class MinHeap {
  values = [];
  push(value) {
    const a = this.values; let n = a.length; a.push(value);
    while (n) {const p = (n - 1) >> 1; if (a[p].cost <= value.cost) break; a[n] = a[p]; n = p;} a[n] = value;
  }
  pop() {
    const a = this.values, first = a[0], last = a.pop(); if (!a.length) return first;
    let n = 0;
    while (true) {let c = n * 2 + 1; if (c >= a.length) break; if (c + 1 < a.length && a[c + 1].cost < a[c].cost) c++;
      if (a[c].cost >= last.cost) break; a[n] = a[c]; n = c;} a[n] = last; return first;
  }
}
/** Inclusive segment intersection: touching a sealed vertex is never an opening. */
export function segmentHit(a, b, c, d) {
  const rx = b.x - a.x, ry = b.y - a.y, sx = d.x - c.x, sy = d.y - c.y;
  const cross = (x, y, u, v) => x * v - y * u, den = cross(rx, ry, sx, sy);
  const cx = c.x - a.x, cy = c.y - a.y;
  if (Math.abs(den) > EPS) {
    const t = cross(cx, cy, sx, sy) / den, u = cross(cx, cy, rx, ry) / den;
    return t >= -EPS && t <= 1 + EPS && u >= -EPS && u <= 1 + EPS ? {t: Math.max(0, Math.min(1, t))} : null;
  }
  if (Math.abs(cross(cx, cy, rx, ry)) > EPS) return null;
  const length = rx * rx + ry * ry;
  if (length < EPS) return null;
  const t0 = (cx * rx + cy * ry) / length, t1 = ((d.x - a.x) * rx + (d.y - a.y) * ry) / length;
  const lo = Math.max(0, Math.min(t0, t1)), hi = Math.min(1, Math.max(t0, t1));
  return lo <= hi + EPS ? {t: Math.max(0, lo), overlap: hi - lo > EPS} : null;
}
export function wallRecord(wall) {
  const doc = wall.document ?? wall, c = doc.c;
  if (!Array.isArray(c) || c.length !== 4 || !c.every(Number.isFinite)) throw Error("Invalid scent wall geometry");
  const override = doc.getFlag?.("multi-point-token-vision", "scentBlock") ?? doc.flags?.["multi-point-token-vision"]?.scentBlock;
  if (override === "allow") return null;
  const door = Number(doc.door) > 0;
  if (override !== "block" && (door ? Number(doc.ds) === 2 : Number(doc.move ?? 1) === 0)) return null;
  return {id: doc.id ?? c.join(","), a: {x: c[0], y: c[1]}, b: {x: c[2], y: c[3]}, door: door && override !== "block"};
}
export class ScentGraph {
  constructor({size, feet = 5, bounds, queryWalls, cellOf, centerOf, wallApplies = () => true}) {
    Object.assign(this, {size, feet, bounds, queryWalls, wallApplies});
    this.cellOf = cellOf ?? (p => ({i: Math.floor(p.y / size), j: Math.floor(p.x / size)}));
    this.centerOf = centerOf ?? ((i, j) => ({x: (j + .5) * size, y: (i + .5) * size}));
    this.links = new Map(); this.stats = {queries: 0, segments: 0, expansions: 0, builds: 0};
  }
  inside(i, j) {
    const p = this.centerOf(i, j), r = this.bounds;
    return p.x >= r.x && p.y >= r.y && p.x < r.x + r.width && p.y < r.y + r.height;
  }
  segment(a, b) {
    this.stats.queries++; this.stats.segments++;
    const rect = {x: Math.min(a.x, b.x) - .01, y: Math.min(a.y, b.y) - .01,
      width: Math.abs(a.x - b.x) + .02, height: Math.abs(a.y - b.y) + .02};
    const hits = [], seen = new Set();
    for (const object of this.queryWalls(rect)) {
      if (!this.wallApplies(object)) continue;
      const record = wallRecord(object); if (!record || seen.has(record.id)) continue;
      seen.add(record.id); const hit = segmentHit(a, b, record.a, record.b);
      if (hit) hits.push({...record, ...hit});
    }
    return hits.sort((x, y) => x.t - y.t);
  }
  link(i, j, di, dj) {
    const name = `${key(i, j)}:${di},${dj}`;
    const hit = this.links.has(name); cacheSample("grid-connections", hit);
    if (!hit) {
      const hits = this.segment(this.centerOf(i, j), this.centerOf(i + di, j + dj));
      if (this.links.size >= 250000) for (let n = 0; n < 25000; n++) this.links.delete(this.links.keys().next().value);
      this.links.set(name, hits);
      this.links.set(`${key(i + di, j + dj)}:${-di},${-dj}`, hits.map(hit => ({...hit, t: 1 - hit.t})).reverse());
    }
    return this.links.get(name);
  }
}
export function traverseScent(hits, cost, length, range, policy) {
  let previous = 0;
  for (const hit of hits) {
    if (!hit.door || hit.overlap || policy.mode === "block") return Infinity;
    cost += (hit.t - previous) * length; previous = hit.t;
    // A crossing at an edge's end is charged there, not again at the next edge's start.
    if (hit.t <= EPS) continue;
    if (policy.ignoreAdjacent && policy.adjacent?.(hit)) continue;
    if (policy.mode === "half") cost = Math.max(cost, range - roundScentDistance(Math.max(0, range - cost) / 2));
    else cost += roundScentDistance(policy.penalty);
  }
  return cost + (1 - previous) * length;
}
/** One bounded, two-parity Dijkstra per observer. PF2e diagonals alternate 1/2 squares. */
export function buildScentArea(graph, origins, range, policy = {mode: "block", penalty: 10}, {maxStates = 100000} = {}) {
  if (!(range >= 0) || !Number.isFinite(range)) throw Error("Scent needs a bounded finite range");
  range = roundScentDistance(range);
  const limit = range + 5 - EPS * 10;
  graph.stats.builds++;
  const distances = new Map(), cells = new Map(), heap = new MinHeap();
  const seed = (i, j, parity, cost) => {
    if (cost > limit || !graph.inside(i, j)) return;
    const k = `${key(i, j)},${parity}`;
    if (cost >= (distances.get(k) ?? Infinity) - EPS) return;
    distances.set(k, cost); heap.push({i, j, parity, cost});
  };
  for (const origin of origins) {
    const {i, j} = graph.cellOf(origin), center = graph.centerOf(i, j);
    const offset = Math.max(Math.abs(origin.x - center.x), Math.abs(origin.y - center.y));
    const length = origin.freeSeed ? 0 : offset / graph.size * graph.feet;
    const cost = offset < EPS ? (origin.cost ?? 0) : traverseScent(graph.segment(origin, center), origin.cost ?? 0, length, range, policy);
    seed(i, j, 0, cost);
  }
  let incomplete = false;
  while (heap.values.length) {
    const node = heap.pop(), name = `${key(node.i, node.j)},${node.parity}`;
    if (node.cost !== distances.get(name)) continue;
    if (cells.size > maxStates) {incomplete = true; break;}
    graph.stats.expansions++;
    const c = key(node.i, node.j), previous = cells.get(c) ?? [];
    previous[node.parity] = node.cost; cells.set(c, previous);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj || !graph.inside(node.i + di, node.j + dj)) continue;
      const diagonal = di !== 0 && dj !== 0, length = graph.feet * (diagonal && node.parity ? 2 : 1);
      if (node.cost + length > limit) continue;
      if (diagonal) {
        const sides = [[node.i, node.j, di, 0], [node.i, node.j, 0, dj],
          [node.i + di, node.j, 0, dj], [node.i, node.j + dj, di, 0]];
        if (sides.some(args => !Number.isFinite(traverseScent(graph.link(...args), 0, graph.feet, range, policy)))) continue;
      }
      const cost = traverseScent(graph.link(node.i, node.j, di, dj), node.cost, length, range, policy);
      seed(node.i + di, node.j + dj, diagonal ? 1 - node.parity : node.parity, cost);
    }
  }
  // Partial bounded results are not evidence that omitted cells are unreachable.
  return {graph, range, policy, cells, incomplete, states: distances.size};
}
/** Constant-sized target lookup; never starts a search. Endpoint segments are checked before caching. */
export function scentAtPoints(area, points) {
  let best = Infinity;
  for (const p of points) {
    const {i, j} = area.graph.cellOf(p), values = area.cells.get(key(i, j)); if (!values) continue;
    const center = area.graph.centerOf(i, j);
    const length = Math.max(Math.abs(p.x - center.x), Math.abs(p.y - center.y)) / area.graph.size * area.graph.feet;
    for (const cost of values) if (Number.isFinite(cost)) {
      const total = length < EPS ? cost : traverseScent(area.graph.segment(center, p), cost, length, area.range, area.policy);
      best = Math.min(best, total);
    }
  }
  const distance = roundScentDistance(best);
  return {reachable: area.incomplete ? null : distance <= area.range, cost: Number.isFinite(distance) ? distance : null};
}
