import {test} from "node:test";
import assert from "node:assert/strict";
import {registerWorldSettings, getCoverRules, DEFAULT_COVER_RULES, COVER_TYPES, SETTINGS_CATEGORIES, groupSettingsRows} from "../scripts/settings.mjs";
import {evaluateCover, adjustCoverDC} from "../scripts/cover.mjs";
import {refreshWorldVision} from "../scripts/main.mjs";

for (const isGM of [true, false]) {
  test(`${isGM ? "GM" : "player"}: every setting is world-scoped, restricted, and only shown to a GM`, () => {
    const entries = [];
    registerWorldSettings({register: (id, key, config) => entries.push({id, key, config})}, isGM, () => {});
    assert.equal(entries.length, 49);
    for (const entry of entries) {
      assert.equal(entry.id, "multi-point-token-vision");
      assert.equal(entry.config.scope, "world"); assert.equal(entry.config.restricted, true);
      assert.equal(entry.config.config, isGM && !entry.key.startsWith("coverPoints") && !['coverPercentageMigration','doorClick','mirrorImageEnabled'].includes(entry.key));
      assert.equal(/enabled-.*player|cover-enabled-/.test(entry.key), false);
    }
    assert.ok(entries.some(e => e.key === "visionEnabled" && e.config.default === true));
    assert.ok(entries.some(e => e.key === "singleWindowCone" && e.config.default === true));
    assert.ok(entries.some(e => e.key === "coverEnabled" && e.config.default === true));
    assert.equal(entries.some(e=>e.key==="coverMode"),false);
    assert.equal(entries.find(e => e.key === "coverMarginPercent").config.default, 100);
    assert.equal(entries.find(e => e.key === "hearingRippleDuration").config.default, 5);
    assert.equal(entries.find(e=>e.key==='hearingRippleShape').config.default,'cone');
    const origin=entries.find(e=>e.key==='hearingRippleOriginError').config;
    assert.equal(origin.default,1);assert.equal(origin.type,Number);assert.equal(origin.range,undefined,'numeric field, not a slider');
    assert.equal(entries.find(e => e.key === "seekMode").config.default, "relaxed");
    assert.equal(entries.find(e => e.key === "scentOnMovement").config.default, false);
    assert.equal(entries.find(e => e.key === "stealthUpdateOnMovement").config.default, false);
    assert.equal(entries.find(e => e.key === "detectionDebugEnabled").config.default, false);
    assert.equal(entries.find(e => e.key === "scentDoorMode").config.default, "block");
    for (let count = 0; count <= 5; count++) {
      const config = entries.find(e => e.key === `coverPercent${count * 20}`).config;
      assert.equal(config.default, DEFAULT_COVER_RULES[count]);
      assert.equal(config.type, String);
      assert.deepEqual(Object.keys(config.choices), Object.keys(COVER_TYPES));
    }
  });
}
test("settings categories cover every registered key exactly once without changing saved identifiers", () => {
  const keys = [];
  registerWorldSettings({register: (_id, key) => keys.push(key)}, true, () => {});
  const grouped = SETTINGS_CATEGORIES.flatMap(category => category.keys);
  assert.equal(new Set(grouped).size, grouped.length); assert.deepEqual([...grouped].sort(), keys.sort());
  assert.deepEqual(SETTINGS_CATEGORIES.map(category => category.label), ["Vision", "Cover", "Stealth & Detection", "Seek & Search", "Scent", "Door interactions", "Targeting Flat Checks"]);
});
test("settings grouping moves native rows once and preserves all form values and other modules' rows", () => {
  class Element {
    constructor() {this.children = []; this.parentElement = null;}
    append(child) {
      if (child.parentElement) child.parentElement.children = child.parentElement.children.filter(value => value !== child);
      this.children.push(child); child.parentElement = this;
    }
  }
  const oldDocument = globalThis.document, parent = new Element(), rows = new Map();
  for (const key of SETTINGS_CATEGORIES.flatMap(category => category.keys)) {
    const row = new Element(); row.value = key + "-saved"; parent.append(row); rows.set(key, row);
  }
  const other = new Element(); parent.append(other);
  const root = {querySelector(selector) {
    if (selector === ".kwm-settings-category") return parent.children.find(child => child.className === "kwm-settings-category");
    const name = selector.match(/\[name="multi-point-token-vision\.([^"]+)"\]/)?.[1];
    return rows.has(name) ? {closest: () => rows.get(name)} : null;
  }};
  globalThis.document = {createElement: () => new Element()};
  try {
    groupSettingsRows(root); groupSettingsRows(root);
    assert.equal(parent.children.length, 8); assert.equal(parent.children[0], other);
    assert.equal(parent.children.slice(1).flatMap(section => section.children.slice(1)).length, 49);
    for (const [key, row] of rows) assert.equal(row.value, key + "-saved");
  } finally {globalThis.document = oldDocument;}
});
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
