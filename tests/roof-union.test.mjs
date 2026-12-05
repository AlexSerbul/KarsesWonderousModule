import {test} from "node:test";
import assert from "node:assert/strict";
import {roofUnion} from "../scripts/roof-union.mjs";
import {cornerOcclusion} from "../scripts/roof-occlusion.mjs";
function setup() {
  const owner = {}, polygon = id => ({points: [id, 0, id + 5, 0, id, 5], toClipperPoints() {return [];}});
  const parent = {active: true, updateId: 1, object: owner, los: polygon(0)}; owner.vision = parent;
  parent._mpvChildren = Array.from({length: 4}, (_, i) => ({active: true, object: owner, updateId: 1, los: polygon(i + 1)}));
  let unions = 0;
  class PolygonTree {
    intersectPolygon(shape, options) {assert.equal(options.clipType, 1); assert.ok(shape.toClipperPoints); unions++; return this;}
    drawShape(graphics) {graphics.drawShape({points: [0, 0, 10, 0, 10, 10, 0, 10], merged: true});
      graphics.beginHole(); graphics.drawShape({points: [4, 4, 6, 4, 6, 6, 4, 6], hole: true}); graphics.endHole();}
  }
  return {parent, PolygonTree, unions: () => unions};
}
test("native boolean union includes center plus all accepted corners, caches unchanged groups and rebuilds after update", () => {
  const f = setup(), options = {PolygonTree: f.PolygonTree, unionType: 1};
  const merged = roofUnion(f.parent, "los", options); assert.equal(f.unions(), 5);
  assert.equal(roofUnion(f.parent, "los", options), merged); assert.equal(f.unions(), 5);
  f.parent._mpvChildren[0].updateId++;
  assert.notEqual(roofUnion(f.parent, "los", options), merged); assert.equal(f.unions(), 10);
});
test("roof mask replaces separate center/corner draws with native union and preserves blocked holes", () => {
  const f = setup(), previousFoundry = globalThis.foundry, previousClipper = globalThis.ClipperLib;
  globalThis.foundry = {data: {PolygonTree: f.PolygonTree}}; globalThis.ClipperLib = {ClipType: {ctUnion: 1}};
  try {
    const calls = [], graphics = {drawShape(shape) {calls.push(shape); return this;}, beginHole() {calls.push("beginHole");}, endHole() {calls.push("endHole");}};
    const native = graphics.drawShape;
    const mask = cornerOcclusion(function () {return this.tokens.drawShape(f.parent.los);}, {enabled: () => true, parents: () => [f.parent]});
    assert.equal(mask.call({tokens: graphics}), graphics);
    assert.equal(calls.length, 4); assert.equal(calls[0].merged, true); assert.equal(calls[1], "beginHole");
    assert.equal(calls[2].hole, true); assert.equal(calls[3], "endHole");
    assert.equal(graphics.drawShape, native);
  } finally {globalThis.foundry = previousFoundry; globalThis.ClipperLib = previousClipper;}
});

test('roof union tracks private peek rotation and removal without reusing a stale cutout',()=>{
  const f=setup(),options={PolygonTree:f.PolygonTree,unionType:1,includeCorners:false};
  const peek={active:true,object:f.parent.object,updateId:1,los:f.parent.los.clone?.() ?? {...f.parent.los}};
  f.parent._kwmPeekSources=[peek];
  const first=roofUnion(f.parent,'los',options);assert.equal(f.unions(),2);
  assert.equal(roofUnion(f.parent,'los',options),first);assert.equal(f.unions(),2);
  peek.updateId++;peek.los={...peek.los,points:[0,0,20,0,0,20]};
  assert.notEqual(roofUnion(f.parent,'los',options),first);assert.equal(f.unions(),4);
  f.parent._kwmPeekSources=[];roofUnion(f.parent,'los',options);assert.equal(f.unions(),5);
});
test('unused LOS/FOV groups never perform Clipper unions; repeated tile mask draws share one union',()=>{const f=setup(),previousFoundry=globalThis.foundry,previousClipper=globalThis.ClipperLib;globalThis.foundry={data:{PolygonTree:f.PolygonTree}};globalThis.ClipperLib={ClipType:{ctUnion:1}};try{for(const source of [f.parent,...f.parent._mpvChildren]){source.shape={...source.los,points:[...source.los.points]};source.fov={...source.los,points:[...source.los.points]};}const graphics={drawShape(){return this;},beginHole(){},endHole(){}};const unused=cornerOcclusion(function(){this.tokens.drawShape({radial:true});},{enabled:()=>true,parents:()=>[f.parent]});unused.call({tokens:graphics});assert.equal(f.unions(),0);const stats={matches:0,additionalShapes:0},mask=cornerOcclusion(function(){for(let tile=0;tile<200;tile++)this.tokens.drawShape(f.parent.los);},{enabled:()=>true,parents:()=>[f.parent],stats});mask.call({tokens:graphics});assert.equal(f.unions(),5);assert.equal(stats.unionRequests,1);assert.equal(stats.mergedGroups,200);}finally{globalThis.foundry=previousFoundry;globalThis.ClipperLib=previousClipper;}});
