import {test} from "node:test";
import assert from "node:assert/strict";
import {ScentGraph, buildScentArea, scentAtPoints, traverseScent, segmentHit, roundScentDistance} from "../scripts/scent-path.mjs";
const p = (j, i = 0) => ({x: j * 5 + 2.5, y: i * 5 + 2.5});
const wall = (id, c, data = {}) => ({id, c, move: 1, door: 0, ...data});
const policy = (mode = "block", penalty = 10, ignoreAdjacent = false) => ({mode, penalty, ignoreAdjacent, adjacent: () => true});
function graph(walls = [], bounds = {x: 0, y: 0, width: 100, height: 100}) {
  return new ScentGraph({size: 5, feet: 5, bounds, queryWalls: rect => walls.filter(w =>
    Math.max(w.c[0], w.c[2]) >= rect.x && Math.min(w.c[0], w.c[2]) <= rect.x + rect.width
      && Math.max(w.c[1], w.c[3]) >= rect.y && Math.min(w.c[1], w.c[3]) <= rect.y + rect.height)});
}
test("PF2e diagonals preserve alternating parity, rather than treating each diagonal as five feet", () => {
  const area = buildScentArea(graph(), [p(0)], 40);
  for (const [squares, cost] of [[1, 5], [2, 15], [3, 20], [4, 30]]) assert.equal(scentAtPoints(area, [p(squares, squares)]).cost, cost);
  assert.equal(area.cells.get("1,1").length, 2);
});
test("solid walls block the complete partition, including its sealed scene edges", () => {
  const area = buildScentArea(graph([wall("partition", [10, 0, 10, 100])]), [p(0, 1)], 60);
  assert.equal(scentAtPoints(area, [p(3, 1)]).reachable, false);
});
test("scent takes the shortest legal grid detour around a wall instead of using direct target distance", () => {
  const walls = [wall("short", [10, 0, 10, 15])], g = graph(walls);
  assert.equal(scentAtPoints(buildScentArea(g, [p(1, 1)], 15), [p(2, 1)]).reachable, false);
  const reached = scentAtPoints(buildScentArea(g, [p(1, 1)], 25), [p(2, 1)]);
  assert.equal(reached.reachable, true); assert.equal(reached.cost, 25);
});
test("touching diagonal corners cannot leak scent through sealed walls", () => {
  const walls = [wall("a", [5, 5, 10, 5]), wall("b", [5, 5, 5, 10])];
  assert.equal(scentAtPoints(buildScentArea(graph(walls), [p(0)], 5), [p(1, 1)]).reachable, false);
  assert.equal(scentAtPoints(buildScentArea(graph(), [p(0)], 5), [p(1, 1)]).reachable, true);
  assert.ok(segmentHit(p(0), p(1, 1), {x: 5, y: 5}, {x: 10, y: 5}));
});
test("open doors pass scent; closed and locked doors block by default", () => {
  for (const ds of [0, 1, 2]) {
    const area = buildScentArea(graph([wall("door", [10, 0, 10, 100], {door: 1, ds})]), [p(1, 1)], 10);
    assert.equal(scentAtPoints(area, [p(2, 1)]).reachable, ds === 2);
  }
});
test("each crossed closed door consumes its configured fixed range penalty", () => {
  const g = graph([wall("d1", [5, 0, 5, 100], {door: 1}), wall("d2", [10, 0, 10, 100], {door: 1})]);
  const area = buildScentArea(g, [p(0)], 30, policy("penalty"));
  assert.equal(scentAtPoints(area, [p(1)]).cost, 15);
  assert.equal(scentAtPoints(area, [p(2)]).cost, 30);
  assert.equal(scentAtPoints(buildScentArea(g, [p(0)], 25, policy("penalty")), [p(2)]).reachable, false);
});
test("half-range doors consume remaining range and never decrease spent distance", () => {
  const hit = {door: true, t: .5};
  const one = traverseScent([hit], 0, 5, 30, policy("half"));
  assert.ok(one > 5 && one <= 30);
  const spent = traverseScent([hit], 32, 2, 30, policy("half"));
  assert.ok(spent >= 34);
  const twice = traverseScent([hit], one, 5, 30, policy("half")); assert.ok(twice > one);
});
test("adjacency ignores penalties only: it never bypasses blocking doors or forced-block walls", () => {
  const closed = graph([wall("door", [10, 0, 10, 100], {door: 1})]);
  for (const mode of ["penalty", "half"]) assert.equal(scentAtPoints(buildScentArea(closed, [p(1)], 5, policy(mode, 10, true)), [p(2)]).reachable, true);
  assert.equal(scentAtPoints(buildScentArea(closed, [p(1)], 5, policy("block", 10, true)), [p(2)]).reachable, false);
  const forced = graph([wall("forced", [10, 0, 10, 100], {door: 1, ds: 2, flags: {"multi-point-token-vision": {scentBlock: "block"}}})]);
  assert.equal(scentAtPoints(buildScentArea(forced, [p(1)], 30, policy("penalty", 0, true)), [p(2)]).reachable, false);
});
test("wall-level allow overrides physical blocking without changing geometry", () => {
  const w = wall("override", [10, 0, 10, 100], {flags: {"multi-point-token-vision": {scentBlock: "allow"}}});
  const before = JSON.stringify(w);
  assert.equal(scentAtPoints(buildScentArea(graph([w]), [p(1)], 5), [p(2)]).reachable, true);
  assert.equal(JSON.stringify(w), before);
});
test("off-grid coordinates stay untouched; effective distances and penalties round down to five feet", () => {
  const origin = {x: 2.63, y: 2.71}, target = {x: 33.9, y: 2.82}, before = JSON.stringify({origin, target});
  const area = buildScentArea(graph(), [origin], 30.9);
  const result = scentAtPoints(area, [target]); assert.equal(result.cost % 5, 0); assert.equal(result.reachable, true);
  assert.equal(area.range, 30); assert.equal(roundScentDistance(9.99), 5); assert.equal(roundScentDistance(10), 10);
  assert.equal(JSON.stringify({origin, target}), before);
});
test("connection caching reuses both directions; target checks never start a second area search", () => {
  const g = graph(), first = buildScentArea(g, [p(5, 5)], 20), queries = g.stats.queries;
  buildScentArea(g, [p(5, 5)], 20); assert.equal(g.stats.queries, queries);
  const builds = g.stats.builds;
  for (let n = 0; n < 100; n++) scentAtPoints(first, [p(6, 5)]);
  assert.equal(g.stats.builds, builds);
});
test("budget exhaustion is explicit unknown, not a partial permission to reveal omitted cells", () => {
  const area = buildScentArea(graph(), [p(0)], 90, policy(), {maxStates: 1});
  assert.equal(area.incomplete, true); assert.equal(scentAtPoints(area, [p(1)]).reachable, null);
});
