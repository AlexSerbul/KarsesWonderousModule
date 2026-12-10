import {geometry3D} from '../scripts/vision-3d.mjs';
import {installScent} from '../scripts/scent.mjs';
import {targetingFlatDC} from '../scripts/flat-checks.mjs';
import {test} from "node:test";
import assert from "node:assert/strict";
import {installStealth, detectionState, wrapStealthRoll, naturalResult, offGuardDefense, currentDetectionRows} from "../scripts/stealth.mjs";
import {effectDisplayName} from "../scripts/stealth-ui.mjs";
import {nativeDoorRoll,wrapDoorRoll} from '../scripts/doors/platform.mjs';
import {installExplorationCompatibility} from '../scripts/exploration-compatibility.mjs';
import {connectSecretDoorStore,discoverSecretDoors} from '../scripts/doors/detection.mjs';
const ID = "multi-point-token-vision";

function fixture() {
  const hooks = new Map(), created = [], newMessages = [], users = [{id: "gm", isGM: true}, {id: "player", isGM: false}];
  users.activeGM = users[0];
  const settings = {stealthEnabled: true, stealthApplyResults: true, stealthEffect: true, stealthCoverBonuses: true,
    stealthBlockedCover: "greater", stealthSenseReview: true, stealthOffGuard: true, stealthNativeConditions: true};
  const scene = {id: "scene", tokens: []}; scene.tokens.get = id => scene.tokens.find(token => token.id === id);
  const flagDoc = data => Object.assign(data, {flags: data.flags ?? {}, getFlag(id, key) {return this.flags[id]?.[key];},
    async update(change) {for (const [path, value] of Object.entries(change)) {
      const parts = path.split("."); const key = parts.pop(); let target = this;
      for (const part of parts) target = target[part] ??= {}; target[key] = value;
    } if (this.rolls && this.flags[ID]?.stealthReport && !created.includes(this)) created.push(this);},
    async setFlag(id, key, value) {this.flags[id] ??= {}; this.flags[id][key] = value;}});
  let nextItem = 0;
  const actor = dc => flagDoc({itemTypes: {effect: [], feat: [], condition: []}, system: {perception: {senses: []}},
    hasCondition(slug) {return this.itemTypes.condition.some(item => item.slug === slug && item.active !== false);},
    isOfType: type => type === "creature", getStatistic: () => ({withRollOptions: () => ({dc: {value: dc}})}),
    async createEmbeddedDocuments(_type, items) {for (const item of items) this.itemTypes[item.type].push(flagDoc({...item,
      parent: this, actor: this, slug: item.system?.slug, id: String(nextItem++)}));},
    async deleteEmbeddedDocuments(_type, ids, options = {}) {
      for (const type of ["effect", "condition"]) {
        const removed = this.itemTypes[type].filter(item => ids.includes(item.id));
        this.itemTypes[type] = this.itemTypes[type].filter(item => !ids.includes(item.id));
        for (const item of removed) for (const fn of hooks.get("deleteItem") ?? []) await fn(item, options, game.user.id);
      }
    }});
  const token = (id, dc) => {
    const document = flagDoc({id, uuid: `Scene.scene.Token.${id}`, name: id, parent: scene, actor: actor(dc)});
    document.actor.id = `actor-${id}`; document.actor.uuid = `Actor.${id}`;
    const object = {document, actor: document.actor, center:{x:scene.tokens.length*100,y:0},w:100,h:100,distanceTo: () => 15}; document.object = object;
    object.vision={object,los:{contains:()=>true}};
    scene.tokens.push(document); return document;
  };
  const subject = token("PC", 20), first = token("Guard A", 20), second = token("Guard B", 30);
  globalThis.game = {user: users[0], users, settings: {get: (_id, key) => settings[key]}, scenes: new Map([[scene.id, scene]]),
    messages: new Map(), combats: new Map(), modules: new Map([[ID, {}]]), time: {worldTime: 100}, pf2e: {
      ConditionManager: {getCondition: slug => ({toObject: () => ({name: slug, type: "condition", system: {slug}})})},
      Modifier: class {constructor(data) {Object.assign(this, data);}}}};
  globalThis.canvas = {scene, ready: true,tokens:{placeables:scene.tokens.map(t=>t.object)}, perception: {update() {}}};
  globalThis.CONFIG = {Canvas: {detectionModes: {basicSight: {testVisibility() {return true;}}, hearing: {testVisibility() {return true;}}}}};
  globalThis.Hooks = {on: (name, fn) => {const list = hooks.get(name) ?? []; list.push(fn); hooks.set(name, list);}, once() {}};
  globalThis.ChatMessage = {async create(data) {const message = flagDoc({...data, id: `report${created.length}`}); newMessages.push(message); created.push(message); game.messages.set(message.id, message); return message;}};
  globalThis.fromUuidSync = uuid => scene.tokens.find(token => token.uuid === uuid);
  globalThis.fromUuid = async uuid => fromUuidSync(uuid);
  globalThis.ui = {notifications: {warn() {}, info() {}}};
  const message = (action, total) => flagDoc({id: action, timestamp: game.messages.size + 1, content: `<div class="dice-roll">Native dice: ${total}</div>`, speaker: {scene: scene.id, token: subject.id, actor: subject.actor.id},
    flags: {pf2e: {context: {type: "skill-check", options: [`action:${action}`]}, modifiers: []}},
    rolls: [{total, dice: [{faces: 20, results: [{active: true, result: 12}]}]}]});
  // flagDoc supplies storage; preserve the native message flags explicitly.
  const rollMessage = (action, total) => {const result = message(action, total); result.flags.pf2e = {
    context: {type: "skill-check", options: [`action:${action}`]}, modifiers: []}; game.messages.set(result.id, result); return result;};
  return {hooks, created, newMessages, settings, scene, subject, first, second, rollMessage};
}

test("adding a second exploration activity never rolls or reapplies existing activities", async () => {
  const f = fixture(); let rolls = 0, traces = 0;
  game.pf2e.Check = {roll() {rolls++; throw Error("an activity toggle must not roll");}};
  f.subject.actor.getStatistic = () => ({check: {roll() {rolls++; throw Error("must not roll");}}});
  f.subject.actor.items = new Map([["search", {slug: "search"}], ["scout", {slug: "scout"}], ["avoid", {slug: "avoid-notice"}]]);
  const scout = {id: "existing-scout", type: "effect", slug: "scout", getFlag: () => undefined};
  f.subject.actor.itemTypes.effect.push(scout);
  f.subject.actor.system.exploration = ["search"];
  await f.subject.actor.setFlag(ID, "searchRoll", {message: "saved-search", active: true});
  installStealth({calculateCover: () => {traces++; throw Error("must not recalculate");}});
  for (const activities of [["search", "scout"], ["search", "scout", "avoid"], ["search", "scout"]]) {
    f.subject.actor.system.exploration = activities;
    for (const hook of f.hooks.get("updateActor")) await hook(f.subject.actor, {"system.exploration": activities}, {});
  }
  assert.equal(rolls, 0); assert.equal(traces, 0);
  assert.equal(f.created.length, 0); assert.deepEqual(f.subject.actor.itemTypes.effect, [scout], "existing Scout remains exactly once");
  assert.deepEqual(f.subject.actor.getFlag(ID, "searchRoll"), {message: "saved-search", active: true});
  // Removing Search only marks its saved session inactive; Scout stays untouched.
  f.subject.actor.system.exploration = ["scout"];
  for (const hook of f.hooks.get("updateActor")) await hook(f.subject.actor, {system: {exploration: ["scout"]}}, {});
  assert.equal(f.subject.actor.getFlag(ID, "searchRoll").active, false);
  assert.equal(rolls, 0); assert.equal(f.created.length, 0);
  assert.deepEqual(f.subject.actor.itemTypes.effect, [scout]);
});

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

test('Peek Hide uses the shared Stealth effect/report once and waits for observer results before returning',async()=>{
  const f=fixture();installStealth({calculateCover:()=>({status:'calculated',coverType:'standard'})});
  let rolls=0,context;
  const rolled=wrapDoorRoll(wrapStealthRoll((_check,value)=>{context=value;return value;}));
  globalThis.MouseEvent=class{};
  game.pf2e.actions=new Map([['hide',{use:async()=>{
    rolls++;await rolled({}, {actor:f.subject.actor,type:'skill-check',options:new Set(['action:hide'])});
    const message=f.rollMessage('hide',23);message.flags.pf2e.context={...context,options:['action:hide']};
    message.speaker.token=f.second.id;
    await f.hooks.get('createChatMessage')[0](message);
    return[{roll:message.rolls[0],message,outcome:'success'}];
  }}]]);
  const api=game.modules.get(ID).api;await api.setDetection(f.subject,f.first,'observed');
  await nativeDoorRoll('peek',f.subject,{uuid:'Wall.door'},{},game.user);
  assert.equal(rolls,1);assert.equal(f.created.length,1);assert.equal(f.subject.actor.itemTypes.effect.length,1);
  const rows=f.created[0].getFlag(ID,'stealthReport').rows;
  assert.equal(rows.find(row=>row.observer===f.first.id).calculatedState,'hidden');
  assert.equal(detectionState(f.subject,f.first),'observed','an active GM override remains separate');
  assert.equal(detectionState(f.subject,f.second),'observed');assert.equal(f.second.actor.itemTypes.effect.length,0,'the requesting token is used, not a different GM-selected speaker');
  await api.clearDetectionOverrides(f.subject,f.first.id);assert.equal(detectionState(f.subject,f.first),'hidden');
  delete globalThis.MouseEvent;
});

test("uncertain senses apply the calculated state automatically and retain advisory GM flags", async () => {
  const f = fixture();
  f.first.actor.system.perception.senses = [{type: "tremorsense", acuity: "imprecise", range: 30}];
  f.subject.actor.itemTypes.feat = [{slug: "foil-senses"}];
  installStealth({calculateCover: () => ({status: "calculated", coverType: "standard"})});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("hide", 35));
  assert.equal(detectionState(f.subject, f.first), "hidden");
  assert.equal(f.created[0].flags[ID].stealthReport.rows[0].applied, true);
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

test("attack processing never rolls its own flat check, including legacy snapshots", async () => {
  for (const targetState of ["hidden", "undetected", "unnoticed"]) {
    const f = fixture();
    globalThis.Roll = class {
      constructor() {throw new Error("This module must leave flat checks to other automation");}
    };
    installStealth({calculateCover: () => {throw Error("attack must not run stealth cover again");}});
    const message = f.rollMessage("attack", 25);
    message.flags.pf2e.context = {type: "attack-roll", kwmStealthAttack: {
      subject: f.subject.uuid, target: f.first.uuid, flatDC: 11, targetState, reveal: false}};
    await f.hooks.get("createChatMessage")[0](message);
    assert.equal(f.created.length, 0);
    assert.equal(message.getFlag(ID, "stealthFlatCheck"), undefined);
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

test("native conditions exist only on unanimous detection and are removed when observers disagree", async () => {
  const f = fixture(); installStealth({calculateCover: () => ({status: "calculated", coverType: "standard"})});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("hide", 35));
  assert.deepEqual(f.subject.actor.itemTypes.condition.map(item => item.slug), ["hidden"]);
  assert.equal(f.subject.actor.itemTypes.condition[0].getFlag(ID, "stealthCondition"), true);
  await game.modules.get(ID).api.setDetection(f.subject, f.second, "observed");
  assert.equal(f.subject.actor.itemTypes.condition.length, 0);
  assert.equal(detectionState(f.subject, f.first), "hidden");
  assert.equal(detectionState(f.subject, f.second), "observed");
});

test("unanimous Unnoticed supplies native Undetected as well, and a noticed observer clears both projections", async () => {
  const f = fixture(); installStealth({calculateCover() {}});
  await game.modules.get(ID).api.setDetection(f.subject, f.first, "unnoticed");
  assert.equal(f.subject.actor.itemTypes.condition.length, 0, "untracked observers are not silently assumed unaware");
  await game.modules.get(ID).api.setDetection(f.subject, f.second, "unnoticed");
  assert.deepEqual(f.subject.actor.itemTypes.condition.map(item => item.slug).sort(), ["undetected", "unnoticed"]);
  await game.modules.get(ID).api.setDetection(f.subject, f.first, "observed");
  assert.equal(f.subject.actor.itemTypes.condition.length, 0);
  assert.equal(detectionState(f.subject, f.second), "unnoticed");
});

test("deleting the Stealth marker reveals, removes owned native conditions, and does not recreate the marker", async () => {
  const f = fixture(); installStealth({calculateCover: () => ({status: "calculated", coverType: "standard"})});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("hide", 35));
  const effect = f.subject.actor.itemTypes.effect[0];
  await f.subject.actor.deleteEmbeddedDocuments("Item", [effect.id]);
  assert.equal(f.subject.getFlag(ID, "stealth").active, false);
  assert.equal(detectionState(f.subject, f.first), "observed");
  assert.equal(detectionState(f.subject, f.second), "observed");
  assert.equal(f.subject.actor.itemTypes.condition.length, 0);
  assert.equal(f.subject.actor.itemTypes.effect.length, 0);
});

test("internal marker deletion for a display setting does not reveal the character", async () => {
  const f = fixture(); installStealth({calculateCover: () => ({status: "calculated", coverType: "standard"})});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("hide", 35));
  f.settings.stealthEffect = false;
  await game.modules.get(ID).api.setDetection(f.subject, f.first, "hidden");
  assert.equal(f.subject.actor.itemTypes.effect.length, 0);
  assert.equal(f.subject.getFlag(ID, "stealth").active, true);
  assert.equal(detectionState(f.subject, f.first), "hidden");
  assert.equal(f.subject.actor.itemTypes.condition[0].slug, "hidden");
});

test("revealing never deletes independently applied conditions", async () => {
  const f = fixture(); installStealth({calculateCover: () => ({status: "calculated", coverType: "standard"})});
  await f.subject.actor.createEmbeddedDocuments("Item", [{name: "Hidden", type: "condition", system: {slug: "hidden"}}]);
  await f.hooks.get("createChatMessage")[0](f.rollMessage("hide", 35));
  assert.equal(f.subject.actor.itemTypes.condition.length, 1);
  await f.subject.actor.deleteEmbeddedDocuments("Item", [f.subject.actor.itemTypes.effect[0].id]);
  assert.equal(f.subject.actor.itemTypes.condition.length, 1);
  assert.equal(f.subject.actor.itemTypes.condition[0].getFlag(ID, "stealthCondition"), undefined);
});

test("deleting an invisible character's marker ends Stealth without recreating it or removing invisibility", async () => {
  const f = fixture(); installStealth({calculateCover: () => ({status: "calculated", coverType: "standard"})});
  await f.subject.actor.createEmbeddedDocuments("Item", [{name: "Invisible", type: "condition", system: {slug: "invisible"}}]);
  await f.hooks.get("createChatMessage")[0](f.rollMessage("hide", 35));
  await f.subject.actor.deleteEmbeddedDocuments("Item", [f.subject.actor.itemTypes.effect[0].id]);
  assert.equal(f.subject.getFlag(ID, "stealth").active, false);
  assert.equal(f.subject.actor.itemTypes.effect.length, 0);
  assert.deepEqual(f.subject.actor.itemTypes.condition.map(item => item.slug), ["invisible"]);
});

test("mixed detection supplies Hidden data only to the attack made by the observer who did not notice", async () => {
  const f = fixture(); installStealth({calculateCover: () => ({status: "calculated", coverType: "standard"})});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("hide", 23));
  const calls = [], wrapped = wrapStealthRoll((_check, context) => {calls.push(context);});
  const attack = {type: "attack-roll", item: {type: "weapon"}, target: {token: f.subject}, options: []};
  await wrapped({}, {...attack, origin: {token: f.first}});
  await wrapped({}, {...attack, origin: {token: f.second}});
  assert.equal(calls[0].options.has("target:condition:hidden"), true);
  assert.equal(calls[1].options.has("target:condition:hidden"), false);
  assert.equal(f.subject.actor.itemTypes.condition.length, 0);
});

test("Avoid Notice caches an off-scene check without resolving observers lacking sensory geometry", async () => {
  const f = fixture();
  canvas.scene = {id: "another-scene"}; f.subject.object = null; f.first.object = null; f.second.object = null;
  f.subject.actor.itemTypes.feat = [{slug: "camouflage"}];
  installStealth({calculateCover: () => {throw Error("Avoid Notice must not trace cover");}});
  const message = f.rollMessage("avoid-notice", 25);
  message.flags.pf2e.context.options.push("self:cover-bonus:4");
  await f.hooks.get("createChatMessage")[0](message);
  const report = f.created[0];
  assert.equal(report.blind, true); assert.deepEqual(report.whisper, ["gm"]);
  assert.equal(report.flags[ID].stealthReport.action, "avoid-notice");
  assert.deepEqual(report.flags[ID].stealthReport.rows,[]);
  assert.equal(f.subject.actor.getFlag(ID,'explorationChecks').scene['avoid-notice'].message,message.id);
  assert.equal(f.subject.actor.itemTypes.effect[0].name, "Avoid Notice");
  assert.ok(report.flavor.includes("Avoid Notice"));
});

test("Avoid Notice defaults both roll-dialog APIs to Blind GM and keeps its created message blind", async () => {
  const f = fixture(), calls = [];
  const wrapped = wrapStealthRoll((_check, context) => {calls.push(context);});
  await wrapped({}, {type: "skill-check", options: ["action:avoid-notice"], rollMode: "publicroll", messageMode: "public"});
  assert.equal(calls[0].rollMode, "blindroll"); assert.equal(calls[0].messageMode, "blind");
  installStealth({calculateCover() {return {status: "calculated", coverType: "standard"};}});
  const message = f.rollMessage("avoid-notice", 25);
  message.updateSource = change => Object.assign(message, change);
  f.hooks.get("preCreateChatMessage")[0](message);
  assert.equal(message.blind, true); assert.deepEqual(message.whisper, ["gm"]);
});

test("encounter entry replaces Avoid Notice in place with the saved Unnoticed state, without dice or cover", async () => {
  const f = fixture();
  installStealth({calculateCover() {return {status: "calculated", coverType: "standard"};}});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("avoid-notice", 35));
  await game.modules.get(ID).api.setDetection(f.subject, f.first, "unnoticed");
  await game.modules.get(ID).api.setDetection(f.subject, f.second, "unnoticed");
  const original = structuredClone(f.subject.getFlag(ID, "stealth"));
  const effectId = f.subject.actor.itemTypes.effect[0].id;
  globalThis.Roll = class {constructor() {throw Error("Encounter entry must not reroll");}};
  const combat = {id: "encounter", active: true, started: true, combatants: []};
  const combatant = {token: f.subject, parent: combat}; combat.combatants.push(combatant); game.combats.set(combat.id, combat);
  await f.hooks.get("createCombatant")[0](combatant);
  const state = f.subject.getFlag(ID, "stealth"), effect = f.subject.actor.itemTypes.effect[0];
  assert.equal(state.phase, "combat"); assert.equal(state.encounter, combat.id);
  assert.deepEqual(state.observers, original.observers); assert.equal(state.report, original.report);
  assert.equal(effect.id, effectId); assert.equal(effect.name, "Stealth");
  assert.equal(effectDisplayName(effect), "Unnoticed (Stealth)");
  assert.equal(state.active, true); assert.equal(f.created.length, 1);
  await f.hooks.get("updateCombat")[0](combat, {round: 1});
  assert.equal(f.created.length, 1); assert.equal(f.subject.actor.itemTypes.effect[0].id, effectId);
  await f.subject.actor.deleteEmbeddedDocuments("Item", [effectId]);
  assert.equal(f.subject.getFlag(ID, "stealth").active, false);
  assert.equal(f.subject.actor.itemTypes.condition.length, 0);
});

test("mixed Avoid Notice outcomes stay per creature when combat activates", async () => {
  const f = fixture(); installStealth({calculateCover() {return {status: "calculated", coverType: "standard"};}});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("avoid-notice", 25));
  const combat = {id: "encounter", active: false, started: true, combatants: []};
  const combatant = {token: f.subject, parent: combat}; combat.combatants.push(combatant); game.combats.set(combat.id, combat);
  await f.hooks.get("createCombatant")[0](combatant);
  assert.equal(f.subject.actor.itemTypes.effect[0].name, "Avoid Notice");
  combat.active = true;
  await f.hooks.get("updateCombat")[0](combat, {active: true});
  assert.equal(f.subject.actor.itemTypes.effect[0].name, "Stealth");
  assert.equal(effectDisplayName(f.subject.actor.itemTypes.effect[0]), "Stealth (mixed detection)");
  assert.equal(detectionState(f.subject, f.first), "undetected"); assert.equal(detectionState(f.subject, f.second), "hidden");
  assert.equal(f.subject.actor.itemTypes.condition.length, 0);
});

test("Avoid Notice rolled in an existing encounter immediately uses the combat effect", async () => {
  const f = fixture();
  game.combats.set("encounter", {id: "encounter", active: true, started: true, combatants: [{token: f.subject}]});
  installStealth({calculateCover() {return {status: "calculated", coverType: "standard"};}});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("avoid-notice", 35));
  assert.equal(f.subject.actor.itemTypes.effect[0].name, "Stealth");
  assert.equal(effectDisplayName(f.subject.actor.itemTypes.effect[0]), "Undetected (Stealth)");
  assert.equal(f.subject.getFlag(ID, "stealth").phase, "combat");
});

test("opening the scene reconciles an Avoid Notice session with an existing encounter", async () => {
  const f = fixture(); installStealth({calculateCover() {return {status: "calculated", coverType: "standard"};}});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("avoid-notice", 35));
  game.combats.set("encounter", {id: "encounter", active: true, started: true, combatants: [{token: f.subject}]});
  canvas.tokens = {placeables: f.scene.tokens.map(token => token.object)};
  await f.hooks.get("canvasReady")[0]();
  assert.equal(f.subject.actor.itemTypes.effect[0].name, "Stealth");
  assert.equal(effectDisplayName(f.subject.actor.itemTypes.effect[0]), "Undetected (Stealth)");
  assert.equal(f.subject.getFlag(ID, "stealth").phase, "combat");
  assert.equal(f.created.length, 1);
});

test("a new untracked observer prevents falsely labeling the entire combat state Hidden", async () => {
  const f = fixture(); installStealth({calculateCover() {return {status: "calculated", coverType: "standard"};}});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("avoid-notice", 35));
  f.scene.tokens.push({id: "new-guard", actor: f.first.actor, parent: f.scene});
  const combat = {id: "encounter", active: true, started: true};
  await f.hooks.get("createCombatant")[0]({token: f.subject, parent: combat});
  assert.equal(f.subject.actor.itemTypes.effect[0].name, "Stealth");
  assert.equal(effectDisplayName(f.subject.actor.itemTypes.effect[0]), "Stealth (mixed detection)");
  assert.equal(f.subject.actor.itemTypes.condition.length, 0);
  assert.equal(f.created.length, 1);
});

test("every failed Hide, Sneak, and Avoid Notice check keeps a marker without granting unseen benefits", async () => {
  for (const action of ["hide", "sneak", "avoid-notice"]) {
    const f = fixture(); installStealth({calculateCover: () => ({status: "calculated", coverType: "standard"})});
    await f.hooks.get("createChatMessage")[0](f.rollMessage(action, 5));
    assert.equal(f.subject.actor.itemTypes.effect.length, 1, action);
    assert.equal(f.subject.getFlag(ID, "stealth").active, true);
    assert.equal(detectionState(f.subject, f.first), "observed");
    assert.equal(detectionState(f.subject, f.second), "observed");
    assert.equal(f.subject.actor.itemTypes.condition.length, 0);
    await game.modules.get(ID).api.setDetection(f.subject, f.first, "observed");
    assert.equal(f.subject.actor.itemTypes.effect.length, 1, "observed overrides do not reveal by removing the marker");
    await f.subject.actor.deleteEmbeddedDocuments("Item", [f.subject.actor.itemTypes.effect[0].id]);
    canvas.tokens = {placeables: f.scene.tokens.map(token => token.object)};
    await f.hooks.get("canvasReady")[0]();
    assert.equal(f.subject.actor.itemTypes.effect.length, 0, "an explicitly removed failed marker stays removed");
  }
});

test("failed Avoid Notice enters combat with a neutral public marker and GM-only Observed label", async () => {
  const f = fixture(); installStealth({calculateCover() {return {status: "calculated", coverType: "standard"};}});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("avoid-notice", 5));
  assert.equal(f.subject.actor.itemTypes.effect[0].name, "Avoid Notice");
  await f.hooks.get("createCombatant")[0]({token: f.subject, parent: {id: "encounter", active: true, started: true}});
  const effect = f.subject.actor.itemTypes.effect[0];
  assert.equal(effect.name, "Stealth");
  assert.equal(effectDisplayName(effect), "Observed (Stealth)");
  game.user.isGM = false;
  assert.equal(effectDisplayName(effect), "Stealth");
});

test("an attack ends even an all-observed tracking session, without granting off-guard", async () => {
  const f = fixture(); installStealth({calculateCover: () => ({status: "calculated", coverType: "standard"})});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("hide", 5));
  const context = await wrapStealthRoll((_check, context) => context)({}, {type: "attack-roll", item: {type: "weapon"},
    origin: {token: f.subject}, target: {token: f.first}, dc: {slug: "ac", value: 20, statistic: {modifiers: []}}});
  assert.equal(context.dc.value, 20); assert.equal(context.kwmStealthAttack.offGuardGranted, false);
  assert.equal(context.kwmStealthAttack.reveal, true);
  const message = f.rollMessage("attack", 25); message.flags.pf2e.context = context;
  await f.hooks.get("createChatMessage")[0](message);
  assert.equal(f.subject.getFlag(ID, "stealth").active, false);
  assert.equal(f.subject.actor.itemTypes.effect.length, 0);
});

test("the token Stealth manager opens a live GM popup, saves overrides while open, and posts no chat", async () => {
  const f = fixture(); installStealth({calculateCover: () => ({status: "calculated", coverType: "standard"})});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("hide", 35));
  await game.modules.get(ID).api.setDetection(f.subject, f.first, "observed");
  // Saved chat still says hidden; the popup must read the live flags instead.
  assert.equal(f.created[0].flags[ID].stealthReport.rows[0].state, "hidden");
  assert.equal(currentDetectionRows(f.subject)[0].state, "observed");
  const dialogs = [];
  class Root {
    constructor(content) {this.load(content);}
    load(content) {
      this.content = content;
      this.selects = [...content.matchAll(/data-kwm-observer="([^"]+)"[^>]*>(.*?)<\/select>/gs)].map(match => ({
        dataset: {kwmObserver: match[1]}, value: /value="([^"]+)" selected/.exec(match[2])?.[1], events: {},
        addEventListener(name, fn) {this.events[name] = fn;}
      }));
      this.reveal = {events: {}, addEventListener(name, fn) {this.events[name] = fn;}};
      this.update = {events: {}, addEventListener(name, fn) {this.events[name] = fn;}};
    }
    querySelectorAll(selector) {return selector === "[data-kwm-observer]" ? this.selects : [];}
    querySelector(selector) {
      if (selector === "[data-kwm-reveal]") return this.reveal;
      if (selector === "[data-kwm-update]") return this.update;
      if (selector === ".kwm-stealth-report") {const root = this; return {set outerHTML(content) {root.load(content);}};}
      return null;
    }
  }
  class Dialog {
    constructor(config) {this.config = config; this.element = new Root(config.content); this.events = {}; dialogs.push(this);}
    addEventListener(name, fn) {this.events[name] = fn;}
    async render() {this.rendered = true; return this;}
    async close() {this.rendered = false; this.events.close?.();}
  }
  globalThis.foundry = {applications: {api: {DialogV2: Dialog}}};
  const dialog = await game.modules.get(ID).api.manageDetection(f.subject);
  assert.equal(dialog.rendered, true, "opening does not await dismissal");
  assert.equal(f.created.length, 1, "no new management message");
  assert.equal(dialog.element.selects[0].value, "observed");
  dialog.element.selects[0].value = "unnoticed";
  await dialog.element.selects[0].events.change();
  assert.equal(detectionState(f.subject, f.first), "unnoticed");
  assert.equal(dialog.element.selects[0].value, "unnoticed");
  await dialog.element.update.events.click();
  assert.equal(detectionState(f.subject, f.first), "unnoticed", "Update preserves an active override");
  assert.equal(f.subject.getFlag(ID, "stealth").observers[f.first.id].calculated.state, "hidden");
  await dialog.element.reveal.events.click();
  assert.equal(f.subject.getFlag(ID, "stealth").active, false);
  assert.equal(dialog.element.selects[0].value, "unnoticed");
  assert.equal(f.subject.getFlag(ID, "stealth").observers[f.first.id].calculated.state, "observed");
  const reopened = await game.modules.get(ID).api.manageDetection(f.subject);
  assert.equal(dialog.rendered, false); assert.equal(reopened.rendered, true);
  assert.equal(f.created.length, 1); await reopened.close();
  game.user.isGM = false;
  assert.deepEqual(currentDetectionRows(f.subject), []);
  await assert.rejects(() => game.modules.get(ID).api.manageDetection(f.subject), /Only a GM/);
});

test("all three stealth actions replace the original native flavor without duplicating messages or dice", async () => {
  for (const action of ["hide", "sneak", "avoid-notice"]) {
    const f = fixture(); installStealth({calculateCover: () => ({status: "calculated", coverType: "standard"})});
    const message = f.rollMessage(action, 25), rolls = message.rolls, content = message.content;
    message.flags.pf2e.extra = {native: true};
    await f.hooks.get("createChatMessage")[0](message);
    assert.equal(f.newMessages.length, 0, action);
    assert.equal(f.created[0], message); assert.equal(message.rolls, rolls); assert.equal(message.content, content);
    assert.deepEqual(message.flags.pf2e.extra, {native: true});
    assert.ok(message.flavor.includes("kwm-stealth-summary"));
    assert.equal(f.subject.getFlag(ID, "stealth").report, message.id);
  }
});

test("single cards include the installed native action description even when the original has no outcome notes", async () => {
  const f = fixture(); const requested = [];
  game.packs = new Map([["pf2e.actionspf2e", {async getDocument(id) {
    requested.push(id); return {getDescription: async () => ({value: "<p>Full native action description.</p>"})};
  }}]]);
  installStealth({calculateCover: () => ({status: "calculated", coverType: "standard"})});
  const message = f.rollMessage("hide", 5);
  await f.hooks.get("createChatMessage")[0](message);
  assert.deepEqual(requested, ["XMcnh4cSI32tljXa"]);
  assert.ok(message.flavor.includes("Action description"));
  assert.ok(message.flavor.includes("Full native action description."));
  assert.equal(f.newMessages.length, 0);
});

test("Update rechecks current cover with the same roll and original awareness, leaving the historical card intact", async () => {
  const f = fixture(); let cover = "standard";
  installStealth({calculateCover: () => ({status: "calculated", coverType: cover})});
  const message = f.rollMessage("hide", 25);
  await f.hooks.get("createChatMessage")[0](message);
  assert.equal(detectionState(f.subject, f.first), "hidden");
  const flavor = message.flavor, rolls = message.rolls;
  cover = "none";
  globalThis.Roll = class {constructor() {throw Error("Update must not roll dice");}};
  await game.modules.get(ID).api.updateDetection(f.subject);
  assert.equal(detectionState(f.subject, f.first), "observed");
  assert.equal(currentDetectionRows(f.subject)[0].total, 25);
  assert.equal(currentDetectionRows(f.subject)[0].cover, "none");
  assert.equal(message.flavor, flavor); assert.equal(message.rolls, rolls); assert.equal(f.newMessages.length, 0);
  assert.equal(f.subject.actor.itemTypes.effect.length, 1);
});

test("report-only Update preserves live detection until GM review instead of restoring pre-roll awareness", async () => {
  const f = fixture(); let cover = "standard";
  installStealth({calculateCover: () => ({status: "calculated", coverType: cover})});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("hide", 35));
  assert.equal(detectionState(f.subject, f.first), "hidden");
  f.settings.stealthApplyResults = false; cover = "none";
  await game.modules.get(ID).api.updateDetection(f.subject);
  assert.equal(detectionState(f.subject, f.first), "hidden");
  assert.equal(currentDetectionRows(f.subject)[0].review, true);
});

test("Avoid Notice never carries a cached scene check to a linked PC in another scene", async () => {
  const f = fixture(); f.subject.actorLink = true; f.subject.actorId = f.subject.actor.id;
  installStealth({calculateCover() {return {status: "calculated", coverType: "standard"};}});
  const message = f.rollMessage("avoid-notice", 25);
  await f.hooks.get("createChatMessage")[0](message);
  const originalFlavor = message.flavor, rolls = message.rolls;
  const next = {id: "next", tokens: []}; next.tokens.get = id => next.tokens.find(token => token.id === id);
  const copy = {id: "pc-next", uuid: "Scene.next.Token.pc-next", name: "PC", parent: next, actor: f.subject.actor,
    actorId: f.subject.actorId, actorLink: true, flags: {},
    getFlag(id, key) {return this.flags[id]?.[key];}, async setFlag(id, key, value) {this.flags[id] ??= {}; this.flags[id][key] = value;}};
  copy.object = {document: copy, actor: copy.actor, distanceTo: () => 15};
  next.tokens.push(copy, {id: "new-guard", name: "New Guard", parent: next, actor: f.second.actor});
  game.scenes.set(next.id, next); canvas.scene = next; canvas.tokens = {controlled: []};
  globalThis.Roll = class {constructor() {throw Error("No new dice");}};
  const selected = await game.modules.get(ID).api.updateDetection(f.subject);
  assert.equal(selected, undefined);
  assert.equal(copy.getFlag(ID, "stealth"),undefined);
  assert.equal(f.subject.getFlag(ID, "stealth").active, true);
  assert.equal(f.subject.actor.itemTypes.effect.length, 1);
  assert.equal(f.subject.actor.itemTypes.effect[0].getFlag(ID, "stealthToken"), f.subject.uuid);
  assert.equal(message.flavor, originalFlavor); assert.equal(message.rolls, rolls); assert.equal(f.newMessages.length, 0);
});

test("Update uses the latest kept native reroll without preserving a previous Hide success", async () => {
  const f = fixture(); installStealth({calculateCover: () => ({status: "calculated", coverType: "standard"})});
  const first = f.rollMessage("hide", 35);
  await f.hooks.get("createChatMessage")[0](first);
  assert.equal(detectionState(f.subject, f.first), "hidden");
  const reroll = f.rollMessage("hide-reroll", 5);
  reroll.flags.pf2e.context = {...structuredClone(first.flags.pf2e.context), isReroll: true};
  await game.modules.get(ID).api.updateDetection(f.subject);
  assert.equal(detectionState(f.subject, f.first), "observed");
  assert.equal(f.subject.getFlag(ID, "stealth").report, reroll.id);
  assert.equal(f.subject.actor.itemTypes.effect.length, 1);
  assert.equal(f.newMessages.length, 0);
});

test("Update without a saved roll does nothing and remains GM-only", async () => {
  const f = fixture(); installStealth({calculateCover() {throw Error("No source, no calculation");}});
  await game.modules.get(ID).api.updateDetection(f.subject);
  assert.equal(f.subject.getFlag(ID, "stealth"), undefined);
  assert.equal(f.newMessages.length, 0);
  game.user.isGM = false;
  await assert.rejects(() => game.modules.get(ID).api.updateDetection(f.subject), /Only a GM/);
});


test("Invisible status overrides stored observed per observer and removing it restores the baseline", async () => {
  const f = fixture();
  await f.subject.setFlag(ID, "stealth", {active: true, observers: {[f.first.id]: {state: "observed"}, [f.second.id]: {state: "observed"}}});
  f.subject.actor.statuses = new Set(["invisible"]);
  f.second.actor.perception = {senses: new Map([["see-invisibility", {type: "see-invisibility", acuity: "precise"}]])};
  installStealth({calculateCover: () => {throw Error("Status changes must not recalculate cover");}});
  await f.hooks.get("updateActor")[0](f.subject.actor, {});
  assert.equal(detectionState(f.subject, f.first), "hidden");
  assert.equal(detectionState(f.subject, f.second), "concealed");
  assert.equal(f.created.length, 0, "No extra check or report");
  assert.equal(f.subject.actor.itemTypes.condition.length, 0, "Mixed observers do not gain a shared Hidden condition");
  f.subject.actor.statuses.clear();
  await f.hooks.get("updateActor")[0](f.subject.actor, {});
  assert.equal(detectionState(f.subject, f.first), "observed");
  assert.equal(detectionState(f.subject, f.second), "observed");
});

test("native Invisible item permits Sneak without cover, while See the Unseen requires hiding first", async () => {
  const f = fixture(); f.subject.actor.itemTypes.condition.push({slug: "invisible", active: true});
  f.second.actor.perception = {senses: new Map([["see-invisibility", {type: "see-invisibility", acuity: "precise"}]])};
  installStealth({calculateCover: () => ({status: "calculated", coverType: "none"})});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("sneak", 25));
  const rows = f.created[0].getFlag(ID, "stealthReport").rows;
  assert.equal(rows[0].state, "undetected"); assert.equal(rows[0].previous, "observed");
  assert.equal(rows[1].state, "concealed"); assert.equal(rows[1].status, "resolved");
  assert.equal(rows[1].reason, "Sneak requires being hidden or undetected at its start");
});

test("Invisible remains Hidden on a critical Sneak failure and Reveal; See the Unseen does not defeat legitimate Hide", async () => {
  const f = fixture(); f.subject.actor.statuses = new Set(["invisible"]);
  f.second.actor.perception = {senses: new Map([["see-invisibility", {type: "see-invisibility"}]])};
  await f.subject.setFlag(ID, "stealth", {active: true, observers: {[f.first.id]: {state: "hidden",stealth:{valid:true}}, [f.second.id]: {state: "hidden",stealth:{valid:true}}}});
  installStealth({calculateCover: () => ({status: "calculated", coverType: "none"})});
  assert.equal(detectionState(f.subject, f.second), "hidden");
  await f.hooks.get("createChatMessage")[0](f.rollMessage("sneak", 1));
  assert.equal(detectionState(f.subject, f.first), "hidden");
  assert.equal(detectionState(f.subject, f.second), "concealed");
  await game.modules.get(ID).api.reveal(f.subject);
  assert.equal(detectionState(f.subject, f.first), "hidden");
  assert.equal(detectionState(f.subject, f.second), "concealed");
  f.subject.actor.statuses.clear();
  assert.equal(detectionState(f.subject, f.first), "observed");
});

test("adding and removing See the Unseen updates an invisible target without rerolling", async () => {
  const f = fixture(); f.subject.actor.statuses = new Set(["invisible"]);
  await f.subject.setFlag(ID, "stealth", {active: true, observers: {[f.first.id]: {state: "observed"}, [f.second.id]: {state: "observed"}}});
  installStealth({calculateCover: () => {throw Error("No cover polling");}});
  await game.modules.get(ID).api.refreshStealth();
  await f.hooks.get("updateActor")[0](f.subject.actor, {});
  assert.equal(f.subject.actor.itemTypes.condition[0].slug, "hidden");
  f.first.actor.system.perception.senses = [{type: "see-invisibility", acuity: "precise"}];
  await f.hooks.get("createItem")[0]({actor: f.first.actor}, {});
  assert.equal(detectionState(f.subject, f.first), "concealed");
  assert.equal(f.subject.actor.itemTypes.condition.length, 0);
  f.first.actor.system.perception.senses = [];
  await f.hooks.get("deleteItem")[0]({actor: f.first.actor}, {});
  assert.equal(detectionState(f.subject, f.first), "hidden");
  assert.equal(f.subject.actor.itemTypes.condition[0].slug, "hidden");
});

test("native v13 and v14 seeInvisibility modes are supported; blindness disables the visual exception", () => {
  const f = fixture(); f.subject.actor.statuses = new Set(["invisible"]);
  f.first.detectionModes = [{id: "seeInvisibility", enabled: true, range: 30}];
  f.second.detectionModes = {seeInvisibility: {enabled: true, range: 30}};
  assert.equal(detectionState(f.subject, f.first), "concealed");
  assert.equal(detectionState(f.subject, f.second), "concealed");
  f.first.actor.itemTypes.condition.push({slug: "blinded"});
  assert.equal(detectionState(f.subject, f.first), "undetected", "no confirmed nonvisual reach in this fixture");
  f.second.detectionModes.seeInvisibility.range = 10;
  assert.equal(detectionState(f.subject, f.second), "hidden");
});

test("Blinded uses native hearing range or precise nonvisual senses; it never grants sight from corners", () => {
  const f = fixture(); f.first.actor.flags[ID]={hearing:{enabled:true,acuity:"imprecise",range:30}}; let distance = 30;
  canvas.grid={size:100,distance:5};canvas.dimensions={distancePixels:20};
  f.first.actor.itemTypes.condition.push({slug: "blinded"});
  f.first.detectionModes = [{id: "hearing", enabled: true, range: 30}];
  f.first.object.vision = {origin: {x: 0, y: 0}}; f.first.object.distanceTo = () => distance;
  f.subject.object.center = {x: 100, y: 100};
  CONFIG.Canvas.polygonBackends = {sound: {testCollision: () => false}};
  assert.equal(detectionState(f.subject, f.first), "hidden");
  distance = 31; assert.equal(detectionState(f.subject, f.first), "undetected");
  distance = 15; f.first.actor.itemTypes.condition.push({slug: "deafened"});
  assert.equal(detectionState(f.subject, f.first), "undetected");
  f.first.actor.system.perception.senses = [{type: "scent", acuity: "precise", range: 30}];
  assert.equal(detectionState(f.subject, f.first), "observed", "a real precise nonvisual sense can detect while blinded and deafened");
  f.first.actor.system.perception.senses[0].acuity = "imprecise";
  assert.equal(detectionState(f.subject, f.first), "hidden");
  distance = 31; assert.equal(detectionState(f.subject, f.first), "undetected");
  installStealth({calculateCover: () => ({status: "calculated", coverType: "none"})});
  assert.equal(CONFIG.Canvas.detectionModes.basicSight.testVisibility({object: f.first.object}, {}, {object: null}), false,
    "location-only corner tests cannot bypass Blinded");
  f.first.actor.itemTypes.condition = [];
  assert.equal(detectionState(f.subject, f.first), "observed", "removing Blinded restores normal awareness without a new roll");
});
test("Blinded does not make an uncovered creature eligible to Hide against an available precise nonvisual sense", async () => {
  const f = fixture();
  f.first.actor.itemTypes.condition.push({slug: "blinded"});
  f.first.actor.system.perception.senses = [{type: "scent", acuity: "precise", range: 30}];
  installStealth({calculateCover: () => ({status: "calculated", coverType: "none"})});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("hide", 35));
  assert.equal(detectionState(f.subject, f.first), "observed");
});
test("management rows take GM override provenance and prepared senses from current documents", async () => {
  const f = fixture();
  await f.subject.setFlag(ID, "stealth", {observers: {[f.first.id]: {state: "hidden", manual: true}, [f.second.id]: {state: "observed", manual: false}}});
  f.first.actor.system.perception.senses = [{type: "scent", acuity: "imprecise", range: 30}];
  const rows = currentDetectionRows(f.subject);
  assert.equal(rows[0].gmOverride, true); assert.equal(rows[1].gmOverride, false);
  assert.equal(rows[0].managementSenses[0].range, 30);
  f.first.actor.system.perception.senses[0].range = 60;
  assert.equal(currentDetectionRows(f.subject)[0].managementSenses[0].range, 60);
});


function detectionFixture() {
  const f = fixture();
  Object.assign(f.settings, {seekEnabled: true, searchEnabled: true, seekMode: "relaxed", seekBurstRadius: 30, searchRadius: 30});
  canvas.grid = {size: 100, distance: 5, measurePath: ([a, b]) => ({distance: Math.hypot(b.x - a.x, b.y - a.y) / 20})};
  canvas.tokens = {placeables: f.scene.tokens.map(token => token.object)};
  for (const [index, token] of f.scene.tokens.entries()) {
    token.object.center = {x: index * 100, y: 0};
    token.object.vision = {object: token.object, origin: token.object.center, los: {contains: (x, y) => CONFIG.Canvas.detectionModes.basicSight.testVisibility(null, {}, {object: null, tests: [{point: {x, y}}]})}};
    token.detectionModes = [{id: "basicSight", enabled: true, range: 120}];
  }
  const roll = (action, total) => {
    const message = f.rollMessage(action, total);
    message.flags.pf2e.context = {type: "perception-check", options: ["action:" + action], kwmSeekSubject: f.subject.uuid};
    return message;
  };
  return {...f, roll};
}

test("Seek uses native Stealth DC and one original blind card, revealing only to the seeker", async () => {
  const f = detectionFixture();
  await f.first.setFlag(ID, "stealth", {active: true, observers: {[f.subject.id]: {state: "hidden"}, [f.second.id]: {state: "hidden"}}});
  installStealth({calculateCover: () => {throw Error("Seek never recalculates attack cover");}});
  const message = f.roll("seek", 25), roll = message.rolls[0], content = message.content;
  await f.hooks.get("createChatMessage")[1](message);
  assert.equal(detectionState(f.first, f.subject), "observed");
  assert.equal(detectionState(f.first, f.second), "hidden");
  assert.equal(message.getFlag(ID, "seekReport").rows[0].dc, 20);
  assert.equal(message.getFlag(ID, "seekReport").rows[0].degree, 2);
  assert.equal(message.rolls[0], roll); assert.equal(message.content, content);
  assert.equal(message.blind, true); assert.deepEqual(message.whisper, ["gm"]);
  assert.equal(f.newMessages.length, 0);
});

test("Search Update and the GM scene button reuse the saved roll without repeatedly improving awareness", async () => {
  const f = detectionFixture();
  await f.first.setFlag(ID, "stealth", {active: true, observers: {[f.subject.id]: {state: "undetected"}}});
  installStealth({calculateCover: () => {throw Error("No cover from Search");}});
  const message = f.roll("search", 25), roll = message.rolls[0];
  await f.hooks.get("createChatMessage")[1](message);
  assert.equal(detectionState(f.first, f.subject), "hidden");
  await game.modules.get(ID).api.updateSearch(f.subject);
  await game.modules.get(ID).api.updateScene();
  assert.equal(detectionState(f.first, f.subject), "hidden", "Repeating Update is not a second Seek success");
  assert.equal(message.rolls[0], roll); assert.equal(f.newMessages.length, 0);
  assert.equal((message.getFlag(ID, "seekAssessments")?.["scene:PC"]??message.getFlag(ID,"seekReport")).rows[0].previous, "undetected");
  assert.equal(f.hooks.has("preUpdateToken"), false);
});

test("Strict Seek area limits checks and Search Update uses the current scene position", async () => {
  const f = detectionFixture(); f.settings.seekMode = "strict";
  for (const target of [f.first, f.second]) await target.setFlag(ID, "stealth", {active: true, observers: {[f.subject.id]: {state: "hidden"}}});
  installStealth({calculateCover: () => ({})});
  const message = f.roll("seek", 40);
  message.flags.pf2e.context.kwmSeekArea = {scene: "scene", x: 100, y: 0, radius: 2};
  await f.hooks.get("createChatMessage")[1](message);
  assert.equal(detectionState(f.first, f.subject), "observed"); assert.equal(detectionState(f.second, f.subject), "hidden");
  assert.equal(message.getFlag(ID, "seekReport").rows.length, 1);
});

test("GM-only scene control is registered for records/legacy arrays and cannot run as a player", async () => {
  const f = detectionFixture(); installStealth({calculateCover: () => ({})});
  const controls = {tokens: {tools: {}}}; f.hooks.get("getSceneControlButtons")[0](controls);
  assert.equal(controls.tokens.tools["kwm-update-stealth"].title, "Update Stealth System");
  assert.equal(controls.tokens.tools["kwm-update-stealth"].button, true);
  const legacy = [{name: "token", tools: []}]; f.hooks.get("getSceneControlButtons")[0](legacy);
  assert.equal(legacy[0].tools.length, 1);
  game.user = {id: "player", isGM: false}; const player = {tokens: {tools: {}}};
  f.hooks.get("getSceneControlButtons")[0](player); assert.deepEqual(player.tokens.tools, {});
  assert.equal(await game.modules.get(ID).api.updateScene(), undefined);
  assert.equal(f.newMessages.length, 0);
});

test("GM overrides remain active across status changes while calculations remain separate", async () => {
  const f = fixture(); installStealth({calculateCover: () => ({})});
  await game.modules.get(ID).api.setDetection(f.subject, f.first, "observed");
  f.subject.actor.statuses = new Set(["invisible"]);
  assert.equal(detectionState(f.subject, f.first), "observed", "An active override stays authoritative until disabled");
  await game.modules.get(ID).api.setDetection(f.subject, f.first, "observed");
  assert.equal(detectionState(f.subject, f.first), "observed", "A deliberate current GM counteract ruling applies");
  f.subject.actor.statuses.clear(); await f.hooks.get("updateActor")[0](f.subject.actor, {});
  f.subject.actor.statuses.add("invisible");
  assert.equal(detectionState(f.subject, f.first), "observed", "Overrides are not implicitly removed by a status change");
});

test("scene refresh preserves a later Seek discovery instead of letting an old Hide hide the target again", async () => {
  const f = detectionFixture(); installStealth({calculateCover: () => ({status: "calculated", coverType: "standard"})});
  const hide = f.rollMessage("hide", 30); hide.speaker.token = f.first.id; hide.speaker.actor = f.first.actor.id;
  await f.hooks.get("createChatMessage")[0](hide);
  assert.equal(detectionState(f.first, f.subject), "hidden");
  const seek = f.roll("seek", 25); await f.hooks.get("createChatMessage")[1](seek);
  assert.equal(detectionState(f.first, f.subject), "observed");
  await game.modules.get(ID).api.updateScene();
  assert.equal(detectionState(f.first, f.subject), "observed");
  assert.equal(f.first.getFlag(ID, "stealth").observers[f.subject.id].discoveryState, "observed");
});


test("Roll Search delegates to native Perception with explicit token, secret modes, and no permission bypass", async () => {
  const f = detectionFixture(); let calls = 0;
  f.subject.actor.getStatistic = slug => ({check: {roll: async options => {
    calls++; assert.equal(slug, "perception"); assert.equal(options.token, f.subject);
    assert.equal(options.rollMode, "blindroll"); assert.equal(options.messageMode, "blind");
    assert.ok(options.extraRollOptions.includes("action:search")); return "native";
  }}});
  installStealth({calculateCover: () => ({})});
  assert.equal(await game.modules.get(ID).api.rollSearch(f.subject), "native");
  game.user = {id: "player", isGM: false};
  f.subject.actor.isOwner = false; assert.equal(await game.modules.get(ID).api.rollSearch(f.subject), undefined);
  f.subject.actor.isOwner = true; assert.equal(await game.modules.get(ID).api.rollSearch(f.subject), "native");
  assert.equal(calls, 2);
});


test("Seek includes an exposed-corner Undetected creature and has no extra Search/Seek token-menu button", async () => {
  const f = detectionFixture();
  f.first.object.w = f.first.object.h = 100;
  f.first.object.mechanicalBounds = {x: 50, y: -50, width: 100, height: 100};
  await f.first.setFlag(ID, "stealth", {active: true, observers: {[f.subject.id]: {state: "undetected"}}});
  installStealth({calculateCover: () => {throw Error("No attack-cover check for Seek");}});
  CONFIG.Canvas.detectionModes.basicSight.testVisibility = (_source, _mode, config) => config.tests.some(test => test.point.x > 140 && test.point.y < -40);
  const message = f.roll("seek", 25);
  await f.hooks.get("createChatMessage")[1](message);
  const row = message.getFlag(ID, "seekReport").rows.find(row => row.observer === f.first.id);
  assert.ok(row, "The target must not disappear from the Seek card"); assert.equal(row.state, "hidden");
  assert.equal(detectionState(f.first, f.subject), "hidden");
  assert.equal(f.hooks.get("renderTokenHUD").length, 1, "Only the GM Stealth Managment HUD hook remains");
});

test("Seek reports reachable Observed creatures too, instead of leaving an unexplained empty card", async () => {
  const f = detectionFixture(); installStealth({calculateCover: () => ({})});
  const message = f.roll("seek", 25); await f.hooks.get("createChatMessage")[1](message);
  assert.ok(message.getFlag(ID, "seekReport").rows.some(row => row.observer === f.first.id));
  assert.equal(detectionState(f.first, f.subject), "observed");
});


for (const update of ["token", "scene"]) for (const advisory of [false, true]) test("removing Invisibility after Sneak becomes Observed in clear view on " + update + " Update; advisory=" + advisory, async () => {
  const f = detectionFixture();
  f.subject.actor.statuses = new Set(["invisible"]);
  await f.subject.actor.createEmbeddedDocuments("Item", [{name: "Spell Effect: Invisibility", type: "effect", system: {slug: "kwm-invisibility"}, flags: {[ID]: {invisibilitySpell: {rank: 2}}}}]);
  const spell = f.subject.actor.itemTypes.effect[0];
  await f.subject.setFlag(ID, "stealth", {active: true, observers: {[f.first.id]: {state: "hidden"}, [f.second.id]: {state: "hidden"}}});
  if (advisory) f.first.actor.system.perception.senses = [{type: "tremorsense", acuity: "imprecise", range: 30}];
  installStealth({calculateCover: () => ({status: "calculated", coverType: "none"})});
  const message = f.rollMessage("sneak", 35), originalRoll = message.rolls[0];
  await f.hooks.get("createChatMessage")[0](message);
  assert.equal(detectionState(f.subject, f.first), "undetected");
  assert.equal(detectionState(f.subject, f.second), "undetected");
  // Native GrantItem removes its in-memory Invisible condition on deletion of the granting effect.
  f.subject.actor.statuses.clear();
  await f.subject.actor.deleteEmbeddedDocuments("Item", [spell.id]);
  if (update === "token") await game.modules.get(ID).api.updateDetection(f.subject);
  else await game.modules.get(ID).api.updateScene();
  assert.equal(detectionState(f.subject, f.first), "observed");
  assert.equal(detectionState(f.subject, f.second), "observed");
  assert.equal(f.subject.actor.itemTypes.condition.length, 0, "No stale managed Undetected/Hidden condition");
  assert.equal(message.rolls[0], originalRoll); assert.equal(f.newMessages.length, 0);
});

test("advisory Seek results apply automatically without waiting for GM confirmation", async () => {
  const f = detectionFixture();
  await f.first.setFlag(ID, "stealth", {active: true, observers: {[f.subject.id]: {state: "hidden"}}});
  f.subject.actor.system.perception.details = "Special sense that requires table adjudication";
  installStealth({calculateCover: () => ({})});
  const message = f.roll("seek", 25);
  message.flags.pf2e.context.dosAdjustments = [{adjustment: {success: {amount: 1}}}];
  await f.hooks.get("createChatMessage")[1](message);
  const row = message.getFlag(ID, "seekReport").rows.find(row => row.observer === f.first.id);
  assert.equal(row.status, "review"); assert.equal(row.applied, true); assert.equal(row.review, true);
  assert.equal(row.state, "observed"); assert.equal(detectionState(f.first, f.subject), "observed");
});


test("advisory automatic mode still retains awareness when no DC exists to compute a result", async () => {
  const f = fixture();
  f.first.actor.getStatistic = () => null;
  installStealth({calculateCover: () => ({status: "calculated", coverType: "standard"})});
  const message = f.rollMessage("hide", 35); await f.hooks.get("createChatMessage")[0](message);
  const row = message.getFlag(ID, "stealthReport").rows.find(row => row.observer === f.first.id);
  assert.equal(row.applied, false); assert.equal(detectionState(f.subject, f.first), "observed");
  assert.equal(row.status, "review");
});

test("explicit Seek resolves ordinary sight, ignores empty native adjustments, and progresses each new check", async () => {
  const f = detectionFixture();
  f.subject.actor.system.perception = {details: "General perception notes", senses: []};
  await f.first.setFlag(ID, "stealth", {active: true, observers: {[f.subject.id]: {state: "undetected", manual: false}}});
  installStealth({calculateCover: () => ({})});
  const critical = f.roll("seek", 28); critical.rolls[0].naturalResult = 20;
  critical.flags.pf2e.context.dosAdjustments = {success: [], failure: []};
  critical.flags.pf2e.modifiers = [{enabled: false, predicate: ["target:trait:undead"]}];
  await f.hooks.get("createChatMessage")[1](critical);
  let row = critical.getFlag(ID, "seekReport").rows[0];
  assert.equal(row.degree, 3); assert.equal(row.applied, true); assert.equal(row.review, false);
  assert.equal(detectionState(f.first, f.subject), "observed");
  await f.first.setFlag(ID, "stealth", {active: true, observers: {[f.subject.id]: {state: "undetected"}}});
  for (const expected of ["hidden", "observed"]) {
    const message = f.roll("seek", 25);
    await f.hooks.get("createChatMessage")[1](message);
    row = message.getFlag(ID, "seekReport").rows[0];
    assert.equal(row.state, expected); assert.equal(row.applied, true); assert.equal(row.review, false);
    assert.equal(detectionState(f.first, f.subject), expected);
  }
});

test("Hide preserves off-guard through a Strike; spell casting needs sustained invisibility", async () => {
  const f = fixture();
  await f.subject.setFlag(ID, "stealth", {active: true, observers: {[f.first.id]: {state: "hidden"}}});
  const call = wrapStealthRoll((_check, context) => context);
  const base = {type: "attack-roll", origin: {token: f.subject}, target: {token: f.first},
    dc: {slug: "ac", value: 20, statistic: {modifiers: []}}};
  const strike = await call({}, {...base, item: {type: "weapon"}});
  assert.equal(strike.dc.value, 18); assert.equal(strike.kwmStealthAttack.reveal, true);
  assert.equal(detectionState(f.subject, f.first), "hidden", "revealing occurs only after the Strike roll");
  const spell = await call({}, {...base, item: {type: "spell"}});
  assert.equal(spell.dc.value, 20); assert.equal(spell.kwmStealthAttack.offGuardGranted, false);
  f.subject.actor.itemTypes.condition.push({slug: "invisible"});
  const invisibleSpell = await call({}, {...base, item: {type: "spell"}});
  assert.equal(invisibleSpell.dc.value, 18); assert.equal(invisibleSpell.kwmStealthAttack.offGuardGranted, true);
  f.first.actor.system.perception.senses = [{type: "see-invisibility", range: 60}];
  const seesCaster = await call({}, {...base, item: {type: "spell"}});
  assert.equal(seesCaster.dc.value, 20, "See the Unseen defeats the invisibility benefit once casting ends ordinary Hide");
  f.first.actor.system.perception.senses = [];
  f.first.actor.itemTypes.feat.push({slug: "blind-fight"});
  const defended = await call({}, {...base, item: {type: "spell"}});
  assert.equal(defended.dc.value, 20); assert.equal(defended.kwmStealthAttack.defense, "Blind-Fight");
});

for (const action of ["seek", "search"]) test(`${action}: visible 45-foot target survives a 30-foot token polygon limit, including Search Update`, async () => {
  const f = detectionFixture(); f.settings.searchRadius = 60;
  f.first.object.center = {x: 900, y: 0}; f.subject.object.vision.los = {contains: () => false};
  canvas.dimensions = {maxR: 3000};
  const floorConstraint = {custom: "retained"};
  const nativeLevel = {id: "ground", parent: {dimensions: {maxR: 3000}}};
  for (const token of f.scene.tokens) token.level = "ground";
  f.subject.object.vision._getPolygonConfiguration = () => ({level: nativeLevel, radius: 600, boundaryShapes: [{radius: 600}, floorConstraint], surfaceExposure: {level: "ground"}});
  let builds = 0;
  CONFIG.Canvas.polygonBackends = {sight: {create(_origin, config) {
    builds++; assert.equal(config.level, nativeLevel, "native geometry needs the Level object, never the token level ID"); assert.equal(config.level.parent.dimensions.maxR, 3000); assert.equal(config.radius, 3000); assert.equal(config.useThreshold, true);
    assert.deepEqual(config.boundaryShapes, [floorConstraint]); assert.equal(config.surfaceExposure.level, "ground");
    return {contains: (x, y) => x >= 850 && x <= 950 && Math.abs(y) < 100};
  }}};
  await f.first.setFlag(ID, "stealth", {active: true, observers: {[f.subject.id]: {state: "hidden"}}});
  installStealth({calculateCover: () => ({})});
  const message = f.roll(action, 25);
  await f.hooks.get("createChatMessage")[1](message);
  const row = message.getFlag(ID, "seekReport").rows.find(row => row.observer === f.first.id);
  assert.ok(row, "45-foot target must appear independently of 30-foot hearing");
  assert.equal(row.state, "observed"); assert.equal(row.applied, true); assert.equal(row.review, false);
  assert.equal(builds, 1, "one polygon build is reused across all targets");
  if (action === "search") {
    await game.modules.get(ID).api.updateSearch(f.subject);
    const updated = (message.getFlag(ID, "seekAssessments")?.["scene:PC"]??message.getFlag(ID,"seekReport")).rows.find(row => row.observer === f.first.id);
    assert.equal(updated.state, "observed"); assert.equal(builds, 1, "Unchanged Search reuses current geometry without rerolling");
  }
});

test("clearing one/all GM overrides recalculates saved stealth, preserves other observers and never rerolls", async () => {
  const f = fixture();
  installStealth({calculateCover: () => ({status: "calculated", coverType: "standard"})});
  const message = f.rollMessage("hide", 25), dice = message.rolls[0];
  await f.hooks.get("createChatMessage")[0](message);
  const api = game.modules.get(ID).api;
  const automatic = detectionState(f.subject, f.first);
  await api.setDetection(f.subject, f.first, "undetected");
  await api.setDetection(f.subject, f.second, "hidden");
  await api.clearDetectionOverrides(f.subject, f.first.id);
  assert.equal(detectionState(f.subject, f.first), automatic);
  assert.equal(f.subject.getFlag(ID, "stealth").observers[f.first.id].manual, false);
  assert.equal(f.subject.getFlag(ID, "stealth").observers[f.second.id].manual, true);
  await api.clearDetectionOverrides(f.subject);
  assert.ok(Object.values(f.subject.getFlag(ID, "stealth").observers).every(entry => !entry.manual));
  assert.equal(message.rolls[0], dice); assert.equal(f.newMessages.length, 0);
  game.user.isGM = false;
  await assert.rejects(api.clearDetectionOverrides(f.subject), /Only a GM/);
});
test("clearing an override without a saved roll removes the manual state and returns to normal detection", async () => {
  const f = fixture(); installStealth({calculateCover: () => ({})});
  const api = game.modules.get(ID).api;
  await api.setDetection(f.subject, f.first, "undetected");
  await api.clearDetectionOverrides(f.subject, f.first.id);
  assert.equal(detectionState(f.subject, f.first), "observed");
  assert.equal(f.subject.getFlag(ID, "stealth").observers[f.first.id].calculated.state, "observed");
});

test("Avoid Notice activity marker becomes the sole tracking effect, preserving speed rules and later combat state", async () => {
  const f = fixture();
  await f.subject.actor.createEmbeddedDocuments("Item", [{name: "Avoid Notice", type: "effect", system: {slug: "kwm-activity-avoid-notice", rules: [{key: "ActiveEffectLike", path: "system.attributes.speed.value"}]}, flags: {[ID]: {explorationActivity: "avoid-notice"}}}]);
  const marker = f.subject.actor.itemTypes.effect[0];
  installStealth({calculateCover: () => ({})});
  const message = f.rollMessage("avoid-notice", 25);
  await f.hooks.get("createChatMessage")[0](message);
  assert.equal(f.subject.actor.itemTypes.effect.length, 1); assert.equal(f.subject.actor.itemTypes.effect[0], marker);
  assert.equal(marker.getFlag(ID, "stealthToken"), f.subject.uuid); assert.equal(marker.system.rules.length, 1);
  const combat = {id: "combat", active: true, started: true};
  await f.hooks.get("createCombatant")[0]({token: f.subject, parent: combat});
  assert.equal(f.subject.actor.itemTypes.effect.length, 1); assert.equal(marker.system.rules.length, 0);
  assert.equal(f.subject.getFlag(ID, "stealth").phase, "combat");
});

test("global update exposes stale Seek Hidden/Undetected before one state write and never restores them afterward", async () => {
  const f = detectionFixture(); let cover = "standard";
  installStealth({calculateCover: () => ({status: "calculated", coverType: cover})});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("hide", 35));
  const api = game.modules.get(ID).api;
  await api.setDetection(f.subject, f.first, "hidden", {manual: false, source: "seek"});
  await api.setDetection(f.subject, f.second, "undetected", {manual: false, source: "seek"});
  const writes = [], setFlag = f.subject.setFlag.bind(f.subject);
  f.subject.setFlag = async (namespace, key, data) => {if (key === "stealth") writes.push(Object.values(data.observers).map(entry => entry.state)); return setFlag(namespace, key, data);};
  cover = "none"; await api.updateScene();
  assert.equal(detectionState(f.subject, f.first), "observed"); assert.equal(detectionState(f.subject, f.second), "observed");
  assert.equal(writes.length, 1); assert.deepEqual(writes[0], ["observed", "observed"]);
  await api.updateScene(); assert.ok(writes.every(states => states.every(state => state === "observed")));
});
test("global update revalidates Seek-only sessions, preserves manual overrides, and cannot resurrect ended stealth", async () => {
  const f = detectionFixture(); installStealth({calculateCover: () => ({status: "calculated", coverType: "none"})});
  const api = game.modules.get(ID).api;
  await api.setDetection(f.subject, f.first, "hidden", {manual: false, source: "seek"});
  await api.setDetection(f.subject, f.second, "undetected");
  await api.updateScene();
  assert.equal(detectionState(f.subject, f.first), "observed"); assert.equal(detectionState(f.subject, f.second), "undetected");
  assert.equal(f.subject.getFlag(ID, "stealth").observers[f.second.id].manual, true);
  await api.reveal(f.subject); await api.updateScene();
  assert.equal(f.subject.getFlag(ID, "stealth").active, false);
  assert.equal(f.subject.getFlag(ID, "stealth").observers[f.second.id].calculated.state, "observed");
  await api.clearDetectionOverrides(f.subject); assert.equal(detectionState(f.subject, f.second), "observed");
});
test("movement scene updates wait for both animations, combine overlapping movement and never roll dice", async () => {
  const f = detectionFixture(); let checks = 0;
  installStealth({calculateCover: () => {checks++; return {status: "calculated", coverType: "standard"};}});
  const message = f.rollMessage("hide", 35); await f.hooks.get("createChatMessage")[0](message);
  checks = 0; f.settings.stealthUpdateOnMovement = true;
  let finishFirst, finishSecond;
  f.first.object.movementAnimationPromise = new Promise(resolve => {finishFirst = resolve;});
  f.second.object.movementAnimationPromise = new Promise(resolve => {finishSecond = resolve;});
  const hooks = f.hooks.get("updateToken");
  f.first.x=150;f.second.y=100;
  const first = hooks.map(hook => hook(f.first, {x: 100})); const second = hooks.map(hook => hook(f.second, {y: 100}));
  await new Promise(resolve => setTimeout(resolve, 5)); assert.equal(checks, 0);
  finishFirst(); await new Promise(resolve => setTimeout(resolve, 0)); assert.equal(checks, 0);
  finishSecond(); await Promise.all([...first, ...second]);
  assert.equal(checks, 2, "one global assessment, two observers, no duplicate pass");
  assert.equal(message.rolls[0].total, 35); assert.equal(f.newMessages.length, 0);
});
test('undo-disposed movement objects cannot retry errors forever and later movement still works',async()=>{
  const f=detectionFixture();let checks=0;installStealth({calculateCover:()=>{checks++;return{status:'calculated',coverType:'standard'};}});
  await f.hooks.get('createChatMessage')[0](f.rollMessage('hide',35));checks=0;f.settings.stealthUpdateOnMovement=true;
  const original=console.error,errors=[];console.error=(...args)=>errors.push(args);
  try {
    Object.defineProperty(f.first.object,'movementAnimationPromise',{configurable:true,get(){throw Error('Undo disposed movement object');}});
    await Promise.all(f.hooks.get('updateToken').map(hook=>hook(f.first,{x:100})));
    await new Promise(resolve=>setTimeout(resolve,60));assert.equal(errors.length,1);assert.equal(checks,0);
    delete f.first.object.movementAnimationPromise;
    f.first.x=0;
    await Promise.all(f.hooks.get('updateToken').map(hook=>hook(f.first,{x:0})));
    assert.equal(checks,1,'only the moved observer is reassessed');assert.equal(errors.length,1);
  } finally {console.error=original;}
});

test('movement batching ignores document instances replaced by undo before a queued pass',async()=>{
  const f=detectionFixture();let checks=0;installStealth({calculateCover:()=>{checks++;return{status:'calculated',coverType:'standard'};}});
  await f.hooks.get('createChatMessage')[0](f.rollMessage('hide',35));checks=0;f.settings.stealthUpdateOnMovement=true;
  const pending=f.hooks.get('updateToken').map(hook=>hook(f.first,{x:100}));
  const index=f.scene.tokens.indexOf(f.first);f.scene.tokens[index]={...f.first};
  await Promise.all(pending);assert.equal(checks,0);
});

test("movement updates are opt-in, active-GM-only, creature-only and ignore previews/nonmovement changes", async () => {
  const f = detectionFixture(); let checks = 0;
  installStealth({calculateCover: () => {checks++; return {status: "calculated", coverType: "standard"};}});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("hide", 35)); checks = 0;
  const move = async (token, change) => Promise.all(f.hooks.get("updateToken").map(hook => hook(token, change)));
  await move(f.first, {x: 100}); assert.equal(checks, 0);
  f.settings.stealthUpdateOnMovement = true;
  for (const type of ["loot", "hazard"]) await move({parent: f.scene, actor: {type, isOfType: () => false}, object: {}}, {x: 100});
  await move(f.first, {rotation: 90});
  f.first.object.isPreview = true; await move(f.first, {x: 100}); f.first.object.isPreview = false;
  game.user.isGM = false; await move(f.first, {x: 100}); assert.equal(checks, 0);
});

test("automatic global Search refresh cannot overwrite a manual detection override", async () => {
  const f = detectionFixture(); installStealth({calculateCover: () => ({status: "calculated", coverType: "none"})});
  const api = game.modules.get(ID).api;
  await f.hooks.get("createChatMessage")[1](f.roll("search", 35));
  await api.setDetection(f.first, f.subject, "hidden");
  await api.updateScene();
  assert.equal(detectionState(f.first, f.subject), "hidden");
  assert.equal(f.first.getFlag(ID, "stealth").observers[f.subject.id].manual, true);
});
test("a movement-triggered global update is cancelled if the GM changes scene before animation completes", async () => {
  const f = detectionFixture(); let checks = 0;
  installStealth({calculateCover: () => {checks++; return {status: "calculated", coverType: "standard"};}});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("hide", 35)); checks = 0;
  f.settings.stealthUpdateOnMovement = true;
  let finish; f.first.object.movementAnimationPromise = new Promise(resolve => {finish = resolve;});
  const pending = f.hooks.get("updateToken").map(hook => hook(f.first, {x: 100}));
  await new Promise(resolve => setTimeout(resolve, 2));
  for (const hook of f.hooks.get("canvasTearDown")) hook();
  canvas.scene = {id: "another-scene", tokens: []}; finish();
  await Promise.all(pending); assert.equal(checks, 0);
});

test("exposure invalidates an old stealth roll per observer; returning to cover cannot restore it", async () => {
  const f = detectionFixture(); let firstCover = "standard";
  installStealth({calculateCover: observer => ({status: "calculated", coverType: observer.document.id === f.first.id ? firstCover : "standard"})});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("hide", 35)); const api = game.modules.get(ID).api;
  firstCover = "none"; await api.updateScene();
  assert.equal(detectionState(f.subject, f.first), "observed"); assert.equal(detectionState(f.subject, f.second), "hidden");
  assert.equal(f.subject.getFlag(ID, "stealth").observers[f.first.id].stealth.valid, false);
  firstCover = "standard"; await api.updateScene(); await api.updateDetection(f.subject);
  assert.equal(detectionState(f.subject, f.first), "observed"); assert.equal(detectionState(f.subject, f.second), "hidden");
  await f.hooks.get("createChatMessage")[0](f.rollMessage("hide", 35));
  assert.equal(detectionState(f.subject, f.first), "hidden", "a new valid action establishes stealth again");
});
test("an override masks a live calculated state and clearing it applies that calculation without rerolling", async () => {
  const f = detectionFixture(); let cover = "standard", traces = 0;
  installStealth({calculateCover: () => {traces++; return {status: "calculated", coverType: cover};}});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("hide", 35)); const api = game.modules.get(ID).api;
  await api.setDetection(f.subject, f.first, "undetected"); cover = "none"; await api.updateScene();
  const entry = f.subject.getFlag(ID, "stealth").observers[f.first.id];
  assert.equal(entry.calculated.state, "observed"); assert.equal(entry.override.state, "undetected");
  const before = traces; await api.clearDetectionOverrides(f.subject, f.first.id);
  assert.equal(traces, before); assert.equal(detectionState(f.subject, f.first), "observed");
});
test("authoritative GM corrections survive valid cover but cannot resurrect after exposure, and stale revisions are rejected", async () => {
  const f = detectionFixture(); let cover = "standard";
  installStealth({calculateCover: () => ({status: "calculated", coverType: cover})});
  await f.hooks.get("createChatMessage")[0](f.rollMessage("hide", 35)); const api = game.modules.get(ID).api;
  const initial = f.subject.getFlag(ID, "stealth").observers[f.first.id].revision;
  await api.correctDetection(f.subject, f.first, "undetected", initial);
  assert.equal((await api.correctDetection(f.subject, f.first, "observed", initial)).stale, true);
  await api.updateScene(); assert.equal(detectionState(f.subject, f.first), "undetected");
  assert.equal(f.subject.getFlag(ID, "stealth").observers[f.first.id].manual, false);
  cover = "none"; await api.updateScene(); cover = "standard"; await api.updateScene();
  assert.equal(detectionState(f.subject, f.first), "observed");
});

test("visibility changes update calculations beneath an override without waiting for Global Update", async () => {
  const f = detectionFixture(); let traces = 0;
  installStealth({calculateCover: () => {traces++; return {status: 'calculated', coverType: 'none'};}});
  const api = game.modules.get(ID).api;
  await api.setDetection(f.subject, f.first, 'observed', {manual: false, source: 'seek'});
  await api.setDetection(f.subject, f.first, 'undetected');
  f.subject.actor.statuses = new Set(['invisible']);
  await f.hooks.get('updateActor')[0](f.subject.actor, {});
  assert.equal(f.subject.getFlag(ID, 'stealth').observers[f.first.id].calculated.state, 'hidden');
  assert.equal(detectionState(f.subject, f.first), 'undetected');
  f.subject.actor.statuses.clear(); await f.hooks.get('updateActor')[0](f.subject.actor, {});
  assert.equal(f.subject.getFlag(ID, 'stealth').observers[f.first.id].calculated.state, 'observed');
  const before = traces;
  await f.hooks.get('updateActor')[0](f.subject.actor, {'system.attributes.hp.value': 5});
  assert.equal(traces, before, 'unrelated actor changes do not run geometry');
  await api.clearDetectionOverrides(f.subject, f.first.id);
  assert.equal(detectionState(f.subject, f.first), 'observed');
});

test('successful Hide applies Hidden against confirmed imprecise scent without a review-only veto', async () => {
  const f = fixture(); f.first.actor.system.perception.senses = [{type: 'scent', acuity: 'imprecise', range: 30}];
  installStealth({calculateCover: () => ({status: 'calculated', coverType: 'standard'})});
  await f.hooks.get('createChatMessage')[0](f.rollMessage('hide', 37));
  assert.equal(detectionState(f.subject, f.first), 'hidden');
  const row = f.created[0].getFlag(ID, 'stealthReport').rows.find(row => row.observer === f.first.id);
  assert.equal(row.calculatedState, 'hidden'); assert.equal(row.review, false);
  await f.hooks.get('createChatMessage')[0](f.rollMessage('sneak', 37));
  assert.equal(detectionState(f.subject, f.first), 'hidden');
});

test('Hide report records the active GM override while preserving its independent Hidden calculation', async () => {
  const f = fixture(); f.first.actor.system.perception.senses = [{type: 'scent', acuity: 'imprecise', range: 30}];
  installStealth({calculateCover: () => ({status: 'calculated', coverType: 'standard'})});
  const api = game.modules.get(ID).api; await api.setDetection(f.subject, f.first, 'observed');
  await f.hooks.get('createChatMessage')[0](f.rollMessage('hide', 37));
  const row = f.created[0].getFlag(ID, 'stealthReport').rows.find(row => row.observer === f.first.id);
  assert.equal(row.gmOverride, true); assert.equal(row.state, 'observed'); assert.equal(row.calculatedState, 'hidden');
  await api.clearDetectionOverrides(f.subject, f.first.id);
  assert.equal(detectionState(f.subject, f.first), 'hidden');
});

test('HUD Search activation creates one activity effect, reuses one scene check and removing it stops updates',async()=>{
  const f=detectionFixture();let rolls=0;
  f.subject.actor.itemTypes.action=[];f.subject.actor.items=new Map();
  const create=f.subject.actor.createEmbeddedDocuments.bind(f.subject.actor);
  f.subject.actor.createEmbeddedDocuments=async(type,data,options)=>{await create(type,data,options);const items=data.map(source=>f.subject.actor.itemTypes[source.type].at(-1));for(const item of items)f.subject.actor.items.set(item.id,item);return items;};
  f.subject.actor.getStatistic=()=>({check:{roll:async()=>{rolls++;return 'native';}}});
  installStealth({calculateCover:()=>({})});
  installExplorationCompatibility();const api=game.modules.get(ID).api;
  await api.startSearch(f.subject);await api.startSearch(f.subject);
  const effects=f.subject.actor.itemTypes.effect.filter(effect=>effect.getFlag(ID,'explorationActivity')==='search');
  assert.equal(effects.length,1);assert.equal(effects[0].name,'Search');assert.equal(rolls,1);
  const activity=f.subject.actor.itemTypes.action[0];assert.deepEqual(f.subject.actor.system.exploration,[activity.id]);
  await f.subject.actor.setFlag(ID,'searchRoll',{message:'saved',active:true});
  f.subject.actor.items.set('scout',{slug:'scout'});f.subject.actor.system.exploration=[activity.id,'scout'];
  await f.hooks.get('updateActor')[1](f.subject.actor,{'system.exploration':[activity.id,'scout']});
  assert.equal(f.subject.actor.getFlag(ID,'searchRoll').active,true);assert.equal(rolls,1);assert.equal(f.subject.actor.itemTypes.effect.length,1);
  await f.subject.actor.deleteEmbeddedDocuments('Item',[effects[0].id]);
  assert.equal(f.subject.actor.getFlag(ID,'searchRoll').active,false);assert.equal(rolls,1);
  assert.deepEqual(f.subject.actor.system.exploration,['scout']);
});

test('Hide with unmet cover requirements retains its numeric degree but never grants Hidden',async()=>{
  const f=fixture();installStealth({calculateCover:()=>({status:'calculated',coverType:'none'})});
  await f.hooks.get('createChatMessage')[0](f.rollMessage('hide',35));
  const report=f.created[0].getFlag(ID,'stealthReport');
  assert.ok(report.rows.every(row=>Number.isInteger(row.degree)&&row.eligible===false));
  assert.equal(detectionState(f.subject,f.first),'observed');
  assert.match(f.created[0].flavor,/Critical Success/);assert.match(f.created[0].flavor,/ineligible/);
});

test('Avoid Notice Update removes stale Hidden in open sight and cannot restore it when cover returns',async()=>{
  const f=fixture();let cover='standard';
  installStealth({calculateCover:()=>({status:'calculated',coverType:cover})});
  await f.hooks.get('createChatMessage')[0](f.rollMessage('avoid-notice',25));
  assert.equal(detectionState(f.subject,f.second),'hidden');
  cover='none';await game.modules.get(ID).api.updateDetection(f.subject);
  assert.equal(detectionState(f.subject,f.first),'observed');
  assert.equal(detectionState(f.subject,f.second),'observed');
  cover='standard';await game.modules.get(ID).api.updateDetection(f.subject);
  assert.equal(detectionState(f.subject,f.first),'observed');
  assert.equal(detectionState(f.subject,f.second),'observed');
});

test('one successful Peek Hide applies the shared Stealth marker and observer states exactly once',async()=>{
  const f=fixture();installStealth({calculateCover:()=>({status:'calculated',coverType:'standard'})});
  const message=f.rollMessage('hide',35);message.flags.pf2e.context.kwmDoorInteraction={action:'peek',token:f.subject.uuid,wall:'Wall.door'};
  await game.modules.get(ID).api.assessStealth(message,f.subject);
  assert.equal(detectionState(f.subject,f.first),'hidden');assert.equal(detectionState(f.subject,f.second),'hidden');
  assert.equal(f.subject.actor.itemTypes.effect.length,1);
  await game.modules.get(ID).api.assessStealth(message,f.subject);
  assert.equal(f.subject.actor.itemTypes.effect.length,1);assert.equal(f.created.length,1);
});

test('Hide redraw never restores a superseded success on an unresolved kept reroll',async()=>{
  const f=fixture();installStealth({calculateCover:()=>({status:'calculated',coverType:'standard'})});
  const old=f.rollMessage('hide',35);await f.hooks.get('createChatMessage')[0](old);
  const reroll=f.rollMessage('hide',5);reroll.flags[ID]={stealthReport:old.getFlag(ID,'stealthReport')};reroll.flags.pf2e.context.isReroll=true;
  let rendered=0;const root={querySelector(){rendered++;return null;}};
  f.hooks.get('renderChatMessageHTML')[0](reroll,root);assert.equal(rendered,0);
});

test('scene entry starts unknown pairs Unnoticed, immediately resolves sensory contact, and retains GM overrides',async()=>{
  const f=detectionFixture();let visible=false;
  for(const t of f.scene.tokens)t.object.vision.los.contains=()=>visible;
  installStealth({calculateCover:()=>({status:'calculated',coverType:'none'})});const api=game.modules.get(ID).api;
  await api.updateScene();assert.equal(detectionState(f.first,f.subject),'unnoticed');
  await api.setDetection(f.second,f.subject,'hidden');
  visible=true;await api.updateScene();assert.equal(detectionState(f.first,f.subject),'observed');
  assert.equal(detectionState(f.second,f.subject),'hidden');
});

test('Search 28 cannot reveal through a corner or another room; native reroll 22 replaces it before reaching DC25 door',async()=>{
  const f=detectionFixture();f.settings.doorsEnabled=true;
  f.subject.object.vision.los.contains=x=>x>500;
  f.first.actor.getStatistic=()=>({dc:{value:30}});
  await f.first.setFlag(ID,'stealth',{active:true,observers:{[f.subject.id]:{state:'undetected',stealth:{valid:true}}}});
  const wall={uuid:'Wall.secret',id:'secret',door:2,c:[1800,-50,1800,50],parent:f.scene,async update(change){Object.assign(this,change);}};
  f.scene.walls=[wall];connectSecretDoorStore({get:async()=>({secretDC:25})});
  installStealth({calculateCover:()=>({status:'calculated',coverType:'standard'})});const api=game.modules.get(ID).api;
  api.doors={discover:discoverSecretDoors};
  const old=f.roll('search',28);await f.hooks.get('createChatMessage')[1](old);
  assert.equal(detectionState(f.first,f.subject),'undetected');assert.equal(wall.door,2);assert.deepEqual(old.getFlag(ID,'seekReport').doors,[]);
  const kept=f.roll('search-rerolled',22);kept.flags.pf2e.context={...old.flags.pf2e.context,isReroll:true};
  await f.hooks.get('createChatMessage')[1](kept);
  assert.equal(f.subject.actor.getFlag(ID,'explorationChecks').scene.search.message,kept.id);
  f.subject.object.center.x=1700;f.subject.x=1700;await api.updateSearch(f.subject);
  assert.equal(wall.door,2);const report=kept.getFlag(ID,'seekAssessments')['scene:PC'];
  assert.equal(report.doors[0].total,22);assert.equal(report.doors[0].degree,1);assert.equal(old.rolls[0].total,28);
});

test('discovered secret doors remain regular doors after a lower Search reroll',async()=>{
  const f=detectionFixture();f.settings.doorsEnabled=true;
  const wall={uuid:'Wall.known',door:2,c:[100,-40,100,40],parent:f.scene,async update(change){Object.assign(this,change);}};
  f.scene.walls=[wall];connectSecretDoorStore({get:async()=>({secretDC:25})});
  installStealth({calculateCover:()=>({status:'calculated',coverType:'standard'})});game.modules.get(ID).api.doors={discover:discoverSecretDoors};
  const old=f.roll('search',28);await f.hooks.get('createChatMessage')[1](old);assert.equal(wall.door,1);
  const kept=f.roll('search-low',22);kept.flags.pf2e.context={...old.flags.pf2e.context,isReroll:true};
  await f.hooks.get('createChatMessage')[1](kept);assert.equal(wall.door,1);
});

test('Avoid Notice uses one cached 27 separately against DC24/DC29, with native cover nonstacking and no extra dice',async()=>{
  const f=detectionFixture();f.first.actor.getStatistic=()=>({dc:{value:24}});f.second.actor.getStatistic=()=>({dc:{value:29}});
  installStealth({calculateCover:()=>({status:'calculated',coverType:'standard'})});const api=game.modules.get(ID).api;
  const message=f.rollMessage('avoid-notice',27);message.flags.pf2e.modifiers=[{type:'circumstance',slug:'cover',modifier:2,enabled:true}];
  message.flags.pf2e.context.options.push('self:cover-bonus:2');
  await f.hooks.get('createChatMessage')[0](message);
  assert.deepEqual(message.getFlag(ID,'stealthReport').rows.map(r=>[r.total,r.dc,r.degree]),[[27,24,2],[27,29,1]]);
  assert.equal(detectionState(f.subject,f.first),'undetected');assert.equal(detectionState(f.subject,f.second),'hidden');
  globalThis.Roll=class{constructor(){assert.fail('cached updates never roll');}};
  f.second.x=300;await api.updateScene();assert.equal(f.subject.actor.getFlag(ID,'explorationChecks').scene['avoid-notice'].message,message.id);
  assert.equal(message.rolls[0].total,27);
});

test('imprecise scent Search can only locate Hidden; later clear precise contact becomes Observed',async()=>{
  const f=detectionFixture();f.subject.actor.statuses=new Set(['blinded']);
  f.subject.actor.system.perception.senses=[{type:'scent',acuity:'imprecise',range:30}];
  await f.first.setFlag(ID,'stealth',{active:true,observers:{[f.subject.id]:{state:'undetected',stealth:{valid:true}}}});
  installStealth({calculateCover:()=>({status:'calculated',coverType:'none'})});const api=game.modules.get(ID).api;
  await f.hooks.get('createChatMessage')[1](f.roll('search',35));assert.equal(detectionState(f.first,f.subject),'hidden');
  f.subject.actor.statuses.clear();await api.updateScene();assert.equal(detectionState(f.first,f.subject),'observed');
});

test('manual native Seek is independent of cached Search and does not erase knowledge on a low reroll',async()=>{
  const f=detectionFixture();await f.first.setFlag(ID,'stealth',{active:true,observers:{[f.subject.id]:{state:'undetected',stealth:{valid:true}}}});
  installStealth({calculateCover:()=>({status:'calculated',coverType:'standard'})});
  const search=f.roll('search',10);await f.hooks.get('createChatMessage')[1](search);
  const pointer=f.subject.actor.getFlag(ID,'explorationChecks').scene.search.message;
  const seek=f.roll('seek',35);await f.hooks.get('createChatMessage')[1](seek);assert.equal(detectionState(f.first,f.subject),'observed');
  assert.equal(f.subject.actor.getFlag(ID,'explorationChecks').scene.search.message,pointer);
  const kept=f.roll('search-reroll',5);kept.flags.pf2e.context={...search.flags.pf2e.context,isReroll:true};await f.hooks.get('createChatMessage')[1](kept);
  assert.equal(detectionState(f.first,f.subject),'observed');
});

test('Stealth initiative replaces cached 32 with 24 against enemy Perception DC, never enemy initiative',async()=>{
  const f=detectionFixture();f.first.actor.getStatistic=()=>({dc:{value:28}});
  installStealth({calculateCover:()=>({status:'calculated',coverType:'standard'})});
  const old=f.rollMessage('avoid-notice',32);await f.hooks.get('createChatMessage')[0](old);assert.equal(detectionState(f.subject,f.first),'undetected');
  const combat={id:'encounter',active:true,started:true,combatants:[{token:f.subject,initiative:24},{token:f.first,initiative:1}]};game.combats.set(combat.id,combat);
  const init=f.rollMessage('initiative',24);init.actor=f.subject.actor;
  init.flags.pf2e.context={type:'initiative',options:['stealth'],origin:{token:f.subject.uuid}};
  await f.hooks.get('createChatMessage')[0](init);
  const row=init.getFlag(ID,'stealthReport').rows.find(r=>r.observer===f.first.id);
  assert.equal(row.dc,28);assert.equal(row.degree,1);assert.equal(detectionState(f.subject,f.first),'hidden');
  assert.equal(f.subject.getFlag(ID,'stealth').report,init.id);assert.equal(f.subject.getFlag(ID,'stealth').phase,'combat');
  assert.equal(f.subject.actor.getFlag(ID,'explorationChecks').scene['avoid-notice'].message,init.id);
});

test('off-scene blind Search is cached without revealing anything, then evaluated only after that scene is viewed',async()=>{
  const f=detectionFixture();await f.first.setFlag(ID,'stealth',{active:true,observers:{[f.subject.id]:{state:'undetected',stealth:{valid:true}}}});
  installStealth({calculateCover:()=>({status:'calculated',coverType:'standard'})});const message=f.roll('search',25);
  canvas.scene={id:'another',tokens:[]};await f.hooks.get('createChatMessage')[1](message);
  assert.equal(message.getFlag(ID,'seekReport'),undefined);assert.equal(detectionState(f.first,f.subject),'undetected');
  assert.equal(f.subject.actor.getFlag(ID,'explorationChecks').scene.search.message,message.id);
  canvas.scene=f.scene;await game.modules.get(ID).api.updateSearch(f.subject);assert.equal(detectionState(f.first,f.subject),'hidden');
  assert.equal(message.getFlag(ID,'seekReport').total,25);
});

test('native Perception degree-adjustment feats apply to the cached Search result',async()=>{
  const f=detectionFixture();await f.first.setFlag(ID,'stealth',{active:true,observers:{[f.subject.id]:{state:'undetected',stealth:{valid:true}}}});
  installStealth({calculateCover:()=>({status:'calculated',coverType:'standard'})});const message=f.roll('search',25);
  message.flags.pf2e.context.dosAdjustments={success:{label:'Native proficiency feat',amount:1}};
  await f.hooks.get('createChatMessage')[1](message);const row=message.getFlag(ID,'seekReport').rows.find(r=>r.observer===f.first.id);
  assert.equal(row.degree,3);assert.equal(row.review,false);assert.equal(detectionState(f.first,f.subject),'observed');
});

test('native Stealth initiative without Avoid Notice does not reuse an unrelated historical activity',async()=>{
  const f=detectionFixture();await f.subject.setFlag(ID,'stealth',{active:false,activity:'avoid-notice',phase:'exploration'});
  installStealth({calculateCover:()=>assert.fail('not an Avoid Notice initiative')});const message=f.rollMessage('initiative',24);
  message.flags.pf2e.context={type:'initiative',options:['stealth'],origin:{token:f.subject.uuid}};message.actor=f.subject.actor;
  await f.hooks.get('createChatMessage')[0](message);assert.equal(message.getFlag(ID,'stealthReport'),undefined);
});

test('cached Avoid Notice is not compared with observers lacking sensory contact',async()=>{
  const f=detectionFixture();f.first.object.vision.los.contains=()=>false;f.second.object.vision.los.contains=()=>false;
  let cover=0;installStealth({calculateCover:()=>{cover++;return{status:'calculated',coverType:'standard'};}});
  const message=f.rollMessage('avoid-notice',45);await f.hooks.get('createChatMessage')[0](message);
  assert.equal(cover,0);assert.deepEqual(message.getFlag(ID,'stealthReport').rows,[]);
  assert.equal(f.subject.actor.getFlag(ID,'explorationChecks').scene['avoid-notice'].message,message.id);
});

test('forged exploration roll messages cannot update an unowned character or its cache',async()=>{
  const f=detectionFixture();f.subject.actor.testUserPermission=()=>false;
  installStealth({calculateCover:()=>assert.fail('must reject an unauthorized roll')});
  const search=f.roll('search',99);search.author={id:'intruder',isGM:false};await f.hooks.get('createChatMessage')[1](search);
  const avoid=f.rollMessage('avoid-notice',99);avoid.author=search.author;await f.hooks.get('createChatMessage')[0](avoid);
  assert.equal(f.subject.actor.getFlag(ID,'explorationChecks'),undefined);assert.equal(f.subject.getFlag(ID,'stealth'),undefined);
});

test('a new Avoid Notice cache replaces an observer’s old result when sensory contact is established later',async()=>{
  const f=detectionFixture();let visible=true;
  f.first.object.vision.los.contains=()=>visible;f.second.object.vision.los.contains=()=>visible;
  installStealth({calculateCover:()=>({status:'calculated',coverType:'standard'})});const api=game.modules.get(ID).api;
  const old=f.rollMessage('avoid-notice',25);old.timestamp=Date.now();await f.hooks.get('createChatMessage')[0](old);
  assert.equal(detectionState(f.subject,f.second),'hidden');visible=false;
  const fresh=f.rollMessage('avoid-notice-new',40);fresh.timestamp=Date.now()+100;
  fresh.flags.pf2e.context={...old.flags.pf2e.context,options:['action:avoid-notice']};
  await f.hooks.get('createChatMessage')[0](fresh);assert.equal(detectionState(f.subject,f.second),'undetected');
  visible=true;await api.updateScene();
  assert.equal(f.subject.getFlag(ID,'stealth').observers[f.second.id].stealth.rollId,fresh.id);
  assert.equal(detectionState(f.subject,f.second),'undetected');
});

test('late delivery of an obsolete Search message cannot replace the latest scene cache or discovery',async()=>{
  const f=detectionFixture();await f.first.setFlag(ID,'stealth',{active:true,observers:{[f.subject.id]:{state:'undetected',stealth:{valid:true}}}});
  installStealth({calculateCover:()=>({status:'calculated',coverType:'standard'})});
  const fresh=f.roll('search',35);fresh.timestamp=200;await f.hooks.get('createChatMessage')[1](fresh);
  const old=f.roll('search-old',5);old.timestamp=100;old.flags.pf2e.context={...fresh.flags.pf2e.context};
  await f.hooks.get('createChatMessage')[1](old);
  assert.equal(f.subject.actor.getFlag(ID,'explorationChecks').scene.search.message,fresh.id);
  assert.equal(detectionState(f.first,f.subject),'observed');assert.equal(old.getFlag(ID,'seekReport'),undefined);
});

test('changing the selected vision source never makes previously Observed creatures Hidden; real status/stealth changes still apply',async()=>{
  const f=detectionFixture();canvas.effects={testInsideLight:()=>true,testInsideDarkness:()=>false};
  CONFIG.Canvas.detectionModes.basicSight._testPoint=source=>source.active===true;
  f.subject.object.vision.active=true;f.first.object.vision.active=false;f.second.object.vision.active=false;
  installStealth({calculateCover:()=>({status:'calculated',coverType:'standard'})});const api=game.modules.get(ID).api;
  await api.updateScene();
  assert.equal(detectionState(f.first,f.subject),'observed');assert.equal(detectionState(f.subject,f.first),'observed');
  f.subject.object.vision.active=false;f.first.object.vision.active=true;await api.updateScene();
  assert.equal(detectionState(f.first,f.subject),'observed');assert.equal(detectionState(f.subject,f.first),'observed');
  f.subject.object.vision.los.contains=()=>false;await api.updateScene();assert.equal(detectionState(f.first,f.subject),'observed','lost passive contact does not erase observation knowledge');
  f.subject.object.vision.los.contains=()=>true;f.first.actor.statuses=new Set(['invisible']);await api.updateScene();
  assert.equal(detectionState(f.first,f.subject),'hidden','a genuine visibility-changing effect still applies');
  f.first.actor.statuses.clear();await api.updateScene();assert.equal(detectionState(f.first,f.subject),'observed');
  await f.hooks.get('createChatMessage')[0](f.rollMessage('hide',35));assert.equal(detectionState(f.subject,f.first),'hidden','a fresh legal Hide can change Observed');
});

test('Blur concealment repairs sensory-only Hidden records but preserves successful Hide and GM corrections',async()=>{
 const f=detectionFixture();canvas.effects={testInsideLight:()=>true,testInsideDarkness:()=>false};
 f.first.actor.statuses=new Set(['concealed']);
 await f.first.setFlag(ID,'stealth',{active:true,observers:{[f.subject.id]:{state:'hidden',calculated:{state:'hidden'},source:'scene-update',stealth:{valid:false}}}});
 installStealth({calculateCover:()=>({status:'calculated',coverType:'standard'})});
 assert.equal(detectionState(f.first,f.subject),'concealed');
 assert.equal(targetingFlatDC({actor:f.subject.actor,target:f.first.actor,context:{kwmStealthAttack:{targetState:detectionState(f.first,f.subject)},options:['target:condition:hidden']}}).dc,5,'final observer state wins over stale Hidden roll options');
 await game.modules.get(ID).api.updateScene();
 assert.equal(f.first.getFlag(ID,'stealth').observers[f.subject.id].calculated.state,'concealed');
 const data=f.first.getFlag(ID,'stealth');data.observers[f.subject.id].stealth={valid:true};
 data.observers[f.subject.id].state='hidden';data.observers[f.subject.id].calculated.state='hidden';
 assert.equal(detectionState(f.first,f.subject),'hidden','concealment can support a successful Hide');
 data.observers[f.subject.id].stealth.valid=false;data.observers[f.subject.id].correction={active:true};
 assert.equal(detectionState(f.first,f.subject),'hidden','authoritative GM correction remains intact');
});

test('an Observed target with Blur stays Concealed for targeting, not Hidden',()=>{
 const f=detectionFixture();f.first.actor.statuses=new Set(['concealed']);
 f.first.flags[ID]={stealth:{observers:{[f.subject.id]:{state:'observed',calculated:{state:'observed'}}}}};
 assert.equal(detectionState(f.first,f.subject),'concealed');
});

test('Search updates detection records without creating Stealth tracking effects on its targets',async()=>{
 const f=detectionFixture();installStealth({calculateCover:()=>({status:'calculated',coverType:'standard'})});
 await f.first.setFlag(ID,'stealth',{active:true,observers:{[f.subject.id]:{state:'undetected',stealth:{valid:false}}}});
 await f.hooks.get('createChatMessage')[1](f.roll('search',25));
 assert.equal(detectionState(f.first,f.subject),'hidden');
 assert.equal(f.first.actor.itemTypes.effect.some(i=>i.getFlag(ID,'stealthToken')),false);
 await f.hooks.get('createChatMessage')[0](f.rollMessage('hide',35));
 assert.equal(f.subject.actor.itemTypes.effect.filter(i=>i.getFlag(ID,'stealthToken')).length,1);
});

test('native and tracking Avoid Notice markers merge even if the provider marker has no module flags',async()=>{
 const f=fixture();await f.subject.actor.createEmbeddedDocuments('Item',[
 {name:'Avoid Notice',type:'effect',system:{slug:'action-effect-avoid-notice',rules:[]}},
 {name:'Stealth',type:'effect',system:{rules:[]},flags:{[ID]:{stealthToken:f.subject.uuid}}}]);
 const marker=f.subject.actor.itemTypes.effect[0];installStealth({calculateCover:()=>({})});
 await f.hooks.get('createChatMessage')[0](f.rollMessage('avoid-notice',25));
 assert.equal(f.subject.actor.itemTypes.effect.length,1);assert.equal(f.subject.actor.itemTypes.effect[0],marker);
 assert.equal(marker.getFlag(ID,'stealthToken'),f.subject.uuid);
});

test('effect rerolls use native prompted secret checks and replace the stored action result',async()=>{
 const f=fixture();installStealth({calculateCover:()=>({})});
 await f.hooks.get('createChatMessage')[0](f.rollMessage('hide',25));let options;
 game.pf2e.actions=new Map([['hide',{use:async data=>{options=data;}}]]);
 await game.modules.get(ID).api.rerollStealth(f.subject);
 assert.equal(options.skipDialog,false);assert.equal(options.rollMode,'blindroll');assert.deepEqual(options.actors,[f.subject.actor]);
});

test('Search stop/reactivate prompts one new blind roll, while adding Scout never rerolls it',async()=>{
 const f=detectionFixture();let rolls=0;const options=[];
 f.subject.actor.itemTypes.action=[];f.subject.actor.items=new Map();
 const create=f.subject.actor.createEmbeddedDocuments.bind(f.subject.actor);
 f.subject.actor.createEmbeddedDocuments=async(type,data,opts)=>{await create(type,data,opts);const items=data.map(source=>f.subject.actor.itemTypes[source.type].at(-1));for(const item of items)f.subject.actor.items.set(item.id,item);return items;};
 f.subject.actor.getStatistic=()=>({check:{roll:async opts=>{rolls++;options.push(opts);const message=f.roll('search'+rolls,25);message.flags.pf2e.context.options=['action:search','action:seek'];await f.hooks.get('createChatMessage')[1](message);return message.rolls[0];}}});
 installStealth({calculateCover:()=>({status:'calculated',coverType:'standard'})});installExplorationCompatibility();const api=game.modules.get(ID).api;
 await api.startSearch(f.subject);await api.startSearch(f.subject);assert.equal(rolls,1);
 const marker=f.subject.actor.itemTypes.effect.find(i=>i.getFlag(ID,'explorationActivity')==='search');
 await f.subject.actor.deleteEmbeddedDocuments('Item',[marker.id]);
 await api.startSearch(f.subject);await api.startSearch(f.subject);assert.equal(rolls,2);
 assert.equal(f.subject.actor.itemTypes.effect.filter(i=>i.getFlag(ID,'explorationActivity')==='search').length,1);
 assert.equal(options[1].skipDialog,false);assert.equal(options[1].rollMode,'blindroll');
});

test('player-started Search and Avoid Notice prompt on that player with blind results and one marker each',async()=>{
 const f=detectionFixture();f.subject.actor.itemTypes.action=[];f.subject.actor.items=new Map();f.subject.actor.isOwner=true;
 const create=f.subject.actor.createEmbeddedDocuments.bind(f.subject.actor);
 f.subject.actor.createEmbeddedDocuments=async(type,data,options)=>{await create(type,data,options);const items=data.map(source=>f.subject.actor.itemTypes[source.type].at(-1));for(const item of items)f.subject.actor.items.set(item.id,item);return items;};
 const rolls=[];f.subject.actor.getStatistic=skill=>({check:{roll:async options=>{rolls.push({skill,user:game.user.id,options});return null;}}});
 installStealth({calculateCover:()=>({})});game.user={id:'player',isGM:false};
 const api=game.modules.get(ID).api;await api.startSearch(f.subject);await api.startAvoidNotice(f.subject);
 assert.deepEqual(rolls.map(r=>[r.user,r.skill]),[['player','perception'],['player','stealth']]);
 for(const roll of rolls){assert.equal(roll.options.skipDialog,false);assert.equal(roll.options.rollMode,'blindroll');assert.equal(roll.options.messageMode,'blind');}
 assert.equal(f.subject.actor.itemTypes.effect.filter(i=>i.getFlag(ID,'explorationActivity')==='search').length,1);
 assert.equal(f.subject.actor.itemTypes.effect.filter(i=>i.getFlag(ID,'explorationActivity')==='avoid-notice').length,1);
});

test('doorway vision reveals sensory-only unknown tokens locally, without exposing genuinely stealthed targets or changing records',()=>{
 const f=detectionFixture();const target=f.first;target.flags[ID]={stealth:{observers:{[f.subject.id]:{state:'undetected',calculated:{state:'undetected'},stealth:{valid:false}}}}};
 let inside=true;f.subject.detectionModes=[{id:'basicSight',enabled:true}];
 f.subject.object.vision._kwmPeekSources=[{active:true,los:{contains:()=>inside}}];CONFIG.Canvas.detectionModes.basicSight._testPoint=()=>true;
 assert.equal(detectionState(target,f.subject),'observed');assert.equal(target.getFlag(ID,'stealth').observers[f.subject.id].state,'undetected');
 inside=false;assert.equal(detectionState(target,f.subject),'undetected');inside=true;
 target.flags[ID].stealth.observers[f.subject.id].stealth.valid=true;assert.equal(detectionState(target,f.subject),'undetected');
});


test('passive hearing discovery never starts or resurrects active Stealth tracking',async()=>{
 const f=fixture();installStealth({calculateCover:()=>({status:'calculated',coverType:'none'})});
 const api=game.modules.get(ID).api;
 await api.setDetection(f.subject,f.first,'hidden',{manual:false,source:'seek'});
 assert.equal(f.subject.getFlag(ID,'stealth').active,false);
 assert.equal(f.subject.actor.itemTypes.effect.length,0);
 await f.subject.setFlag(ID,'stealth',{...f.subject.getFlag(ID,'stealth'),active:false,activity:'hide',report:'old-hide'});
 await api.setDetection(f.subject,f.second,'hidden',{manual:false,source:'seek'});
 assert.equal(f.subject.getFlag(ID,'stealth').active,false);assert.equal(f.subject.actor.itemTypes.effect.length,0);
 await f.hooks.get('createChatMessage')[0](f.rollMessage('hide',35));
 await api.setDetection(f.subject,f.first,'hidden',{manual:false,source:'seek'});
 assert.equal(f.subject.getFlag(ID,'stealth').active,true);assert.equal(f.subject.actor.itemTypes.effect.length,1);
});

test('native sight renders sensory-only records before document saves, retaining native point restrictions',async()=>{
 const f=fixture();let clear=true,calls=0;
 CONFIG.Canvas.detectionModes.basicSight.testVisibility=(_source,mode,config)=>{
   calls++;assert.equal(mode.enabled,true);assert.equal(config.object,null);
   assert.equal(config.tests.length,1);return clear;
 };
 installStealth({calculateCover:()=>assert.fail('rendering must not calculate cover')});
 const entry={calculated:{state:'hidden'},stealth:{valid:false},source:'seek'};
 await f.subject.setFlag(ID,'stealth',{active:false,observers:{[f.first.id]:entry}});
 const source=f.first.object.vision;source.active=true;
 const config={object:f.subject.object,tests:[{point:{x:1,y:1},los:new Map()}]};
 const detector=CONFIG.Canvas.detectionModes.basicSight;
 assert.equal(detector.testVisibility(source,{enabled:true},config),true);
 assert.equal(detectionState(f.subject,f.first),'observed');
 assert.equal(f.subject.getFlag(ID,'stealth').observers[f.first.id],entry,'rendering never writes records');
 clear=false;source.los={contains:()=>false};
 assert.equal(detector.testVisibility(source,{enabled:true},config),false);
 assert.equal(detectionState(f.subject,f.first),'hidden','closing a door invalidates the local visual result');
 assert.equal(calls,2);
 for(const protectedEntry of [{...entry,stealth:{valid:true}},{...entry,override:{active:true,state:'hidden'}},{...entry,correction:{active:true,state:'hidden'}}]){
   await f.subject.setFlag(ID,'stealth',{active:false,observers:{[f.first.id]:protectedEntry}});
   assert.equal(detector.testVisibility(source,{enabled:true},config),false);
 }
 assert.equal(calls,2,'Stealth and GM decisions cannot use the sensory-only fast path');
});


test('scene updates finish ordinary visual pairs without creating hearing or scent graphs',async()=>{
 const f=detectionFixture();installStealth({calculateCover:()=>assert.fail('clear visual pairs need no cover sampling')});
 canvas.dimensions={distancePixels:20,sceneRect:{x:0,y:0,width:1200,height:1200}};
 canvas.grid.isSquare=true;canvas.walls={quadtree:{getObjects:()=>new Set()}};geometry3D.clear();
 let polygons=0;CONFIG.Canvas.polygonBackends={sight:{create:()=>{polygons++;return {contains:()=>true};}}};
 for(const token of f.scene.tokens)token.actor.system.perception.senses=[{type:'scent',acuity:'imprecise',range:30}];
 installScent({});
 await game.modules.get(ID).api.updateScene({notify:false});
 const stats=game.modules.get(ID).api.scentStats();assert.equal(stats.builds,0);assert.equal(stats.hearing.builds,0);assert.equal(polygons,0,'3D checks must not eagerly rebuild full-scene polygons');
 for(const token of f.scene.tokens)for(const observer of f.scene.tokens)if(token!==observer)assert.equal(detectionState(token,observer),'observed');
});


test('closed-door hearing Seek reports Hidden and emits cone ripples for success and critical success, then observes through an open door',async()=>{
 const f=detectionFixture();f.subject.actor.flags[ID]={hearing:{enabled:true,acuity:"imprecise",range:30}};f.scene.tokens.splice(2);
 Object.assign(f.settings,{scentDoorMode:'penalty',scentDoorPenalty:0,hearingRippleDuration:5,hearingRippleShape:'cone',hearingRippleOriginError:0});
 for(const [token,x] of [[f.subject,400],[f.first,300]]){
  Object.assign(token,{x,y:200,width:1,height:1,elevation:0,level:'ground'});
  token.object.center={x:x+50,y:250};token.object.vision.origin=token.object.center;token.object.vision.los={contains:()=>false};
 }
 const wall={id:'closed-door',c:[400,0,400,1200],door:1,ds:0,sight:20,move:1,parent:f.scene};
 canvas.dimensions={distancePixels:20,sceneRect:{x:0,y:0,width:1200,height:1200}};
 Object.assign(canvas.grid,{isSquare:true,isGridless:false,getOffset:p=>({i:Math.floor(p.y/100),j:Math.floor(p.x/100)}),getCenterPoint:({i,j})=>({x:j*100+50,y:i*100+50})});
 canvas.walls={quadtree:{getObjects:()=>new Set([wall])}};
 globalThis.PIXI={Rectangle:class{constructor(x,y,width,height){Object.assign(this,{x,y,width,height});}}};
 const packets=[];globalThis.ChatMessage.create=async data=>{packets.push(data);return null;};
 installStealth({calculateCover:()=>({status:'calculated',coverType:'greater'})});installScent({});geometry3D.clear();
 for(const total of [26,40]){
  const message=f.roll('seek',total);message.id+='-'+total;await f.hooks.get('createChatMessage')[1](message);
  const row=message.getFlag(ID,'seekReport').rows[0];assert.equal(row.calculatedState,'hidden');assert.equal(row.state,'hidden');
  assert.equal(detectionState(f.first,f.subject),'hidden');assert.equal(f.first.actor.itemTypes.effect.length,0);
 }
 assert.equal(packets.length,2);assert.equal(packets[0].flags[ID].hearingRipple.shape,'cone');
 wall.ds=1;f.subject.object.vision.los={contains:()=>true};geometry3D.clear();
 const open=f.roll('seek',26);await f.hooks.get('createChatMessage')[1](open);
 assert.equal(open.getFlag(ID,'seekReport').rows[0].state,'observed');assert.equal(packets.length,2,'visual discovery emits no hearing marker');
});


test('vague scent Seek emits a directional cue while keeping the creature Undetected and untracked',async()=>{
 const f=detectionFixture();f.scene.tokens.splice(2);
 Object.assign(f.settings,{scentDoorMode:'penalty',scentDoorPenalty:0,hearingRippleDuration:5,hearingRippleShape:'round',hearingRippleOriginError:0});
 f.subject.actor.itemTypes.condition.push({slug:'deafened'});f.subject.actor.system.perception.senses=[{type:'scent',acuity:'vague',range:30}];
 for(const [token,x] of [[f.subject,400],[f.first,300]]){
  Object.assign(token,{x,y:200,width:1,height:1,elevation:0,level:'ground'});token.object.center={x:x+50,y:250};token.object.vision.origin=token.object.center;token.object.vision.los={contains:()=>false};
 }
 const wall={id:'closed-door',c:[400,0,400,1200],door:1,ds:0,sight:20,move:1,parent:f.scene};
 canvas.dimensions={distancePixels:20,sceneRect:{x:0,y:0,width:1200,height:1200}};
 Object.assign(canvas.grid,{isSquare:true,isGridless:false,getOffset:p=>({i:Math.floor(p.y/100),j:Math.floor(p.x/100)}),getCenterPoint:({i,j})=>({x:j*100+50,y:i*100+50})});
 canvas.walls={quadtree:{getObjects:()=>new Set([wall])}};
 globalThis.PIXI={Rectangle:class{constructor(x,y,width,height){Object.assign(this,{x,y,width,height});}}};
 const packets=[];globalThis.ChatMessage.create=async data=>{packets.push(data);return null;};
 installStealth({calculateCover:()=>({status:'calculated',coverType:'greater'})});installScent({});geometry3D.clear();
 const message=f.roll('seek',40);await f.hooks.get('createChatMessage')[1](message);
 assert.equal(message.getFlag(ID,'seekReport').rows[0].state,'undetected');assert.equal(f.first.getFlag(ID,'stealth').active,false);
 assert.equal(f.first.actor.itemTypes.effect.length,0);assert.equal(packets.length,1);assert.equal(packets[0].flags[ID].hearingRipple.shape,'cone','vague cues never use a precise round location marker');
 f.subject.actor.system.perception.senses=[{type:'wavesense',acuity:'precise',range:30}];
 const review=f.roll('seek',50);await f.hooks.get('createChatMessage')[1](review);
 const row=review.getFlag(ID,'seekReport').rows[0];assert.equal(row.status,'review');assert.equal(row.applied,false);assert.equal(row.state,'undetected');assert.equal(packets.length,1,'unconfirmed liquid contact cannot reveal a token or trigger a cue');
});
