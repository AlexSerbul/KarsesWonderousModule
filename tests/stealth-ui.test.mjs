import {test} from "node:test";
import assert from "node:assert/strict";
import {reportHTML, bindObserverHover, secretEffectTotal, renderEffectResults, clearLegacyTokenBadge} from "../scripts/stealth-ui.mjs";
import {consensusState, targetConditionOptions} from "../scripts/stealth-conditions.mjs";
const ID = "multi-point-token-vision";

test("reports use four stacked rows, omit an unnecessary review row, and escape untrusted labels", () => {
  const html = reportHTML({name: "PC"}, "hide", 28, [{observer: "token1", name: "Zombie Owlbear", total: 28, dc: 18, cover: "none", state: "observed"},
    {observer: "token2", name: '<script>alert("x")</script>', total: 28, dc: 22, cover: "standard", state: "hidden", status: "review", reasons: ["Confirm special sense"]}]);
  assert.equal(html.includes("<table"), false);
  assert.equal((html.match(/class="kwm-observer"/g) ?? []).length, 2);
  const name = html.indexOf('class="kwm-observer-name-row"');
  const result = html.indexOf('class="kwm-observer-check"');
  const dropdown = html.indexOf('class="kwm-observer-state"');
  const review = html.indexOf('class="kwm-observer-review"');
  assert.ok(name < result && result < dropdown && dropdown < review);
  assert.equal((html.match(/class="kwm-observer-review"/g) ?? []).length, 1);
  assert.ok(html.includes('data-kwm-token="token1"'));
  assert.ok(html.includes('Result <strong>28</strong> vs DC <strong>18</strong>'));
  assert.equal(html.includes("<script>"), false);
  assert.ok(html.includes("&lt;script&gt;"));
});

test("Avoid Notice report has its own title and no per-creature cover count or bonus", () => {
  const html = reportHTML({name: "PC"}, "avoid-notice", 25,
    [{observer: "guard", name: "Guard", total: 25, dc: 20, cover: null, coverBonus: 0, state: "hidden"}]);
  assert.ok(html.includes("Avoid Notice — PC: 25"));
  assert.ok(html.includes("Cover is not checked"));
  assert.equal(html.includes("· null"), false); assert.equal(html.includes("Sneak checks"), false);
});

test("hover identifies the observer token, rather than the character who posted the report", () => {
  const handlers = {}, calls = [];
  const name = {dataset: {kwmToken: "guard"}, addEventListener: (event, fn) => handlers[event] = fn};
  const guard = {object: {emitHoverIn: () => calls.push("guard-in"), emitHoverOut: () => calls.push("guard-out")}};
  const subject = {object: {emitHoverOut: () => calls.push("pc-out")}, parent: {id: "scene", tokens: new Map([["guard", guard]])}};
  globalThis.canvas = {ready: true, scene: {id: "scene"}};
  bindObserverHover({querySelectorAll: () => [name]}, subject);
  handlers.pointerenter({}); handlers.pointerleave({});
  assert.deepEqual(calls, ["pc-out", "guard-in", "guard-out"]);
});

test("the effect result is GM-only and display-only; no token text is created", () => {
  const effect = {getFlag: (_id, key) => key === "stealthToken" ? "Scene.s.Token.pc" : "report"};
  globalThis.game = {user: {isGM: true}, messages: new Map([["report", {getFlag: () => ({total: 28})}]])};
  assert.equal(secretEffectTotal(effect), 28);
  class Element {
    constructor() {this.children = [];}
    querySelectorAll() {return [];}
    querySelector() {return null;}
    append(element) {this.children.push(element);}
  }
  globalThis.HTMLElement = Element;
  globalThis.document = {createElement: () => new Element()};
  const root = new Element();
  renderEffectResults({item: effect}, root);
  assert.equal(root.children.length, 1);
  assert.equal(root.children[0].textContent, "Stealth result: 28 (GM only). Removing this effect ends stealth.");
  game.user.isGM = false;
  game.messages.get = () => {throw Error("A player must not read the report for this display");};
  assert.equal(secretEffectTotal(effect), null);
  const playerRoot = new Element(); renderEffectResults({item: effect}, playerRoot);
  assert.equal(playerRoot.children.length, 0);
  let removed = 0;
  const token = {_kwmStealthBadge: {destroy: () => removed++}};
  clearLegacyTokenBadge(token);
  assert.equal(removed, 1); assert.equal(token._kwmStealthBadge, undefined);
});

test("a native condition requires agreement by all observers and every linked copy", () => {
  const scene = {tokens: []};
  const actor = {isOfType: () => true};
  const pc = {id: "pc", actorLink: true, actorId: "actor", parent: scene, getFlag: () => ({active: true, observers: {guard: {state: "hidden"}}})};
  const guard = {id: "guard", actor, parent: scene}; scene.tokens.push(pc, guard);
  const scenes = new Map([["s1", scene]]);
  assert.equal(consensusState(pc, () => "hidden", scenes), "hidden");
  assert.equal(consensusState(pc, () => "observed", scenes), null);
  const otherScene = {tokens: [{...pc, id: "copy", getFlag: () => ({})}]}; scenes.set("s2", otherScene);
  assert.equal(consensusState(pc, () => "hidden", scenes), null);
});

test("unnoticed supplies Undetected for native automations; observed removes only stale managed options", () => {
  assert.deepEqual([...targetConditionOptions([], "unnoticed")].sort(), ["target:condition:undetected", "target:condition:unnoticed"]);
  assert.equal(targetConditionOptions(["target:condition:hidden"], "observed").size, 0);
  assert.equal(targetConditionOptions(["target:condition:hidden"], "observed", {external: true}).has("target:condition:hidden"), true);
});
