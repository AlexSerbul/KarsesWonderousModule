import {test} from "node:test";
import assert from "node:assert/strict";
import {evaluateCover, tokenPoints, wallSafeCorner, coverCollision, measureCover, attackCoverHook} from "../scripts/cover.mjs";

const origins = [0, 1, 2, 3].map(corner => ({x: corner, corner}));
const targets = [0, 1, 2, 3, 4].map(x => ({x}));
for (const [visible, expected] of ["Blocked line of sight", "Lesser cover", "Cover", "Lesser cover", "No cover", "No cover"].entries()) {
  test(`${visible}/5 visible points maps to ${expected}`, () => {
    let rays = 0;
    const result = evaluateCover(origins, targets, (_a, b) => { rays++; return b.x >= visible; });
    assert.equal(result.category, expected); assert.equal(result.visible, visible);
    assert.equal(rays, 20);
  });
}
test("choose one best attacker corner; do not merge visibility from different corners", () => {
  const result = evaluateCover(origins, targets, (a, b) => a.corner === 0 ? b.x >= 3 : b.x < 3);
  assert.equal(result.visible, 3); assert.equal(result.bestCorner, 0); assert.equal(result.category, "Lesser cover");
  assert.equal(evaluateCover([], targets, () => false).status, "unavailable");
});
const token = (x, elevation = 10) => ({center: {x, y: 100}, w: 100, h: 100, losHeight: elevation,
  document: {uuid: `Scene.scene.Token.${x}`, elevation, level: "ground"}, vision: {level: {id: "ground"}}});
test("target geometry has exactly a center and four inset corners", () => {
  const points = tokenPoints(token(100));
  assert.deepEqual(points.center, {x: 100, y: 100, elevation: 10});
  assert.deepEqual(points.corners[0], {x: 54, y: 54, elevation: 10, corner: 0});
  assert.equal(points.corners.length, 4);
});
test("attacker origin relocation rejects wall-crossing corners", () => {
  const a = tokenPoints(token(100));
  const blocked = (p, q) => (p.x < 120 && q.x >= 120) || (q.x < 120 && p.x >= 120);
  assert.equal(wallSafeCorner(a.center, a.corners[0], blocked), true);
  assert.equal(wallSafeCorner(a.center, a.corners[1], blocked), false);
});
for (const generation of [13, 14]) {
  test(`v${generation}: cover uses bounded wall rays and keeps token data unchanged`, () => {
    const attacker = token(100), target = token(500, 20);
    const before = JSON.stringify({attacker, target});
    let rays = 0;
    const result = measureCover(attacker, target, {generation, level: attacker.vision.level,
      backend: {testCollision(a, b, config) {
        rays++;
        assert.equal(config.type, "sight"); assert.equal(config.useThreshold, false);
        assert.equal("level" in config, generation === 14);
        assert.equal(a.elevation, 10); assert.ok([10, 20].includes(b.elevation));
        return false;
      }}});
    assert.equal(result.visible, 5); assert.equal(result.counts.length, 4);
    assert.equal(rays, 92); assert.equal(JSON.stringify({attacker, target}), before);
  });
}
test("Levels rays use explicit corner XY and token heights, preserving collision rejection", () => {
  const attacker = token(100), target = token(500, 20);
  const calls = [];
  const blocked = coverCollision({attacker, target, generation: 13, levels: {testCollision(a, b, type, opts) {
    calls.push({a, b, type, opts}); return {x: 300};
  }}});
  assert.equal(blocked({x: 146, y: 54, elevation: 10}, {x: 500, y: 100, elevation: 20}), true);
  assert.deepEqual(calls[0].a, {x: 146, y: 54, z: 10});
  assert.deepEqual(calls[0].b, {x: 500, y: 100, z: 20});
  assert.equal(calls[0].opts.source, attacker); assert.equal(calls[0].opts.target, target);
  assert.throws(() => coverCollision({attacker, target, generation: 13, levels: {}}));
});
test("v14 cross-level calculation reports unavailable without casting rays", () => {
  const a = token(100), t = token(500); t.document.level = "upstairs";
  assert.equal(measureCover(a, t, {generation: 14}).status, "unavailable");
});
function message(type = "attack-roll") {
  return {flags: {pf2e: {context: {type, origin: {token: "attacker"}, target: {token: "target"}}}},
    flavor: "<h4>Attack</h4>", updates: [], updateSource(data) {
      this.updates.push(data); this.flavor = data.flavor;
      this.flags["multi-point-token-vision"] = {cover: data["flags.multi-point-token-vision.cover"]};
    }};
}
test("attack message gets one stored cover snapshot, preserving roll flags and flavor", () => {
  const m = message(), originalContext = m.flags.pf2e.context;
  let calculations = 0;
  const hook = attackCoverHook({enabled: () => true, resolveTokens: () => ({attacker: token(100), target: token(500)}),
    calculate: () => { calculations++; return {status: "calculated", category: "Cover", visible: 2, total: 5}; },
    report: assert.fail});
  hook(m); hook(m);
  assert.equal(calculations, 1); assert.equal(m.updates.length, 1);
  assert.ok(m.flavor.startsWith("<h4>Attack</h4>")); assert.match(m.flavor, /2\/5/);
  assert.equal(m.flags.pf2e.context, originalContext);
  assert.equal(m.flags["multi-point-token-vision"].cover.target, "Scene.scene.Token.500");
  assert.deepEqual(Object.keys(m.updates[0]).sort(), ["flags.multi-point-token-vision.cover", "flavor"]);
});
test("non-attacks, disabled setting, and missing roll target do not calculate", () => {
  let enabled = true, pair = {attacker: token(100), target: token(500)};
  const hook = attackCoverHook({enabled: () => enabled, resolveTokens: () => pair,
    calculate: assert.fail, report: assert.fail});
  for (const type of ["damage-roll", "saving-throw", "perception-check", "skill-check"]) hook(message(type));
  enabled = false; hook(message()); enabled = true; pair = null; hook(message());
});
test("collision failure reports unavailable, never cancels the attack or claims no cover", () => {
  const m = message(), errors = [];
  const hook = attackCoverHook({enabled: () => true, resolveTokens: () => ({attacker: token(100), target: token(500)}),
    calculate: () => { throw Error("geometry unavailable"); }, report: e => errors.push(e)});
  assert.equal(hook(m), undefined); assert.equal(errors.length, 1);
  assert.equal(m.flags["multi-point-token-vision"].cover.status, "unavailable");
  assert.match(m.flavor, /Not calculated/);
});
