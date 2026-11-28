import {test} from "node:test";
import assert from "node:assert/strict";
import {corners, safeOrigin, install, supportFor} from "../scripts/main.mjs";

const level = {id: "ground"};
const open = {testCollision: () => false};
const collection = new Map();
class NativeSource {
  constructor({object, sourceId}) { this.object = object; this.sourceId = sourceId; this.data = {}; this.blinded = {}; this.suppression = {}; }
  get x() { return this.data.x; }
  get y() { return this.data.y; }
  get elevation() { return this.data.elevation; }
  get level() { return level; }
  get active() { return collection.get(this.sourceId) === this && !this.data.disabled && !Object.values(this.suppression).some(Boolean); }
  initialize(data) { this.data = {...this.data, ...data}; return this; }
  add() { collection.set(this.sourceId, this); }
  remove() { collection.delete(this.sourceId); }
  destroy() { this.remove(); this.destroyed = true; }
}
function fixture(generation = 14) {
  collection.clear();
  let enabled = true, backend = open;
  const errors = [];
  class V13Source extends NativeSource { get level() { return undefined; } }
  const Class = install({Base: generation === 13 ? V13Source : NativeSource, generation, enabled: () => enabled, backend: () => backend,
    clone: structuredClone, report: e => errors.push(e)});
  const token = {w: 100, h: 100, isPreview: false};
  const source = new Class({object: token, sourceId: "token-A"});
  token.vision = source;
  source.initialize({x: 100, y: 100, elevation: 20, radius: 300, visionMode: "darkvision", angle: 90});
  source.add();
  return {source, token, errors, setEnabled: v => enabled = v, setBackend: v => backend = v};
}
test("inset corners scale with footprint, with safe minimum size", () => {
  assert.deepEqual(corners({x: 100, y: 100, elevation: 20}, {w: 100, h: 100})[0], {x: 54, y: 54, elevation: 20});
  assert.equal(corners({x: 0, y: 0}, {w: 4, h: 4}).length, 0);
});
test("solid wall separates center from two corners; no unchecked fallback", () => {
  const f = fixture();
  f.setBackend({testCollision(a, b) { return (a.x < 120 && b.x >= 120) || (b.x < 120 && a.x >= 120); }});
  f.source.syncCorners();
  assert.equal(collection.size, 3);
  for (const child of f.source._mpvChildren) assert.ok(child.x < 120);
  assert.equal(safeOrigin(f.source, {x: 80, y: 80}, null), false);
});
test("reverse-facing and endpoint-margin collisions reject origins", () => {
  const f = fixture();
  assert.equal(safeOrigin(f.source, {x: 146, y: 146}, {testCollision: a => a.x > 100}), false);
  assert.equal(safeOrigin(f.source, {x: 146, y: 146}, {testCollision: (a, b) => b.x === 147}), false);
});
test("native center remains, child data and state follow updates, children never recurse", () => {
  const f = fixture();
  assert.equal(collection.size, 5);
  assert.equal(collection.get("token-A"), f.source);
  f.source.initialize({x: 300, elevation: 50, radius: 60, visionMode: "basic", angle: 180});
  for (const child of f.source._mpvChildren) {
    assert.equal(child.data.radius, 60);
    assert.equal(child.data.elevation, 50);
    assert.equal(child.data.visionMode, "basic");
    assert.equal(child.data.angle, 180);
    assert.equal(child.blinded, f.source.blinded);
    assert.equal(child.suppression, f.source.suppression);
    assert.ok(child.x > 250);
    assert.equal(child._mpvChildren, undefined);
  }
});
test("disable, preview, suppression, remove, and destroy clean up", () => {
  const f = fixture();
  f.setEnabled(false); f.source.syncCorners(); assert.equal(collection.size, 1);
  f.setEnabled(true); f.source.syncCorners(); assert.equal(collection.size, 5);
  f.token.isPreview = true; f.source.syncCorners(); assert.equal(collection.size, 1);
  f.token.isPreview = false; f.source.syncCorners();
  f.source.suppression.test = true; f.source.syncCorners(); assert.equal(collection.size, 1);
  delete f.source.suppression.test; f.source.syncCorners();
  const children = [...f.source._mpvChildren];
  f.source.remove(); assert.equal(collection.size, 0);
  assert.ok(children.every(c => c.destroyed));
  f.source.add(); assert.equal(collection.size, 5);
  f.source.destroy(); assert.equal(collection.size, 0);
});
test("backend error fails closed while keeping native center", () => {
  const f = fixture();
  f.setBackend({testCollision() { throw Error("unavailable geometry"); }});
  f.source.syncCorners();
  assert.equal(collection.size, 1);
  assert.equal(f.errors.length, 1);
});
test("shared-fog synthetic source does not acquire corners", () => {
  const f = fixture();
  f.token.vision = {};
  f.source.syncCorners();
  assert.equal(collection.size, 1);
});
test("center on an opaque wall rejects all corners", () => {
  const f = fixture();
  f.setBackend({testCollision(a, b) { return (a.x < 100 && b.x >= 100) || (b.x < 100 && a.x >= 100); }});
  f.source.syncCorners();
  assert.equal(collection.size, 1);
});
test("v13 collision configuration needs no core level or v14 segment options", () => {
  const source = {x: 100, y: 100, elevation: 20, get level() { throw Error("v13 has no core levels"); }};
  let calls = 0;
  const backend = {testCollision(a, b, config) {
    assert.equal(config.type, "sight");
    assert.equal(config.mode, "any");
    assert.equal(config.useThreshold, false);
    for (const key of ["level", "tMin", "tMax"]) assert.equal(key in config, false);
    assert.equal(a.elevation, 20); assert.equal(b.elevation, 20);
    calls++;
    return false;
  }};
  assert.equal(safeOrigin(source, {x: 146, y: 146, elevation: 20}, backend, 13), true);
  assert.ok(calls >= 10);
  assert.equal(safeOrigin({x: 100, y: 100}, {x: 146, y: 146}, open, 14), false);
});
test("v13 corners remain wall-checked and follow movement, senses, and cleanup", () => {
  const f = fixture(13);
  assert.equal(collection.size, 5);
  f.setBackend({testCollision(a, b) { return (a.x < 120 && b.x >= 120) || (b.x < 120 && a.x >= 120); }});
  f.source.syncCorners(); assert.equal(collection.size, 3);
  f.setBackend(open);
  f.source.initialize({x: 300, visionMode: "basic", radius: 50});
  assert.equal(collection.size, 5);
  for (const child of f.source._mpvChildren) {
    assert.ok(child.x > 250); assert.equal(child.data.radius, 50);
    assert.equal(child.data.visionMode, "basic"); assert.equal(child.blinded, f.source.blinded);
  }
  f.setEnabled(false); f.source.syncCorners(); assert.equal(collection.size, 1);
  f.setEnabled(true); f.source.syncCorners(); assert.equal(collection.size, 5);
  f.source.destroy(); assert.equal(collection.size, 0);
  assert.equal(f.errors.length, 0);
});
test("only the two intended Foundry builds select their corresponding PF2e target", () => {
  assert.equal(supportFor({generation: 13, build: 351}).supported, true);
  assert.equal(supportFor({generation: 13, build: 351}).systemVersion, "7.12.2");
  assert.equal(supportFor({generation: 14, build: 370}).systemVersion, "8.7.1");
  for (const [generation, build] of [[12, 351], [13, 350], [14, 369], [15, 370]]) {
    assert.equal(supportFor({generation, build}).supported, false);
  }
});
for (const generation of [13, 14]) {
test("setup exposes a user-qualified client checkbox and handles direct core attachment", async () => {
  const registrations = [];
  let setup;
  globalThis.Hooks = {once(name, fn) { if (name === "setup") setup = fn; }, on() {}};
  globalThis.game = {user: {id: "player-A"}, release: {generation, build: generation === 13 ? 351 : 370},
    system: {id: "pf2e", version: generation === 13 ? "7.12.2" : "8.7.1"}, settings: {
      register(namespace, key, config) { registrations.push({namespace, key, config}); }, get() { return true; }
    }};
  class Token {
    constructor() { this.w = 100; this.h = 100; }
    initializeVisionSource() {
      this.vision = new CONFIG.Canvas.visionSourceClass({object: this, sourceId: "direct"});
      this.vision.initialize({x: 50, y: 50, elevation: 0});
      collection.set(this.vision.sourceId, this.vision);
    }
  }
  class V13Source extends NativeSource { get level() { return undefined; } }
  globalThis.CONFIG = {Canvas: {visionSourceClass: generation === 13 ? V13Source : NativeSource, polygonBackends: {sight: open}}, Token: {objectClass: Token}};
  globalThis.foundry = {utils: {deepClone: structuredClone}};
  globalThis.ui = {notifications: {warn() {}}};
  await import(`../scripts/main.mjs?setup-test-${generation}`);
  setup();
  const setting = registrations[0];
  assert.equal(setting.key, "enabled-player-A");
  assert.equal(setting.config.scope, "client");
  assert.equal(setting.config.type, Boolean);
  assert.equal(setting.config.config, true);
  assert.equal(setting.config.restricted, false);
  assert.equal(setting.config.requiresReload, true);
  collection.clear();
  const token = new Token();
  token.initializeVisionSource();
  assert.equal(collection.size, 5);
  token.vision.destroy();
  game.user.id = "player-B";
  setup();
  assert.equal(registrations[1].key, "enabled-player-B");
  for (const key of ["Hooks", "game", "CONFIG", "foundry", "ui"]) delete globalThis[key];
});
}
