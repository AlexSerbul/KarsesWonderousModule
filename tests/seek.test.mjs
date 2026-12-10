import {test} from "node:test";
import assert from "node:assert/strict";
import {seekAction, resolveSeek, seekReach, prepareSeekRoll, inSeekArea,nativeHearingReach} from "../scripts/seek.mjs";
const ID = "multi-point-token-vision";
function setup() {
  const settings = {seekEnabled: true, searchEnabled: true, seekMode: "relaxed", seekBurstRadius: 30, searchRadius: 30, stealthSenseReview: true};
  const scene = {id: "scene", tokens: []};
  const actor = () => ({statuses: new Set(), itemTypes: {effect: [], feat: []}, system: {perception: {senses: []}}, hasCondition(slug) {return this.statuses.has(slug);}});
  const seeker = {id: "one", uuid: "Scene.scene.Token.one", parent: scene, actor: actor(), detectionModes: [{id: "basicSight", enabled: true, range: 120}]};
  const target = {id: "two", parent: scene, actor: actor()};
  seeker.object = {document: seeker, actor: seeker.actor, center: {x: 0, y: 0}, vision: {origin: {x: 0, y: 0}, los: {contains: (x, y) => CONFIG.Canvas.detectionModes.basicSight.testVisibility(null, {}, {object: null, tests: [{point: {x, y, elevation: target.elevation ?? 0}}]})}}, distanceTo: () => 20};
  target.object = {document: target, actor: target.actor, center: {x: 200, y: 0}};
  scene.tokens.push(seeker, target);
  globalThis.game = {settings: {get: (_id, key) => settings[key]}, release: {generation: 14}, user: {id: "player", color: "#ffffff"}, modules: new Map()};
  globalThis.canvas = {scene, ready: true, grid: {size: 100, measurePath: ([a, b]) => ({distance: Math.hypot(b.x - a.x, b.y - a.y) / 10})}, dimensions: {distancePixels: 10}};
  globalThis.ui = {notifications: {info() {}, warn() {}}};
  globalThis.CONFIG = {Canvas: {detectionModes: {basicSight: {testVisibility(_source, _mode, options) {assert.equal(options.object, null); return true;}}}, polygonBackends: {sound: {testCollision: () => false}}}};
  return {settings, seeker, target, scene};
}

test("Seek recognition is explicit; native Perception/initiative/rerolls are not mistaken for a new Seek", () => {
  assert.equal(seekAction({type: "perception-check", options: ["action:seek"]}), "seek");
  assert.equal(seekAction({type: "perception-check", options: new Set(["action:search"])}), "search");
  assert.equal(seekAction({type: "initiative", options: ["action:seek"]}), null);
  assert.equal(seekAction({type: "perception-check", options: []}), null);
  assert.equal(seekAction({type: "perception-check", options: ["action:seek"], isReroll: true}), null);
});
for (const [previous, total, ceiling, expected] of [["undetected", 25, "observed", "hidden"], ["unnoticed", 35, "observed", "observed"],
  ["hidden", 25, "observed", "observed"], ["undetected", 35, "hidden", "hidden"], ["hidden", 35, "concealed", "concealed"],
  ["unnoticed", 35, "undetected", "undetected"], ["undetected", 5, "observed", "undetected"]]) {
  test("Seek " + previous + "/" + total + "/" + ceiling + " -> " + expected, () => {
    assert.equal(resolveSeek({previous, total, dc: 20, natural: 12, ceiling}).state, expected);
  });
}
test("review retains numeric degree, and Search rechecks cannot downgrade knowledge gained since the saved roll", () => {
  const base = {previous: "undetected", total: 25, dc: 20, natural: 12, ceiling: "observed"};
  assert.equal(resolveSeek({...base, current: "observed"}).state, "observed");
  assert.equal(resolveSeek({...base, current: "observed", total: 5}).state, "observed");
  const review = resolveSeek({...base, issues: ["Uncertain sense"]});
  assert.equal(review.state, "undetected"); assert.equal(review.degree, 2); assert.equal(review.status, "review");
});
test("strict burst checks footprint samples and native grid distance, not just the target center", () => {
  const {target} = setup(); target.object.mechanicalBounds = {x: 100, y: -50, width: 400, height: 100}; target.object.center = {x: 300, y: 0};
  assert.equal(inSeekArea(target, {scene: "scene", x: 0, y: 0, radius: 15}), true);
  assert.equal(inSeekArea(target, {scene: "other", x: 0, y: 0, radius: 15}), false);
  target.level = {id: "upstairs"}; assert.equal(inSeekArea(target, {scene: "scene", x: 0, y: 0, radius: 99, level: "ground"}), false);
});
test("native visual reach ignores the target's hidden state only for the location query; Invisible still caps the outcome", () => {
  const {seeker, target} = setup(); target.actor.statuses.add("invisible");
  assert.equal(seekReach(seeker, target).ceiling, "hidden");
  seeker.actor.system.perception.senses.push({type: "see-invisibility", acuity: "precise", range: null});
  assert.equal(seekReach(seeker, target).ceiling, "concealed");
  target.actor.statuses.clear(); assert.equal(seekReach(seeker, target).ceiling, "observed");
});

test('elevated Seek and Search areas test vertical body distance across open scene levels',()=>{
  const {target}=setup();target.elevation=40;target.level='upper';
  Object.assign(canvas,{dimensions:{distancePixels:20},grid:{size:100,distance:5}});
  target.object.center={x:0,y:0};
  const area={scene:'scene',x:0,y:0,elevation:0,radius:30,level:'ground'};
  assert.equal(inSeekArea(target,area),false);
  target.elevation=25;assert.equal(inSeekArea(target,area),true);
  area.elevation=50;target.elevation=10;assert.equal(inSeekArea(target,area),false);
  target.elevation=45;assert.equal(inSeekArea(target,area),true);
});
test("precise scent observes ordinary invisibility; Disappearance blocks it but allows indirect Seek to Hidden", () => {
  const {seeker, target} = setup(); seeker.actor.statuses.add("blinded"); target.actor.statuses.add("invisible");
  seeker.actor.system.perception.senses = [{type: "scent", acuity: "precise", range: 30}];
  assert.equal(seekReach(seeker, target).ceiling, "observed");
  target.actor.itemTypes.effect.push({slug: "kwm-disappearance"});
  const reach = seekReach(seeker, target); assert.equal(reach.ceiling, "hidden"); assert.equal(reach.review, false);
  seeker.object.distanceTo = () => 31; assert.equal(seekReach(seeker, target).reachable, false);
});
test("imprecise/vague senses cannot promote a creature to Observed, and deafness removes hearing reach", () => {
  const {seeker, target} = setup(); seeker.actor.statuses.add("blinded");
  seeker.actor.system.perception.senses = [{type: "scent", acuity: "imprecise", range: 30}];
  assert.equal(seekReach(seeker, target, {nativeHearing: true}).ceiling, "hidden");
  seeker.actor.system.perception.senses[0].acuity = "vague"; assert.equal(seekReach(seeker, target, {nativeHearing: true}).ceiling, "undetected");
  seeker.actor.flags={[ID]:{hearing:{enabled:true,acuity:'imprecise',range:30}}};
  seeker.actor.system.perception.senses = []; seeker.detectionModes = {hearing: {enabled: true, range: 30}};
  assert.equal(seekReach(seeker, target, {nativeHearing: true}).ceiling, "hidden");
  seeker.actor.statuses.add("deafened"); assert.equal(seekReach(seeker, target, {nativeHearing: true}).reachable, false);
});
test("Relaxed Seek skips placement; Strict v14 uses native temporary region placement and configured radius", async () => {
  const {seeker, settings} = setup(); let placements = 0;
  canvas.regions = {async placeRegion(data, options) {placements++; assert.equal(options.create, false); assert.equal(data.shapes[0].radius, 450); return {shapes: [{x: 200, y: 0}]};}};
  const context = {type: "perception-check", options: ["action:seek"], token: seeker};
  const relaxed = await prepareSeekRoll(context); assert.equal(relaxed.kwmSeekArea, null); assert.equal(placements, 0);
  settings.seekMode = "strict"; settings.seekBurstRadius = 45;
  const strict = await prepareSeekRoll(context); assert.equal(placements, 1); assert.equal(strict.kwmSeekArea.radius, 45);
  assert.equal(strict.rollMode, "blindroll"); assert.equal(strict.messageMode, "blind");
  canvas.regions.placeRegion = async () => null; assert.equal(await prepareSeekRoll(context), null, "Cancel prevents the roll");
});
test("Strict v13 waits for confirmed native placement and cleans up after cancellation", async () => {
  const {seeker, settings} = setup(); settings.seekMode = "strict"; game.release.generation = 13;
  const events = new Map(), listeners = new Map();
  globalThis.Hooks = {on(name, fn) {events.set(name, fn);}, off(name) {events.delete(name);}};
  globalThis.foundry = {utils: {randomID: () => "nonce"}};
  globalThis.document = {addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener: name => listeners.delete(name)};
  canvas.stage = {on: (name, fn) => listeners.set(name, fn), off: name => listeners.delete(name)};
  let cleanup = 0, removed = 0;
  canvas.templates = {clearPreviewContainer: () => cleanup++, async createPreview(data) {
    assert.equal(data.distance, 30);
    queueMicrotask(() => events.get("createMeasuredTemplate")({x: 300, y: 100, distance: 30, getFlag: () => "nonce", async delete() {removed++;}}));
  }};
  const context = {type: "perception-check", options: ["action:seek"], token: seeker};
  const result = await prepareSeekRoll(context); assert.equal(result.kwmSeekArea.x, 300); assert.equal(removed, 1); assert.equal(events.size, 0);
  canvas.templates.createPreview = async () => {queueMicrotask(() => events.get("canvasTearDown")());};
  assert.equal(await prepareSeekRoll(context), null); assert.equal(cleanup, 1); assert.equal(listeners.size, 0);
});


test("Seek tests inset corners for a Medium creature when its center and all native center-tolerance points are occluded", () => {
  const {seeker, target} = setup();
  target.object.w = 100; target.object.h = 100; target.object.mechanicalBounds = {x: 150, y: -50, width: 100, height: 100};
  target.actor.statuses.add("hidden");
  CONFIG.Canvas.detectionModes.basicSight.testVisibility = (_source, _mode, config) => {
    assert.equal(config.object, null, "Seek queries geometry independently of the target's Hidden status");
    return config.tests.some(test => test.point.x > 240 && test.point.y < -40);
  };
  const reached = seekReach(seeker, target);
  assert.equal(reached.reachable, true); assert.equal(reached.ceiling, "observed"); assert.equal(reached.review, false);
});

for (const generation of [13, 14]) test(`v${generation}: hearing and echolocation use the native direction option`, () => {
  const {seeker, target} = setup(); game.release.generation = generation; seeker.actor.statuses.add("blinded");
  const oldFoundry = globalThis.foundry, oldConst = globalThis.CONST;
  try {
    globalThis.CONST = {EDGE_DIRECTION_MODES: {REVERSED: 7}};
    const polygon = {};
    Object.defineProperty(polygon, "WALL_DIRECTION_MODES", {get() {
      assert.equal(generation, 13, "v14 must never read the deprecated constant"); return {REVERSED: 8};
    }});
    globalThis.foundry = {canvas: {geometry: {PointSourcePolygon: polygon}}};
    seeker.detectionModes = [{id: "hearing", enabled: true, range: 30}];
    seeker.actor.system.perception.senses = [{type: "echolocation", acuity: "precise", range: 30}];
    let calls = 0;
    CONFIG.Canvas.polygonBackends.sound.testCollision = (_a, _b, options) => {
      calls++;
      assert.equal(options[generation >= 14 ? "edgeDirectionMode" : "wallDirectionMode"], generation >= 14 ? 7 : 8);
      assert.equal(Object.hasOwn(options, generation >= 14 ? "wallDirectionMode" : "edgeDirectionMode"), false);
      return false;
    };
    seekReach(seeker, target); assert.ok(calls >= 1);
  } finally {globalThis.foundry = oldFoundry; globalThis.CONST = oldConst;}
});

test("window-aware sight polygon confirms visual Seek without native detector reach", () => {
  const {seeker, target} = setup(); target.elevation = 15;
  seeker.detectionModes[0].range = Infinity;
  seeker.detectionModes.push({id: "hearing", enabled: true, range: Infinity});
  seeker.actor.system.perception.senses = [{type: "scent", acuity: "precise", range: undefined}];
  CONFIG.Canvas.detectionModes.basicSight.testVisibility = (_source, _mode, {tests}) => {
    assert.ok(tests.length); for (const sample of tests) assert.equal(sample.point.elevation, 15);
    return true;
  };
  const reach = seekReach(seeker, target);
  assert.equal(reach.nativeVisualState, "observed"); assert.equal(reach.ceiling, "observed");
  assert.equal(reach.reachable, true); assert.equal(reach.review, false);
});

test("Seek honors native window polygon boundaries and does not call native target detectors", () => {
  const {seeker, target} = setup();
  CONFIG.Canvas.detectionModes.basicSight.testVisibility = () => {throw Error("Native detector must not gate visual Seek");};
  seeker.object.vision.los = {contains: () => false};
  assert.equal(seekReach(seeker, target).reachable, false);
  seeker.object.vision._mpvChildren = [{los: {contains: () => true}}];
  assert.equal(seekReach(seeker, target).ceiling, "observed");
  seeker.actor.statuses.add("blinded"); assert.equal(seekReach(seeker, target).reachable, false);
});

test("Observed visual reach never evaluates special senses; visual concealment can be improved by precise scent", () => {
  const {seeker, target} = setup();
  let reads = 0;
  Object.defineProperty(seeker.actor.system.perception, "senses", {configurable: true, get() {reads++; throw Error("senses must not run");}});
  assert.equal(seekReach(seeker, target).ceiling, "observed"); assert.equal(reads, 0);
  Object.defineProperty(seeker.actor.system.perception, "senses", {value: [{type: "scent", acuity: "precise", range: 30}], configurable: true});
  target.actor.statuses.add("concealed");
  assert.equal(seekReach(seeker, target).ceiling, "observed", "precise scent can improve a visually Concealed target");
});

test('See the Unseen and native seeInvisibility detection modes respect range and Blinded', () => {
  const {seeker, target} = setup(); target.actor.statuses.add('invisible');
  seeker.actor.system.perception.senses = [{type: 'see-invisibility', range: 10}];
  assert.equal(seekReach(seeker, target).ceiling, 'hidden');
  seeker.actor.system.perception.senses[0].range = 20; assert.equal(seekReach(seeker, target).ceiling, 'concealed');
  seeker.actor.system.perception.senses = []; seeker.detectionModes = [{id: 'seeInvisibility', enabled: true, range: 20}];
  assert.equal(seekReach(seeker, target).ceiling, 'concealed');
  seeker.detectionModes[0].range = 0; assert.equal(seekReach(seeker, target).ceiling, 'hidden');
  seeker.detectionModes[0].range = 20; seeker.actor.statuses.add('blinded'); seeker.actor.statuses.add('deafened');
  assert.notEqual(seekReach(seeker, target).ceiling, 'concealed');
});

test('Seek preserves the single-window threshold policy instead of rebuilding extra corner cones', () => {
  const {seeker, target} = setup(); let unified = true, calls = [];
  canvas.dimensions.maxR = 1000;
  const parent = seeker.object.vision;
  Object.assign(parent, {x: 0, y: 0, elevation: 0, data: {}, _getPolygonConfiguration: () => ({useThreshold: true, level: {id: 'ground'}})});
  const child = {x: 40, y: 0, elevation: 0, data: {}, get _mpvSingleWindowCone() {return unified;}, _getPolygonConfiguration: () => ({useThreshold: !unified, level: {id: 'ground'}})};
  parent._mpvChildren = [child];
  CONFIG.Canvas.polygonBackends.sight = {create(origin, config) {calls.push(config.useThreshold); return {contains: () => origin.x === 40 && config.useThreshold};}};
  CONFIG.Canvas.polygonBackends.sound.testCollision = () => true;
  assert.equal(seekReach(seeker, target).reachable, false);
  assert.deepEqual(calls, [true, false]);
  unified = false; calls = [];
  assert.equal(seekReach(seeker, target).ceiling, 'observed');
  assert.deepEqual(calls, [true, true]);
});

test('PF2e Seek keeps its degree transitions even with vision, and respects sensory limits', () => {
  for (const previous of ['hidden', 'undetected', 'unnoticed']) for (const [total, degree] of [[5, 0], [15, 1], [25, 2], [35, 3]]) {
    const result = resolveSeek({previous, current: previous, total, dc: 20, natural: 12, ceiling: 'observed'});
    const expected = degree < 2 ? previous : degree === 3 || previous === 'hidden' ? 'observed' : 'hidden';
    assert.equal(result.state, expected, `${previous}/${degree}`);
    const imprecise = resolveSeek({previous, current: previous, total, dc: 20, natural: 12, ceiling: 'hidden'});
    assert.equal(imprecise.state, degree < 2 ? previous : 'hidden');
  }
});

test('successful hearing-only Seek respects Hidden ceiling even if the observer previously saw the creature',()=>{
 for(const total of [25,35])assert.equal(resolveSeek({previous:'undetected',current:'observed',total,dc:20,natural:12,ceiling:'hidden'}).state,'hidden');
 assert.equal(resolveSeek({previous:'undetected',current:'observed',total:25,dc:20,natural:12,ceiling:'observed'}).state,'observed');
});


test('native hearing uses the ordinary 30-foot cap before one center-path test, unless explicitly extended',()=>{
 const {seeker,target}=setup();let calls=0;
 seeker.detectionModes=[{id:'hearing',enabled:true,range:Infinity}];
 CONFIG.Canvas.polygonBackends.sound.testCollision=(a,b)=>{calls++;assert.equal(a.x,seeker.object.center.x);assert.equal(b.x,target.object.center.x);return false;};
 assert.equal(nativeHearingReach(seeker,target,31),false);assert.equal(calls,0);
 seeker.actor.system.perception.senses=[{type:'hearing',acuity:'imprecise',range:60}];
 assert.equal(nativeHearingReach(seeker,target,31),true);assert.equal(calls,1);
 assert.equal(nativeHearingReach(seeker,target,61),false);assert.equal(calls,1);
});
