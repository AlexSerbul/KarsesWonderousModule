import {mkdir, writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {Geometry3DSystem} from './vision-3d.mjs';
import {wallIntersection3D} from './geometry-3d.mjs';
import {measureCover} from './cover.mjs';
const token = (id, x, y, size = 'med') => {const actor = {system: {traits: {size: {value: size}}}};
  const object = {w: size === 'huge' ? 300 : 100, h: size === 'huge' ? 300 : 100, center: {x, y}, actor};
  object.document = {id, uuid: id, actor, elevation: 0, parent: {id: 'scene'}}; object.document.object = object; return object;};
const walls = Array.from({length: 35}, (_, i) => ({c: [150 + i % 7 * 180, i % 5 * 160 - 100, 150 + i % 7 * 180, i % 5 * 160 + 25], sight: 20, move: 20,
  flags: {'wall-height': {bottom: 0, top: 2 + i % 3 * 4}}}));
const c = {grid: {size: 100, distance: 5, isSquare: true}, dimensions: {distancePixels: 20}, walls: {quadtree: {getObjects: r => walls.filter(w =>
  Math.max(w.c[0], w.c[2]) >= r.x && Math.min(w.c[0], w.c[2]) <= r.x + r.width && Math.max(w.c[1], w.c[3]) >= r.y && Math.min(w.c[1], w.c[3]) <= r.y + r.height)}}};
const observers = [token('a', 50, 50), token('b', 50, 450)], targets = Array.from({length: 20}, (_, i) => token('t' + i, 300 + i % 5 * 240, 50 + Math.floor(i / 5) * 210, i % 2 ? 'huge' : 'med'));
const pairs = observers.flatMap(a => targets.map(t => [a, t]));
const median = values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
const measurements = {};
for (const name of ['2d', '3d-exhaustive', '3d-adaptive', '3d-hierarchy']) {
  const times = []; let latest;
  for (let run = 0; run < 5; run++) {
    const engine = new Geometry3DSystem({canvasOf: () => c, settings: name => name === 'geometry3DHierarchy' && latest?.mode === '3d-hierarchy'});
    const start = performance.now(); const results = [];
    // Fixed mode closure avoids measuring settings/configuration work.
    engine.settings = setting => setting === 'geometry3DHierarchy' && name === '3d-hierarchy';
    for (const [a, t] of pairs) {
      if (name === '2d') results.push(measureCover(a, t, {generation: 13, mode: 'strict', backend: {testCollision: (from, to) => {engine.stats.rays++; return walls.some(w => wallIntersection3D(from, to, {c: w.c}) !== null);}}}).coverType);
      else results.push(engine.cover(a, t, {exhaustive: name === '3d-exhaustive'}).coverType);
    }
    times.push(performance.now() - start); latest = {milliseconds: 0, ...engine.stats, results};
    if (name !== '2d' && measurements['3d-exhaustive']) assert.deepEqual(results, measurements['3d-exhaustive'].results);
  }
  latest.milliseconds = median(times); measurements[name] = latest;
}
const engine = new Geometry3DSystem({canvasOf: () => c, settings: () => false});
for (const [a, t] of pairs) engine.cover(a, t, {exhaustive: true});
const before = {...engine.stats}, start = performance.now();
for (const [a, t] of pairs) engine.cover(a, t);
measurements['3d-warm'] = {milliseconds: performance.now() - start, newRays: engine.stats.rays - before.rays, newQueries: engine.stats.queries - before.queries, cacheHits: engine.stats.hits - before.hits};
assert.equal(measurements['3d-warm'].newRays, 0);
const report = {description: 'Synthetic 35 finite-height walls, 2 observers, 20 Medium/Huge targets; 40 attacks per pass; median of five cold runs. 2D has different geometry, so equal outcomes are required only among 3D methods.', node: process.version,
  measurements: Object.fromEntries(Object.entries(measurements).map(([name, value]) => [name, {...value, results: undefined}]))};
await mkdir(new URL('../dist/', import.meta.url), {recursive: true});
await writeFile(new URL('../dist/geometry-3d-benchmark.json', import.meta.url), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
