import {test} from "node:test";
import assert from "node:assert/strict";
import {auditSenses, formatSense, senseDistance, blindedPenaltyRelief} from "../scripts/stealth-senses.mjs";
import {resolveStealth} from "../scripts/stealth-rules.mjs";
function pair(senses, distance = 15) {
  const observer = {actor: {itemTypes: {feat: [], effect: []}, system: {perception: {senses}}}};
  const subject = {actor: {modeOfBeing: "living", itemTypes: {effect: []}, system: {traits: {value: []}}}};
  observer.object = {document: observer, distanceTo: () => distance}; subject.object = {document: subject};
  return {observer, subject};
}
const check = {action: "sneak", previous: "hidden", total: 25, dc: 20, natural: 12, cover: "standard"};
test("Blinded Perception relief keeps other status penalties and never invents a missing penalty", () => {
  const senses = [{acuity: "precise", inRange: true, applicable: true, uncertain: false}];
  const blind = {slug: "blinded", type: "status", modifier: -4, enabled: true};
  const fear = {slug: "frightened", type: "status", modifier: -2, enabled: false};
  assert.equal(blindedPenaltyRelief([blind], senses), 4);
  assert.equal(blindedPenaltyRelief([blind, fear], senses), 2);
  assert.equal(blindedPenaltyRelief([fear], senses), 0);
  assert.equal(blindedPenaltyRelief([blind], [{...senses[0], inRange: false}]), 0);
  assert.equal(blindedPenaltyRelief([blind], [{...senses[0], acuity: "imprecise"}]), 0);
  assert.equal(blind.enabled, true); assert.equal(fear.enabled, false);
});
test("Blinded disables visual truesight/infrared but keeps ranged nonvisual senses", () => {
  const {observer, subject} = pair([{type: "truesight", range: 60}, {type: "infrared-vision", range: 60}, {type: "scent", acuity: "precise", range: 30}]);
  observer.actor.statuses = new Set(["blinded"]); subject.actor.statuses = new Set(["invisible"]);
  const senses = auditSenses(observer, subject, {assumeEnvironment: true});
  assert.equal(senses.find(sense => sense.type === "truesight").applicable, false);
  assert.equal(senses.find(sense => sense.type === "infrared-vision").applicable, false);
  assert.equal(senses.find(sense => sense.type === "scent").applicable, true);
});
for (const acuity of ["precise", "imprecise", "vague"]) for (const distance of [29, 30, 31]) {
  test(acuity + " scent at " + distance + " uses the native range boundary", () => {
    const {observer, subject} = pair([{type: "scent", acuity, range: 30}], distance);
    const senses = auditSenses(observer, subject);
    assert.equal(senses[0].distance, distance); assert.equal(senses[0].range, 30);
    assert.equal(senses[0].inRange, distance <= 30); assert.equal(senses[0].acuity, acuity);
    const result = resolveStealth({...check, specialSenses: senses});
    assert.equal(result.status, acuity !== "precise" || distance > 30 ? "resolved" : "review");
    assert.equal(resolveStealth({...check, specialSenses: senses, foilSenses: true}).state, "undetected");
  });
}

test("range/distance missing requires review even with Foil Senses; no guessed coordinate fallback", () => {
  const {observer, subject} = pair([{type: "scent", acuity: "imprecise", range: 30}]);
  observer.object.distanceTo = () => NaN;
  let senses = auditSenses(observer, subject);
  assert.equal(senses[0].inRange, null);
  let result = resolveStealth({...check, foilSenses: true, specialSenses: senses});
  assert.equal(result.status, "review"); assert.equal(result.degree, 2); assert.equal(result.state, "hidden");
  assert.equal(result.proposedState, "undetected");
  observer.object.distanceTo = () => 15; delete observer.actor.system.perception.senses[0].range;
  senses = auditSenses(observer, subject); assert.equal(senses[0].unlimited, false);
  assert.equal(resolveStealth({...check, foilSenses: true, specialSenses: senses}).status, "review");
  observer.object.distanceTo = () => {throw Error("Other scene");}; assert.equal(senseDistance(observer.object, subject.object), null);
});

test("prepared sense getters, added senses, and unlimited native range survive normalization", () => {
  const {observer, subject} = pair([{type: "scent", acuity: "vague", range: 5}]);
  const native = Object.defineProperties({}, {type: {get: () => "scent"}, acuity: {get: () => "precise"},
    range: {get: () => Infinity}, label: {get: () => "Prepared scent"}});
  observer.actor.perception = {senses: new Map([["scent", native]])};
  const senses = auditSenses(observer, subject);
  assert.equal(senses.length, 1); assert.equal(senses[0].acuity, "precise");
  assert.equal(senses[0].unlimited, true); assert.equal(senses[0].inRange, true);
  assert.equal(senses[0].label, "Prepared scent"); assert.match(formatSense(senses[0]), /unlimited range/);
});

test("Negate Aroma and incorporeal targets exclude scent, but merely owning the spell does not", () => {
  const {observer, subject} = pair([{type: "scent", acuity: "precise", range: 30}]);
  subject.actor.itemTypes.spell = [{slug: "negate-aroma"}];
  assert.equal(auditSenses(observer, subject)[0].applicable, true);
  subject.actor.itemTypes.effect.push({slug: "spell-effect-negate-aroma"});
  assert.equal(auditSenses(observer, subject)[0].applicable, false);
  assert.equal(resolveStealth({...check, specialSenses: auditSenses(observer, subject)}).status, "resolved");
  subject.actor.itemTypes.effect[0].isExpired = true;
  assert.equal(auditSenses(observer, subject)[0].applicable, true);
  subject.actor.system.traits.value = ["incorporeal"];
  assert.equal(auditSenses(observer, subject)[0].applicable, false);
});

test("deafness disables echolocation; life essence distinguishes constructs from living/undead", () => {
  const {observer, subject} = pair([{type: "echolocation", acuity: "imprecise", range: 40}, {type: "lifesense", acuity: "imprecise", range: 30}]);
  observer.actor.statuses = new Set(["deafened"]);
  assert.equal(auditSenses(observer, subject)[0].applicable, false);
  assert.equal(auditSenses(observer, subject)[0].acuity, "precise", "Native mandatory acuity overrides stale fallback data");
  for (const mode of ["living", "undead"]) {subject.actor.modeOfBeing = mode; assert.equal(auditSenses(observer, subject)[1].applicable, true);}
  subject.actor.modeOfBeing = "construct"; assert.equal(auditSenses(observer, subject)[1].applicable, false);
  delete subject.actor.modeOfBeing; assert.equal(auditSenses(observer, subject)[1].uncertain, true);
});

test("Foil Senses supplies precautions but not surface/water/counteract information", () => {
  const {observer, subject} = pair([{type: "tremorsense", acuity: "imprecise", range: 30}]);
  assert.equal(resolveStealth({...check, foilSenses: true, specialSenses: auditSenses(observer, subject)}).status, "review");
  let senses = auditSenses(observer, subject, {assumeEnvironment: true});
  assert.equal(resolveStealth({...check, foilSenses: true, specialSenses: senses}).status, "resolved");
  assert.equal(resolveStealth({...check, precautions: true, specialSenses: senses}).state, "undetected");
  observer.object.distanceTo = () => 31;
  assert.equal(resolveStealth({...check, specialSenses: auditSenses(observer, subject)}).status, "resolved", "No review for an out-of-range physical prerequisite");
  observer.actor.system.perception.senses = [{type: "truesight", range: 60}]; observer.object.distanceTo = () => 30;
  subject.actor.statuses = new Set(["invisible"]);
  senses = auditSenses(observer, subject, {assumeEnvironment: true});
  assert.equal(resolveStealth({...check, foilSenses: true, specialSenses: senses}).status, "review");
});

test("True Perception fallback uses 60 feet and does not duplicate prepared Truesight", () => {
  const {observer, subject} = pair([], 61); observer.actor.itemTypes.feat.push({slug: "true-perception"});
  let senses = auditSenses(observer, subject); assert.equal(senses.length, 1);
  assert.equal(senses[0].range, 60); assert.equal(senses[0].inRange, false);
  assert.equal(resolveStealth({...check, specialSenses: senses}).status, "resolved");
  observer.actor.system.perception.senses = [{type: "truesight", range: 120}];
  senses = auditSenses(observer, subject); assert.equal(senses.length, 1); assert.equal(senses[0].range, 120);
});

test("unknown custom senses and unknown acuities still require review with permissive GM settings", () => {
  const {observer, subject} = pair([{type: "custom-minds", range: 30, acuity: "precise"}]);
  assert.equal(resolveStealth({...check, foilSenses: true, specialSenses: auditSenses(observer, subject, {assumeEnvironment: true})}).status, "review");
  observer.actor.system.perception.senses = [{type: "scent", range: 30}];
  assert.equal(auditSenses(observer, subject)[0].acuity, null);
  assert.equal(resolveStealth({...check, foilSenses: true, specialSenses: auditSenses(observer, subject)}).status, "review");
});

test("Legendary Sneak waives cover requirements but does not supply special-sense precautions or allow an observed Sneak start", () => {
  const specialSenses = [{type: "scent", acuity: "precise", inRange: true}];
  assert.equal(resolveStealth({...check, action: "hide", cover: "none", legendarySneak: true, specialSenses}).status, "review");
  assert.equal(resolveStealth({...check, cover: "none", legendarySneak: true, specialSenses, foilSenses: true}).state, "undetected");
  assert.equal(resolveStealth({...check, previous: "observed", cover: "none", legendarySneak: true, specialSenses, foilSenses: true}).state, "observed");
});

test("Truesight does not bypass mundane walls or trigger counteract review when no magical obscuration is present", () => {
  const {observer, subject} = pair([{type: "truesight", range: 60}], 30);
  const senses = auditSenses(observer, subject);
  assert.equal(senses[0].applicable, false);
  assert.equal(resolveStealth({...check, specialSenses: senses}).status, "resolved");
  subject.actor.statuses = new Set(["invisible"]);
  const magical = auditSenses(observer, subject);
  assert.equal(magical[0].applicable, true);
  assert.equal(magical[0].requiresPrecautions, false);
  assert.equal(resolveStealth({...check, specialSenses: magical}).status, "review");
});

test('Truesight recognizes Disappearance effects before the native Invisible grant is prepared and never auto-counteracts', () => {
  const {observer, subject} = pair([{type: 'truesight', range: 60}], 30);
  subject.actor.itemTypes.effect.push({slug: 'kwm-disappearance'});
  const sense = auditSenses(observer, subject, {assumeEnvironment: true})[0];
  assert.equal(sense.applicable, true); assert.equal(sense.uncertain, true); assert.equal(sense.requiresPrecautions, false);
  assert.equal(resolveStealth({...check, specialSenses: [sense]}).status, 'review');
});


test('out-of-range echolocation performs no sound path query',()=>{
 const {observer,subject}=pair([{type:'echolocation',acuity:'precise',range:30}],31);
 observer.object.center={x:0,y:0};subject.object.center={x:100,y:0};observer.object.vision={origin:{x:0,y:0}};
 const prior=globalThis.CONFIG;globalThis.CONFIG={Canvas:{polygonBackends:{sound:{testCollision:()=>assert.fail('range must be checked first')}}}};
 try{assert.equal(auditSenses(observer,subject)[0].inRange,false);}finally{globalThis.CONFIG=prior;}
});


test('target-specific senses exclude incompatible minds and spirits without equating Bleed immunity with bloodlessness',()=>{
 const {observer,subject}=pair([{type:'thoughtsense',acuity:'vague',range:30},{type:'bloodsense',acuity:'imprecise',range:30},{type:'spiritsense',acuity:'precise',range:30}]);
 subject.actor.system.attributes={immunities:[{type:'mental'},{type:'bleed'}]};subject.actor.modeOfBeing='construct';
 const initial=auditSenses(observer,subject);assert.equal(initial[0].applicable,false);assert.equal(initial[1].uncertain,true);assert.equal(initial[2].applicable,false);
 subject.actor.system.attributes.immunities=[];subject.actor.modeOfBeing='undead';subject.actor.system.traits.value=['mindless'];
 const result=auditSenses(observer,subject);assert.equal(result[0].applicable,false);assert.equal(result[2].applicable,false);
});


test('native flying/hovering statuses exclude tremorsense even with assumed environmental requirements',()=>{
 const {observer,subject}=pair([{type:'tremorsense',acuity:'imprecise',range:30}]);const saved=globalThis.CONFIG;
 globalThis.CONFIG={specialStatusEffects:{FLY:'flying',HOVER:'hovering'}};
 try{subject.hasStatusEffect=status=>status==='flying';assert.equal(auditSenses(observer,subject,{assumeEnvironment:true})[0].applicable,false);}finally{globalThis.CONFIG=saved;}
});
