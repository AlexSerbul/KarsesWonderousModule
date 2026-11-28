import {test} from "node:test";
import assert from "node:assert/strict";
import {installStealth, detectionState, wrapStealthRoll, naturalResult, offGuardDefense} from "../scripts/stealth.mjs";
const ID = "multi-point-token-vision";

function fixture() {
  const hooks = new Map(), created = [], users = [{id: "gm", isGM: true}, {id: "player", isGM: false}];
  users.activeGM = users[0];
  const settings = {stealthEnabled: true, stealthApplyResults: true, stealthEffect: true, stealthCoverBonuses: true,
    stealthBlockedCover: "greater", stealthSenseReview: true, stealthOffGuard: true, stealthFlatChecks: true};
  const scene = {id: "scene", tokens: []}; scene.tokens.get = id => scene.tokens.find(token => token.id === id);
  const flagDoc = data => Object.assign(data, {flags: data.flags ?? {}, getFlag(id, key) {return this.flags[id]?.[key];},
    async setFlag(id, key, value) {this.flags[id] ??= {}; this.flags[id][key] = value;}});
  const actor = dc => ({itemTypes: {effect: [], feat: []}, system: {perception: {senses: []}},
    hasCondition: () => false, isOfType: type => type === "creature", getStatistic: () => ({withRollOptions: () => ({dc: {value: dc}})}),
    async createEmbeddedDocuments(_type, items) {this.itemTypes.effect.push(...items.map((item, i) => flagDoc({...item, id: String(i)})));},
    async deleteEmbeddedDocuments(_type, ids) {this.itemTypes.effect = this.itemTypes.effect.filter(item => !ids.includes(item.id));}});
  const token = (id, dc) => {
    const document = flagDoc({id, uuid: `Scene.scene.Token.${id}`, name: id, parent: scene, actor: actor(dc)});
    const object = {document, actor: document.actor, distanceTo: () => 15}; document.object = object;
    scene.tokens.push(document); return document;
  };
  const subject = token("PC", 20), first = token("Guard A", 20), second = token("Guard B", 30);
  globalThis.game = {user: users[0], users, settings: {get: (_id, key) => settings[key]}, scenes: new Map([[scene.id, scene]]),
    messages: new Map(), modules: new Map([[ID, {}]]), time: {worldTime: 100}, pf2e: {Modifier: class {constructor(data) {Object.assign(this, data);}}}};
  globalThis.canvas = {scene, ready: true, perception: {update() {}}};
  globalThis.CONFIG = {Canvas: {detectionModes: {basicSight: {testVisibility() {return true;}}, hearing: {testVisibility() {return true;}}}}};
  globalThis.Hooks = {on: (name, fn) => {const list = hooks.get(name) ?? []; list.push(fn); hooks.set(name, list);}, once() {}};
  globalThis.ChatMessage = {async create(data) {const message = flagDoc({...data, id: `report${created.length}`}); created.push(message); game.messages.set(message.id, message); return message;}};
  globalThis.fromUuidSync = uuid => scene.tokens.find(token => token.uuid === uuid);
  globalThis.fromUuid = async uuid => fromUuidSync(uuid);
  globalThis.ui = {notifications: {warn() {}, info() {}}};
  const message = (action, total) => flagDoc({id: action, speaker: {scene: scene.id, token: subject.id},
    flags: {pf2e: {context: {type: "skill-check", options: [`action:${action}`]}, modifiers: []}},
    rolls: [{total, dice: [{faces: 20, results: [{active: true, result: 12}]}]}]});
  // flagDoc supplies storage; preserve the native message flags explicitly.
  const rollMessage = (action, total) => {const result = message(action, total); result.flags.pf2e = {
    context: {type: "skill-check", options: [`action:${action}`]}, modifiers: []}; return result;};
  return {hooks, created, settings, scene, subject, first, second, rollMessage};
}

test("completed Hide resolves every creature with a single roll, creates blind GM report and a non-secret effect", async () => {
  const f = fixture(); const pairs = [];
  installStealth({calculateCover: (observer, subject) => {pairs.push([observer.document.id, subject.document.id]); return {status: "calculated", coverType: "standard"};}});
  const message = f.rollMessage("hide", 23);
  await f.hooks.get("createChatMessage")[0](message);
  assert.deepEqual(pairs, [["Guard A", "PC"], ["Guard B", "PC"]]);
  assert.equal(f.created.length, 1);
  const report = f.created[0];
  assert.equal(report.blind, true); assert.deepEqual(report.whisper, ["gm"]);
  assert.equal(report.flags[ID].stealthReport.rows[0].total, 25);
  assert.equal(detectionState(f.subject, f.first), "hidden"); assert.equal(detectionState(f.subject, f.second), "observed");
  assert.equal(f.subject.actor.itemTypes.effect[0].type, "effect");
  assert.equal(f.subject.actor.itemTypes.effect[0].system.badge, undefined);
  assert.equal(JSON.stringify(f.subject.getFlag(ID, "stealth")).includes('"total"'), false);
  assert.equal(f.subject.actor.itemTypes.effect[0].flags[ID].stealthToken, f.subject.uuid);
  await f.hooks.get("createChatMessage")[0](message);
  assert.equal(f.created.length, 1, "repeat event does not duplicate effects or report");
  assert.equal(f.hooks.has("preUpdateToken"), false, "no movement interception");
});

test("uncertain senses retain prior state and mark GM review; Foil Senses does not bypass physical sense applicability", async () => {
  const f = fixture();
  f.first.actor.system.perception.senses = [{type: "tremorsense", acuity: "imprecise", range: 30}];
  f.subject.actor.itemTypes.feat = [{slug: "foil-senses"}];
  installStealth({calculateCover: () => ({status: "calculated", coverType: "standard"})});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("hide", 35));
  assert.equal(detectionState(f.subject, f.first), "observed");
  assert.equal(f.created[0].flags[ID].stealthReport.rows[0].status, "review");
});

test("a non-authoritative GM does not resolve rolls twice", async () => {
  const f = fixture(); game.user = {id: "gm2", isGM: true};
  installStealth({calculateCover: () => {throw Error("must not run");}});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("hide", 25));
  assert.equal(f.created.length, 0);
});

test("Sneak reads only the endpoint and preserves established observer state", async () => {
  const f = fixture();
  await f.subject.setFlag(ID, "stealth", {observers: {[f.first.id]: {state: "hidden"}, [f.second.id]: {state: "hidden"}}});
  installStealth({calculateCover: observer => ({status: "calculated", coverType: observer.document.id === f.first.id ? "standard" : "none"})});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("sneak", 35));
  assert.equal(detectionState(f.subject, f.first), "undetected");
  assert.equal(detectionState(f.subject, f.second), "observed");
});

test("roll wrapper keeps callbacks/return value, forces both supported secret-mode APIs, and scopes off-guard to one target", async () => {
  const f = fixture();
  const calls = [], callback = () => {};
  const wrapped = wrapStealthRoll(function (...args) {calls.push(args); return "native result";});
  const context = {type: "skill-check", options: ["action:hide"]};
  assert.equal(await wrapped({}, context, null, callback), "native result");
  assert.equal(calls[0][1].rollMode, "blindroll"); assert.equal(calls[0][1].messageMode, "blind");
  assert.equal(calls[0][3], callback); assert.equal(context.rollMode, undefined);
  await f.subject.setFlag(ID, "stealth", {observers: {[f.first.id]: {state: "hidden"}}});
  const attack = {type: "attack-roll", item: {type: "weapon"}, origin: {token: f.subject}, target: {token: f.first},
    dc: {slug: "ac", value: 20, statistic: {modifiers: []}}};
  await wrapped({}, attack);
  assert.equal(calls[1][1].dc.value, 18); assert.equal(attack.dc.value, 20);
  assert.ok(calls[1][1].options.has("target:condition:off-guard"));
  await wrapped({}, {...attack, target: {token: f.second}});
  assert.equal(calls[2][1].dc.value, 20);
});

test("Deny Advantage and Blind-Fight prevent only the appropriate stealth off-guard", () => {
  const f = fixture(); f.subject.actor.level = 5; f.first.actor.level = 6;
  f.first.actor.itemTypes.feat = [{slug: "deny-advantage"}];
  assert.equal(offGuardDefense(f.subject, f.first, "undetected"), "Deny Advantage");
  f.subject.actor.level = 7;
  assert.equal(offGuardDefense(f.subject, f.first, "undetected"), null);
  f.first.actor.itemTypes.feat = [{slug: "blind-fight"}];
  assert.equal(offGuardDefense(f.subject, f.first, "hidden"), "Blind-Fight");
  assert.equal(offGuardDefense(f.subject, f.first, "undetected"), null);
});

test("Blind-Fight treats adjacent undetected creatures of equal/lower level as hidden", async () => {
  const f = fixture(); f.subject.actor.level = 5; f.first.actor.level = 6;
  f.first.actor.itemTypes.feat = [{slug: "blind-fight"}]; f.first.object.distanceTo = () => 5;
  await f.subject.setFlag(ID, "stealth", {observers: {[f.first.id]: {state: "undetected"}}});
  assert.equal(detectionState(f.subject, f.first), "hidden");
  f.subject.actor.level = 7; assert.equal(detectionState(f.subject, f.first), "undetected");
});

test("Very Very Sneaky grants a cover exemption while conditional Camouflage requests review", async () => {
  for (const slug of ["very-very-sneaky", "camouflage"]) {
    const f = fixture(); f.subject.actor.itemTypes.feat = [{slug}];
    installStealth({calculateCover: () => ({status: "calculated", coverType: "none"})});
    await f.hooks.get("createChatMessage")[0](f.rollMessage("hide", 35));
    const row = f.created[0].flags[ID].stealthReport.rows[0];
    assert.equal(row.status, slug === "camouflage" ? "review" : "resolved");
    assert.equal(detectionState(f.subject, f.first), slug === "camouflage" ? "observed" : "hidden");
  }
});

test("natural die selection respects fortune discarded results and v14 naturalResult", () => {
  assert.equal(naturalResult({naturalResult: 20}), 20);
  assert.equal(naturalResult({dice: [{faces: 20, results: [{result: 1, discarded: true}, {result: 15, active: true}]}]}), 15);
});

test("hidden flat checks report failure; undetected checks never put the secret result on the player's attack", async () => {
  for (const targetState of ["hidden", "undetected", "unnoticed"]) {
    const f = fixture();
    globalThis.Roll = class {
      constructor() {this.total = 4;}
      async evaluate() {return this;}
      async toMessage(data, options) {f.created.push({...data, options});}
    };
    installStealth({calculateCover: () => {throw Error("attack must not run stealth cover again");}});
    const message = f.rollMessage("attack", 25);
    message.flags.pf2e.context = {type: "attack-roll", kwmStealthAttack: {
      subject: f.subject.uuid, target: f.first.uuid, flatDC: 11, targetState, reveal: false}};
    await f.hooks.get("createChatMessage")[0](message);
    assert.equal(f.created.length, 1);
    if (targetState === "hidden") {
      assert.equal(message.getFlag(ID, "stealthFlatCheck").success, false);
      assert.deepEqual(f.created[0].whisper, []);
    } else {
      assert.equal(message.getFlag(ID, "stealthFlatCheck"), undefined);
      assert.equal(f.created[0].blind, true); assert.deepEqual(f.created[0].whisper, ["gm"]);
      assert.equal(f.created[0].options.messageMode, "blind");
    }
  }
});

test("relative hidden restricts visual detection, while undetected restricts hearing too", async () => {
  const f = fixture(); installStealth({calculateCover() {}});
  await f.subject.setFlag(ID, "stealth", {observers: {[f.first.id]: {state: "hidden"}, [f.second.id]: {state: "observed"}}});
  const modes = CONFIG.Canvas.detectionModes;
  const test = {object: f.subject.object};
  assert.equal(modes.basicSight.testVisibility({object: f.first.object}, {}, test), false);
  assert.equal(modes.hearing.testVisibility({object: f.first.object}, {}, test), true);
  assert.equal(modes.basicSight.testVisibility({object: f.second.object}, {}, test), true);
  await f.subject.setFlag(ID, "stealth", {observers: {[f.first.id]: {state: "undetected"}}});
  assert.equal(modes.hearing.testVisibility({object: f.first.object}, {}, test), false);
  f.settings.stealthEnabled = false;
  assert.equal(modes.basicSight.testVisibility({object: f.first.object}, {}, test), true);
});
