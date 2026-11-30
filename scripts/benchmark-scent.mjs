import {performance} from "node:perf_hooks";
import {mkdir, writeFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {ScentGraph, buildScentArea, scentAtPoints} from "./scent-path.mjs";

// Deterministic synthetic scene/index, not a claim about a live Foundry world.
const size = 100, feet = 5, width = 60, height = 60, range = 40;
const observers = [{x: 2450, y: 2450}, {x: 3450, y: 2450}, {x: 2450, y: 3450}, {x: 3450, y: 3450}];
const targets = Array.from({length: 100}, (_, n) => ({x: (20 + n % 10) * size + 50, y: (20 + Math.floor(n / 10)) * size + 50}));
const walls = [];
for (let x = 5; x < width; x += 5) for (let y = 0; y < height; y++) if (y % 7 !== 3) walls.push({id: `${x}:${y}`, move: 1,
  c: [x * size, y * size, x * size, (y + 1) * size]});
const buckets = new Map();
for (const wall of walls) {
  const [x, y, , bottom] = wall.c;
  for (let i = Math.floor(y / size); i <= Math.floor(bottom / size); i++) for (const j of [Math.floor(x / size) - 1, Math.floor(x / size)]) {
    const key = `${i},${j}`, set = buckets.get(key) ?? new Set(); set.add(wall); buckets.set(key, set);
  }
}
function makeGraph() {
  return new ScentGraph({size, feet, bounds: {x: 0, y: 0, width: width * size, height: height * size}, queryWalls: rect => {
    const result = new Set();
    for (let i = Math.floor(rect.y / size); i <= Math.floor((rect.y + rect.height) / size); i++)
      for (let j = Math.floor(rect.x / size); j <= Math.floor((rect.x + rect.width) / size); j++)
        for (const wall of buckets.get(`${i},${j}`) ?? []) result.add(wall);
    return result;
  }});
}
const policy = {mode: "block", penalty: 10};
function run(kind) {
  const graph = makeGraph(), start = performance.now(), results = [];
  if (kind === "legacy") {
    for (const observer of observers) for (const target of targets) {
      const dx = Math.abs(observer.x - target.x) / size, dy = Math.abs(observer.y - target.y) / size;
      results.push((Math.max(dx, dy) + Math.floor(Math.min(dx, dy) / 2)) * feet <= range);
    }
  } else {
    for (const observer of observers) {
      let area = kind === "cached" ? buildScentArea(graph, [observer], range, policy) : null;
      for (const target of targets) {
        if (kind === "perTarget") area = buildScentArea(graph, [observer], range, policy);
        results.push(scentAtPoints(area, [target]).reachable);
      }
    }
  }
  return {milliseconds: performance.now() - start, ...graph.stats, results};
}
// Warm JIT, then report medians; deterministic counts are more portable than timings.
for (const kind of ["legacy", "perTarget", "cached"]) run(kind);
const measurements = {};
for (const kind of ["legacy", "perTarget", "cached"]) {
  const samples = Array.from({length: 5}, () => run(kind)).sort((a, b) => a.milliseconds - b.milliseconds);
  const {results, ...stats} = samples[2]; measurements[kind] = {...stats, detections: results.filter(Boolean).length};
}
const reference = run("perTarget"), optimized = run("cached"); assert.deepEqual(optimized.results, reference.results);
const graph = makeGraph(), areas = observers.map(observer => buildScentArea(graph, [observer], range, policy));
for (let i = 0; i < observers.length; i++) for (const target of targets) scentAtPoints(areas[i], [target]);
const beforeQueries = graph.stats.queries, beforeBuilds = graph.stats.builds;
const warmStart = performance.now();
for (let repeat = 0; repeat < 100; repeat++) for (const area of areas) for (const target of targets) scentAtPoints(area, [target]);
measurements.warmCellLookups = {milliseconds: performance.now() - warmStart, lookups: 40000,
  additionalBuilds: graph.stats.builds - beforeBuilds, additionalQueries: graph.stats.queries - beforeQueries};
assert.equal(measurements.warmCellLookups.additionalBuilds, 0); assert.equal(measurements.warmCellLookups.additionalQueries, 0);
const report = {description: "Synthetic 60x60 square scene, 4 observers, 100 target cells, native-index-style buckets; median of 5 runs",
  node: process.version, walls: walls.length, observations: observers.length * targets.length, range, measurements,
  notes: ["Legacy direct distance is faster but ignores walls and can detect unreachable targets.",
    "perTarget is a wall-correct reference which repeats the bounded search for each target; cached results must match it.",
    "Warm cell lookup timings exclude event-time endpoint/filter preparation; renderer lookups are separately regression-tested with zero path/wall work."]};
const dist = new URL("../dist/", import.meta.url); await mkdir(dist, {recursive: true});
await writeFile(new URL("scent-benchmark.json", dist), JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report, null, 2));
