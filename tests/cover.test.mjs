import {test} from "node:test";
import assert from "node:assert/strict";
import {evaluateCover, tokenPoints, wallSafeCorner, coverCollision, measureCover, attackCoverHook,
  targetRayEnd, adjustCoverDC, preRollCover, coverStatisticView, marginPoint, coverMargin} from "../scripts/cover.mjs";

const origins = [0, 1, 2, 3].map(corner => ({x: corner, corner}));
const targets = [0, 1, 2, 3, 4].map(x => ({x}));
for (const [visible, expected] of ["Blocked line of sight", "Greater cover", "Standard cover", "Lesser cover", "No cover", "No cover"].entries()) {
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
        assert.equal(a.elevation, 10); assert.ok(b.elevation >= 10 && b.elevation <= 20);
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
      this.updates.push(data); if (Object.hasOwn(data, "flavor")) this.flavor = data.flavor;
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
  assert.ok(m.flavor.startsWith("<h4>Attack</h4>")); assert.doesNotMatch(m.flavor, /Five-point|target points/);
  assert.equal(m.flags.pf2e.context, originalContext);
  assert.equal(m.flags["multi-point-token-vision"].cover.target, "Scene.scene.Token.500");
  assert.deepEqual(Object.keys(m.updates[0]).sort(), ["flags.multi-point-token-vision.cover"]);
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
  assert.equal(m.flags["multi-point-token-vision"].cover.status, "unavailable");
});

test("target point exactly touching a wall counts from its visible side; intervening wall remains blocked", () => {
  const attacker = token(250), target = token(0);
  attacker.center.y = -150; target.center.y = 0;
  target.w = target.h = 200;
  let wallY = 0;
  const backend = {testCollision(a, b) {
    return (a.y < wallY && b.y >= wallY) || (b.y < wallY && a.y >= wallY);
  }};
  const result = measureCover(attacker, target, {generation: 13, backend});
  assert.equal(result.visible, 3); assert.equal(result.category, "Lesser cover"); assert.equal(result.bonus, 1);
  wallY = -20;
  assert.equal(measureCover(attacker, target, {generation: 13, backend}).visible, 2);
  const end = targetRayEnd({x: 0, y: 0, elevation: 0}, {x: 100, y: 0, elevation: 10});
  assert.equal(end.x, 99); assert.equal(end.elevation, 9.9);
});
function ac(value = 15, existing = 0) {
  return {slug: "ac", value, statistic: {modifiers: existing ? [{type: "circumstance", enabled: true, modifier: existing}] : []}};
}
for (const [visible, bonus] of [[3, 1], [2, 2], [1, 4], [4, 0], [0, 0]]) {
  test(`${visible}/5 applies +${bonus} to this attack AC, without changing actor/statistic`, () => {
    const dc = ac(), before = JSON.stringify(dc);
    const adjusted = adjustCoverDC(dc, {status: "calculated", visible}, true);
    assert.equal(adjusted.dc.value, 15 + bonus); assert.equal(adjusted.application.added, bonus);
    assert.equal(JSON.stringify(dc), before);
  });
}
test("lesser, standard, greater and other AC circumstance bonuses replace rather than stack", () => {
  assert.equal(adjustCoverDC(ac(17, 2), {status: "calculated", visible: 1}, true).dc.value, 19);
  assert.equal(adjustCoverDC(ac(19, 4), {status: "calculated", visible: 3}, true).dc.value, 19);
  assert.equal(adjustCoverDC(ac(17, 2), {status: "calculated", visible: 3}, true).dc.value, 17);
});
test("missing AC breakdown, non-AC DC and report-only mode never guess an AC adjustment", () => {
  const result = {status: "calculated", visible: 1};
  for (const [dc, auto] of [[{slug: "ac", value: 15}, true], [{slug: "reflex", value: 15}, true], [ac(), false]]) {
    const adjusted = adjustCoverDC(dc, result, auto);
    assert.equal(adjusted.dc, dc); assert.equal(adjusted.application.mode, "report");
  }
});
test("pre-roll cover reaches native hit/critical resolution and message without a second calculation", () => {
  const target = token(500), attacker = token(100);
  let calculations = 0, nativeContext;
  const context = {type: "attack-roll", dc: ac(21)};
  const callback = () => {};
  const wrapped = preRollCover({enabled: () => true, automatic: () => true, report: assert.fail,
    resolveTokens: () => ({attacker, target}), calculate: () => {
      calculations++; return {status: "calculated", visible: 3, category: "Lesser cover", total: 5};
    }, original(check, next, event, cb) {
      nativeContext = next; assert.equal(cb, callback); assert.equal(event, null);
      assert.equal(check, "attack");
      // Native PF2e will use this adjusted DC: total 31 would crit AC 21, but only hit AC 22.
      return 31 - next.dc.value >= 10 ? "criticalSuccess" : "success";
    }});
  assert.equal(wrapped("attack", context, null, callback), "success");
  assert.equal(context.dc.value, 21); assert.equal(nativeContext.dc.value, 22);
  const m = message(); m.flags.pf2e.context = {...nativeContext};
  attackCoverHook({enabled: () => true, resolveTokens: assert.fail, calculate: assert.fail, report: assert.fail})(m);
  assert.equal(calculations, 1); assert.doesNotMatch(m.flavor, /Five-point|target points/);
  assert.doesNotMatch(m.flavor, /AC 21|AC 22/); // Do not disclose the target's hidden total AC in our note.
});
test("pre-roll wrapper leaves rerolls, non-attacks, disabled calculations and unresolved targets alone", () => {
  for (const context of [{type: "attack-roll", isReroll: true}, {type: "skill-check"}]) {
    const wrapped = preRollCover({enabled: () => true, automatic: assert.fail, resolveTokens: assert.fail,
      calculate: assert.fail, report: assert.fail, original: (_check, next) => next});
    assert.equal(wrapped({}, context), context);
  }
  const context = {type: "attack-roll", dc: ac()};
  const disabled = preRollCover({enabled: () => false, original: (_check, next) => next});
  assert.equal(disabled({}, context), context);
  const noTarget = preRollCover({enabled: () => true, resolveTokens: () => null, original: (_check, next) => next});
  assert.equal(noTarget({}, context), context);
});

class NativeModifierFixture {
  constructor(data) { Object.assign(this, {enabled: true}, data); }
  clone() { return new NativeModifierFixture({...this}); }
}
class NativeDCFixture {
  constructor(modifiers = []) { this.modifiers = modifiers; this.parent = {slug: "ac"}; }
}
const makeModifier = data => new NativeModifierFixture(data);
// Uses the native renderer's documented/source-reviewed decision: instanceof plus enabled circumstances.
function nativeBreakdown(dc) {
  const circumstances = dc.statistic instanceof NativeDCFixture
    ? dc.statistic.modifiers.filter(m => m.enabled && m.type === "circumstance") : [];
  return {base: dc.value - circumstances.reduce((sum, m) => sum + m.modifier, 0), adjusted: dc.value,
    tooltip: circumstances.map(m => `${m.label}: +${m.modifier}`)};
}
test("native AC presentation shows base 15, adjusted 17 and Cover +2 using a native-class view", () => {
  const statistic = new NativeDCFixture();
  const result = adjustCoverDC({slug: "ac", value: 15, statistic}, {status: "calculated", visible: 2}, true, makeModifier);
  assert.ok(result.dc.statistic instanceof NativeDCFixture);
  assert.notEqual(result.dc.statistic, statistic);
  assert.deepEqual(nativeBreakdown(result.dc), {base: 15, adjusted: 17, tooltip: ["Cover: +2"]});
  assert.deepEqual(statistic.modifiers, []);
});
test("upgraded cover tooltip displays full +4, not a stacked bonus or incremental +2", () => {
  const oldCover = makeModifier({label: "Cover", type: "circumstance", modifier: 2});
  const statistic = new NativeDCFixture([oldCover]);
  const result = adjustCoverDC({slug: "ac", value: 17, statistic}, {status: "calculated", visible: 1}, true, makeModifier);
  assert.deepEqual(nativeBreakdown(result.dc), {base: 15, adjusted: 19, tooltip: ["Cover: +4"]});
  assert.equal(result.application.added, 2);
  assert.equal(oldCover.enabled, true); assert.equal(statistic.modifiers.length, 1);
});
test("equal or stronger existing cover does not add a duplicate tooltip entry", () => {
  const statistic = new NativeDCFixture([makeModifier({label: "Cover", type: "circumstance", modifier: 4})]);
  const result = adjustCoverDC({slug: "ac", value: 19, statistic}, {status: "calculated", visible: 2}, true, makeModifier);
  assert.equal(result.dc.statistic, statistic);
  assert.deepEqual(nativeBreakdown(result.dc), {base: 15, adjusted: 19, tooltip: ["Cover: +4"]});
});
test("native breakdown preserves penalties and unrelated modifiers without mutating their state", () => {
  const penalty = makeModifier({label: "Off-guard", type: "circumstance", modifier: -2});
  const status = makeModifier({label: "Status", type: "status", modifier: 1});
  const statistic = new NativeDCFixture([penalty, status]);
  const view = coverStatisticView(statistic, 1, makeModifier);
  assert.equal(view.modifiers[0], penalty); assert.equal(view.modifiers[1], status);
  assert.equal(penalty.enabled, true); assert.equal(status.enabled, true);
  assert.equal(statistic.modifiers.length, 2);
  assert.equal(view.modifiers.at(-1).label, "Cover");
});

for (const generation of [13, 14]) {
  test(`v${generation}: relaxed cover removes shared-wall edge cover in both medium/giant directions`, () => {
    const pc = token(350), giant = token(100);
    pc.center.y = -50; giant.center.y = -100; giant.w = giant.h = 200;
    const before = JSON.stringify({pc, giant});
    // Both footprints end at y=0. A small wall alignment intrusion clips their inset bottom samples.
    const wallY = -10;
    const backend = {testCollision(a, b) {
      return (a.y < wallY && b.y >= wallY) || (b.y < wallY && a.y >= wallY);
    }};
    for (const [attacker, target] of [[pc, giant], [giant, pc]]) {
      const options = {generation, backend, level: attacker.vision.level, gridSize: 100};
      const strict = measureCover(attacker, target, {...options, marginPercent:0});
      const relaxed = measureCover(attacker, target, {...options, mode: "relaxed"});
      assert.equal(strict.visible, 3); assert.equal(strict.calculationMode, "margin");
      assert.equal(relaxed.visible, 5); assert.equal(relaxed.category, "No cover");
      assert.equal(relaxed.marginPixels, 10); assert.equal(relaxed.baselineVisible, 3);
    }
    assert.equal(JSON.stringify({pc, giant}), before);
  });
  test(`v${generation}: relaxed sampling cannot jump across an intervening full wall`, () => {
    const pc = token(350), giant = token(100); giant.w = giant.h = 200;
    const backend = {testCollision(a, b) {
      return (a.x < 250 && b.x >= 250) || (b.x < 250 && a.x >= 250);
    }};
    for (const [attacker, target] of [[pc, giant], [giant, pc]]) {
      const result = measureCover(attacker, target, {generation, backend, level: attacker.vision.level, mode: "relaxed", gridSize: 100});
      assert.equal(result.visible, 0); assert.equal(result.category, "Blocked line of sight");
    }
  });
}
test("Levels opaque floor remains blocked in relaxed mode, with original height context", () => {
  const attacker = token(100, 10), target = token(500, 20);
  const levels = {testCollision(a, b) {
    return (a.z < 15 && b.z > 15) || (b.z < 15 && a.z > 15) ? {x: 300, z: 15} : false;
  }};
  const result = measureCover(attacker, target, {generation: 13, levels, mode: "relaxed", gridSize: 100});
  assert.equal(result.visible, 0);
});
test("relaxed points stay inside footprints, preserve height, and use a bounded grid margin", () => {
  const t = token(100);
  const point = marginPoint({x: 54, y: 146, elevation: 7, corner: 3}, t, -1000, 1000);
  assert.deepEqual(point, {x: 51, y: 149, elevation: 7, corner: 3});
  assert.equal(coverMargin(t, t, 100), 10);
  assert.equal(coverMargin(t, t, 1000), 10);
  const large = {...t, w: 500, h: 500};
  assert.equal(coverMargin(large, large, 1000), 20);
  assert.equal(coverMargin(t, t, 1), 2);
});
test("relaxed margin keeps five distinct target samples even on tiny footprints", () => {
  for (const size of [1, 10, 25, 100]) {
    const t = {...token(100), w: size, h: size};
    const geometry = tokenPoints(t), margin = coverMargin(t, t, 100, 300);
    for (const [sx, sy] of [[1, 0], [0, -1], [-1, -1]]) {
      const length = Math.hypot(sx, sy);
      const samples = [geometry.center, ...geometry.corners].map(p => marginPoint(p, t, sx * margin / length, sy * margin / length));
      assert.equal(new Set(samples.map(p => `${p.x},${p.y}`)).size, 5);
    }
  }
});
test("relaxed mode does not merge points visible from different corners or offset trials", () => {
  const attacker = token(100), target = token(500);
  const points = tokenPoints(target), samples = [points.center, ...points.corners];
  const backend = {testCollision(a, b) {
    if (b.x < 200) return false; // Attacker-corner safety rays stay clear.
    const nearest = samples.map((p, index) => ({index, distance: Math.hypot(p.x - b.x, p.y - b.y)}))
      .sort((p, q) => p.distance - q.distance)[0].index;
    return a.y < 100 ? nearest >= 3 : nearest < 3;
  }};
  const result = measureCover(attacker, target, {generation: 13, backend, mode: "relaxed", gridSize: 100});
  assert.equal(result.visible, 3); assert.equal(result.category, "Lesser cover");
});
test("obsolete mode inputs do not affect clear results or the bounded baseline ray count", () => {
  const attacker = token(100), target = token(500);
  for (const mode of [undefined, "strict", "unknown"]) {
    let count = 0;
    const result = measureCover(attacker, target, {generation: 13, mode,
      backend: {testCollision() { count++; return false; }}});
    assert.equal(result.calculationMode, "margin"); assert.equal(result.visible, 5); assert.equal(count, 92);
  }
});

test('GM margin strength applies immediately, preserves the default, and zero matches strict sampling', () => {
  const pc = token(350), giant = token(100); pc.center.y = -50; giant.center.y = -100; giant.w = giant.h = 200;
  const backend = {testCollision(a, b) {return (a.y < -20 && b.y >= -20) || (b.y < -20 && a.y >= -20);}};
  const options = {generation: 14, backend, level: pc.vision.level, gridSize: 100, mode: 'relaxed'};
  const defaultResult = measureCover(pc, giant, options);
  assert.equal(defaultResult.marginPixels, 10); assert.equal(defaultResult.visible, 3);
  const increased = measureCover(pc, giant, {...options, marginPercent: 200});
  assert.equal(increased.marginPixels, 20); assert.equal(increased.visible, 5);
  const zero = measureCover(pc, giant, {...options, marginPercent: 0});
  assert.equal(zero.marginPixels, 0); assert.equal(zero.visible, measureCover(pc, giant, {...options, marginPercent:0}).visible);
  assert.equal(coverMargin(pc, giant, 100, 50), 5);
  assert.equal(coverMargin(pc, giant, 100, 300), 25, 'footprint safety cap remains active');
  assert.equal(coverMargin(pc, giant, 100, NaN), 10);
  assert.equal(measureCover(pc, giant, {...options, mode: 'strict', marginPercent: 300}).visible, 5,'obsolete mode values cannot disable the margin');
});

test("runtime wires Stealth and attacks to the same mode-aware cover service", async () => {
  const source = await (await import("node:fs/promises")).readFile(new URL("../scripts/main.mjs", import.meta.url), "utf8");
  assert.match(source, /const calculateCover = .*threeDEnabled\(\).*geometry3D\.cover\(attacker, target\).*planarCover\(attacker, target\)/);
  assert.match(source, /calculate: calculateCover/);
  assert.match(source, /installStealth\(\{calculateCover\}\)/);
  assert.doesNotMatch(source, /calculate: attackCover/);
});
