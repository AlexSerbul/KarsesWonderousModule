import {test} from "node:test";
import assert from "node:assert/strict";
import {reportHTML, chatReportHTML, nativeStealthDetails, bindObserverHover, secretEffectTotal, renderEffectResults, clearLegacyTokenBadge} from "../scripts/stealth-ui.mjs";
import {consensusState, targetConditionOptions} from "../scripts/stealth-conditions.mjs";
const ID = "multi-point-token-vision";

test("the management popup uses four stacked rows, omits an unnecessary review row, and escapes untrusted labels", () => {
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
test("management distinguishes actual GM overrides and lists current senses compactly", () => {
  const html = reportHTML({name: "PC"}, "manage", 25, [
    {observer: "automatic", name: "Automatic", state: "hidden", status: "manual", gmOverride: false, total: 25, dc: 20},
    {observer: "gm", name: "Override", state: "undetected", gmOverride: true, total: 25, dc: 20,
      managementSenses: [{type: "scent", label: "Scent", acuity: "imprecise", range: 30}, {label: "Darkvision"}]}]);
  assert.equal((html.match(/kwm-gm-override-label/g) ?? []).length, 1);
  assert.match(html, /class="kwm-observer kwm-gm-override"/);
  assert.match(html, /data-kwm-clear-override="gm"/);
  assert.match(html, /Clear all GM overrides/);
  assert.match(html, /Special senses: Scent · imprecise · 30 ft; Darkvision/);
});

test("chat uses read-only Target/Result summaries with native-style degree and margin, keeping token hover", () => {
  const html = chatReportHTML({name: "PC"}, "sneak", 11, [{observer: "guard", name: "Guard", total: 11, dc: 28,
    degree: 0, state: "observed", status: "resolved"}]);
  assert.ok(html.includes("Target:")); assert.ok(html.includes("Perception DC 28"));
  assert.ok(html.includes('class="kwm-result criticalFailure">Critical Failure</span> by -17 — observed'));
  assert.ok(html.includes('data-kwm-token="guard"'));
  for (const forbidden of ["<select", "<button", "Reveal character", "Dropdown", "<table", "kwm-observer-review"]) assert.equal(html.includes(forbidden), false, forbidden);
});

test("chat respects stored natural-die degrees and marks reviews/ineligible actions instead of inventing success", () => {
  globalThis.game = {user: {isGM: true}};
  const html = chatReportHTML({name: "PC"}, "hide", 20, [
    {observer: "one", name: '<script>bad</script>', total: 19, dc: 20, degree: 2, state: "hidden"},
    {observer: "two", name: "Two", total: 30, dc: 20, state: "observed", status: "review"},
    {observer: "three", name: "Three", total: 30, dc: 20, state: "observed", reason: "No standard/greater cover or concealment"}
  ]);
  assert.ok(html.includes('Success</span> by -1'));
  assert.ok(html.includes("GM review required")); assert.ok(html.includes("Observed (ineligible)"));
  assert.equal(html.includes("Critical Success"), false); assert.equal(html.includes("<script>"), false);
  assert.ok(html.includes("&lt;script&gt;"));
});

test("native card composition preserves action headings, tags, modifier tags and description, replacing only results", () => {
  const parts = [
    ["action", '<h4 class="action">Sneak ◆ (Stealth Check)</h4>'],
    ["target-dc-result", '<div class="target-dc-result">Old target and result</div>'],
    ["traits", '<div class="tags traits">MOVE SECRET</div>'],
    ["modifiers", '<div class="tags modifiers">Modifier +8</div>'],
    ["notes", '<ul class="notes"><li>Action description and outcome rules</li></ul>'],
    ["kwm-stealth-report", '<section class="kwm-stealth-report">Old module result</section>']
  ];
  const nodes = parts.map(([className, outerHTML]) => ({className, outerHTML, remove() {this.removed = true;}}));
  const root = {get childNodes() {return nodes.filter(node => !node.removed);},
    querySelectorAll: selector => nodes.filter(node => selector.includes(`.${node.className}`)),
    querySelector: () => nodes[0]};
  const details = nativeStealthDetails(parts.map(part => part[1]).join(""), () => root);
  assert.equal(details.heading, false);
  for (const text of ["Sneak ◆", "MOVE SECRET", "Modifier +8", "Action description and outcome rules"]) assert.ok(details.html.includes(text));
  assert.equal(details.html.includes("Old target"), false); assert.equal(details.html.includes("Old module result"), false);
  const summary = chatReportHTML({name: "PC"}, "sneak", 11, [], {heading: false});
  assert.equal(summary.includes("<h4"), false, "the native action heading is not duplicated");
  const expanded = nativeStealthDetails("native flavor", () => root, "<p>Full action rules</p>");
  assert.ok(expanded.html.includes("Full action rules"));
  assert.ok(expanded.html.includes("Action description and outcome rules"), "native notes from the roll are preserved too");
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


test("GM review cards keep a compact clickable label with degree, DC and state", () => {
  globalThis.game = {user: {isGM: true}};
  const html = chatReportHTML({name: "PC"}, "seek", 28, [{observer: "guard", name: "Guard", dcLabel: "Stealth DC", total: 28, dc: 20,
    degree: 2, state: "undetected", status: "review", reasons: ["Confirm surface"],
    senses: [{label: "tremorsense", acuity: "imprecise", distance: 20, range: 30, inRange: true}]}]);
  for (const text of ["Success", "by +8", "GM review required", "Stealth DC 20"]) assert.ok(html.includes(text), text);
});


test("applied advisory outcomes notify the GM without asking for approval or claiming the state was held", () => {
  const html = chatReportHTML({name: "PC"}, "sneak", 25, [{observer: "guard", name: "Guard", total: 25, dc: 20,
    degree: 2, state: "undetected", status: "review", applied: true, review: true, reasons: ["Confirm surface"]}]);
  assert.ok(html.includes("GM review required")); assert.ok(html.includes("undetected"));
  assert.equal(html.includes("current state held"), false);
});

test("the compact review link is GM-only and exposes no bulky review details in chat", () => {
  globalThis.game = {user: {isGM: false}};
  const rows = [{observer: "one", name: "One", state: "hidden", status: "review", reasons: ["Private review evidence"], total: 25, dc: 20, degree: 2}];
  const player = chatReportHTML({name: "PC"}, "hide", 25, rows);
  assert.doesNotMatch(player, /GM review required|Private review evidence/);
  game.user.isGM = true; const gm = chatReportHTML({name: "PC"}, "hide", 25, rows);
  assert.match(gm, /<strong>GM review required<\/strong>/); assert.match(gm, /data-kwm-review="one"/);
  assert.doesNotMatch(gm, /Private review evidence/);
});

test('chat identifies an Observed GM override separately from a successful Hidden calculation', () => {
  globalThis.game = {user: {isGM: true}};
  const rows = [{observer: 'ashley', name: 'Ashley', state: 'observed', calculatedState: 'hidden', gmOverride: true, degree: 3, total: 37, dc: 25}];
  const html = chatReportHTML({name: 'Draugr'}, 'hide', 37, rows);
  assert.match(html, /Critical Success/); assert.match(html, /GM override \(calculated: hidden\)/);
  game.user.isGM = false; assert.doesNotMatch(chatReportHTML({name: 'Draugr'}, 'hide', 37, rows), /GM override|calculated: hidden/);
});

import {renderChatResult} from '../scripts/stealth-ui.mjs';
test('saved chat results rehydrate removed sections and replace repeated renders without changing dice',()=>{
  let section=null,insertions=0;const dice={total:30,insertAdjacentHTML(where,html){assert.equal(where,'beforebegin');insertions++;section={outerHTML:html};}};
  const root={querySelector:selector=>selector==='.dice-roll'?dice:section};
  assert.equal(renderChatResult(root,'<section>Success</section>'),true);assert.equal(insertions,1);
  renderChatResult(root,'<section>Critical Success</section>');assert.equal(insertions,1);assert.match(section.outerHTML,/Critical Success/);assert.equal(dice.total,30);
  section=null;renderChatResult(root,'<section>Failure</section>');assert.equal(insertions,2);assert.match(section.outerHTML,/Failure/);
  let fallback;assert.equal(renderChatResult({querySelector:selector=>selector==='.message-content'?{insertAdjacentHTML:(_position,html)=>{fallback=html;}}:null},'Result'),true);assert.equal(fallback,'Result');
});
