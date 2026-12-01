import {performance} from 'node:perf_hooks';
import {writeFile, mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {Geometry3DSystem} from './vision-3d.mjs';
const token = (id, x, y, active = false) => {
  const actor = {system: {traits: {size: {value: 'med'}}}}, document = {id, uuid: id, actor, elevation: 0, parent: {id: 'scene'}};
  const object = {document, actor, center: {x, y}, w: 100, h: 100, vision: {active}}; document.object = object; return object;
};
const walls = Array.from({length: 18}, (_, i) => ({c: [200 + i % 6 * 120, i % 3 * 180 - 100, 200 + i % 6 * 120, i % 3 * 180 + 30], sight: 20,
  flags: {'wall-height': {bottom: 0, top: 2 + i % 3 * 4}}}));
const canvas = {grid: {size: 100, distance: 5, isSquare: true}, dimensions: {distancePixels: 20}, walls: {quadtree: {getObjects: r => walls.filter(w =>
  w.c[0] >= r.x && w.c[0] <= r.x + r.width && w.c[3] >= r.y && w.c[1] <= r.y + r.height)}}};
const simulate = reference => {
  const tokens = [token('a', 50.3, 50.7, true), token('b', 50.2, 450.4, true), ...Array.from({length: 8}, (_, i) => token('t' + i, 350 + i % 4 * 130, 40 + Math.floor(i / 4) * 200))];
  const engine = new Geometry3DSystem({canvasOf: () => canvas, settings: () => false});
  if (reference) {const blocked = engine.blocked; engine.blocked = function(a, b, observer, profile, type) {return blocked.call(this, a, b, observer, profile, type);};}
  engine.prepareChanged(tokens); const startRays = engine.stats.rays, startQueries = engine.stats.queries, snapshots = []; let milliseconds = 0;
  for (let frame = 0; frame < 24; frame++) {
    const changed = frame % 2 ? tokens[0] : tokens[2]; changed.center.x += 3.37; changed.center.y += .31;
    const start = performance.now();
    if (reference) {engine.invalidate(); engine.prepareChanged(tokens);} else engine.prepareChanged(tokens, changed);
    milliseconds += performance.now() - start;
    snapshots.push([...engine.native].sort(([a], [b]) => a.localeCompare(b)).map(([pair, entry]) => [pair, [...entry.hits].sort()]));
  }
  return {milliseconds, rays: engine.stats.rays - startRays, spatialQueries: engine.stats.queries - startQueries, snapshots};
};
const reference = [], optimized = [];
for (let run = 0; run < 3; run++) {const a = simulate(true), b = simulate(false); assert.deepEqual(a.snapshots, b.snapshots); reference.push(a); optimized.push(b);}
const middle = runs => {runs.sort((a, b) => a.milliseconds - b.milliseconds); const {snapshots, ...metrics} = runs[1]; return metrics;};
const result = {description: 'Synthetic 24 fractional-position animation steps, 2 vision observers, 8 targets, 18 finite-height walls; median of 3. All pair/sample visibility sets must match. Reference refreshes every pair with per-ray spatial queries; optimized refreshes affected pairs with batched spatial queries. Not browser FPS.',
  reference: middle(reference), optimized: middle(optimized)};
await mkdir(new URL('../dist/', import.meta.url), {recursive: true});
await writeFile(new URL('../dist/geometry-3d-motion-benchmark.json', import.meta.url), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
