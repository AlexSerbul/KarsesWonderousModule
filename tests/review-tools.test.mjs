import {test} from "node:test";
import assert from "node:assert/strict";
import {calculateRecord, correctRecord} from "../scripts/detection-records.mjs";
import {resolveReviews, reviewContent, installReviewTools} from "../scripts/review-tools.mjs";
const ID = "multi-point-token-vision";

test('chat rendering tolerates a review link with no matching current observer or resolution', () => {
  const old = {Hooks: globalThis.Hooks, HTMLElement: globalThis.HTMLElement};
  const hooks = new Map();
  globalThis.Hooks = {on: (name, fn) => hooks.set(name, fn)};
  globalThis.HTMLElement = class {};
  try {
    const f = setup(), link = {dataset: {kwmReview: 'removed-observer'}, innerHTML: '<strong>GM review required</strong>', addEventListener() {}};
    const root = new HTMLElement(); root.querySelector = () => null; root.querySelectorAll = () => [link];
    installReviewTools();
    assert.doesNotThrow(() => hooks.get('renderChatMessageHTML')(f.message, root));
    assert.match(link.innerHTML, /GM review required/);
  } finally {for (const [name, value] of Object.entries(old)) if (value === undefined) delete globalThis[name]; else globalThis[name] = value;}
});
function setup() {
  const scene = {tokens: new Map()}, token = id => ({id, uuid: "Scene.s.Token." + id, name: id, parent: scene,
    flags: {[ID]: {stealth: {observers: {}}}}, getFlag(namespace, key) {return this.flags[namespace]?.[key];}});
  const subject = token("subject"), one = token("one"), two = token("two");
  for (const value of [subject, one, two]) scene.tokens.set(value.id, value);
  subject.flags[ID].stealth.observers.one = calculateRecord({}, "hidden", {rollId: "roll", newAction: true});
  subject.flags[ID].stealth.observers.two = calculateRecord({}, "undetected", {rollId: "roll", newAction: true});
  globalThis.fromUuidSync = uuid => [...scene.tokens.values()].find(value => value.uuid === uuid);
  const message = {flags: {[ID]: {stealthReport: {subject: subject.uuid, action: "hide", rows: [one, two].map(observer => ({observer: observer.id, status: "review", reasons: ["Confirm terrain"], pairRevision: 1, total: 25, dc: 20}))}}},
    getFlag(namespace, key) {return this.flags[namespace]?.[key];}, async setFlag(namespace, key, value) {this.flags[namespace][key] = value;}};
  globalThis.game = {user: {isGM: true, id: "gm"}, modules: new Map([[ID, {api: {}}]])};
  const correct = async (target, observer, state, revision) => {const result = correctRecord(target.flags[ID].stealth.observers[observer.id], state, revision);
    if (!result.stale) target.flags[ID].stealth.observers[observer.id] = result.record; return result;};
  return {subject, one, two, message, correct, key: observer => subject.uuid + "|" + observer.uuid};
}
test("bulk review corrections apply independently, resolve records and cannot overwrite newer results", async () => {
  const f = setup(); f.subject.flags[ID].stealth.observers.two = calculateRecord(f.subject.flags[ID].stealth.observers.two, "observed");
  const results = await resolveReviews(f.message, [{key: f.key(f.one), state: "observed"}, {key: f.key(f.two), state: "hidden"}], {correct: f.correct});
  assert.equal(results[0].stale, false); assert.equal(results[1].stale, true);
  assert.equal(f.subject.flags[ID].stealth.observers.one.state, "observed"); assert.equal(f.subject.flags[ID].stealth.observers.two.state, "observed");
  assert.ok(results.every(result => result.status === "resolved"));
  const revision = f.subject.flags[ID].stealth.observers.one.revision;
  await resolveReviews(f.message, [{key: f.key(f.one), state: "hidden"}], {correct: f.correct});
  assert.equal(f.subject.flags[ID].stealth.observers.one.revision, revision);
});
test("dismissing one review does not change detection and the popup retains detailed evidence", async () => {
  const f = setup(), before = f.subject.flags[ID].stealth.observers.one;
  await resolveReviews(f.message, [{key: f.key(f.one)}], {correct: () => {throw Error("Dismiss must not correct");}});
  assert.equal(f.subject.flags[ID].stealth.observers.one, before);
  const html = reviewContent(f.message, "two"); assert.match(html, /Confirm terrain/); assert.match(html, /Review resolved/); assert.match(html, /Select all/);
  game.user.isGM = false; await assert.rejects(resolveReviews(f.message, []), /Only a GM/);
});


test('review popup and corrections use the latest saved assessment rather than the original card', async () => {
  const f = setup(); f.subject.parent.id = 's';
  f.subject.flags[ID].stealth.observers.one = calculateRecord(f.subject.flags[ID].stealth.observers.one, 'hidden', {review: true});
  f.message.flags[ID].stealthAssessments = {'s:subject': {...f.message.flags[ID].stealthReport,
    rows: [{observer: f.one.id, status: 'review', pairRevision: 2, total: 31, dc: 21, reasons: ['Current evidence']}]}};
  const html = reviewContent(f.message);
  assert.match(html, /Check 31 vs DC 21/); assert.match(html, /Current evidence/);
  const result = await resolveReviews(f.message, [{key: f.key(f.one), state: 'observed'}], {correct: f.correct});
  assert.equal(result[0].stale, false); assert.equal(f.subject.flags[ID].stealth.observers.one.state, 'observed');
});
