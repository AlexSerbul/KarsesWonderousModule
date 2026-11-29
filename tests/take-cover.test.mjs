import {test} from "node:test";
import assert from "node:assert/strict";
import {applyTakeCover, wrapTakeCoverUse, installTakeCover} from "../scripts/take-cover.mjs";
import {adjustCoverDC} from "../scripts/cover.mjs";
const ID = "multi-point-token-vision";
function fixture(level = "greater", prone = false) {
  const actor = {isOwner: true, itemTypes: {effect: []}, hasCondition: slug => prone && slug === "prone",
    async deleteEmbeddedDocuments(_type, ids) {this.itemTypes.effect = this.itemTypes.effect.filter(item => !ids.includes(item.id));}};
  const effect = {id: "native", uuid: "Actor.pc.Item.native", type: "effect", sourceId: "Compendium.pf2e.other-effects.Item.I9lfZUiCwMiGogVi", actor,
    flags: {[ID]: {takeCover: {active: true}}, pf2e: {rulesSelections: {cover: {level, bonus: level === "standard" ? 2 : 4}}}},
    getFlag(id, key) {return this.flags[id]?.[key];}, async setFlag(id, key, value) {(this.flags[id] ??= {})[key] = value;},
    system: {rules: [{key: "ChoiceSet", flag: "cover"}, {key: "FlatModifier", selector: "reflex"}]}};
  actor.itemTypes.effect.push(effect);
  globalThis.game = {user: {id: "gm"}, settings: {get: () => true}, pf2e: {}};
  return {actor, effect};
}
const measured = coverType => ({status: "calculated", coverType, visible: 3});
test("Take Cover follows native standard-to-greater and feature fallback rules without stacking", () => {
  const {actor, effect} = fixture();
  actor.itemTypes.effect.push({...effect, id: "second"});
  assert.equal(applyTakeCover(measured("standard"), {actor}).coverType, "greater");
  assert.equal(applyTakeCover(measured("greater"), {actor}).bonus, 4);
  assert.equal(applyTakeCover(measured("none"), {actor}).coverType, "standard");
  assert.equal(applyTakeCover(measured("lesser"), {actor}).coverType, "standard");
  assert.equal(applyTakeCover(measured("blocked"), {actor}).coverType, "blocked");
  assert.equal(applyTakeCover({status: "unavailable"}, {actor}).status, "unavailable");
  effect.flags.pf2e.rulesSelections.cover.level = "lesser";
  assert.equal(applyTakeCover(measured("none"), {actor}).coverType, "none");
});
test("prone Take Cover grants greater against ranged only, never prone bonus to Stealth", () => {
  const {actor} = fixture("greater-prone", true);
  assert.equal(applyTakeCover(measured("none"), {actor}, {kind: "attack", ranged: true}).coverType, "greater");
  assert.equal(applyTakeCover(measured("none"), {actor}, {kind: "attack", ranged: false}).coverType, "none");
  assert.equal(applyTakeCover(measured("none"), {actor}, {kind: "stealth"}).bonus, 0);
  assert.equal(applyTakeCover(measured("standard"), {actor}, {kind: "stealth"}).bonus, 4);
});
test("native action retains its result and dialog-created effect, replaces only earlier action effects", async () => {
  const {actor, effect} = fixture(), nativeRules = JSON.stringify(effect.system.rules);
  const manual = {...effect, id: "manual", flags: {}};
  const older = {...effect, id: "older"}; actor.itemTypes.effect.push(manual, older);
  const results = [{actor, effect}], options = {actors: [actor]}; let calls = 0;
  const native = wrapTakeCoverUse(async passed => {calls++; assert.equal(passed, options); return results;});
  assert.equal(await native(options), results); assert.equal(calls, 1);
  assert.deepEqual(actor.itemTypes.effect.map(item => item.id), ["native", "manual"]);
  assert.equal(JSON.stringify(effect.system.rules), nativeRules, "native Reflex ChoiceSet/rules unchanged");
  const withoutEffect = [{actor}];
  assert.equal(await wrapTakeCoverUse(async () => withoutEffect)(), withoutEffect);
});
test("calculated cover replaces tagged native AC fallback and restores an independent circumstance bonus", () => {
  const {actor, effect} = fixture();
  const mods = [{source: effect.uuid, modifier: 4, type: "circumstance", enabled: true},
    {label: "Other bonus", modifier: 3, type: "circumstance", enabled: false, ignored: false},
    {label: "Off-guard", modifier: -2, type: "circumstance", enabled: true}];
  const dc = {slug: "ac", value: 22, statistic: {modifiers: mods}};
  const result = adjustCoverDC(dc, applyTakeCover(measured("none"), {actor}), true, data => ({...data}));
  assert.equal(result.dc.value, 21, "base 20, -2 off guard, +3 independent instead of selected +4");
  assert.equal(result.dc.statistic.modifiers[0].enabled, false);
  assert.equal(result.dc.statistic.modifiers[1].enabled, true);
  assert.equal(mods[0].enabled, true); assert.equal(mods[1].enabled, false);
});
test("Take Cover ends on movement, attacking or unconsciousness but preserves manual Cover", async () => {
  const {actor, effect} = fixture(); const hooks = new Map();
  globalThis.Hooks = {once() {}, on(name, fn) {const list = hooks.get(name) ?? []; list.push(fn); hooks.set(name, list);}};
  installTakeCover();
  const manual = {...effect, id: "manual", flags: {}};
  const reset = () => {actor.itemTypes.effect = [effect, manual];};
  reset(); await hooks.get("updateToken")[0]({actor}, {rotation: 90}, {}, "gm"); assert.equal(actor.itemTypes.effect.length, 2);
  await hooks.get("updateToken")[0]({actor}, {x: 100}, {}, "gm"); assert.deepEqual(actor.itemTypes.effect, [manual]);
  reset(); await hooks.get("createChatMessage")[0]({actor, flags: {pf2e: {context: {type: "attack-roll"}}}}, {}, "gm"); assert.deepEqual(actor.itemTypes.effect, [manual]);
  reset(); actor.hasCondition = slug => slug === "unconscious";
  await hooks.get("updateActor")[0](actor, {}, {}, "gm"); assert.deepEqual(actor.itemTypes.effect, [manual]);
});
