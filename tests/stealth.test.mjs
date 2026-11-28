import {test} from "node:test";
import assert from "node:assert/strict";
import {stealthAction, degreeOfSuccess, observerStealthTotal, resolveStealth, stealthAttackDC} from "../scripts/stealth-rules.mjs";

test("only explicit Hide/Sneak skill actions trigger; generic Stealth and rerolls do not", () => {
  assert.equal(stealthAction({type: "skill-check", options: new Set(["action:hide"])}), "hide");
  assert.equal(stealthAction({type: "skill-check", options: ["action:sneak"]}), "sneak");
  for (const context of [{type: "skill-check", options: ["stealth"]}, {type: "attack-roll", action: "hide"},
    {type: "skill-check", action: "sneak", isReroll: true}]) assert.equal(stealthAction(context), null);
});
test("PF2e thresholds and natural 1/20 adjust degree once", () => {
  assert.deepEqual([9, 10, 19, 20, 29, 30].map(n => degreeOfSuccess(n, 20, 10)), [0, 0, 1, 2, 2, 3]);
  assert.equal(degreeOfSuccess(19, 20, 20), 2);
  assert.equal(degreeOfSuccess(20, 20, 1), 1);
});
test("Hide is observer-relative and never creates undetected/unnoticed", () => {
  const base = {action: "hide", total: 25, natural: 12, cover: "standard"};
  assert.equal(resolveStealth({...base, dc: 20}).state, "hidden");
  assert.equal(resolveStealth({...base, dc: 30}).state, "observed");
  assert.equal(resolveStealth({...base, dc: 20, previous: "undetected"}).state, "undetected");
  assert.equal(resolveStealth({...base, dc: 20, previous: "unnoticed"}).state, "unnoticed");
  assert.equal(resolveStealth({...base, dc: 20, cover: "lesser"}).state, "observed");
  assert.equal(resolveStealth({...base, dc: 20, cover: "none", legendarySneak: true}).state, "hidden");
});
test("Sneak outcomes require a hidden start; invisibility prevents critical-failure observation", () => {
  const base = {action: "sneak", dc: 20, natural: 12, cover: "standard", previous: "hidden"};
  assert.equal(resolveStealth({...base, total: 25}).state, "undetected");
  assert.equal(resolveStealth({...base, total: 15}).state, "hidden");
  assert.equal(resolveStealth({...base, total: 5}).state, "observed");
  assert.equal(resolveStealth({...base, total: 5, invisible: true}).state, "hidden");
  assert.equal(resolveStealth({...base, total: 35, previous: "observed"}).state, "observed");
  assert.equal(resolveStealth({...base, total: 25, previous: "unnoticed"}).state, "unnoticed");
  assert.equal(resolveStealth({...base, total: 15, previous: "unnoticed"}).state, "hidden");
});
test("Foil Senses supplies precautions, not a success or range exemption", () => {
  const base = {action: "hide", total: 15, dc: 20, natural: 12, cover: "standard", specialSenses: [{type: "scent", acuity: "imprecise"}]};
  assert.equal(resolveStealth(base).status, "review");
  assert.equal(resolveStealth({...base, foilSenses: true}).state, "observed");
  assert.equal(resolveStealth({...base, specialSenses: [{type: "scent", acuity: "vague"}]}).status, "resolved");
  assert.equal(resolveStealth({...base, specialSenses: [{type: "scent", acuity: "imprecise", inRange: false}]}).status, "resolved");
  assert.equal(resolveStealth({...base, foilSenses: true, issues: ["Movement needs review"]}).status, "review");
});
test("cover bonuses replace observer-specific cover and overlap independent circumstance bonuses", () => {
  const modifiers = [{type: "circumstance", label: "Cover", modifier: 4, enabled: true},
    {type: "circumstance", label: "Other", modifier: 2, enabled: false}];
  assert.equal(observerStealthTotal(24, modifiers, "none", "hide").total, 20);
  assert.equal(observerStealthTotal(24, modifiers, "standard", "hide").total, 22);
  assert.equal(observerStealthTotal(24, modifiers, "greater", "sneak", false).total, 20);
  assert.equal(observerStealthTotal(24, modifiers, "standard", "hide", true, 4).total, 24, "Hide retains greater cover from Taking Cover");
  assert.equal(observerStealthTotal(24, modifiers, "standard", "sneak", true, 4).total, 22, "Sneak excludes Take Cover's increase");
  assert.equal(observerStealthTotal(22, [{type: "circumstance", label: "Other", modifier: 2}], "greater", "hide").total, 24);
});
test("off-guard adjusts only this AC, does not stack, and retains native statistic identity", () => {
  class AC {}
  for (const existing of [0, -1, -2, -4]) {
    const statistic = Object.assign(new AC(), {modifiers: [{type: "circumstance", modifier: existing, enabled: true}]});
    const dc = {slug: "ac", value: 20 + existing, statistic};
    const result = stealthAttackDC(dc, "hidden", data => ({...data}));
    assert.equal(result.dc.value, 20 + Math.min(existing, -2));
    assert.equal(dc.value, 20 + existing); assert.equal(dc.statistic.modifiers[0].enabled, true);
    assert.ok(result.dc.statistic instanceof AC);
    assert.equal(stealthAttackDC(dc, "observed", data => data).dc, dc);
  }
});
