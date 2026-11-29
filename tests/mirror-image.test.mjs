import {test} from "node:test";
import assert from "node:assert/strict";
import {mirrorChance, mirrorResult, mirrorEffect, resolveMirror, mirrorCoordinator, wrapMirrorRoll, wrapMirrorMessage} from "../scripts/mirror-image.mjs";
const ID = "multi-point-token-vision";
function fixture(images = 3) {
  const effect = {type: "effect", sourceId: "Compendium.pf2e.spell-effects.Item.0PO5mFRhh9HxGAtv",
    system: {badge: {type: "counter", value: images}},
    async update(data) {this.system.badge.value = data["system.badge.value"];}, async delete() {this.deleted = true; actor.itemTypes.effect = [];}};
  const actor = {itemTypes: {effect: [effect]}};
  globalThis.game = {user: {id: "gm"}, settings: {get: () => true}};
  let id = 0; globalThis.foundry = {utils: {randomID: () => `attempt-${++id}`}};
  return {effect, actor};
}
for (const [images, faces, real] of [[3, 4, 1], [2, 6, 2], [1, 6, 3]]) {
  test(`Mirror Image with ${images} images uses exactly ${real}/${faces} real-target chance`, () => {
    assert.equal(mirrorChance(images).formula, `1d${faces}`);
    let realHits = 0;
    for (let die = 1; die <= faces; die++) {
      const hit = mirrorResult(images, "success", die); realHits += Number(!hit.imageHit);
      assert.equal(hit.blocked, hit.imageHit);
      const critical = mirrorResult(images, "criticalSuccess", die);
      assert.equal(critical.outcome, hit.imageHit ? "success" : "criticalSuccess"); assert.equal(critical.blocked, false);
    }
    assert.equal(realHits, real);
    assert.equal(mirrorResult(images, "failure").imagesAfter, images - 1);
    assert.equal(mirrorResult(images, "failure").blocked, true);
    assert.equal(mirrorResult(images, "criticalFailure").imagesAfter, images);
  });
}
test("Mirror Image consumes existing native badge once, deletes final image and does not roll on misses", async () => {
  const {actor, effect} = fixture(2); let calls = 0;
  const roll = async formula => {calls++; assert.equal(formula, "1d6"); return {total: 6, toJSON: () => ({formula, total: 6})};};
  await resolveMirror(actor, "criticalFailure", roll); assert.equal(calls, 0); assert.equal(effect.system.badge.value, 2);
  await resolveMirror(actor, "failure", roll); assert.equal(calls, 0); assert.equal(effect.system.badge.value, 1);
  const result = await resolveMirror(actor, "criticalSuccess", roll);
  assert.equal(calls, 1); assert.equal(result.outcome, "success"); assert.equal(effect.deleted, true);
  assert.equal(mirrorEffect(actor), undefined);
});
test("GM coordinator serializes competing attacks and de-duplicates requests", async () => {
  const {actor, effect} = fixture(3), gm = {id: "gm"}, users = new Map([["gm", gm]]); users.activeGM = gm;
  const origin = {uuid: "origin", parent: {id: "scene"}, actor: {testUserPermission: () => true}};
  const target = {uuid: "target", parent: {id: "scene"}, actor}; let coordinator;
  coordinator = mirrorCoordinator({resolve: (actor, outcome) => resolveMirror(actor, outcome, async formula => ({total: 6, toJSON: () => ({formula})})),
    user: () => gm, users: () => users, fromUUID: async id => id === "origin" ? origin : target,
    emit: packet => coordinator.handle(packet)});
  const packet = {type: "mirror-request", requestId: "one", requester: "gm", origin: "origin", target: "target", outcome: "success"};
  const results = await Promise.all([coordinator.request(packet), coordinator.request({...packet, requestId: "two"})]);
  assert.deepEqual(results.map(result => result.imagesBefore), [3, 2]); assert.equal(effect.system.badge.value, 1);
  await coordinator.handle(packet); assert.equal(effect.system.badge.value, 1, "retry must not consume twice");
});
test("unowned targets resolve through GM reply and a missing GM response does not stall indefinitely", async () => {
  fixture(); const player = {id: "player"}, users = new Map(); users.activeGM = {id: "gm"};
  let sent;
  const coordinator = mirrorCoordinator({resolve() {throw Error("player must not resolve");}, user: () => player, users: () => users,
    fromUUID: () => null, emit: packet => {sent = packet;}, timeout: 5});
  const pending = coordinator.request({type: "mirror-request", requestId: "p", requester: "player"});
  assert.equal(sent.requestId, "p");
  await coordinator.handle({type: "mirror-result", requestId: "p", recipient: "player", result: {imagesBefore: 3}});
  assert.deepEqual(await pending, {imagesBefore: 3});
  assert.match((await coordinator.request({requestId: "timeout"})).review, /No GM response/);
});
test("attack degree resolves before native publish and callback, preserving roll and privacy", async () => {
  const {actor} = fixture(); let published, chance, contextAtCallback;
  const instance = {options: {degreeOfSuccess: 3, damaging: true}};
  const toMessage = wrapMirrorMessage(async data => {published = data; return {id: "attack", blind: true, whisper: ["gm"]};}, {
    request: async () => ({...mirrorResult(3, "criticalSuccess", 4), chanceRoll: {formula: "1d4"}}),
    postChance: async (roll, message) => {chance = {roll, message};}});
  const native = wrapMirrorRoll(async (_check, context, callback) => {
    context.outcome = "criticalSuccess";
    const message = await toMessage.call(instance, {flavor: "Native title and tags", flags: {pf2e: {context: {...context}}}}, {create: true});
    callback(context.outcome); return message;
  });
  const caller = {type: "attack-roll", origin: {token: {uuid: "origin", actor: {}}}, target: {token: {uuid: "target", actor}}};
  const returned = await native({}, caller, value => {contextAtCallback = value;});
  assert.equal(contextAtCallback, "success"); assert.equal(instance.options.degreeOfSuccess, 2);
  assert.equal(published.flags.pf2e.context.outcome, "success"); assert.match(published.flavor, /normal hit/);
  assert.match(published.flavor, /Native title and tags/); assert.equal(returned, chance.message);
  assert.equal(chance.message.blind, true); assert.deepEqual(chance.message.whisper, ["gm"]);
  assert.equal(caller.outcome, undefined);
});
test("hidden flat checks defer Mirror Image, while blinded attackers and rerolls do not consume images", async () => {
  const {actor} = fixture(); let requests = 0, data;
  const toMessage = wrapMirrorMessage(async value => {data = value; return value;}, {request: async () => {requests++;}, postChance() {}});
  const context = {type: "attack-roll", origin: {token: {uuid: "origin", actor: {}}}, target: {token: {uuid: "target", actor}}};
  const native = wrapMirrorRoll(async (_check, next) => toMessage.call({options: {}}, {flags: {pf2e: {context: {...next, outcome: "success"}}}}, {}));
  await native({}, {...context, options: ["target:condition:hidden"]});
  assert.match(data.flags[ID].mirrorImage.review, /flat check/); assert.equal(requests, 0);
  context.origin.token.actor.hasCondition = slug => slug === "blinded";
  await native({}, context); assert.equal(requests, 0); assert.equal(data.flags[ID], undefined);
  await native({}, {...context, isReroll: true}); assert.equal(requests, 0);
});
