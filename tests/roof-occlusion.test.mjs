import {test} from "node:test";
import assert from "node:assert/strict";
import {cornerOcclusion} from "../scripts/roof-occlusion.mjs";
function fixture() {
  const token = {}, shape = {points: [0, 0, 10, 0, 0, 10]}, parent = {active: true, object: token, los: shape};
  token.vision = parent;
  parent._mpvChildren = Array.from({length: 4}, (_, i) => ({active: true, object: token,
    los: {points: [i + 1, 0, 11 + i, 0, i + 1, 10]}}));
  return {parent, shape};
}
for (const method of ["drawShape", "drawPolygon", "poly"]) test(`${method}: native vision mask includes safe corners with unchanged native style/elevation`, () => {
  const {parent, shape} = fixture(), calls = [], stats = {matches: 0, additionalShapes: 0};
  const graphics = {color: 0xffff7f, [method](...args) {calls.push({args, color: this.color}); return this;}};
  const saved = graphics[method];
  const mask = {tokens: graphics};
  const argument = method === "drawShape" ? shape : shape.points;
  const run = cornerOcclusion(function (extra) {assert.equal(extra, "native"); return this.tokens[method](argument, true);},
    {enabled: () => true, parents: () => [parent], stats});
  assert.equal(run.call(mask, "native"), graphics);
  assert.equal(calls.length, 5); assert.equal(stats.additionalShapes, 4);
  assert.ok(calls.every(call => call.color === 0xffff7f && call.args[1] === true));
  assert.equal(graphics[method], saved);
});
test("nested native polygon methods do not duplicate corner draws and restore after an error", () => {
  const {parent, shape} = fixture(), calls = [];
  const graphics = {drawPolygon(points) {calls.push(points); return this;}, drawShape(polygon) {return this.drawPolygon(polygon.points);}};
  const saved = {...graphics};
  const run = cornerOcclusion(function () {this.tokens.drawShape(shape); throw Error("native failure");},
    {enabled: () => true, parents: () => [parent]});
  assert.throws(() => run.call({tokens: graphics}), /native failure/);
  assert.equal(calls.length, 5); assert.equal(graphics.drawShape, saved.drawShape); assert.equal(graphics.drawPolygon, saved.drawPolygon);
});

test('roof occlusion includes only the current private peek cone, even with corner vision disabled',()=>{
  const {parent,shape}=fixture(), calls=[];
  const peek={active:true,object:parent.object,_kwmPeekDoor:'door',los:{points:[20,0,30,0,20,10]}};
  parent._kwmPeekSources=[peek,{...peek,active:false},{...peek,object:{}}];
  const graphics={drawShape(value){calls.push(value);return this;}};
  const run=cornerOcclusion(function(){this.tokens.drawShape(shape);},{enabled:()=>false,parents:()=>[parent]});
  run.call({tokens:graphics});assert.deepEqual(calls,[shape,peek.los]);
  calls.length=0;peek.los={points:[30,0,40,0,30,10]};run.call({tokens:graphics});assert.deepEqual(calls,[shape,peek.los]);
  calls.length=0;parent._kwmPeekSources=[];run.call({tokens:graphics});assert.deepEqual(calls,[shape]);
});
test("None/Radial/Fade draws are unchanged; previews, inactive corners and disabled extension never add roof cutouts", () => {
  const {parent, shape} = fixture(), radial = {}, calls = [];
  const graphics = {drawShape(value) {calls.push(value); return this;}};
  const wrap = enabled => cornerOcclusion(function (value) {this.tokens.drawShape(value);}, {enabled: () => enabled, parents: () => [parent]});
  wrap(true).call({tokens: graphics}, radial); assert.deepEqual(calls, [radial]);
  calls.length = 0; parent.object.isPreview = true; wrap(true).call({tokens: graphics}, shape); assert.equal(calls.length, 1);
  calls.length = 0; parent.object.isPreview = false; parent._mpvChildren[0].active = false;
  wrap(true).call({tokens: graphics}, shape); assert.equal(calls.length, 4);
  calls.length = 0; wrap(false).call({tokens: graphics}, shape); assert.equal(calls.length, 1);
});
