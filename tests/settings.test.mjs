import {test} from "node:test";
import assert from "node:assert/strict";
import {registerWorldSettings, getCoverRules, DEFAULT_COVER_RULES, COVER_TYPES} from "../scripts/settings.mjs";
import {evaluateCover, adjustCoverDC} from "../scripts/cover.mjs";
import {refreshWorldVision} from "../scripts/main.mjs";

for (const isGM of [true, false]) {
  test(`${isGM ? "GM" : "player"}: every setting is world-scoped, restricted, and only shown to a GM`, () => {
    const entries = [];
    registerWorldSettings({register: (id, key, config) => entries.push({id, key, config})}, isGM, () => {});
    assert.equal(entries.length, 28);
    for (const entry of entries) {
      assert.equal(entry.id, "multi-point-token-vision");
      assert.equal(entry.config.scope, "world"); assert.equal(entry.config.restricted, true);
      assert.equal(entry.config.config, isGM);
      assert.equal(/enabled-.*player|cover-enabled-/.test(entry.key), false);
    }
    assert.ok(entries.some(e => e.key === "visionEnabled" && e.config.default === true));
    assert.ok(entries.some(e => e.key === "coverEnabled" && e.config.default === true));
    const mode = entries.find(e => e.key === "coverMode").config;
    assert.equal(mode.default, "strict");
    assert.deepEqual(mode.choices, {strict: "Strict cover", relaxed: "Relaxed cover"});
    for (let count = 0; count <= 5; count++) {
      const config = entries.find(e => e.key === `coverPoints${count}`).config;
      assert.equal(config.default, DEFAULT_COVER_RULES[count]);
      assert.equal(config.type, String);
      assert.deepEqual(Object.keys(config.choices), Object.keys(COVER_TYPES));
    }
  });
}
test("GM dropdown changes alter both the category and non-stacking AC bonus", () => {
  const stored = new Map(DEFAULT_COVER_RULES.map((rule, n) => [`coverPoints${n}`, rule]));
  const settings = {get: (_id, key) => stored.get(key)};
  const origins = [{corner: 0}], targets = [0, 1, 2, 3, 4];
  const run = () => evaluateCover(origins, targets, (_a, point) => point >= 3, getCoverRules(settings));
  assert.equal(run().category, "Lesser cover");
  stored.set("coverPoints3", "greater");
  const result = run();
  assert.equal(result.category, "Greater cover"); assert.equal(result.bonus, 4);
  const dc = {slug: "ac", value: 17, statistic: {modifiers: [{enabled: true, type: "circumstance", modifier: 2}]}};
  assert.equal(adjustCoverDC(dc, result, true).dc.value, 19);
  stored.set("coverPoints3", "none"); assert.equal(run().bonus, 0);
  assert.equal(adjustCoverDC(dc, run(), true).dc.value, 17);
  stored.set("coverPoints3", "blocked"); assert.equal(run().category, "Blocked line of sight");
});
test("every visible-point count honors its own dropdown; invalid values use its safe default", () => {
  const origins = [{corner: 0}], targets = [0, 1, 2, 3, 4];
  const custom = ["none", "none", "greater", "standard", "lesser", "blocked"];
  for (let count = 0; count <= 5; count++) {
    const result = evaluateCover(origins, targets, (_a, point) => point >= count, custom);
    assert.equal(result.coverType, custom[count]); assert.equal(result.bonus, COVER_TYPES[custom[count]].bonus);
  }
  assert.deepEqual(getCoverRules({get: () => "invalid"}), [...DEFAULT_COVER_RULES]);
});
test("world vision toggle removes corners immediately and requests native refresh on any client", () => {
  const calls = [];
  globalThis.canvas = {ready: true,
    effects: {visionSources: new Map([["parent", {_mpvChildren: [{}], clearCorners: () => calls.push("clear")} ]])},
    perception: {update: flags => calls.push(flags)}};
  try {
    refreshWorldVision(false);
    assert.equal(calls[0], "clear"); assert.equal(calls[1].initializeVision, true);
    calls.length = 0; refreshWorldVision(true);
    assert.equal(calls.length, 1); assert.equal(calls[0].refreshVision, true);
    canvas.ready = false; calls.length = 0; refreshWorldVision(false); assert.equal(calls.length, 0);
  } finally { delete globalThis.canvas; }
});
