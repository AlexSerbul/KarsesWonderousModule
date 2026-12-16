import {geometry3D} from "../scripts/vision-3d.mjs";
import {test} from "node:test";
import assert from "node:assert/strict";
import {corners, safeOrigin, install, supportFor, missingVisionAPIs, sightFirst, levelsCornerLOS, inLevelsContext, targetVisionTests, footprintVisibilityConfig} from "../scripts/main.mjs";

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

test('one native initialize/add/final-sync cycle rebuilds corners once, with one center check per backend',()=>{
 collection.clear();let rays=0,children=0;class Counting extends NativeSource{initialize(data){super.initialize(data);if(this.object.vision!==this)children++;return this;}}
 const backend={testCollision:()=>{rays++;return false;}},Class=install({Base:Counting,enabled:()=>true,backend:()=>backend,clone:structuredClone,report:e=>{throw e;}}),token={w:100,h:100};
 const source=new Class({object:token,sourceId:'count'});token.vision=source;source.initialize({x:100,y:100,elevation:0});source.add();rays=0;children=0;
 source.initialize({x:110,y:100,elevation:0});source.add();source.syncCorners({reuse:true});
 assert.equal(children,4);assert.equal(rays,48);assert.equal(source._mpvChildren.length,4);assert.ok(source._mpvSyncStats.reused>=2);source.destroy();
});
test('reuse never hides movement, sense/data changes, environmental invalidation, or explicit wall rechecks',()=>{
 const f=fixture();let rays=0,blocked=false;const backend={testCollision:()=>{rays++;return blocked;}};f.setBackend(backend);f.source.syncCorners();const before=rays;f.source.syncCorners({reuse:true});assert.equal(rays,before);
 f.source.initialize({x:101});assert.ok(rays>before);let last=rays;f.source.data.radius++;f.source.syncCorners({reuse:true});assert.ok(rays>last);last=rays;
 geometry3D.wallEpoch++;f.source.syncCorners({reuse:true});assert.ok(rays>last);blocked=true;f.source.syncCorners();assert.equal(f.source._mpvChildren.length,0);f.source.destroy();
});
test('safety batch checks sight and movement independently and still rejects a blocked corner',()=>{
 const previous=globalThis.CONFIG;let sight=0,move=0;globalThis.CONFIG={Canvas:{polygonBackends:{move:{testCollision:(a,b)=>{move++;return b.x>140&&b.y>140;}}}}};
 try{collection.clear();const Class=install({Base:NativeSource,enabled:()=>true,backend:()=>({testCollision:()=>{sight++;return false;}}),clone:structuredClone,report:e=>{throw e;}}),token={w:100,h:100};const source=new Class({object:token,sourceId:'safety-batch'});token.vision=source;source.initialize({x:100,y:100});source.add();assert.equal(source._mpvChildren.length,3);assert.equal(sight,48);assert.ok(move>8&&move<48);source.destroy();}finally{globalThis.CONFIG=previous;}
});
test('footprint deduplication keeps every native test and distinct level/height, adding only missing positions',()=>{
 const target={center:{x:50,y:50},w:100,h:100},levels=['ground','upper',{},{}];const originals=levels.map(level=>({point:{x:50,y:50,z:10},level,los:new Map()}));
 const result=targetVisionTests({tests:originals},target);assert.equal(result.tests.length,20);for(const native of originals)assert.ok(result.tests.includes(native));
 for(const level of levels)assert.equal(result.tests.filter(t=>t.level===level).length,5);
});
test('source shape replacement and missing child registration invalidate duplicate-sync reuse',()=>{
 const f=fixture();let rays=0;f.setBackend({testCollision:()=>{rays++;return false;}});f.source.syncCorners();const before=rays;f.source.los={points:[0,0]};f.source.syncCorners({reuse:true});assert.ok(rays>before);const child=f.source._mpvChildren[0];child.remove();const last=rays;f.source.syncCorners({reuse:true});assert.ok(rays>last);assert.ok(child.active);f.source.destroy();
});
for(const generation of [13,14])test(`v${generation}: movement uses native differential updates and persistent registration, with full resets for real invalidations`,()=>{
 collection.clear();let registrations=0;const resets=[];
 class Differential extends NativeSource{
  get attached(){return collection.get(this.sourceId)===this;}
  initialize(data,options={}){if(options.reset)this.data={};super.initialize(data);if(this.object.vision!==this)resets.push(options.reset);return this;}
  add(){super.add();if(this.object.vision!==this)registrations++;}
 }
 const backend={testCollision:()=>false},Class=install({Base:Differential,enabled:()=>true,backend:()=>backend,clone:structuredClone,report:e=>{throw e;},generation}),token={w:100,h:100};
 const source=new Class({object:token,sourceId:'incremental-'+generation});token.vision=source;source.initialize({x:100,y:100,elevation:0,radius:300,animation:{type:'test'}});source.add();assert.deepEqual(resets.splice(0),[true,true,true,true]);assert.equal(registrations,4);const originalChildren=[...source._mpvChildren];
 source.initialize({x:110});source.add();source.syncCorners({reuse:true});assert.deepEqual(resets.splice(0),[false,false,false,false]);assert.equal(registrations,4);assert.deepEqual(source._mpvChildren,originalChildren);
 source.initialize({x:120,radius:50});assert.deepEqual(resets.splice(0),[true,true,true,true]);
 source.initialize({x:130,elevation:25});assert.deepEqual(resets.splice(0),[true,true,true,true]);
 source.initialize({x:140});assert.deepEqual(resets.splice(0),[false,false,false,false]);
 geometry3D.invalidate({walls:true});source.initialize({x:150});assert.deepEqual(resets.splice(0),[true,true,true,true]);
 source.syncCorners();assert.deepEqual(resets.splice(0),[true,true,true,true]);
 source.initialize({x:160,y:100,elevation:0},{reset:true});assert.deepEqual(resets.splice(0),[true,true,true,true]);assert.ok(source._mpvChildren.every(c=>!Object.hasOwn(c.data,'radius')&&!Object.hasOwn(c.data,'animation')));
 for(const child of source._mpvChildren)child.remove();source.syncCorners({reuse:true});assert.equal(registrations,8);assert.ok(source._mpvChildren.every(c=>c.attached));source.destroy();
});
test('unchanged native polygon revisions reuse stationary observers across source initialization calls',()=>{
 collection.clear();let children=0,rays=0;
 class RevisionSource extends NativeSource{get attached(){return collection.get(this.sourceId)===this;}initialize(data,options={}){const changed=options.reset||Object.keys(data).some(k=>data[k]!==this.data[k]);super.initialize(data);if(changed)this.updateId=(this.updateId??0)+1;this.los??={points:[0,0]};if(this.object.vision!==this)children++;return this;}}
 const backend={testCollision:()=>{rays++;return false;}},Class=install({Base:RevisionSource,enabled:()=>true,backend:()=>backend,clone:structuredClone,report:e=>{throw e;}}),token={w:100,h:100};const source=new Class({object:token,sourceId:'unchanged-native'});token.vision=source;source.initialize({x:100,y:100,elevation:0});source.add();children=0;rays=0;
 for(let frame=0;frame<100;frame++){source.initialize({x:100,y:100,elevation:0});source.add();source.syncCorners({reuse:true});}assert.equal(children,0);assert.equal(rays,0);
 source.initialize({x:101});assert.equal(children,4);assert.ok(rays>0);children=0;rays=0;
 geometry3D.invalidate();source.initialize({x:101});assert.equal(children,4);assert.ok(rays>0);children=0;
 source.initialize({x:101,y:100,elevation:0},{reset:true});assert.equal(children,4);source.destroy();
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
test("new Foundry builds are not artificially capped and select the existing native API family", () => {
  assert.equal(supportFor({generation: 13, build: 351}).supported, true);
  assert.equal(supportFor({generation: 13, build: 999}).generation, 13);
  for(const generation of [14,15,16]){assert.equal(supportFor({generation,build:999}).supported,true);assert.equal(supportFor({generation,build:999}).generation,14);}
  for(let build=359;build<=371;build++)assert.equal(supportFor({generation:14,build}).supported,true);
  assert.equal(supportFor({generation:13,build:350}).supported,true);
  for (const [generation, build] of [[12, 351], [0, 0], ['bad',351]]) {
    assert.equal(supportFor({generation, build}).supported, false);
  }
});
test('missing native APIs fail safely by capability rather than release number',()=>{
  assert.deepEqual(missingVisionAPIs({}),['vision source','token vision initialization','sight collision','canvas visibility']);
  class Token{initializeVisionSource(){}}class Visibility{testVisibility(){}}
  assert.deepEqual(missingVisionAPIs({Token:{objectClass:Token},Canvas:{visionSourceClass:class{},polygonBackends:{sight:{testCollision(){}}},groups:{visibility:{groupClass:Visibility}}}}),[]);
});
for (const generation of [13, 14]) {
test("setup registers shared GM world controls and handles direct core attachment", async () => {
  const registrations = [];
  const wrappers = [];
  let setup;
  globalThis.Hooks = {once(name, fn) { if (name === "setup") setup = fn; }, on() {}};
  globalThis.game = {user: {id: "player-A", isGM: true}, release: {generation, build: generation === 13 ? 351 : 370},
    system: {id: "pf2e", version: "99.0.0"}, settings: {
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
  class Visibility { testVisibility() { return false; } }
  globalThis.CONFIG = {Canvas: {visionSourceClass: generation === 13 ? V13Source : NativeSource, polygonBackends: {sight: open},
    groups: {visibility: {groupClass: Visibility}}}, Token: {objectClass: Token}};
  globalThis.foundry = {utils: {deepClone: structuredClone}};
  globalThis.ui = {notifications: {warn() {}}};
  game.modules = new Map(generation === 13 ? [["levels", {active: true, version: "6.0.21"}]] : []);
  game.modules.set("multi-point-token-vision", {});
  CONFIG.Canvas.detectionModes = {};
  CONFIG.Levels = {handlers: {SightHandler: {performLOSTest() {}}}};
  globalThis.libWrapper = {register(...args) { wrappers.push(args); const parts=args[1].split(".");let owner=globalThis;for(const key of parts.slice(0,-1))owner=owner[key];const key=parts.at(-1),previous=owner[key];owner[key]=function(...values){return args[2].call(this,previous.bind(this),...values);}; }};
  await import(`../scripts/main.mjs?setup-test-${generation}`);
  setup();
  const setting = registrations.find(setting => setting.key === "visionEnabled");
  assert.equal(setting.key, "visionEnabled");
  assert.equal(setting.config.scope, "world");
  assert.equal(setting.config.type, Boolean);
  assert.equal(setting.config.config, true);
  assert.equal(setting.config.restricted, true);
  assert.equal(setting.config.default, true);
  collection.clear();
  const token = new Token();
  token.initializeVisionSource();
  assert.equal(collection.size, 5);
  assert.equal(wrappers.length, generation === 13 ? 3 : 2);
  if (generation === 13) {
    const levelsWrapper=wrappers.find(w=>w[1]==="CONFIG.Levels.handlers.SightHandler.performLOSTest");
    assert.ok(levelsWrapper);
    const corner = token.vision._mpvChildren[0];
    assert.equal(levelsWrapper[2](sourceToken => sourceToken.vision, token, {}, {config: {source: corner}}), corner);
    assert.notEqual(token.vision, corner);
  }
  token.vision.destroy();
  game.user.id = "player-B";
  game.user.isGM = false;
  const previousCount = registrations.length;
  setup();
  assert.equal(registrations.length - previousCount, 49);
  assert.ok(registrations.slice(previousCount).every(setting => setting.config.scope === "world" && !setting.config.config));
  assert.ok(registrations.every(setting => !setting.key.includes("player-")));
  for (const key of ["Hooks", "game", "CONFIG", "foundry", "ui", "libWrapper"]) delete globalThis[key];
});
}

test("Levels regression: contextual LOS recasts from the accepted corner rather than center", () => {
  class Token {
    #height = 4.45;
    get losHeight() { return this.#height; }
    getHeight() { return this.#height; }
  }
  const token = new Token();
  const center = token.vision = {x: 4550, y: 3549};
  const corner = {x: 4596, y: 3503, active: true, object: token};
  const polygon = {config: {source: corner}};
  const target = {x: 3200, y: 3000, z: 8.9};
  const context = {calls: []};
  // Models Levels' observed API contract: it reads token.vision for its 3D ray origin.
  const nativeLevels = function (sourceToken, point, sourcePolygon, type) {
    assert.equal(this, context); assert.equal(sourceToken instanceof Token, true);
    assert.equal(sourceToken.losHeight, 4.45); assert.equal(sourceToken.getHeight(), 4.45);
    assert.equal(point, target); assert.equal(sourcePolygon, polygon); assert.equal(type, "sight");
    this.calls.push({x: sourceToken.vision.x, y: sourceToken.vision.y});
    return sourceToken.vision.x === 4596; // Center ray blocked, recorded corner ray clear.
  };
  assert.equal(nativeLevels.call(context, token, target, polygon, "sight"), false);
  const adapted = levelsCornerLOS(nativeLevels, source => source === corner);
  assert.equal(adapted.call(context, token, target, polygon, "sight"), true);
  assert.equal(token.vision, center);
  assert.deepEqual(context.calls, [{x: 4550, y: 3549}, {x: 4596, y: 3503}]);
});
test("Levels adapter preserves original sources, inactive corners, collision rejection and exceptions", () => {
  const token = {vision: {x: 100}, losHeight: 10};
  const corner = {x: 146, active: true, object: token};
  const polygon = {config: {source: corner}};
  let received;
  const wrapped = levelsCornerLOS(sourceToken => { received = sourceToken; return false; }, source => source === corner);
  assert.equal(wrapped(token, {}, polygon), false); // Do not turn a failed Levels collision check into success.
  assert.notEqual(received, token); assert.equal(received.vision, corner);
  corner.active = false;
  wrapped(token, {}, polygon); assert.equal(received, token);
  wrapped(token, {}, {config: {source: token.vision}}); assert.equal(received, token);
  corner.active = true;
  const originalVision = token.vision;
  assert.throws(() => levelsCornerLOS(() => { throw Error("collision failed"); }, () => true)(token, {}, polygon));
  assert.equal(token.vision, originalVision);
});
test("Levels target context remains active for floor checks and restores after nesting or errors", () => {
  const outerTarget = {}, target = {}, nested = {};
  const levels = {visibilityTestObject: outerTarget};
  assert.equal(inLevelsContext(levels, target, () => {
    assert.equal(levels.visibilityTestObject, target);
    inLevelsContext(levels, nested, () => assert.equal(levels.visibilityTestObject, nested));
    assert.equal(levels.visibilityTestObject, target);
    return false; // Native 3D collision rejection must remain rejection.
  }), false);
  assert.equal(levels.visibilityTestObject, outerTarget);
  assert.throws(() => inLevelsContext(levels, target, () => { throw Error("native collision error"); }));
  assert.equal(levels.visibilityTestObject, outerTarget);
  assert.equal(inLevelsContext(null, target, () => true), true);
});

for (const generation of [13, 14]) {
  function detectionFixture() {
    const f = fixture(generation);
    const calls = [];
    const sightMode = {id: "basicSight", enabled: true, range: 60};
    const lightMode = {id: "lightPerception", enabled: true, range: 60};
    const nativeModes = {
      basicSight: {testVisibility(source, mode, config) {
        calls.push({source, mode, config});
        return source !== f.source && !!config.object.seenBySight;
      }},
      lightPerception: {testVisibility(source, mode, config) {
        calls.push({source, mode, config});
        return source !== f.source && !!config.object.seenByLight;
      }}
    };
    f.token.detectionModes = generation === 13 ? [sightMode, lightMode]
      : {basicSight: sightMode, lightPerception: lightMode};
    const target = {isToken: true, center: {x: 500, y: 500}, w: 200, h: 200, detectionFilter: {imprecise: true}};
    const options = {object: target, tolerance: 35};
    const point = {x: 500, y: 500, elevation: 20};
    const visibility = {tokenVision: true, _createVisibilityTestConfig(points, opts) {
      assert.equal(Array.isArray(points), generation === 14);
      assert.equal(opts, options);
      return {object: opts.object, tests: [{point, los: new Map()}]};
    }};
    let fallbacks = 0, enabled = true;
    const fallbackFilter = {hearing: true};
    const wrapped = sightFirst({generation, enabled: () => enabled, parents: () => [f.source],
      modes: () => nativeModes, isToken: object => !!object?.isToken, report: error => f.errors.push(error),
      original(p, opts) {
        assert.equal(this, visibility); assert.equal(p, point); assert.equal(opts, options);
        fallbacks++; target.detectionFilter = fallbackFilter;
        return target.heard !== false;
      }});
    return {...f, calls, target, sightMode, nativeModes, fallbackFilter,
      run: () => wrapped.call(visibility, point, options),
      fallbacks: () => fallbacks, disable: () => enabled = false};
  }
  test(`v${generation}: native corner sight takes priority over center-only hearing`, () => {
    const f = detectionFixture(); f.target.seenBySight = true;
    assert.equal(f.run(), true); assert.equal(f.fallbacks(), 0);
    assert.equal(f.target.detectionFilter, null);
    assert.ok(f.calls.some(call => call.source === f.source._mpvChildren[0] && call.mode.id === "basicSight"));
    assert.equal(f.calls[0].mode, f.sightMode);
    assert.equal(f.calls[0].config.object, f.target);
  });
  test(`v${generation}: native illuminated sight can provide normal visibility`, () => {
    const f = detectionFixture(); f.target.seenByLight = true;
    assert.equal(f.run(), true); assert.equal(f.fallbacks(), 0);
    assert.equal(f.target.detectionFilter, null);
    assert.equal(f.calls[1].mode.id, "lightPerception");
  });
  test(`v${generation}: native sight rejection preserves special-sense filter or invisibility`, () => {
    const f = detectionFixture();
    // Native sight is authoritative: false can mean hidden, invisible, dark, out of range, or blocked LOS.
    assert.equal(f.run(), true); assert.equal(f.fallbacks(), 1);
    assert.equal(f.target.detectionFilter, f.fallbackFilter);
    f.target.heard = false;
    assert.equal(f.run(), false); assert.equal(f.fallbacks(), 2);
  });
  test(`v${generation}: disabled mode or client preference cannot grant sight`, () => {
    const f = detectionFixture(); f.target.seenBySight = true;
    f.sightMode.enabled = false;
    assert.equal(f.run(), true); assert.equal(f.fallbacks(), 1);
    assert.equal(f.calls.some(call => call.mode.id === "basicSight"), false);
    f.calls.length = 0; f.disable(); f.run(); assert.equal(f.calls.length, 0);
  });
  test(`v${generation}: removed corners and native exceptions fall back without granting sight`, () => {
    const f = detectionFixture();
    f.nativeModes.basicSight.testVisibility = () => { throw Error("native mode unavailable"); };
    assert.equal(f.run(), true); assert.equal(f.fallbacks(), 1); assert.equal(f.errors.length, 1);
    f.source.clearCorners(); f.calls.length = 0;
    f.run(); assert.equal(f.calls.length, 0); assert.equal(f.fallbacks(), 2);
  });
}

test("target footprint samples preserve Levels heights, core levels and independent LOS caches", () => {
  const level = {id: "ground"};
  const oldCache = new Map([["center", false]]);
  const original = {object: {}, tests: [
    {point: {x: -100, y: 50, z: 8.9}, elevation: 8.9, level, los: oldCache, loh: new Map()},
    {point: {x: -100, y: 50, z: 2}, elevation: 2, level, los: new Map()}
  ]};
  original.tests._levels = original.object;
  const target = {center: {x: -100, y: 50}, w: 200, h: 200};
  const expanded = targetVisionTests(original, target);
  assert.equal(original.tests.length, 2); assert.equal(expanded.tests.length, 10);
  assert.equal(expanded.tests._levels, original.object);
  const topCorner = expanded.tests.find(test => test.point.x === -8 && test.point.y === -42);
  assert.equal(topCorner.point.z, 8.9); assert.equal(topCorner.elevation, 8.9); assert.equal(topCorner.level, level);
  assert.notEqual(topCorner.los, oldCache); assert.equal(topCorner.los.size, 0);
  assert.notEqual(topCorner.loh, original.tests[0].loh);
  assert.ok(expanded.tests.some(test => test.point.x === -8 && test.point.y === -42 && test.point.z === 2));
});
for (const generation of [13, 14]) {
  test(`v${generation}: medium flush with wall sees giant's exposed corner despite blocked center`, () => {
    const f = fixture(generation);
    f.source.initialize({x: 50, y: 50});
    f.token.detectionModes = [{id: "basicSight", enabled: true, range: Infinity}];
    const target = {center: {x: -100, y: 50}, w: 200, h: 200, detectionFilter: {hearing: true}};
    let wallExtendsUp = false, hidden = false;
    // Wall at x=0 extends down from y=0; giant top corners extend above the wall end.
    const blocked = (a, b) => {
      if (a.x * b.x > 0) return false;
      const crossingY = a.y + (b.y - a.y) * a.x / (a.x - b.x);
      return wallExtendsUp || crossingY >= 0;
    };
    assert.ok([f.source, ...f.source._mpvChildren].every(source => blocked(source, target.center)));
    const mode = {testVisibility(source, _mode, config) {
      return !hidden && config.tests.some(test => !blocked(source, test.point));
    }};
    const nativeConfig = {object: target, tests: [{point: {...target.center, z: 8.9}, elevation: 8.9, los: new Map()}]};
    assert.equal(mode.testVisibility(f.source, {}, nativeConfig), false);
    const visibility = {tokenVision: true, _createVisibilityTestConfig: () => nativeConfig};
    const wrapped = sightFirst({generation, original: () => false, enabled: () => true, parents: () => [f.source],
      modes: () => ({basicSight: mode}), isToken: object => object === target, report: assert.fail});
    assert.equal(wrapped.call(visibility, target.center, {object: target}), true);
    assert.equal(target.detectionFilter, null);
    wallExtendsUp = true; assert.equal(wrapped.call(visibility, target.center, {object: target}), false);
    wallExtendsUp = false; hidden = true; assert.equal(wrapped.call(visibility, target.center, {object: target}), false);
    assert.equal(nativeConfig.tests.length, 1);
  });
}


for (const generation of [13, 14]) test("v" + generation + ": Hidden native fallback sees an exposed footprint corner and retains its outline filter", () => {
  const target = {center: {x: 0, y: 0}, w: 100, h: 100, state: "hidden", detectionFilter: null};
  const nativeOutline = {native: "imprecise"}; let enabled = true, wallClosed = false;
  const visibility = {_createVisibilityTestConfig(points, options) {
    const point = Array.isArray(points) ? points[0] : points;
    return {object: options.object, tests: [{point: {...point, z: 8}, elevation: 8, level: {id: "ground"}, los: new Map(), loh: new Map()}]};
  }};
  visibility._createVisibilityTestConfig = footprintVisibilityConfig({original: visibility._createVisibilityTestConfig,
    enabled: () => enabled, isToken: token => token === target, report: error => {throw error;}});
  const native = function(points, options) {
    if (["undetected", "unnoticed"].includes(options.object.state)) return false;
    const config = this._createVisibilityTestConfig(points, options);
    const heard = !wallClosed && config.tests.some(test => test.point.x > 40 && test.point.y < -40);
    if (heard) options.object.detectionFilter = nativeOutline;
    return heard;
  };
  visibility.testVisibility = sightFirst({original: native, enabled: () => enabled, parents: () => [], modes: () => ({}),
    isToken: token => token === target, generation, report: error => {throw error;}});
  const points = generation === 14 ? [target.center] : target.center;
  assert.equal(visibility.testVisibility(points, {object: target}), true);
  assert.equal(target.detectionFilter, nativeOutline, "No normal/Observed sprite promotion");
  for (const state of ["undetected", "unnoticed"]) {target.state = state; assert.equal(visibility.testVisibility(points, {object: target}), false);}
  target.state = "hidden"; wallClosed = true; assert.equal(visibility.testVisibility(points, {object: target}), false);
  wallClosed = false; enabled = false; assert.equal(visibility.testVisibility(points, {object: target}), false);
});

test("native fallback footprint configs expand once and preserve native object, height/level and cache isolation", () => {
  const target = {center: {x: 50, y: 50}, w: 100, h: 100};
  const original = {object: target, tests: [{point: {x: 50, y: 50, z: 10}, elevation: 10, level: {id: "top"}, los: new Map(), loh: new Map()}]};
  original.tests._levels = target;
  const wrapped = footprintVisibilityConfig({original: () => original, enabled: () => true, isToken: token => token === target, report() {}});
  const config = wrapped([], {object: target});
  assert.equal(config.object, target); assert.equal(config.tests._levels, target);
  assert.equal(targetVisionTests(config, target), config, "sight-first must not add duplicate corners");
  assert.ok(config.tests.some(test => test.point.x === 4 && test.point.y === 4));
  for (const test of config.tests.slice(1)) {assert.equal(test.point.z, 10); assert.equal(test.level.id, "top"); assert.notEqual(test.loh, original.tests[0].loh);}
  assert.equal(wrapped([], {object: null}), original);
});


for (const generation of [13, 14]) test("v" + generation + ": explicit Hidden special-sense pass avoids a center-only native fallback", () => {
  const target = {center: {x: 300, y: 300}, w: 100, h: 100, document: {hidden: false}, state: "hidden", detectionFilter: null};
  const observer = {isPreview: false};
  const parent = {active: true, object: observer}, checkedCorner = {active: true, object: observer};
  observer.vision = parent; parent._mpvChildren = [checkedCorner];
  const hearingConfig = {enabled: true, range: 30};
  observer.detectionModes = generation === 13 ? [{id: "basicSight", enabled: true, range: 60}, {...hearingConfig, id: "hearing"}]
    : {basicSight: {enabled: true, range: 60}, hearing: hearingConfig};
  const filter = {native: "PF2e hearing outline"}; let wall = false, deaf = false, distance = 20, fallbackCalls = 0;
  class NativeHearing {
    static getDetectionFilter() {return filter;}
    testVisibility(source, mode, config) {
      assert.equal(config.object, target, "The actual target must reach the native condition/sense evaluator");
      if (wall || deaf || distance > mode.range || config.object.document.hidden || ["undetected", "unnoticed"].includes(config.object.state)) return false;
      return source === checkedCorner && config.tests.some(test => test.point.x < 260 && test.point.y < 260);
    }
  }
  const modes = {basicSight: {testVisibility: () => false}, hearing: new NativeHearing()};
  const visibility = {tokenVision: true, _createVisibilityTestConfig: (_points, options) => ({object: options.object, tests: [{point: {...target.center, z: 8}, los: new Map()}]})};
  const run = sightFirst({generation, enabled: () => true, parents: () => [parent], modes: () => modes, isToken: object => object === target,
    original() {fallbackCalls++; return false;}, report: error => {throw error;}}).bind(visibility);
  const points = generation === 14 ? [target.center] : target.center;
  assert.equal(run(points, {object: target}), true); assert.equal(target.detectionFilter, filter); assert.equal(fallbackCalls, 0);
  for (const state of ["undetected", "unnoticed"]) {target.state = state; assert.equal(run(points, {object: target}), false);}
  target.state = "hidden"; wall = true; assert.equal(run(points, {object: target}), false); wall = false;
  deaf = true; assert.equal(run(points, {object: target}), false); deaf = false;
  distance = 31; assert.equal(run(points, {object: target}), false); distance = 20;
  target.document.hidden = true; assert.equal(run(points, {object: target}), false); target.document.hidden = false;
  checkedCorner.active = false; assert.equal(run(points, {object: target}), false); checkedCorner.active = true;
  observer.detectionModes = generation === 13 ? [{id: "hearing", enabled: false, range: 30}] : {hearing: {enabled: false, range: 30}};
  assert.equal(run(points, {object: target}), false);
});


for (const generation of [13, 14]) test("v" + generation + ": known Hidden space gets an outline from visible corners even when native target detection rejects it", () => {
  const observer = {isPreview: false, detectionModes: {basicSight: {enabled: true, range: 60}}};
  const parent = {active: true, object: observer}; observer.vision = parent;
  const target = {center: {x: 300, y: 300}, w: 100, h: 100, document: {hidden: false}, state: "hidden", detectionFilter: null};
  const filter = {native: "Hidden outline"}; let blocked = false, visualCalls = 0;
  const mode = {testVisibility(_source, _mode, config) {
    visualCalls++;
    if (config.object !== null || blocked) return false;
    return config.tests.some(test => test.point.x < 260 && test.point.y < 260);
  }};
  const visibility = {tokenVision: true, _createVisibilityTestConfig: (_point, options) => ({object: options.object,
    tests: [{point: {...target.center, z: 4}, elevation: 4, los: new Map(), loh: new Map()}]})};
  const run = sightFirst({original: () => false, enabled: () => true, parents: () => [parent], modes: () => ({basicSight: mode}),
    isToken: value => value === target, generation, knownHidden: value => value.state === "hidden", hiddenFilter: () => filter,
    report: error => {throw error;}}).bind(visibility);
  const point = generation === 14 ? [target.center] : target.center;
  assert.equal(run(point, {object: target}), true); assert.equal(target.detectionFilter, filter);
  assert.equal(target.state, "hidden", "Only the known location is rendered; mechanics are unchanged");
  for (const state of ["undetected", "unnoticed"]) {target.state = state; assert.equal(run(point, {object: target}), false);}
  target.state = "hidden"; blocked = true; assert.equal(run(point, {object: target}), false); blocked = false;
  target.document.hidden = true; assert.equal(run(point, {object: target}), false); target.document.hidden = false;
  observer.detectionModes.basicSight.enabled = false; assert.equal(run(point, {object: target}), false);
  assert.ok(visualCalls > 0);
});

for (const generation of [13,14]) test(`v${generation}: peeking renders a known Hidden location only within its current visual cone`,()=>{
  const observer={isPreview:false,detectionModes:{basicSight:{enabled:true,range:60}}};
  const parent={active:true,object:observer};observer.vision=parent;
  const peek={active:true,object:observer,_kwmPeekDoor:'Wall.door'};
  const target={center:{x:300,y:300},w:100,h:100,document:{hidden:false},state:'hidden'};
  const filter={native:'Hidden outline'};let inCone=true;
  const mode={testVisibility(source,_mode,config){return source===peek && inCone && config.object===null;}};
  const visibility={tokenVision:true,_createVisibilityTestConfig:(_p,o)=>({object:o.object,tests:[{point:target.center,los:new Map()}]})};
  const run=sightFirst({original:()=>false,enabled:()=>true,parents:()=>[parent,peek],modes:()=>({basicSight:mode}),
    isToken:value=>value===target,generation,knownHidden:value=>value.state==='hidden',hiddenFilter:()=>filter,report:error=>{throw error;}}).bind(visibility);
  const points=generation===14?[target.center]:target.center;
  assert.equal(run(points,{object:target}),true);assert.equal(target.detectionFilter,filter);
  inCone=false;assert.equal(run(points,{object:target}),false,'turning away must hide the location again');inCone=true;
  for(const state of ['undetected','unnoticed']){target.state=state;assert.equal(run(points,{object:target}),false);}
  target.state='hidden';target.document.hidden=true;assert.equal(run(points,{object:target}),false);target.document.hidden=false;
  peek.active=false;assert.equal(run(points,{object:target}),false,'ending peeking restores ordinary closed-door visibility');
});

test("ordinary sight from another active observer wins over an imprecise detection", () => {
  const a = {isPreview: false, detectionModes: [{id: "basicSight", enabled: true}, {id: "hearing", enabled: true}]};
  const b = {isPreview: false, detectionModes: [{id: "basicSight", enabled: true}]};
  const pa = {active: true, object: a}, pb = {active: true, object: b}; a.vision = pa; b.vision = pb;
  const target = {center: {x: 0, y: 0}, w: 100, h: 100, detectionFilter: {old: true}}; let heard = 0;
  class Hearing {static getDetectionFilter() {return {outline: true};} testVisibility() {heard++; return true;}}
  const modes = {basicSight: {testVisibility: source => source === pb}, hearing: new Hearing()};
  const context = {tokenVision: true, _createVisibilityTestConfig: (_p, o) => ({object: o.object, tests: [{point: target.center, los: new Map()}]})};
  const result = sightFirst({original: () => false, enabled: () => true, parents: () => [pa, pb], modes: () => modes,
    isToken: value => value === target, generation: 14, report: error => {throw error;}}).call(context, [target.center], {object: target});
  assert.equal(result, true); assert.equal(heard, 0); assert.equal(target.detectionFilter, null);
});

for (const generation of [13, 14]) test(`v${generation}: footprint refresh never reads the deprecated visibility elevation getter`, () => {
  let reads = 0;
  const template = {point: {x: 50, y: 50, elevation: 12}, level: {id: "ground"}, los: new Map()};
  Object.defineProperty(template, "elevation", {enumerable: true, get() {reads++; throw Error("Deprecated elevation access");}});
  const config = targetVisionTests({tests: [template]}, {center: {x: 50, y: 50}, w: 100, h: 100});
  assert.equal(reads, 0);
  assert.equal(config.tests.length, 5);
  for (const sample of config.tests.slice(1)) {
    assert.equal(sample.point.elevation, 12);
    assert.equal(sample.level, template.level);
    assert.notEqual(sample.los, template.los);
  }
});

for (const generation of [13, 14]) test(`v${generation}: corner origins cannot migrate across a movement-blocking window`, () => {
  const oldConfig = globalThis.CONFIG;
  try {
    globalThis.CONFIG = {Canvas: {polygonBackends: {move: {testCollision(a, b, config) {
      assert.equal(config.type, "move");
      return (a.x < 120 && b.x >= 120) || (b.x < 120 && a.x >= 120);
    }}}}};
    const f = fixture(generation);
    assert.equal(f.errors.length, 0); assert.equal(f.source._mpvChildren.length, 2);
    assert.ok(f.source._mpvChildren.every(child => child.x < 120));
    assert.equal(f.source.x, 100, "center remains native");
  } finally {globalThis.CONFIG = oldConfig;}
});

test("corner sources retain native window sight data and never replace the source polygon evaluator", () => {
  const f = fixture();
  f.source.initialize({externalRadius: 50, radius: 300, angle: 90, rotation: 45});
  for (const child of f.source._mpvChildren) {
    assert.equal(child.data.externalRadius, 50); assert.equal(child.data.angle, 90);
    assert.equal(child.data.rotation, 45); assert.equal(child.data.radius, 300);
    assert.ok(child instanceof NativeSource);
  }
});

test('3D sources use the native five-point pipeline at eye height with no body-sampler work', () => {
  const oldGame = globalThis.game, oldCanvas = globalThis.canvas;
  globalThis.game = {settings: {get: (_id, key) => key === 'geometryMode' ? '3d' : false}};
  globalThis.canvas = {grid: {size: 100, distance: 5}, dimensions: {distancePixels: 20}, walls: {quadtree: {getObjects: () => []}}};
  collection.clear();
  const actor = {system: {traits: {size: {value: 'lg'}}}}, document = {id: '3d', uuid: '3d', actor, elevation: 10, x: 0, y: 0, width: 2, height: 2};
  const token = {document, actor, w: 200, h: 200, center: {x: 100, y: 100}}; document.object = token;
  try {
    const sample = geometry3D.prepareGeometry(token); geometry3D.safeOrigins(sample, token);
    const Class = install({Base: NativeSource, generation: 14, enabled: () => true, backend: () => open, clone: structuredClone, report: error => {throw error;}});
    const source = new Class({object: token, sourceId: '3d'}); token.vision = source;
    source.initialize({x: 100, y: 100, elevation: 10}); source.add();
    assert.equal(source.elevation, 19); assert.equal(source._mpvChildren.length, 4);
    assert.ok(source._mpvChildren.every(child => child.elevation === 19));
    const rays = geometry3D.stats.rays; token.movementAnimationPromise = Promise.resolve();
    source.syncCorners(); assert.equal(source._mpvChildren.length, 4); assert.equal(geometry3D.stats.rays, rays);
    token.movementAnimationPromise = null; source.syncCorners();
    assert.equal(source._mpvChildren.length, 4); assert.equal(geometry3D.stats.rays, rays);
    const config = targetVisionTests({tests: [{point: {x: 0, y: 0, elevation: 0}, los: new Map()}]}, token);
    assert.equal(config.tests.length, 6, 'same native footprint tests as 2D, not a nine-point body matrix');
    assert.ok(config.tests.every(test => !test._kwm3DTarget));
    const stats = {...geometry3D.stats};
    for (let frame = 0; frame < 120; frame++) {
      document.x += 1.37; document.y += .71;
      token.movementAnimationPromise = Promise.resolve();
      source.initialize({x: document.x + 100, y: document.y + 100, elevation: 10});
      assert.equal(source.elevation, 19); assert.equal(source._mpvChildren.length, 4);
      assert.ok(source._mpvChildren.every(child => child.elevation === 19));
    }
    assert.deepEqual(geometry3D.stats, stats, 'zero additional body rays, spatial queries or pair preparation across 120 movement frames');
    source.destroy();
  } finally {geometry3D.clear(); if (oldGame === undefined) delete globalThis.game; else globalThis.game = oldGame; if (oldCanvas === undefined) delete globalThis.canvas; else globalThis.canvas = oldCanvas;}
});

for (const generation of [13, 14]) test(`v${generation}: single proximity-window view retains the center cone and ordinary corner sight`, () => {
  collection.clear(); let unified = true, openDoor = false;
  class NativeWindowSource extends NativeSource {
    _getPolygonConfiguration() {return {useThreshold: true, type: 'sight', externalRadius: 50, level};}
    initialize(data, options) {
      super.initialize(data, options); const config = this._getPolygonConfiguration();
      this.los = {contains: (x, y) => y >= 0 || openDoor || config.useThreshold && Math.abs(x - this.x) <= -y * .25};
      return this;
    }
  }
  const Class = install({Base: NativeWindowSource, enabled: () => true, singleWindowCone: () => unified,
    backend: () => open, clone: structuredClone, report: e => {throw e;}, generation});
  const token = {w: 100, h: 100};
  const source = new Class({object: token, sourceId: 'window'}); token.vision = source;
  source.initialize({x: 100, y: 100, elevation: 0}); source.add();
  const sees = (x, y) => [source, ...source._mpvChildren].some(v => v.los.contains(x, y));
  assert.equal(source._getPolygonConfiguration().useThreshold, true);
  assert.ok(source._mpvChildren.every(v => v._getPolygonConfiguration().useThreshold === false));
  assert.equal(sees(100, -200), true, 'native center window view remains');
  assert.equal(sees(180, -200), false, 'extra offset window cone is absent');
  assert.equal(source._mpvChildren[0].los.contains(10, 200), true, 'ordinary near-side corner sight remains');
  assert.equal(source._mpvChildren.length, 4);
  openDoor = true; assert.equal(sees(180, -200), true, 'open-door behavior remains native'); openDoor = false;
  unified = false; source.syncCorners();
  assert.ok(source._mpvChildren.every(v => v._getPolygonConfiguration().useThreshold === true));
  assert.equal(sees(180, -200), true, 'GM toggle restores the original corner window views');
  assert.equal(source.x, 100); assert.equal(source.y, 100); source.destroy();
});

test('precise Concealed sight uses blur, and removes it after concealment ends without granting LOS',()=>{
 const target={},observer={isPreview:false,detectionModes:[{id:'basicSight',enabled:true}]};
 const parent={active:true,object:observer};observer.vision=parent;
 const blur={name:'blur'};let concealed=true,visible=true;
 const run=sightFirst({original:()=>false,enabled:()=>true,parents:()=>[parent],modes:()=>({basicSight:{testVisibility:()=>visible}}),
 isToken:o=>o===target,concealed:()=>concealed,blurFilter:()=>blur,report:e=>{throw e;}});
 const context={tokenVision:true,_createVisibilityTestConfig:()=>({tests:[]})};
 assert.equal(run.call(context,[],{object:target}),true);assert.equal(target.detectionFilter,blur);
 concealed=false;assert.equal(run.call(context,[],{object:target}),true);assert.equal(target.detectionFilter,null);
 visible=false;assert.equal(run.call(context,[],{object:target}),false);
});

test('a doorway source participates in ordinary visual token rendering despite not being the token center source',()=>{
 const observer={detectionModes:[{id:'basicSight',enabled:true}]},target={};observer.vision={active:true,object:observer};
 const peek={active:true,object:observer,_kwmPeekDoor:'Wall.door'};let seen;
 const run=sightFirst({original:()=>false,enabled:()=>true,parents:()=>[peek],modes:()=>({basicSight:{testVisibility:source=>{seen=source;return true;}}}),isToken:o=>o===target,report:e=>{throw e;}});
 assert.equal(run.call({tokenVision:true,_createVisibilityTestConfig:()=>({tests:[]})},[],{object:target}),true);assert.equal(seen,peek);
});

test('Levels uses the doorway source instead of the creature center for a live peek',()=>{
 const token={vision:{x:0,_kwmPeekSources:[]}};const peek={x:100,active:true,_kwmPeekDoor:'Wall.door',object:token};token.vision._kwmPeekSources=[peek];
 const wrapped=levelsCornerLOS(source=>source.vision.x,()=>false);
 assert.equal(wrapped(token,null,{config:{source:peek}}),100);
 token.vision._kwmPeekSources=[];assert.equal(wrapped(token,null,{config:{source:peek}}),0);
});

for(const generation of [13,14])test('See the Unseen uses its native blue filter before weaker hearing across observers on v'+generation,()=>{
 const target={document:{hidden:false}},blue={nativeBlue:true},outline={hidden:true};let visible=true,heard=0;
 const a={isPreview:false,detectionModes:[{id:'hearing',enabled:true}]},b={isPreview:false,detectionModes:generation===13?[{id:'seeInvisibility',enabled:true}]:{seeInvisibility:{enabled:true}}};
 const pa={active:true,object:a},pb={active:true,object:b};a.vision=pa;b.vision=pb;
 class Hearing{static getDetectionFilter(){return outline;}testVisibility(){heard++;return true;}}
 class See{static getDetectionFilter(){return blue;}testVisibility(_source,_mode,config){assert.equal(config.object,target);return visible;}}
 const run=sightFirst({generation,original:()=>false,enabled:()=>true,parents:()=>[pa,pb],modes:()=>({hearing:new Hearing(),seeInvisibility:new See()}),isToken:o=>o===target,concealed:(_t,observer)=>observer===b,blurFilter:()=>{throw Error('Do not replace native See the Unseen with blur');},report:e=>{throw e;}});
 const context={tokenVision:true,_createVisibilityTestConfig:()=>({object:target,tests:[]})};assert.equal(run.call(context,[],{object:target}),true);assert.equal(target.detectionFilter,blue);assert.equal(heard,0);
 visible=false;assert.equal(run.call(context,[],{object:target}),true);assert.equal(target.detectionFilter,outline);assert.equal(heard,1);
});

test('detection modes are normalized once per observer per visibility query, never cached across queries',()=>{
 let reads=0;const observer={isPreview:false,get detectionModes(){reads++;return [{id:'basicSight',enabled:true},{id:'seeInvisibility',enabled:true},{id:'hearing',enabled:true}];}},target={};const parent={active:true,object:observer};observer.vision=parent;
 class Miss{static getDetectionFilter(){return {};}testVisibility(){return false;}}
 const run=sightFirst({original:()=>false,enabled:()=>true,parents:()=>[parent],modes:()=>({basicSight:new Miss(),seeInvisibility:new Miss(),hearing:new Miss()}),isToken:()=>true,knownHidden:()=>true,hiddenFilter:()=>({}),report:e=>{throw e;}}),context={tokenVision:true,_createVisibilityTestConfig:()=>({object:target,tests:[]})};
 run.call(context,[],{object:target});assert.equal(reads,1);run.call(context,[],{object:target});assert.equal(reads,2);
});

test('same-height native samples retain their caches without copying redundant metadata',()=>{
  let reads=0;
  const tests=Array.from({length:9},(_,x)=>({point:{x,y:0,z:5},level,los:new Map(),get extra(){reads++;return new Map();}}));
  const result=targetVisionTests({tests},{center:{x:0,y:0},w:100,h:100});
  assert.equal(reads,1);
  assert.equal(result.tests.length,13);
  tests.forEach((sample,i)=>assert.equal(result.tests[i],sample));
  assert.equal(new Set(result.tests.slice(9).map(t=>t.extra)).size,4);
});
