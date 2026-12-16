import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SIZE_FEET, dimensions3D, sampleCreature3D, deduplicatePoints, sampleVisibility, intervalCategory, wallIntersection3D} from '../scripts/geometry-3d.mjs';
import {DEFAULT_COVER_RULES, migrateCoverPercentages, getCoverRules, MODULE_ID as ID} from '../scripts/settings.mjs';
import {Geometry3DSystem, wallVolume, geometry3D, installGeometry3D} from '../scripts/vision-3d.mjs';
import {geometryFields} from '../scripts/geometry-controls.mjs';
import {preRollCover} from '../scripts/cover.mjs';
function token(id, x = 50, y = 50, size = 'med', elevation = 0, override = {}) {
  const actor = {system: {traits: {size: {value: size}}}, isOfType: () => true};
  const d = {id, uuid: id, elevation, actor, getFlag: () => override, parent: {id: 'scene'}};
  const object = {document: d, actor, center: {x, y}, w: 100, h: 100}; d.object = object; return object;
}
function system(walls = [], overrides = {}) {
  const c = {grid: {size: 100, distance: 5, isSquare: true}, dimensions: {distancePixels: 20},
    walls: {quadtree: {getObjects: () => walls}}, level: {id: 'ground'}};
  const settings = {geometry3DHierarchy: false, ...overrides};
  return {engine: new Geometry3DSystem({canvasOf: () => c, settings: name => settings[name]}), c, settings};
}
test('size dimensions, elevation and GM overrides produce five origins at 90% height', () => {
  for (const size of ['tiny', 'sm', 'med', 'lg', 'huge', 'grg']) {
    const d = dimensions3D(token(size, 50, 50, size, 30), 20), s = sampleCreature3D(d);
    assert.equal(d.height, SIZE_FEET[size]); assert.equal(s.origins.length, 5);
    assert.ok(s.origins.every(p => p.elevation === 30 + d.height * .9));
  }
  const d = dimensions3D(token('custom', 50, 50, 'med', 10, {width: 8, length: 12, height: 18, eyePercent: 75}), 20);
  assert.equal(d.width, 8); assert.equal(d.length, 12); assert.equal(d.height, 18); assert.equal(d.eyePercent, 75);
  assert.match(geometryFields(token('a').document), /3D creature dimensions/);
});
test('nine full-height samples per occupied column deduplicate adjacent shared vertices with weights', () => {
  const sample = sampleCreature3D(dimensions3D(token('large', 100, 100, 'lg'), 20));
  assert.equal(sample.columns.length, 4); assert.ok(sample.columns.every(c => c.length === 9));
  assert.equal(sample.rawCount, 36); assert.equal(sample.points.length, 22);
  assert.equal(sample.points.reduce((n, p) => n + p.weight, 0), 36);
  assert.equal(sample.points.find(p => p.x === 100 && p.y === 100 && p.elevation === 0).weight, 4);
  const off = sampleCreature3D(dimensions3D(token('off', 82.5, 61.25, 'med'), 20));
  assert.ok(off.points.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)));
  assert.ok(off.points.some(p => p.elevation === 0)); assert.ok(off.points.some(p => p.elevation === 5));
});
test('weighted unique samples match literal duplicated samples at every cover boundary', () => {
  const raw = sampleCreature3D(dimensions3D(token('g', 100, 100, 'lg'), 20)).columns.flat();
  const unique = deduplicatePoints(raw), origins = [{x: -50, y: 100, elevation: 4.5}];
  for (let cutoff = -1; cutoff < 205; cutoff += 7) {
    const blocked = (_a, p) => p.x > cutoff;
    const a = sampleVisibility(origins, raw, blocked, {exhaustive: true});
    const b = sampleVisibility(origins, unique, blocked);
    assert.equal(a.coverType, b.coverType); assert.ok(a.percentage >= b.visibilityMin - 1e-9 && a.percentage <= b.visibilityMax + 1e-9);
  }
});
test('randomized adaptive/interval decisions equal exhaustive results with nonmonotonic custom bands', () => {
  let seed = 217; const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  for (let trial = 0; trial < 800; trial++) {
    const points = Array.from({length: 5 + Math.floor(random() * 60)}, (_, x) => ({x, y: 0, elevation: 0, weight: 1 + Math.floor(random() * 4), central: x % 3 === 0}));
    const origins = Array.from({length: 5}, (_, x) => ({x, y: -10, elevation: 4}));
    const table = origins.map(() => points.map(() => random() < .5));
    const blocked = (a, p) => table[a.x][p.x];
    const rules = trial % 2 ? DEFAULT_COVER_RULES : ['blocked', 'none', 'standard', 'none', 'greater', 'lesser'];
    const exact = sampleVisibility(origins, points, blocked, {exhaustive: true, rules});
    const optimized = sampleVisibility(origins, points, blocked, {rules, preferred: new Set(['2,0,0', '4,0,0'])});
    assert.equal(optimized.coverType, exact.coverType, `trial ${trial}`);
    assert.ok(exact.percentage >= optimized.visibilityMin - 1e-9 && exact.percentage <= optimized.visibilityMax + 1e-9);
  }
  assert.equal(intervalCategory(20, 80, ['blocked', 'none', 'greater', 'none', 'none', 'none']), null);
});
test('ordinary visibility stops on its first visible sample and never computes cover categories', () => {
  let calls = 0; const result = sampleVisibility([{x: 0}], Array.from({length: 100}, (_, x) => ({x, y: 0, elevation: 0})), () => {calls++; return false;}, {any: true});
  assert.equal(result.visible, true); assert.equal(calls, 1); assert.equal(result.coverType, undefined);
});
test('vertical intersection uses elevation at the wall, including sloped, collinear and endpoint rays', () => {
  const wall = {c: [50, -10, 50, 10], bottom: 0, top: 5};
  assert.equal(wallIntersection3D({x: 0, y: 0, elevation: 10}, {x: 100, y: 0, elevation: 10}, wall), null);
  assert.equal(wallIntersection3D({x: 0, y: 0, elevation: 10}, {x: 100, y: 0, elevation: 0}, wall), .5);
  assert.equal(wallIntersection3D({x: 0, y: 10, elevation: 2}, {x: 100, y: 10, elevation: 2}, wall), .5);
  assert.equal(wallIntersection3D({x: 50, y: -20, elevation: 2}, {x: 50, y: 20, elevation: 2}, wall), .25);
  assert.equal(wallVolume({c: wall.c, flags: {'wall-height': {bottom: 0, top: 5}}}).top, 5);
  assert.equal(wallVolume({c: wall.c, flags: {wallHeight: {wallHeightTop: 8}}}).top, 8);
});
test('wall rays honor open doors, windows, height ranges, limited walls and cache invalidation', () => {
  const wall = {c: [50, -100, 50, 100], sight: 20, move: 20, flags: {'wall-height': {bottom: 0, top: 5}}};
  const {engine} = system([wall]), observer = token('a', 0, 0), a = {x: 0, y: 0, elevation: 4}, b = {x: 100, y: 0, elevation: 4};
  assert.equal(engine.blocked(a, b, observer), true); const calls = engine.stats.queries;
  assert.equal(engine.blocked(a, b, observer), true); assert.equal(engine.stats.queries, calls);
  engine.invalidate(); assert.equal(engine.blocked(a, b, observer), true); assert.equal(engine.stats.queries, calls, 'movement retains valid fixed ray collisions');
  wall.door = 1; wall.ds = 1; engine.invalidate({walls: true}); assert.equal(engine.blocked(a, b, observer), false);
  wall.door = 0; wall.sight = 0; engine.invalidate({walls: true}); assert.equal(engine.blocked(a, b, observer), false);
  wall.sight = 20; engine.invalidate({walls: true}); assert.equal(engine.blocked({...a, elevation: 6}, {...b, elevation: 6}, observer), false);
  wall.sight = 10; engine.invalidate({walls: true}); assert.equal(engine.blocked(a, b, observer), false);
});
test('native wall inclusion is queried without token-height context, preserving proximity/window rules', () => {
  const previous = globalThis.CONFIG; let seen;
  class Backend {initialize(origin, config) {this.origin = origin; this.config = config; this._edgeTypes = {};}
    _testEdgeInclusion(edge) {seen = this.config; return !edge.transparent;}}
  globalThis.CONFIG = {Canvas: {polygonBackends: {sight: Backend}}};
  try {
    const wall = {c: [50, -100, 50, 100], sight: 30, edge: {transparent: true}};
    const {engine} = system([wall]);
    const ray = [{x: 0, y: 0, elevation: 3}, {x: 100, y: 0, elevation: 3}];
    assert.equal(engine.blocked(...ray, token('a')), false); assert.equal(seen.source, null); assert.equal(seen.useThreshold, true);
    wall.edge.transparent = false; engine.invalidate({walls: true}); assert.equal(engine.blocked(...ray, token('a')), true);
  } finally {globalThis.CONFIG = previous;}
});

for (const generation of [13, 14]) for (const hierarchy of [false, true]) {
  test(`v${generation} native edge-type storage supports 3D attack cover with hierarchy ${hierarchy}`, () => {
    const previous = globalThis.CONFIG;
    class Backend {
      initialize(origin, config) {
        this.origin = origin; this.config = config;
        const edgeTypes = {wall: {mode: 1, priority: -Infinity}};
        if (generation === 13) this.config.edgeTypes = edgeTypes; else this._edgeTypes = edgeTypes;
      }
      _testEdgeInclusion(edge, edgeTypes) {
        assert.equal(this.config.source, null, 'retain independent sloped-ray height evaluation');
        return edgeTypes[edge.type].mode !== 0 && !edge.transparent;
      }
    }
    globalThis.CONFIG = {Canvas: {polygonBackends: {sight: Backend}}};
    try {
      const wall = {c: [150, -1000, 150, 1000], sight: 20, edge: {type: 'wall'}};
      const {engine} = system([wall], {geometry3DHierarchy: hierarchy});
      const a = token('a'), t = token('t', 250, 50);
      const blocked = engine.cover(a, t); assert.equal(blocked.status, 'calculated'); assert.equal(blocked.coverType, 'blocked');
      wall.flags = {'wall-height': {bottom: 0, top: 4}}; engine.invalidate({walls: true});
      const roll = preRollCover({original: (_check, context) => context, enabled: () => true, automatic: () => true,
        resolveTokens: () => ({attacker: a, target: t}), calculate: (from, to) => engine.cover(from, to), report: error => {throw error;}});
      const context = roll({}, {type: 'attack-roll', dc: {slug: 'ac', value: 18, statistic: {modifiers: []}}});
      assert.equal(context.mpvCover.status, 'calculated'); assert.ok(context.mpvCover.bonus > 0);
      assert.equal(context.dc.value, 18 + context.mpvCover.bonus, 'cover changes contextual AC before the attack is evaluated');
      wall.edge.transparent = true; engine.invalidate({walls: true});
      const clear = engine.cover(a, t); assert.equal(clear.status, 'calculated'); assert.equal(clear.coverType, 'none');
      wall.edge.transparent = false; wall.door = 1; wall.ds = 1; engine.invalidate({walls: true});
      assert.equal(engine.cover(a, t).coverType, 'none', 'open doors retain native behavior');
    } finally {globalThis.CONFIG = previous;}
  });
}
test('optional hierarchy only classifies certain regions and equals exhaustive wall sampling', () => {
  const walls = [{c: [150, -500, 150, 500], sight: 20, flags: {'wall-height': {bottom: 0, top: 6}}},
    {c: [300, 0, 300, 90], sight: 20, flags: {'wall-height': {bottom: 3, top: 20}}}];
  const {engine, settings} = system(walls), observer = token('a', 0, 50), target = token('t', 400, 100, 'huge');
  const reference = engine.cover(observer, target, {exhaustive: true});
  settings.geometry3DHierarchy = true;
  const optimized = engine.cover(observer, target);
  assert.equal(optimized.coverType, reference.coverType);
  assert.ok(reference.percentage >= optimized.visibilityMin && reference.percentage <= optimized.visibilityMax);
  assert.ok(optimized.metrics.subdivisions > 0 || optimized.metrics.classifiedPoints > 0);
});
test('native rendering reads only prepared 3D results, including hidden-location samples', () => {
  const {engine} = system(), observer = token('a'), target = token('t', 250, 50);
  engine.prepareNative(observer, [target]);
  const source = {...engine.peekGeometry(observer).origins[0], object: observer};
  const point = engine.peekGeometry(target).points[0], queries = engine.stats.queries;
  for (let i = 0; i < 100; i++) assert.equal(engine.nativeLOS(source, target, point), true);
  assert.equal(engine.stats.queries, queries); engine.invalidate(); assert.equal(engine.nativeLOS(source, target, point), false);
});
test('percentage migration preserves all six existing choices, runs once and preserves saved new settings', async () => {
  const values = new Map(DEFAULT_COVER_RULES.map((v, i) => [`coverPoints${i}`, v])); values.set('coverPoints3', 'greater');
  const storage = new Map([[ID + '.coverPercent20', true]]); values.set('coverPercent20', 'lesser');
  let writes = 0; const settings = {get: (_id, k) => values.get(k), storage: new Map([['world', storage]]), set: async (_id, k, v) => {values.set(k, v); writes++;}};
  await migrateCoverPercentages(settings); const before = writes; await migrateCoverPercentages(settings);
  assert.equal(writes, before); assert.deepEqual(getCoverRules(settings), ['blocked', 'lesser', 'standard', 'greater', 'none', 'none']);
});

test('hierarchy matches exhaustive sampling in randomized finite-wall scenes and custom cover bands', () => {
  let seed = 881; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  for (let scene = 0; scene < 70; scene++) {
    const walls = Array.from({length: 5}, () => ({c: [100 + rnd() * 250, rnd() * 300 - 100, 100 + rnd() * 250, rnd() * 300 - 100], sight: rnd() < .15 ? 10 : 20,
      flags: {'wall-height': {bottom: rnd() * 6 - 2, top: 8 + rnd() * 15}}}));
    const {engine, settings} = system(walls, {coverPercentageMigration: 1,
      coverPercent0: 'blocked', coverPercent20: 'none', coverPercent40: 'greater', coverPercent60: 'lesser', coverPercent80: 'standard', coverPercent100: 'none'});
    const observer = token('a', 0, rnd() * 100), target = token('t', 450, 50 + rnd() * 100, 'lg', rnd() * 10);
    const reference = engine.cover(observer, target, {exhaustive: true}); settings.geometry3DHierarchy = true;
    const optimized = engine.cover(observer, target);
    assert.equal(reference.coverType, optimized.coverType, `scene ${scene}`);
  }
});

test('3D installation leaves native detection untouched and performs no movement-time body preparation', () => {
  const hooks = new Map(), old = {game: globalThis.game, canvas: globalThis.canvas, CONFIG: globalThis.CONFIG, Hooks: globalThis.Hooks};
  const observer = token('a'), target = token('t', 250, 50), {c} = system();
  c.ready = true; c.scene = {tokens: [observer.document, target.document]}; c.perception = {update() {}};
  const native = () => 'native', mode = {_testLOS: native};
  globalThis.canvas = c; globalThis.CONFIG = {Canvas: {detectionModes: {basicSight: mode}}};
  globalThis.game = {settings: {get: (_id, key) => key === 'geometryMode' ? '3d' : false}, modules: new Map([[ID, {}]])};
  globalThis.Hooks = {on(name, callback) {hooks.set(name, callback);}};
  geometry3D.clear(); const before = {...geometry3D.stats};
  try {
    installGeometry3D();
    assert.equal(mode._testLOS, native, 'native LOS must not be replaced by a body-cache gate');
    assert.equal(hooks.has('refreshToken'), false);
    assert.equal(hooks.has('initializeVisionSources'), false);
    observer.movementAnimationPromise = Promise.resolve();
    for (let frame = 0; frame < 120; frame++) {
      observer.center.x += 1.35; target.center.y += .71;
      hooks.get('updateToken')(observer.document, {x: observer.center.x, y: observer.center.y});
      assert.equal(mode._testLOS({}, {}, target, {point: target.center}), 'native');
    }
    assert.deepEqual(geometry3D.stats, before); assert.equal(geometry3D.native.size, 0);
    hooks.get('updateWall')(); assert.equal(geometry3D.rays.size, 0);
    hooks.get('canvasTearDown')();
  } finally {geometry3D.clear(); for (const [name, value] of Object.entries(old)) if (value === undefined) delete globalThis[name]; else globalThis[name] = value;}
});

test('native-rounded fractional origins and native center wall offsets match prepared 3D cache keys', () => {
  const {engine} = system(), observer = token('a', 50.35, 51.7, 'sm'), target = token('t', 251.25, 52.4);
  observer.vision = {x: 51, y: 52, active: true};
  engine.prepareNative(observer, [target]);
  const sample = engine.peekGeometry(observer), point = engine.peekGeometry(target).points[0];
  assert.ok(sample.origins.every(p => Number.isInteger(p.x) && Number.isInteger(p.y)));
  assert.equal(sample.origins[0].x, 51, 'retain native adjusted center, not just rounded token center');
  for (const origin of engine.cachedSafeOrigins(observer)) assert.equal(engine.nativeLOS({...origin, object: observer}, target, point), true);
});

test('geometry invalidation ignores other scenes and retains collision rays across light-only updates',()=>{
  const old={game:globalThis.game,canvas:globalThis.canvas,Hooks:globalThis.Hooks},hooks=new Map();
  globalThis.canvas={scene:{id:'viewed'}};globalThis.game={settings:{get:()=>false},modules:new Map([[ID,{}]])};
  globalThis.Hooks={on:(name,fn)=>hooks.set(name,fn)};geometry3D.clear();
  try{
    installGeometry3D();geometry3D.rays.set('collision',true);const epoch=geometry3D.wallEpoch;
    hooks.get('updateWall')({parent:{id:'other'}});assert.equal(geometry3D.wallEpoch,epoch);
    hooks.get('updateAmbientLight')({parent:{id:'viewed'}});assert.equal(geometry3D.wallEpoch,epoch);assert.equal(geometry3D.rays.size,1);
    hooks.get('updateScene')({id:'viewed'},{flags:{unrelated:true}});assert.equal(geometry3D.rays.size,1);
    hooks.get('updateWall')({parent:{id:'viewed'}});assert.equal(geometry3D.wallEpoch,epoch+1);assert.equal(geometry3D.rays.size,0);
  }finally{geometry3D.clear();for(const [key,value]of Object.entries(old))if(value===undefined)delete globalThis[key];else globalThis[key]=value;}
});

test('moving-target events update only affected 3D pairs, retaining unrelated and unchanged caches', () => {
  const {engine} = system(), a = token('a'), b = token('b', 60, 60), moving = token('t', 250, 50), other = token('u', 300, 50);
  a.vision = {active: true}; b.vision = {active: true}; const tokens = [a, b, moving, other];
  engine.prepareChanged(tokens);
  const untouched = engine.native.get('a|u'), oldTarget = engine.native.get('a|t');
  const queries = engine.stats.queries, rays = engine.stats.rays;
  engine.prepareChanged(tokens, moving);
  assert.equal(engine.stats.queries, queries); assert.equal(engine.stats.rays, rays);
  moving.center.x += 10.25; moving.movementAnimationPromise = Promise.resolve();
  engine.prepareChanged(tokens, moving);
  assert.equal(engine.native.get('a|u'), untouched);
  assert.notEqual(engine.native.get('a|t'), oldTarget);
  assert.equal(engine.nativeLOS({...engine.peekGeometry(a).origins[0], object: a}, moving, engine.peekGeometry(moving).points[0]), true);
  assert.ok(engine.stats.queries - queries <= 2, 'one broad-phase query per affected pair, not per ray');
});

test('batched wall candidates preserve finite-height visibility through an animated wall crossing', () => {
  const {engine} = system([{c: [150, -100, 150, 200], sight: 20, flags: {'wall-height': {bottom: 0, top: 20}}}]);
  const observer = token('a'), target = token('t', 250, 50); observer.vision = {active: true};
  const check = expected => {engine.prepareChanged([observer, target], target);
    const origin = engine.peekGeometry(observer).origins[0], point = engine.peekGeometry(target).points.find(p => p.central);
    assert.equal(engine.nativeLOS({...origin, object: observer}, target, point), expected);};
  check(false); target.movementAnimationPromise = Promise.resolve(); target.center.x = 100; check(true);
  target.center.x = 250; check(false);
  target.center.x = 100; check(true); target.document.level = 'upper'; engine.prepareChanged([observer, target], target);
  assert.equal(engine.native.size, 0, 'changing levels removes a previously visible pair');
  target.document.level = undefined; check(true); engine.prepareChanged([observer]);
  assert.equal(engine.native.size, 0, 'deleted targets do not leave stale native entries');
});

test('3D action sight spans open native levels; rendering/cover remain separate and reversed wall bounds fail closed', () => {
  const {engine} = system(), observer = token('a'), target = token('b', 250, 50);
  observer.document.level = 'ground'; target.document.level = 'upper';
  assert.equal(engine.visible(observer, target), true);
  assert.equal(engine.cover(observer, target).status, 'unavailable');
  engine.prepareNative(observer, [target]);
  assert.equal(engine.native.size, 0);
  assert.throws(() => wallVolume({c: [0, 0, 1, 1], flags: {'wall-height': {bottom: 10, top: 5}}}), /Invalid wall volume/);
});

test('committed positions, not interpolated display positions, determine the 3D sample geometry', () => {
  const object = token('a'); Object.assign(object.document, {x: 100, y: 200, width: 1, height: 1});
  object.center = {x: -999, y: -999};
  const d = dimensions3D(object, 20, 100); assert.equal(d.x, 150); assert.equal(d.y, 250);
  const {engine} = system(); const first = engine.prepareGeometry(object);
  object.center = {x: 700, y: 700}; assert.equal(engine.prepareGeometry(object), first);
});

test('native surface collision is retained and hierarchy cannot certify an empty wall region through a floor', () => {
  const {engine, c, settings} = system();
  const observer = token('a'), target = token('t', 250, 50, 'lg', 15);
  let calls = 0; c.scene = {testSurfaceCollision(a, b) {calls++; return a.elevation < 12 && b.elevation >= 12;}, getSurfaces: () => [{}]};
  const reference = engine.cover(observer, target, {exhaustive: true});
  settings.geometry3DHierarchy = true; const optimized = engine.cover(observer, target);
  assert.ok(calls > 0); assert.equal(reference.coverType, optimized.coverType);
});


test('visual rays count opaque wall contacts at target cube boundaries without changing cover endpoint rules',()=>{
 const wall={c:[100,-500,100,500],sight:20,move:1,door:1,ds:0};
 const {engine}=system([wall]),observer=token('observer',150,50),target=token('target',50,50);
 const a={x:150,y:50,elevation:4.5},b={x:100,y:50,elevation:5};
 assert.equal(engine.blocked(a,b,observer),false,'legacy cover endpoint convention is retained');
 assert.equal(engine.blocked(a,b,observer,null,'sight',null,true),true,'visual endpoint contacts use their own collision cache');
 assert.equal(engine.visible(observer,target),false);
 wall.ds=1;engine.clear();assert.equal(engine.visible(observer,target),true);
});

test('reported wall corner retains five-point cover weighting in 3D with the configured margin', () => {
  // Coordinates and 60% margin reconstructed from the supplied debug report.
  const walls=[{c:[4500,3200,4800,3200],sight:20},{c:[4800,3200,4800,3500],sight:20}];
  for (const hierarchy of [false,true]) for (const margin of [60,100]) {
    const {engine}=system(walls,{geometry3DHierarchy:hierarchy,coverMarginPercent:margin});
    const attacker=token('attacker',4250,2950), target=token('target',4850,3250);
    const exact=engine.cover(attacker,target,{exhaustive:true});
    const fast=engine.cover(attacker,target);
    assert.equal(exact.coverType,'standard');
    assert.equal(exact.percentage,40,'two exposed vertical corner pairs have the same weight as two of five planar points');
    assert.equal(fast.coverType,exact.coverType);
    const roll=preRollCover({original:(_check,context)=>context,enabled:()=>true,automatic:()=>true,
      resolveTokens:()=>({attacker,target}),calculate:(a,t)=>engine.cover(a,t),report:e=>{throw e;}});
    assert.equal(roll({}, {type:'attack-roll',dc:{slug:'ac',value:17,statistic:{modifiers:[]}}}).dc.value,19);
  }
});
test('3D cover does not count a body face touching an opaque wall as exposed',()=>{
  const {engine}=system([{c:[150,-1000,150,1000],sight:20}],{coverMarginPercent:0});
  assert.equal(engine.cover(token('a'),token('t',200,50),{exhaustive:true}).coverType,'blocked');
});

test('long movement sessions retain the latest 20000 collision entries across invalidations',()=>{
  const system=new Geometry3DSystem();
  for(const cache of [system.rays,system.inclusions]){
    for(let i=0;i<100000;i++)cache.set(i,i%2===0);
    assert.equal(cache.size,20000);
    assert.equal(cache.keys().next().value,80000);
    cache.set(80000,false);
    assert.equal(cache.size,20000);
    system.invalidate({walls:true});
    for(let i=0;i<=20000;i++)cache.set(i,true);
    assert.equal(cache.size,20000);
    assert.equal(cache.keys().next().value,1);
  }
});

test('blocked 3D visual samples share one wall query and cached repeats need none',()=>{
 const wall={c:[100,-500,100,500],sight:20,move:1,door:1,ds:0};
 const {engine}=system([wall]),observer=token('observer',250,50),target=token('target',-50,50);
 engine.safeOrigins(engine.prepareGeometry(observer),observer);
 const before=engine.stats.queries;
 assert.equal(engine.visible(observer,target),false);
 assert.equal(engine.stats.queries-before,1);
 assert.equal(engine.visible(observer,target),false);
 assert.equal(engine.stats.queries-before,1);
 wall.ds=1;engine.invalidate({walls:true});
 assert.equal(engine.visible(observer,target),true);
});

test('cover reuse survives ray evictions but respects changes to either token, settings and walls',()=>{
 const wall={c:[150,-500,150,500],sight:20,move:1,door:1,ds:0};
 const {engine,settings}=system([wall]),a=token('a'),b=token('b',350,50);
 const first=engine.cover(a,b);
 assert.equal(first.coverType,'blocked');
 first.coverType='none';
 engine.rays.clear();
 const cached=engine.cover(a,b);
 assert.equal(cached.coverType,'blocked');
 assert.equal(cached.metrics.resultCacheHit,true);
 assert.equal(cached.metrics.rays,0);
 for(const change of [()=>a.center.x++,()=>b.center.y++,()=>settings.coverMarginPercent=25,
    ()=>settings.geometry3DHierarchy=true,()=>a.vision={data:{externalRadius:12}}]){
   change();
   assert.ok(!engine.cover(a,b).metrics.resultCacheHit);
   assert.equal(engine.cover(a,b).metrics.resultCacheHit,true);
 }
 wall.ds=1;engine.invalidate({walls:true});
 assert.equal(engine.cover(a,b).coverType,'none');
});
