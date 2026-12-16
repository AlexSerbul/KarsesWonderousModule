import {sensoryContactKey} from '../scripts/sensory-path.mjs';
import {test} from "node:test";
import assert from "node:assert/strict";
import {installScent, prepareScentObserver, lookupScent, lookupHearing, scentTokenVisibility} from "../scripts/scent.mjs";
import {auditSenses} from "../scripts/stealth-senses.mjs";
import {prepareSeekRoll, seekReach, resolveSeek} from "../scripts/seek.mjs";
import {detectionState} from "../scripts/stealth.mjs";
import {scentVisibility} from "../scripts/main.mjs";
import {resolveStealth} from "../scripts/stealth-rules.mjs";
import {geometry3D} from '../scripts/vision-3d.mjs';
const ID = "multi-point-token-vision";

for (const acuity of ["precise", "imprecise"]) for (const protection of ["disappearance", "foil-senses", "precautions", "negate-aroma"]) {
  test(`${acuity} scent: ${protection} has distinct Sneak, passive-update and active-Seek behavior`, async () => {
    const f = fixture({acuity, visualLOS: false, movement: true});
    f.target.actor.statuses.add("invisible");
    f.observer.actor.statuses.add("deafened");
    if (protection === "disappearance") f.target.actor.itemTypes.effect.push({slug: "kwm-disappearance"});
    if (protection === "negate-aroma") f.target.actor.itemTypes.effect.push({slug: "spell-effect-negate-aroma"});
    if (protection === "foil-senses") f.target.actor.itemTypes.feat.push({slug: "foil-senses"});
    await prepareScentObserver(f.observer, [f.target]);
    const senses = auditSenses(f.observer, f.target);
    const result = resolveStealth({action: "sneak", previous: "hidden", total: 30, dc: 20, natural: 12,
      cover: "standard", invisible: true, specialSenses: senses,
      foilSenses: f.target.actor.itemTypes.feat.some(item => item.slug === "foil-senses"), precautions: protection === "precautions"});
    const expected = protection === "disappearance" && acuity === "imprecise" ? "hidden" : "undetected";
    assert.equal(result.proposedState ?? result.state, expected);
    f.target.flags[ID] = {stealth: {active: true, observers: {[f.observer.id]: {
      calculated: {state: expected}, stealth: {valid: true, rollId: "sneak"}, source: "stealth"}}}};
    f.target.x += 8; await f.dispatch("updateToken", f.target, {x: f.target.x});
    assert.equal(detectionState(f.target, f.observer), expected, "passive movement must preserve the stored Stealth result");
    if (expected === "undetected") assert.equal(scentTokenVisibility(f.target, [f.observer], detectionState), null);
    const reach = seekReach(f.observer, f.target);
    if (protection === "negate-aroma") {
      assert.equal(lookupScent(f.observer, f.target).reachable, false);
      assert.equal(reach.reachable, false, "masked scent supplies no active Seek path");
    } else {
      const ceiling=acuity==='precise'&&protection!=='disappearance'?'observed':'hidden';
      assert.equal(reach.ceiling, ceiling);
      assert.equal(resolveSeek({previous: expected, current: expected, total: 30, dc: 20, natural: 12, ceiling: reach.ceiling}).state,
        ceiling, "precautions do not grant immunity to a new successful Seek");
    }
  });
}

test("See the Unseen upgrades stale invisible sensory records only with visual reach", () => {
  const f = fixture();
  let sight = true;
  f.observer.object.vision.los = {contains: () => sight};
  f.observer.actor.perception.senses.set("see-invisibility", {type: "see-invisibility", acuity: "precise", range: null});
  f.target.actor.statuses.add("invisible");
  f.target.flags[ID] = {stealth: {observers: {[f.observer.id]: {calculated: {state: "undetected"}, stealth: {valid: false}}}}};
  assert.equal(detectionState(f.target, f.observer), "concealed");
  sight = false; assert.equal(detectionState(f.target, f.observer), "undetected");
  sight = true; f.target.flags[ID].stealth.observers[f.observer.id].stealth.valid = true;
  assert.equal(detectionState(f.target, f.observer), "undetected", "valid Sneak remains intact");
});
function fixture({acuity = "imprecise", range = 30, visualLOS = false, nativeSight = null, movement = false, walls = []} = {}) {
  geometry3D.clear();
  const hooks = new Map(), settings = {scentOnMovement: movement, scentDoorMode: "block", scentDoorPenalty: 10,
    scentIgnoreAdjacentDoors: false, stealthEnabled: true, stealthSenseReview: true, stealthSenseEnvironment: "review"};
  const scene = {id: "scene", grid: {size: 100}, tokens: [], walls};
  const actor = id => ({uuid: `Actor.${id}`, id, documentName: "Actor", itemTypes: {effect: [], feat: [], condition: []},
    statuses: new Set(), system: {traits: {value: []}}, perception: {senses: new Map(), hasVision: true},
    hasCondition(slug) {return this.statuses.has(slug);}});
  const token = (id, x, y) => {
    const d = {id, uuid: `Scene.scene.Token.${id}`, name: id, x, y, width: 1, height: 1, elevation: 0, level: "ground", flags: {}, parent: scene,
      actor: actor(id), detectionModes: [{id: "basicSight", enabled: true, range: 120}], getFlag(namespace, key) {return this.flags[namespace]?.[key];}};
    const object = {document: d, actor: d.actor, isPreview: false, get center() {return this.animatedCenter ?? {x: d.x + d.width * 50, y: d.y + d.height * 50};},
      get w() {return d.width * 100;}, get h() {return d.height * 100;}, get detectionModes() {return d.detectionModes;},
      // Native PF2e measures mechanical document bounds, not animated sprite centers.
      distanceTo(target) {const center=d=>({x:d.x+d.width*50,y:d.y+d.height*50});
        const a=center(this.document),b=center(target.document),dx = Math.abs(a.x - b.x) / 100, dy = Math.abs(a.y - b.y) / 100;
        return (Math.max(dx, dy) + Math.floor(Math.min(dx, dy) / 2)) * 5;}};
    object.vision = {active: true, object, origin: object.center}; d.object = object; scene.tokens.push(d); return d;
  };
  const observer = token("observer", 200, 200), target = token("target", 600, 200);
  observer.actor.perception.senses.set("scent", {type: "scent", label: "Scent", acuity, range});
  let queries = 0, refreshes = 0;
  globalThis.canvas = {ready: true, scene, dimensions: {distancePixels: 20, sceneRect: {x: 0, y: 0, width: 1200, height: 1200}},
    grid: {isSquare: true, isGridless: false, size: 100, distance: 5,
      getOffset: p => ({i: Math.floor(p.y / 100), j: Math.floor(p.x / 100)}),
      getCenterPoint: ({i, j}) => ({x: j * 100 + 50, y: i * 100 + 50}),
      measurePath: ([a, b]) => ({distance: Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) / 20})},
    walls: {quadtree: {getObjects(rect) {queries++; return new Set(walls.filter(w => Math.max(w.c[0], w.c[2]) >= rect.x && Math.min(w.c[0], w.c[2]) <= rect.x + rect.width
      && Math.max(w.c[1], w.c[3]) >= rect.y && Math.min(w.c[1], w.c[3]) <= rect.y + rect.height));}}},
    perception: {update() {refreshes++;}}};
  globalThis.PIXI = {Rectangle: class {constructor(x, y, width, height) {Object.assign(this, {x, y, width, height});}}};
  globalThis.game = {user: {id: "gm", isGM: true}, release: {generation: 14}, modules: new Map([[ID, {api: {}}]]), settings: {get: (_namespace, key) => settings[key]}};
  globalThis.CONFIG = {Canvas: {detectionModes: {basicSight: {testVisibility: () => false}}, polygonBackends: {sound: {testCollision: () => true}}}};
  globalThis.Hooks = {on(name, fn) {const values = hooks.get(name) ?? []; values.push(fn); hooks.set(name, values);}};
  const install = installScent({visualLOS: () => visualLOS, nativeSight: () => nativeSight});
  const dispatch = async (name, ...args) => {for (const handler of hooks.get(name) ?? []) await handler(...args); await install.idle();};
  return {observer, target, scene, settings, walls, hooks, dispatch, system: install.system, queries: () => queries, refreshes: () => refreshes};
}
for (const [acuity, los, expected] of [["precise", true, "observed"], ["precise", false, "observed"], ["imprecise", true, "hidden"], ["vague", false, "undetected"]]) {
  test(`${acuity} scent with geometric sight ${los} has the requested Seek ceiling ${expected}`, async () => {
    const f = fixture({acuity, visualLOS: los}); f.observer.actor.statuses.add("deafened");
    await prepareScentObserver(f.observer, [f.target]);
    const reach = seekReach(f.observer, f.target);
    assert.equal(reach.ceiling, expected); assert.equal(reach.scentOnly, true);
    f.settings.stealthSenseReview = false;
    assert.equal(seekReach(f.observer, f.target).ceiling, expected, "Seek scent is not disabled by the general sense-review switch");
  });
}
test("target movement checks a cached area; observer movement rebuilds once; reads do no wall queries", async () => {
  const f = fixture({movement: true});
  await prepareScentObserver(f.observer, [f.target]); const builds = f.system.stats.builds;
  f.target.x += 23.15; const before = JSON.stringify({x: f.target.x, y: f.target.y});
  await f.dispatch("updateToken", f.target, {x: f.target.x});
  assert.equal(f.system.stats.builds, builds);
  const queries = f.queries();
  for (let n = 0; n < 1000; n++) lookupScent(f.observer, f.target);
  assert.equal(f.queries(), queries); assert.equal(f.system.stats.builds, builds);
  assert.equal(JSON.stringify({x: f.target.x, y: f.target.y}), before);
  f.observer.x += 100; await f.dispatch("updateToken", f.observer, {x: f.observer.x});
  assert.equal(f.system.stats.builds, builds + 1);
});
test("movement is optional; absent caches never fall back to an unsafe direct scent distance", async () => {
  const f = fixture();
  assert.equal(auditSenses(f.observer, f.target)[0].inRange, null);
  await f.dispatch("updateToken", f.target, {x: 600}); assert.equal(f.system.stats.builds, 0);
  await prepareScentObserver(f.observer, [f.target]); assert.equal(auditSenses(f.observer, f.target)[0].inRange, true);
});
test("propagation ignores darkness/invisibility but respects incorporeal targets and active aroma masking", async () => {
  const f = fixture({acuity: "precise", visualLOS: true}); f.target.actor.statuses.add("invisible");
  await prepareScentObserver(f.observer, [f.target]); assert.equal(auditSenses(f.observer, f.target)[0].inRange, true);
  f.target.actor.itemTypes.effect.push({slug: "spell-effect-negate-aroma", actor: f.target.actor});
  await f.dispatch("createItem", f.target.actor.itemTypes.effect[0]);
  assert.equal(lookupScent(f.observer, f.target).reachable, false);
  const builds = f.system.stats.builds; f.target.actor.itemTypes.effect = []; f.target.actor.system.traits.value = ["incorporeal"];
  await f.dispatch("updateActor", f.target.actor, {system: {traits: {value: ["incorporeal"]}}});
  assert.equal(lookupScent(f.observer, f.target).reachable, false); assert.equal(f.system.stats.builds, builds);
});
test("wall/door updates invalidate connections and areas; unrelated wall changes do not", async () => {
  const f = fixture({movement: true}); await prepareScentObserver(f.observer, [f.target]);
  const builds = f.system.stats.builds;
  const door = {id: "door", parent: f.scene, c: [500, 0, 500, 1200], move: 1, door: 1, ds: 0}; f.walls.push(door);
  await f.dispatch("createWall", door); assert.equal(f.system.stats.builds, builds + 1);
  assert.equal(lookupScent(f.observer, f.target).reachable, false);
  door.ds = 1; await f.dispatch("updateWall", door, {ds: 1});
  assert.equal(lookupScent(f.observer, f.target).reachable, true);
  const next = f.system.stats.builds; await f.dispatch("updateWall", door, {light: 0}); assert.equal(f.system.stats.builds, next);
});
test("distant wall edits preserve bounded areas, while moving a nearby wall out invalidates its old bounds", async () => {
  const f = fixture({movement: true}); await prepareScentObserver(f.observer, [f.target]); const builds = f.system.stats.builds;
  const far = {id: "far", parent: f.scene, c: [10000, 0, 10000, 100], move: 1};
  f.walls.push(far); await f.dispatch("createWall", far); assert.equal(f.system.stats.builds, builds);
  assert.equal(lookupScent(f.observer, f.target).reachable, true);
  const near = {id: "near", parent: f.scene, c: [500, 0, 500, 1200], move: 1}; f.walls.push(near);
  await f.dispatch("createWall", near); assert.equal(lookupScent(f.observer, f.target).reachable, false);
  await f.dispatch("preUpdateWall", near, {c: [10000, 0, 10000, 100]}); near.c = [10000, 0, 10000, 100];
  await f.dispatch("updateWall", near, {c: near.c}); assert.equal(lookupScent(f.observer, f.target).reachable, true);
});
test("adjacent door penalties use rounded footprint distance, while blocking mode stays absolute", async () => {
  const f = fixture({range: 10, movement: true});
  f.settings.scentDoorMode = "penalty"; f.settings.scentIgnoreAdjacentDoors = true; f.target.x = 400;
  const door = {id: "door", parent: f.scene, c: [400, 0, 400, 1200], move: 1, door: 1, ds: 0}; f.walls.push(door);
  await prepareScentObserver(f.observer, [f.target]); assert.equal(lookupScent(f.observer, f.target).reachable, true);
  f.settings.scentIgnoreAdjacentDoors = false; f.system.invalidate();
  await prepareScentObserver(f.observer, [f.target]); assert.equal(lookupScent(f.observer, f.target).reachable, false);
  f.settings.scentIgnoreAdjacentDoors = true; f.settings.scentDoorMode = "block"; f.system.invalidate();
  await prepareScentObserver(f.observer, [f.target]); assert.equal(lookupScent(f.observer, f.target).reachable, false);
});
test("hit-point/effect updates do not rebuild areas, while an actual scent range change does", async () => {
  const f = fixture({movement: true}); await prepareScentObserver(f.observer, [f.target]); const builds = f.system.stats.builds;
  await f.dispatch("updateActor", f.observer.actor, {system: {attributes: {hp: {value: 12}}}}); assert.equal(f.system.stats.builds, builds);
  f.observer.actor.perception.senses.get("scent").range = 10;
  await f.dispatch("updateActor", f.observer.actor, {system: {perception: {senses: []}}});
  assert.equal(f.system.stats.builds, builds + 1); assert.equal(lookupScent(f.observer, f.target).reachable, false);
});
test("movement detection preserves GM overrides, existing Stealth, and vague scent location secrecy", async () => {
  const f = fixture({movement: true}); await prepareScentObserver(f.observer, [f.target]);
  assert.equal(detectionState(f.target, f.observer), "hidden");
  f.target.flags[ID] = {stealth: {active: true, observers: {[f.observer.id]: {state: "undetected", source: "sneak"}}}};
  assert.equal(detectionState(f.target, f.observer), "undetected");
  assert.equal(scentTokenVisibility(f.target, [f.observer], detectionState), null);
  f.target.flags[ID].stealth.observers[f.observer.id] = {state: "unnoticed", manual: true};
  assert.equal(detectionState(f.target, f.observer), "unnoticed");
  const vague = fixture({movement: true, acuity: "vague"}); await prepareScentObserver(vague.observer, [vague.target]);
  assert.equal(scentTokenVisibility(vague.target, [vague.observer], detectionState), null);
});
test("Foil Senses supplies scent precautions and movement cannot reveal a successful Sneak", async () => {
  const f = fixture({movement: true, acuity: "precise", visualLOS: true});
  f.target.actor.itemTypes.feat.push({slug: "foil-senses"});
  await prepareScentObserver(f.observer, [f.target]);
  const senses = auditSenses(f.observer, f.target), check = {action: "sneak", previous: "hidden", total: 25, dc: 20, natural: 12,
    cover: "standard", specialSenses: senses};
  const unprotected = resolveStealth(check); assert.equal(unprotected.status, "review");
  const protectedResult = resolveStealth({...check, foilSenses: true});
  assert.equal(protectedResult.status, "resolved"); assert.equal(protectedResult.state, "undetected");
  f.target.flags[ID] = {stealth: {active: true, observers: {[f.observer.id]: {state: protectedResult.state, source: "sneak"}}}};
  f.target.x += 5.75; await f.dispatch("updateToken", f.target, {x: f.target.x});
  assert.equal(lookupScent(f.observer, f.target).reachable, true);
  assert.equal(detectionState(f.target, f.observer), "undetected");
  assert.equal(scentTokenVisibility(f.target, [f.observer], detectionState), null);
});
test("Seek-only caches never reveal targets outside the actual check or failed check", async () => {
  const f = fixture(); await prepareScentObserver(f.observer, [f.target]);
  assert.equal(scentTokenVisibility(f.target, [f.observer], detectionState), null);
  f.target.flags[ID] = {stealth: {observers: {[f.observer.id]: {state: "hidden", source: "seek"}}}};
  assert.ok(scentTokenVisibility(f.target, [f.observer], detectionState));
  f.target.flags[ID].stealth.observers[f.observer.id].state = "undetected";
  assert.equal(scentTokenVisibility(f.target, [f.observer], detectionState), null);
});
test("committed fractional document positions are used even when the mesh is elsewhere; gridless never snaps", async () => {
  const f = fixture(); f.observer.x += .23; f.target.x += 9.19;
  f.observer.object.animatedCenter = {x: 9000, y: 9000}; f.target.object.animatedCenter = {x: -9000, y: -9000};
  const before = [f.observer.x, f.target.x]; await prepareScentObserver(f.observer, [f.target]);
  assert.equal(lookupScent(f.observer, f.target).reachable, true);
  canvas.grid.isSquare = false; canvas.grid.isGridless = true; f.system.invalidate();
  canvas.grid.getOffset = () => {throw Error("a visible grid must not be imposed");};
  await prepareScentObserver(f.observer, [f.target]); assert.equal(lookupScent(f.observer, f.target).reachable, true);
  assert.deepEqual([f.observer.x, f.target.x], before);
});
test("movement animation is awaited; dragging/preview calls cannot build an area", async () => {
  const f = fixture(); let done;
  f.observer.object.movementAnimationPromise = new Promise(resolve => {done = resolve;});
  const pending = prepareScentObserver(f.observer, [f.target]); await Promise.resolve(); assert.equal(f.system.stats.builds, 0);
  done(); await pending; assert.equal(f.system.stats.builds, 1);
  f.system.invalidate(); f.observer.object.isPreview = true;
  await prepareScentObserver(f.observer, [f.target]); assert.equal(f.system.stats.builds, 1);
});
test("3D scent crosses open elevations and scene levels without mutating fog/vision-source collections", async () => {
  const f = fixture(); const fog = {explored: "unchanged"}, sources = new Map(); canvas.fog = fog; canvas.effects = {visionSources: sources};
  f.target.elevation = 5; await prepareScentObserver(f.observer, [f.target]); assert.equal(lookupScent(f.observer, f.target).reachable, true);
  f.target.elevation = 0; f.target.level = "upper"; await prepareScentObserver(f.observer, [f.target]); assert.equal(lookupScent(f.observer, f.target).reachable, true);
  assert.deepEqual(fog, {explored: "unchanged"}); assert.equal(sources.size, 0);
});

test('scent and Seek hearing reach across elevation; roof changes refresh only the relevant restriction types',async()=>{
  const f=fixture();f.target.x=f.observer.x;f.target.y=f.observer.y;f.target.elevation=15;f.target.level='upper';
  canvas.tiles={placeables:[{document:{x:0,y:0,width:1200,height:1200,elevation:10,restrictions:{light:true}},mesh:{containsCanvasPoint:()=>true}}]};
  await prepareScentObserver(f.observer,[f.target],{includeHearing:true});
  assert.equal(lookupScent(f.observer,f.target).reachable,false);
  assert.equal(lookupHearing(f.observer,f.target).reachable,true);
  const tile=canvas.tiles.placeables[0];tile.document.restrictions.light=false;tile.document.parent=f.scene;
  await f.dispatch('updateTile',tile.document,{restrictions:{light:false}});
  await prepareScentObserver(f.observer,[f.target],{includeHearing:true});
  assert.equal(lookupScent(f.observer,f.target).reachable,true);
});

test('infinite scent range is not limited to the horizontal scene size when elevation changes',async()=>{
  const f=fixture({range:Infinity});f.target.x=f.observer.x;f.target.elevation=1000;
  await prepareScentObserver(f.observer,[f.target]);assert.equal(lookupScent(f.observer,f.target).reachable,true);
});

for(const action of ['seek','search'])test(`${action} uses 3D visual/sensory reach even with 2D canvas vision selected`,async()=>{
  const f=fixture();f.settings.seekMode='relaxed';f.settings.geometryMode='2d';
  f.target.x=f.observer.x;f.target.y=f.observer.y;f.target.elevation=15;f.target.level='upper';
  f.observer.object.vision.los={contains:()=>true};
  canvas.tiles={placeables:[{document:{x:0,y:0,width:1200,height:1200,elevation:10,restrictions:{light:true}},mesh:{containsCanvasPoint:()=>true}}]};
  const prepared=await prepareSeekRoll({type:'perception-check',options:['action:'+action],token:f.observer});
  const reach=prepared.kwmSeekReach[f.target.id];
  assert.equal(reach.visualLOS,false);assert.equal(reach.hearing,true);assert.equal(reach.ceiling,'undetected');
  if(action==='search')assert.equal(prepared.kwmSeekArea.elevation,0);
});
test("render fallback uses only a native token filter; terrain, GM-hidden tokens and rendering do no path work", async () => {
  const f = fixture({movement: true}); await prepareScentObserver(f.observer, [f.target]);
  const nativeFilter = {}, builds = f.system.stats.builds, queries = f.queries();
  const render = scentVisibility({original: () => false, isToken: target => target === f.target.object,
    observers: () => [f.observer], detect: (target, observers) => scentTokenVisibility(target, observers, detectionState), filter: () => nativeFilter});
  assert.equal(render([], {}), false); assert.equal(render([], {object: f.target.object}), true);
  assert.equal(f.target.object.detectionFilter, nativeFilter);
  f.target.hidden = true; assert.equal(render([], {object: f.target.object}), false);
  assert.equal(f.system.stats.builds, builds); assert.equal(f.queries(), queries);
});

test("Seek hearing uses a cached 30-foot physical path, door policies and no native hearing source", async () => {
  const f = fixture(); f.observer.actor.perception.senses.clear();
  const prepare = () => prepareScentObserver(f.observer, [f.target], {includeHearing: true});
  await prepare(); assert.equal(lookupHearing(f.observer, f.target).reachable, true);
  const queries = f.queries();
  for (let n = 0; n < 100; n++) assert.equal(seekReach(f.observer, f.target).ceiling, "undetected");
  assert.equal(f.queries(), queries, "reading reach never searches walls");
  f.target.x = 1000; await prepare(); assert.equal(lookupHearing(f.observer, f.target).reachable, false);
  f.target.x = 600;
  const wall = {id: "door", parent: f.scene, c: [500, 0, 500, 1200], move: 1, door: 1, ds: 0};
  f.walls.push(wall); await f.dispatch("createWall", wall); await prepare();
  assert.equal(lookupHearing(f.observer, f.target).reachable, false);
  f.settings.scentDoorMode = "penalty"; f.settings.scentDoorPenalty = 10; await prepare();
  assert.equal(lookupHearing(f.observer, f.target).reachable, true);
  f.settings.scentDoorPenalty = 30; await prepare(); assert.equal(lookupHearing(f.observer, f.target).reachable, false);
  wall.ds = 1; await f.dispatch("updateWall", wall, {ds: 1}); await prepare();
  assert.equal(lookupHearing(f.observer, f.target).reachable, true);
  f.observer.actor.statuses.add("deafened"); await prepare(); assert.equal(lookupHearing(f.observer, f.target), null);
  assert.equal(seekReach(f.observer, f.target).reachable, false);
});

test("Seek hearing can go around a short wall without granting visual observation", async () => {
  const wall = {id: "short", c: [500, 200, 500, 300], move: 1}; const f = fixture({walls: [wall]});
  f.observer.actor.perception.senses.clear();
  await prepareScentObserver(f.observer, [f.target], {includeHearing: true});
  const reach = seekReach(f.observer, f.target);
  assert.equal(reach.reachable, true); assert.equal(reach.ceiling, "undetected"); assert.equal(reach.review, false);
});

test("hearing and scent reuse identical cached physical grid connections", async () => {
  const f = fixture();
  await prepareScentObserver(f.observer, [f.target]); const queries = f.queries();
  await prepareScentObserver(f.observer, [f.target], {includeHearing: true});
  assert.ok(f.queries() - queries <= 20, "only seed/endpoint connectors are new; shared grid edges need no repeat queries");
  const warmed = f.queries();
  await prepareScentObserver(f.observer, [f.target], {includeHearing: true});
  assert.equal(f.queries(), warmed);
  assert.equal(lookupHearing(f.observer, f.target).reachable, true);
});

test('soundproof doors block only hearing even with zero door penalties and scent allow override',async()=>{
  const door={id:'door',c:[500,0,500,1200],move:1,door:1,ds:0,flags:{[ID]:{scentBlock:'allow',doorPublic:{soundproof:true}}}};
  const f=fixture({walls:[door]});door.parent=f.scene;f.settings.scentDoorMode='penalty';f.settings.scentDoorPenalty=0;
  await prepareScentObserver(f.observer,[f.target],{includeHearing:true});
  assert.equal(lookupScent(f.observer,f.target).reachable,true);
  assert.equal(lookupHearing(f.observer,f.target).reachable,false);
  door.ds=1;await f.dispatch('updateWall',door,{ds:1});
  await prepareScentObserver(f.observer,[f.target],{includeHearing:true});
  assert.equal(lookupHearing(f.observer,f.target).reachable,true,'an open soundproof door is an opening');
});

test('Seek hearing honors deafness and silence without suppressing scent',async()=>{
  const f=fixture();f.target.actor.itemTypes.effect.push({slug:'spell-effect-silence'});
  await prepareScentObserver(f.observer,[f.target],{includeHearing:true});
  assert.equal(lookupHearing(f.observer,f.target).reachable,false);assert.equal(lookupScent(f.observer,f.target).reachable,true);
  f.target.actor.itemTypes.effect=[];f.observer.actor.perception.hasHearing=false;
  await prepareScentObserver(f.observer,[f.target],{includeHearing:true});assert.equal(lookupHearing(f.observer,f.target),null);
});

test("Seek prepares no hearing/scent area when every target is visually Observed", async () => {
  const f = fixture(); f.settings.seekMode = "relaxed";
  f.observer.object.vision.los = {contains: () => true};
  const prepared = await prepareSeekRoll({type: "perception-check", options: ["action:seek"], token: f.observer});
  assert.equal(prepared.kwmSeekReach[f.target.id].ceiling, "observed");
  assert.equal(f.system.stats.builds, 0);
  assert.equal(game.modules.get(ID).api.scentStats().hearing.builds, 0);
});

for (const acuity of ['precise', 'imprecise', 'vague']) for (const spell of ['invisibility', 'disappearance']) {
  test(`${spell} with cached ${acuity} scent keeps Seek reach and the correct detection ceiling`, async () => {
    const f = fixture({acuity, visualLOS: true, movement: true});
    f.observer.actor.statuses.add('blinded'); f.observer.actor.statuses.add('deafened'); f.target.actor.statuses.add('invisible');
    if (spell === 'disappearance') f.target.actor.itemTypes.effect.push({slug: 'kwm-disappearance'});
    await prepareScentObserver(f.observer, [f.target]);
    const cached = lookupScent(f.observer, f.target), expected = acuity === 'vague' ? 'undetected' : acuity === 'precise' && spell === 'invisibility' ? 'observed' : 'hidden';
    assert.equal(cached.reachable, true); assert.equal(cached.ceiling, expected);
    assert.equal(seekReach(f.observer, f.target).ceiling, expected);
    f.settings.stealthSenseReview = false;
    assert.equal(detectionState(f.target, f.observer), expected, 'scent remains authoritative when general sense-review is disabled');
    if (spell === 'disappearance' && acuity === 'precise') {
      const audit = auditSenses(f.observer, f.target)[0];
      assert.equal(audit.suppressedBy, 'Disappearance'); assert.equal(audit.seekPossible, true); assert.equal(audit.applicable, false);
    }
    f.target.flags[ID] = {stealth: {active: true, observers: {[f.observer.id]: {state: 'undetected'}}}};
    assert.equal(detectionState(f.target, f.observer), 'undetected', 'scent cannot undo a valid Stealth result');
    assert.equal(scentTokenVisibility(f.target, [f.observer], detectionState), null);
  });
}

test('precise scent can observe an ordinarily invisible creature around a corner through a valid scent path', async () => {
  const f = fixture({acuity: 'precise', visualLOS: false, movement: true});
  f.target.actor.statuses.add('invisible'); await prepareScentObserver(f.observer, [f.target]);
  assert.equal(seekReach(f.observer, f.target).ceiling, 'observed'); assert.equal(detectionState(f.target, f.observer), 'observed');
});

test('spell creation/removal/expiry reject stale scent entries and reuse the observer area', async () => {
  const f = fixture({acuity: 'precise', visualLOS: true}); f.target.actor.statuses.add('invisible');
  await prepareScentObserver(f.observer, [f.target]); const builds = f.system.stats.builds;
  const effect = {slug: 'kwm-disappearance', actor: f.target.actor}; f.target.actor.itemTypes.effect.push(effect);
  assert.equal(lookupScent(f.observer, f.target), null, 'old Observed-capable cache cannot leak before the effect hook runs');
  await prepareScentObserver(f.observer, [f.target]); assert.equal(lookupScent(f.observer, f.target).ceiling, 'hidden');
  effect.isExpired = true; assert.equal(lookupScent(f.observer, f.target), null);
  await prepareScentObserver(f.observer, [f.target]); assert.equal(lookupScent(f.observer, f.target).ceiling, 'observed');
  f.target.actor.itemTypes.effect = []; await prepareScentObserver(f.observer, [f.target]);
  assert.equal(lookupScent(f.observer, f.target).ceiling, 'observed'); assert.equal(f.system.stats.builds, builds);
});

test('Disappearance does not bypass scent range or physical masking and Foil Senses preserves successful Sneak', async () => {
  const f = fixture({acuity: 'precise', visualLOS: true, range: 5});
  f.observer.actor.statuses.add('blinded'); f.observer.actor.statuses.add('deafened');
  f.target.actor.statuses.add('invisible'); f.target.actor.itemTypes.effect.push({slug: 'kwm-disappearance'});
  await prepareScentObserver(f.observer, [f.target]); assert.equal(lookupScent(f.observer, f.target).reachable, false);
  assert.equal(seekReach(f.observer, f.target).reachable, false);
  f.observer.actor.perception.senses.get('scent').range = 30; await prepareScentObserver(f.observer, [f.target]);
  const result = resolveStealth({action: 'sneak', previous: 'hidden', total: 30, dc: 20, natural: 12, cover: 'standard', foilSenses: true, specialSenses: auditSenses(f.observer, f.target)});
  assert.equal(result.state, 'undetected'); assert.equal(result.status, 'resolved');
  f.target.actor.itemTypes.effect.push({slug: 'spell-effect-negate-aroma'}); await prepareScentObserver(f.observer, [f.target]);
  assert.equal(lookupScent(f.observer, f.target).reachable, false);
});


test('native sense range rejects targets before collision work and propagation has one origin and endpoint',async()=>{
 const f=fixture();let distance=31,calls=0;
 f.observer.object.distanceTo=()=>{calls++;return distance;};
 await prepareScentObserver(f.observer,[f.target],{includeHearing:true});
 assert.equal(f.queries(),0,'out-of-range targets perform no wall queries');
 assert.equal(lookupScent(f.observer,f.target).reachable,false);assert.equal(lookupHearing(f.observer,f.target).reachable,false);
 assert.ok(calls>=2,'both sense channels use native token distance');
 distance=30;f.target.x++;await prepareScentObserver(f.observer,[f.target],{includeHearing:true});
 assert.equal(f.system.observers.get(f.observer.id).area.origins.length,1);
 assert.equal(f.queries(),2,'one direct center connection per sense channel, rather than corner-pair paths');
 const result=lookupScent(f.observer,f.target);assert.equal(result.distance,30);
 assert.equal(result.reachable,true);
});

test('ordinary hearing is capped at 30 feet; an explicit hearing sense can extend its native range',async()=>{
 const f=fixture();f.observer.actor.perception.senses.clear();let distance=35;
 f.observer.object.distanceTo=()=>distance;f.target.x=900;
 await prepareScentObserver(f.observer,[f.target],{includeHearing:true});assert.equal(lookupHearing(f.observer,f.target).reachable,false);
 f.observer.actor.perception.senses.set('hearing',{type:'hearing',acuity:'imprecise',range:60});
 await prepareScentObserver(f.observer,[f.target],{includeHearing:true});assert.equal(lookupHearing(f.observer,f.target).reachable,true);
 distance=61;f.target.x++;await prepareScentObserver(f.observer,[f.target],{includeHearing:true});assert.equal(lookupHearing(f.observer,f.target).reachable,false);
});


test('a creature touching the far side of a closed door is heard, not visually observed through cube boundary points',async()=>{
 const f=fixture();f.observer.actor.perception.senses.clear();
 f.observer.x=400;f.target.x=300;
 f.observer.object.vision.los={contains:()=>false};
 f.walls.push({id:'closed-door',c:[400,0,400,1200],door:1,ds:0,sight:20,move:1,parent:f.scene});
 f.settings.scentDoorMode='penalty';f.settings.scentDoorPenalty=0;
 geometry3D.clear();await prepareScentObserver(f.observer,[f.target],{includeHearing:true});
 const reach=seekReach(f.observer,f.target,{body3D:true});
 assert.equal(reach.hearing,true);assert.equal(reach.visualLOS,false);assert.equal(reach.ceiling,'undetected');
});


test('precise non-scent contacts reuse validated token markers without terrain vision or new path work',()=>{
 const f=fixture();f.observer.actor.perception.senses.clear();
 f.target.flags[ID]={stealth:{active:false,observers:{[f.observer.id]:{source:'seek',visualDiscoveryKey:sensoryContactKey(f.target,f.observer),calculated:{state:'observed',causes:[{type:'special-sense',sense:'lifesense',acuity:'precise'}]}}}}};
 const before=f.queries();assert.deepEqual(scentTokenVisibility(f.target,[f.observer],()=> 'observed'),{state:'observed'});assert.equal(f.queries(),before);
 f.target.x++;assert.equal(scentTokenVisibility(f.target,[f.observer],()=> 'observed'),null,'moving invalidates the contact until reassessed');
});

for(const [acuity,ceiling] of [['vague','undetected'],['imprecise','hidden'],['precise','observed']])test('configured '+acuity+' hearing controls the real Seek ceiling without extra cached path queries',async()=>{
 const f=fixture();f.observer.actor.perception.senses.clear();f.observer.actor.flags={[ID]:{hearing:{enabled:true,acuity,range:30}}};
 await prepareScentObserver(f.observer,[f.target],{includeHearing:true});
 assert.equal(seekReach(f.observer,f.target).ceiling,ceiling);const queries=f.queries();for(let i=0;i<30;i++)seekReach(f.observer,f.target);assert.equal(f.queries(),queries);
 f.observer.actor.statuses.add('deafened');assert.equal(seekReach(f.observer,f.target).ceiling,null);
});
test('Silence source suppression, listener hearing and rank-4 aura changes invalidate real hearing paths',async()=>{
 const f=fixture();f.observer.actor.perception.senses.clear();
 f.observer.actor.itemTypes.effect=[{actor:f.observer.actor,slug:'spell-effect-silence',system:{level:{value:2}}}];
 await prepareScentObserver(f.observer,[f.target],{includeHearing:true});assert.equal(lookupHearing(f.observer,f.target).reachable,true,'rank-2 Silence does not deafen its target');
 f.target.actor.itemTypes.effect=[{actor:f.target.actor,slug:'spell-effect-silence',system:{level:{value:2}}}];
 await prepareScentObserver(f.observer,[f.target],{includeHearing:true});assert.equal(lookupHearing(f.observer,f.target).reachable,false,'silenced target emits no sound');
 f.target.actor.itemTypes.effect=[];f.observer.actor.itemTypes.effect[0].system.level.value=4;
 await f.dispatch('updateItem',f.observer.actor.itemTypes.effect[0]);
 await prepareScentObserver(f.observer,[f.target],{includeHearing:true});assert.equal(lookupHearing(f.observer,f.target).reachable,false,'sound cannot enter listener aura');
 const removed=f.observer.actor.itemTypes.effect[0];f.observer.actor.itemTypes.effect=[];await f.dispatch('deleteItem',removed);
 await prepareScentObserver(f.observer,[f.target],{includeHearing:true});assert.equal(lookupHearing(f.observer,f.target).reachable,true,'expired/removed aura does not leave stale blocking graph links');
});

test('cancelled shared movement animations are awaited once and do not abandon scent/hearing preparation',async()=>{
 const f=fixture();let subscriptions=0;const cancelled={then(_resolve,reject){subscriptions++;reject(Error('movement undone'));}};f.observer.object.movementAnimationPromise=cancelled;f.target.object.movementAnimationPromise=cancelled;
 await prepareScentObserver(f.observer,[f.target,f.target],{includeHearing:true});assert.equal(subscriptions,1);assert.equal(lookupHearing(f.observer,f.target).reachable,true);assert.equal(f.system.observers.get(f.observer.id).targets.size,1);
});
test('sensory preparation cannot resume onto a newly loaded instance of the same scene',async()=>{
 const f=fixture();let release;f.observer.object.movementAnimationPromise=new Promise(r=>release=r);const pending=prepareScentObserver(f.observer,[f.target],{includeHearing:true});canvas.scene={...canvas.scene,tokens:[]};release();assert.equal(await pending,null);assert.equal(f.system.observers.size,0);
});

test('wall propagation controls append to the Basic tab body rather than its navigation link',async()=>{
 const f=fixture(),previous={document:globalThis.document,HTMLElement:globalThis.HTMLElement};let appended=0;
 globalThis.HTMLElement=class{};globalThis.document={createElement:()=>({className:'',append(){}})};const root=new HTMLElement();root.querySelector=selector=>{assert.notEqual(selector,'[data-tab="basic"]');return selector==='.tab[data-tab="basic"]'?{append(){appended++;}}:null;};
 try{await f.dispatch('renderWallConfig',{document:{getFlag:()=>null}},root);assert.equal(appended,1);}finally{for(const [key,value]of Object.entries(previous))if(value===undefined)delete globalThis[key];else globalThis[key]=value;}
});

test('non-scent observers skip animation waits and target batches',async()=>{
  const {target}=fixture();
  let reads=0;
  const sample={object:{get movementAnimationPromise(){reads++;return null;}}};
  assert.equal(await prepareScentObserver(target,Array.from({length:100},()=>({...sample}))),null);
  assert.equal(reads,0);
});
