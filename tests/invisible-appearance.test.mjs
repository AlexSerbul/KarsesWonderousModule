import {test} from 'node:test';
import assert from 'node:assert/strict';
import {installInvisibleAppearance} from '../scripts/invisible-appearance.mjs';
function fixture() {
  const hooks = new Map(), calls = [], actor = {uuid: 'Actor.pc'}, other = {uuid: 'Actor.other'};
  let invisible = false;
  const token = (id, actor) => ({id, actor, mesh: {}, document: {hasStatusEffect: () => invisible},
    _onApplyStatusEffect(status, active) {calls.push({id, status, active}); for (const fn of hooks.get('applyTokenStatusEffect') ?? []) fn(this, status, active);}});
  const a = token('a', actor), b = token('b', actor), c = token('c', other);
  globalThis.CONFIG = {specialStatusEffects: {INVISIBLE: 'invisible'}};
  globalThis.canvas = {ready: true, tokens: {placeables: [a, b, c]}};
  globalThis.game = {user: {isGM: false}, settings: {get: () => false}};
  globalThis.Hooks = {on(name, fn) {hooks.set(name, [...(hooks.get(name) ?? []), fn]);}};
  const api = installInvisibleAppearance();
  const fire = (name, ...args) => (hooks.get(name) ?? []).map(fn => fn(...args));
  return {actor, a, b, c, calls, fire, api, set: value => {invisible = value;}};
}
test('in-memory spell grants immediately refresh native Invisible on every client and all linked tokens', async () => {
  const f = fixture(); f.set(true);
  f.fire('createItem', {actor: f.actor, type: 'effect'}); f.fire('updateActor', f.actor); f.fire('createItem', {actor: f.actor, type: 'condition'});
  await f.api.idle();
  assert.deepEqual(f.calls, [{id: 'a', status: 'invisible', active: true}, {id: 'b', status: 'invisible', active: true}]);
  f.fire('updateActor', f.actor); await f.api.idle(); assert.equal(f.calls.length, 2);
  f.set(false); f.fire('deleteItem', {actor: f.actor}); await f.api.idle();
  assert.equal(f.calls.length, 4); assert.ok(f.calls.slice(2).every(call => call.active === false));
});
test('native notifications avoid duplicate work and still handle mesh replacement and expiry', async () => {
  const f = fixture(); f.set(true);
  f.fire('applyTokenStatusEffect', f.a, 'invisible', true);
  f.fire('updateActor', f.actor); await f.api.idle(); assert.deepEqual(f.calls.map(call => call.id), ['b']);
  f.a.mesh = {}; f.fire('drawToken', f.a); await f.api.idle(); assert.equal(f.calls.at(-1).id, 'a');
  f.set(false); f.fire('updateWorldTime'); await f.api.idle();
  assert.ok(f.calls.slice(-3).every(call => call.active === false));
});
test('token status is authoritative, respects native settings, and previews/destroyed/off-scene meshes are untouched', async () => {
  const f = fixture(); f.actor.hasCondition = () => true;
  f.a.isPreview = true; f.b.destroyed = true;
  f.fire('updateActor', f.actor); await f.api.idle(); assert.equal(f.calls.length, 0);
  f.a.isPreview = false; f.b.destroyed = false;
  f.fire('updateActor', f.actor); await f.api.idle(); assert.ok(f.calls.every(call => call.active === false));
  const old = f.calls.length; f.fire('drawToken', {actor: f.actor, mesh: {}, document: f.a.document}); await f.api.idle(); assert.equal(f.calls.length, old);
});
test('scene teardown cancels queued refreshes and synthetic token actor changes are handled', async () => {
  const f = fixture(); f.set(true); f.fire('updateActor', f.actor); f.fire('canvasTearDown');
  await new Promise(resolve => setTimeout(resolve, 5)); assert.equal(f.calls.length, 0);
  f.fire('updateToken', {actor: f.actor}, {delta: {}}); await f.api.idle(); assert.equal(f.calls.length, 2);
});
