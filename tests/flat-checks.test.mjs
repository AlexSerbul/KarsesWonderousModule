import {test} from "node:test";
import assert from "node:assert/strict";
import {targetingFlatDC, wrapAutomationsFlatHook, installFlatChecks, prepareTargetingFlat,postTargetingFlat} from "../scripts/flat-checks.mjs";
import {wrapMirrorMessage, wrapMirrorRoll, mirrorChanceCardHTML, mirrorResult} from "./fixtures/mirror-integration.mjs";
const ID = "multi-point-token-vision";
const actor = (feats = [], effects = [], conditions = []) => ({itemTypes: {feat: feats.map(slug => ({slug})), effect: effects.map(slug => ({slug}))},
  statuses: new Set(conditions), hasCondition: slug => conditions.includes(slug)});
function check({feats = [], effects = [], conditions = [], state = "hidden", options = [], distance = 15, item = {type: "weapon", isRanged: true}, domains = ["weapon-attack-roll"], target = actor(), ...rest} = {}) {
  return targetingFlatDC({actor: actor(feats, effects, conditions), target, distance,
    context: {item, domains, options: [`target:condition:${state}`, ...options], ...rest}});
}
for (const [name, feats, state, expected] of [
  ["Blind-Fight concealed", ["blind-fight"], "concealed", 0], ["Blind-Fight hidden", ["blind-fight"], "hidden", 5],
  ["Blind-Fight undetected retains targeting uncertainty", ["blind-fight"], "undetected", 11],
  ["Keen Eyes concealed", ["keen-eyes"], "concealed", 3], ["Keen Eyes hidden", ["keen-eyes"], "hidden", 9],
  ["Keen Eyes undetected", ["keen-eyes"], "undetected", 11],
  ["Liminal concealed", ["liminal-fetchling"], "concealed", 3], ["Liminal hidden is not reduced", ["liminal-fetchling"], "hidden", 11],
  ["Liminal undetected", ["liminal-fetchling"], "undetected", 9],
  ["Superior Sight hidden", ["superior-sight"], "hidden", 0], ["Superior Sight undetected", ["superior-sight"], "undetected", 0],
  ["best reduction does not stack", ["blind-fight", "keen-eyes", "liminal-fetchling"], "hidden", 5]
]) test(name, () => assert.equal(check({feats, state}).dc, expected));
test("Whisper Elf requires hearing and a sound-capable target", () => {
  assert.equal(check({feats: ["whisper-elf"]}).dc, 9);
  assert.equal(check({feats: ["whisper-elf"], conditions: ["deafened"]}).dc, 11);
  assert.equal(check({feats: ["whisper-elf"], options: ["target:inaudible"]}).dc, 11);
  assert.equal(check({feats: ["whisper-elf"], target: actor([], ["spell-effect-silence"])}).dc, 11);
});
test("Mist Child's higher base DC is retained before applying a qualifying fixed reduction", () => {
  const target = actor(["mist-child"]);
  assert.equal(check({target}).dc, 12);
  assert.equal(check({target, state: "concealed"}).dc, 6);
  assert.equal(check({target, feats: ["blind-fight"]}).dc, 5);
  assert.equal(check({target, state: "undetected"}).dc, 11);
});
test("active Sure Strike applies, but an expired effect or owning the spell does not", () => {
  assert.equal(check({effects: ["spell-effect-sure-strike"]}).dc, 0);
  assert.equal(check({feats: ["sure-strike"]}).dc, 11);
  const a = actor([], ["spell-effect-sure-strike"]); a.itemTypes.effect[0].isExpired = true;
  assert.equal(targetingFlatDC({actor: a, context: {options: ["target:condition:hidden"]}}).dc, 11);
});
for (const state of ["concealed", "hidden", "undetected", "unnoticed"]) test(`True Target applies only to its designated creature (${state})`, () => {
  const a = actor([], ["spell-effect-true-target"]);
  const benefit = a.itemTypes.effect[0];
  benefit.system = {rules: [{key: "TokenMark", slug: "true-target", uuid: "Scene.test.Token.marked"}]};
  const context = {options: [`target:condition:${state}`, "target:mark:true-target"], target: {token: {uuid: "Scene.test.Token.marked"}}};
  const result = targetingFlatDC({actor: a, context});
  assert.equal(result.dc, ["concealed", "hidden"].includes(state) ? 0 : 11);
  assert.equal(result.state, state, "waiving a check never discovers a creature");
  context.target.token.uuid = "Scene.test.Token.other";
  assert.equal(targetingFlatDC({actor: a, context}).dc, state === "concealed" ? 5 : 11, "stale mark options cannot override an explicit different token");
});
test("True Target requires an active effect, and accepts native contextual mark options", () => {
  const context = {options: ["target:condition:hidden", "target:mark:true-target"]};
  assert.equal(targetingFlatDC({actor: actor(), context}).dc, 11);
  const a = actor([], ["spell-effect-true-target"]);
  assert.equal(targetingFlatDC({actor: a, context}).dc, 0);
  a.itemTypes.effect[0].isExpired = true;
  assert.equal(targetingFlatDC({actor: a, context}).dc, 11);
});
for (const [id, mark] of [["fpGDAz2v5PG0zUSl", false], ["HuvucQ5nfpuVWNrw", true]])
  test(`native spell benefit survives renamed actor copies (${id}) but not consumed rules`, () => {
    const a = actor([], ["renamed-benefit"]), item = a.itemTypes.effect[0];
    item._stats = {compendiumSource: `Compendium.pf2e.spell-effects.Item.${id}`};
    const context = {options: ["target:condition:hidden", ...(mark ? ["target:mark:true-target"] : [])]};
    assert.equal(targetingFlatDC({actor: a, context}).dc, 0);
    item.rules = [{ignored: true}];
    assert.equal(targetingFlatDC({actor: a, context}).dc, 11);
  });
test("True Target's marked token is carried through the shared flat-check bridge without rolling dice", async () => {
  gameFixture(); globalThis.Roll = class {constructor() {assert.fail("waived checks do not roll dice");}};
  const a = actor([], ["spell-effect-true-target"]);
  a.itemTypes.effect[0].system = {rules: [{key: "TokenMark", slug: "true-target", uuid: "marked"}]};
  const live = {type: "attack-roll", outcome: "criticalSuccess", options: [], origin: {token: {actor: a}},
    target: {token: {actor: actor(), uuid: "marked"}}};
  const native = {options: {degreeOfSuccess: 3, damaging: true}};
  const result = await prepareTargetingFlat({flags: {pf2e: {context: {options: ["target:condition:hidden"]}}}}, live, native);
  assert.equal(result.snapshot.dc, 0); assert.equal(result.die, null);
  assert.equal(live.outcome, "criticalSuccess"); assert.equal(native.options.damaging, true);
});
test("Cat's Eye requires an active effect and measured 30-foot range", () => {
  assert.equal(check({effects: ["effect-cats-eye-elixir"], distance: 30}).dc, 5);
  assert.equal(check({effects: ["effect-cats-eye-elixir"], distance: 31}).dc, 11);
  assert.equal(check({effects: ["effect-cats-eye-elixir"], distance: null}).dc, 11);
  assert.equal(check({effects: ["effect-cats-eye-elixir"], state: "concealed"}).dc, 0);
});
test("Archer's Aim and Starlit Eyes require the applicable weapon/action/stance", () => {
  assert.equal(check({feats: ["archers-aim"]}).dc, 11);
  assert.equal(check({options: ["archers-aim"], domains: ["bow-group-attack-roll"]}).dc, 5);
  assert.equal(check({options: ["archers-aim"], domains: ["sword-group-attack-roll"]}).dc, 11);
  assert.equal(check({feats: ["starlit-eyes"]}).dc, 10);
  assert.equal(check({feats: ["starlit-eyes"], effects: ["stance-arcane-cascade"]}).dc, 9);
  assert.equal(check({feats: ["starlit-eyes"], item: {type: "weapon", isMelee: true}}).dc, 11);
});
test("PF2e 7 Starlit Eyes requires Arcane Cascade; PF2e 8 also has a weaker benefit outside stance", () => {
  const a = actor(["starlit-eyes"]), context = {item: {type: "weapon", isRanged: true}, options: ["target:condition:hidden"]};
  assert.equal(targetingFlatDC({actor: a, context, systemVersion: "7.12.2"}).dc, 11);
  assert.equal(targetingFlatDC({actor: a, context, systemVersion: "8.7.1"}).dc, 10);
  a.itemTypes.effect.push({slug: "stance-arcane-cascade"});
  assert.equal(targetingFlatDC({actor: a, context, systemVersion: "7.12.2"}).dc, 9);
});
test("weather/smoke/scent benefits require confirmation, and sound/sight remain separate", () => {
  assert.equal(check({feats: ["cloud-gazer"], state: "concealed"}).dc, 5);
  assert.equal(check({feats: ["cloud-gazer"], state: "concealed", options: ["kwm:concealment-only:fog"]}).dc, 0);
  assert.equal(check({feats: ["instinctive-strike"], item: {type: "weapon", isMelee: true}}).dc, 11);
  assert.equal(check({feats: ["instinctive-strike"], item: {type: "weapon", isMelee: true}, options: ["kwm:target-detected-by-scent"]}).dc, 0);
  assert.equal(check({conditions: ["blinded"], state: "observed"}).dc, 11);
  assert.equal(check({conditions: ["blinded"], feats: ["blind-fight"], state: "observed"}).dc, 5);
  assert.equal(check({conditions: ["blinded"], state: "observed", kwmStealthAttack: {targetState: "observed"}}).dc, 11,
    "a stored Observed state alone never substitutes for a precise sense");
  assert.equal(check({conditions: ["blinded"], state: "observed", kwmFlatNonvisual: true}).dc, 0,
    "confirmed precise nonvisual awareness is respected");
});
test("provider gets an isolated no-duplicate view, while unrelated work and the real context remain intact", () => {
  const message = {flags: {pf2e: {context: {type: "attack-roll", domains: ["attack-roll"]}}}, getFlag: () => ({resolved: true}),
    updateSource(value) {this.changed = value;}};
  let calls = 0;
  const wrapped = wrapAutomationsFlatHook(view => {calls++; assert.equal(view.flags.pf2e.context.domains, null); view.updateSource({unrelated: "kept"});});
  wrapped(message); assert.equal(calls, 1); assert.deepEqual(message.changed, {unrelated: "kept"});
  assert.deepEqual(message.flags.pf2e.context.domains, ["attack-roll"]);
});
test("rerolls clear inherited failure and never suppress the provider with a stale resolved flag", () => {
  gameFixture(); let cleanup;
  Hooks.on = (_hook, fn) => {cleanup = fn;}; installFlatChecks();
  const changes = [];
  const message = {flags: {pf2e: {context: {isReroll: true, domains: ["attack-roll"]}, flatCheck: {result: "fail"}}},
    getFlag: () => ({resolved: true}), updateSource: value => changes.push(value)};
  cleanup(message);
  assert.equal(changes[0][`flags.${ID}.targetingFlat.resolved`], false);
  assert.equal(changes[0]["flags.pf2e.flatCheck.result"], null);
  const provider = wrapAutomationsFlatHook(view => assert.equal(view, message));
  provider(message);
});
test("global flat check runs without Mirror Image, and failed flat check never requests an image roll", async () => {
  const a = actor(["blind-fight"]), target = actor([], [], ["hidden"]), created = [];
  target.itemTypes.effect.push({type: "effect", sourceId: "Compendium.pf2e.spell-effects.Item.0PO5mFRhh9HxGAtv", system: {badge: {type: "counter", value: 3}}});
  gameFixture(); let requests = 0;
  globalThis.Roll = class {async evaluate() {this.total = 4; return this;}};
  globalThis.ChatMessage = {create: async data => {created.push(data); return data;}};
  const original = async data => ({id: "attack", flags: data.flags});
  const messageWrapper = wrapMirrorMessage(original, {request: () => {requests++;}, postChance() {}});
  let finalOutcome;
  const native = wrapMirrorRoll(async (_check, context) => {
    context.outcome = "success";
    const result = await messageWrapper.call({total: 25, options: {degreeOfSuccess: 2, damaging: true}},
      {flags: {pf2e: {context: {...context}}}}, {});
    finalOutcome = context.outcome; return result;
  });
  const message = await native({}, {type: "attack-roll", options: ["target:condition:hidden"],
    origin: {token: {actor: a, uuid: "origin", object: {distanceTo: () => 15}}}, target: {token: {actor: target, uuid: "target", object: {}}}});
  assert.equal(message.flags[ID].targetingFlat.dc, 5); assert.equal(message.flags.pf2e.flatCheck.result, "fail");
  assert.equal(finalOutcome, "failure"); assert.equal(requests, 0); assert.equal(created.length, 1);
  assert.equal(target.itemTypes.effect[0].system.badge.value, 3);
});
function gameFixture() {
  globalThis.game = {settings: {get: () => true}, modules: new Map(), user: {id: "gm"}};
  globalThis.foundry = {utils: {randomID: () => "attempt"}};
  globalThis.CONST = {CHAT_MESSAGE_STYLES: {OTHER: 0}};
  globalThis.Hooks = {on() {}, once(_name, fn) {fn();}}; installFlatChecks();
}
test("flat-check reductions still run when the Mirror Image world setting is disabled", async () => {
  gameFixture(); game.settings.get = (_module, key) => key !== "mirrorImageEnabled";
  const a = actor(["blind-fight"]), target = actor([], [], ["concealed"]);
  const context = {type: "attack-roll", options: ["target:condition:concealed"], origin: {token: {actor: a, uuid: "origin"}}, target: {token: {actor: target, uuid: "target"}}};
  const wrapped = wrapMirrorRoll(async (_check, live) => {
    live.outcome = "success";
    return wrapMirrorMessage(async data => data, {request: () => assert.fail("Mirror Image disabled"), postChance() {}})
      .call({options: {}}, {flags: {pf2e: {context: {...live}}}}, {});
  });
  const result = await wrapped({}, context); assert.equal(result.flags[ID].targetingFlat.dc, 0);
  assert.equal(result.flags[ID].targetingFlat.die, null); assert.equal(result.flags.pf2e.context.outcome, "success");
});
test("global flat success precedes Mirror Image and the provider cannot create a duplicate", async () => {
  gameFixture(); const events = [];
  const a = actor(), target = actor([], [], ["hidden"]);
  target.itemTypes.effect.push({type: "effect", sourceId: "Compendium.pf2e.spell-effects.Item.0PO5mFRhh9HxGAtv", system: {badge: {type: "counter", value: 3}}});
  globalThis.Roll = class {async evaluate() {events.push("flat-roll"); this.total = 20; return this;}};
  globalThis.ChatMessage = {create: async () => {events.push("flat-card");}};
  const messageWrapper = wrapMirrorMessage(async data => {
    events.push("native-publish");
    const message = {id: "attack", flags: data.flags, getFlag: (namespace, key) => data.flags[namespace]?.[key]};
    wrapAutomationsFlatHook(view => {assert.equal(view.flags.pf2e.context.domains, null);})(message);
    return message;
  }, {request: async () => {events.push("mirror-roll"); return {...mirrorResult(3, "criticalSuccess", 4), chanceRoll: {formula: "1d4"}};},
    postChance: async () => {events.push("mirror-card");}});
  let finalOutcome;
  const native = wrapMirrorRoll(async (_check, context) => {
    context.outcome = "criticalSuccess";
    const message = await messageWrapper.call({total: 35, options: {degreeOfSuccess: 3, damaging: true}}, {flags: {pf2e: {context: {...context}}}}, {});
    finalOutcome = context.outcome; return message;
  });
  await native({}, {type: "attack-roll", domains: ["attack-roll"], options: ["target:condition:hidden"],
    origin: {token: {actor: a, uuid: "origin"}}, target: {token: {actor: target, uuid: "target"}}});
  assert.deepEqual(events, ["flat-roll", "mirror-roll", "native-publish", "flat-card", "mirror-card"]);
  assert.equal(finalOutcome, "success");
});
test("Mirror Image's compact card follows Automations layout without a formula, transition or long banner", () => {
  const html = mirrorChanceCardHTML({imageHit: true, die: 4, realMaximum: 1});
  assert.match(html, /background:green.*>4<\/h4>/s); assert.match(html, />IMAGE HIT<\/h4>/);
  assert.equal(html.includes("CRITICAL REDUCED"), false); assert.equal(html.includes("dice-formula"), false);
  assert.equal(html.includes("kwm-mirror-transition"), false);
});
test('an Undetected or Unnoticed flat check never forces the associated Strike into a GM whisper',()=>{
 gameFixture();let privacy;Hooks.on=(_name,fn)=>{privacy=fn;};installFlatChecks();let changes=0;privacy({flags:{pf2e:{context:{}}},getFlag:()=>({secret:true,resolved:true,failed:false}),updateSource:()=>{changes++;}});assert.equal(changes,0);
});

test("confirmed precise nonvisual awareness while Blinded suppresses a provider's incorrect extra Hidden roll", async () => {
  gameFixture(); const a = actor([], [], ["blinded"]), target = actor();
  a.system = {perception: {senses: [{type: "scent", acuity: "precise", range: 30}]}};
  const live = {type: "attack-roll", outcome: "success", kwmStealthAttack: {targetState: "observed"},
    origin: {token: {actor: a, object: {distanceTo: () => 15}}}, target: {token: {actor: target, object: {}}}};
  const prepared = await prepareTargetingFlat({flags: {pf2e: {context: {type: "attack-roll", outcome: "success"}}}}, live, {options: {}});
  assert.equal(prepared.snapshot.dc, 0); assert.equal(prepared.snapshot.resolved, true); assert.equal(prepared.die, null);
});

test('failed targeting flat checks render the final Miss instead of retaining the original critical hit',()=>{
  gameFixture();const hooks=new Map();Hooks.on=(name,fn)=>hooks.set(name,fn);installFlatChecks();
  const result={failed:true,originalOutcome:'criticalSuccess',outcome:'failure',margin:12};
  const message={flags:{pf2e:{context:{}}},getFlag:(_id,key)=>key==='targetingFlat'?result:null};
  const degree={innerHTML:'Critical Hit'},root={querySelector:selector=>selector==='.target-dc-result .degree-of-success'?degree:null};
  hooks.get('renderChatMessageHTML')(message,root);
  assert.match(degree.innerHTML,/<s>.*Critical Hit/s);assert.match(degree.innerHTML,/failure.*Miss/s);
  message.flags.pf2e.context.isReroll=true;degree.innerHTML='Native reroll';hooks.get('renderChatMessageHTML')(message,root);assert.equal(degree.innerHTML,'Native reroll');
});
test('observer-specific Concealed overrides native global Invisible/Hidden options without changing the global conditions',()=>{const target=actor([],['kwm-disappearance'],['invisible','hidden']);const result=targetingFlatDC({actor:actor([],['spell-effect-see-the-unseen']),target,context:{kwmStealthAttack:{targetState:'concealed'},options:['target:condition:invisible','target:condition:hidden']}});assert.equal(result.state,'concealed');assert.equal(result.dc,5);assert.ok(target.hasCondition('invisible'));assert.ok(target.hasCondition('hidden'));assert.equal(targetingFlatDC({actor:actor(),target,context:{kwmStealthAttack:{targetState:'hidden'}}}).dc,11);assert.equal(targetingFlatDC({actor:actor([],[],['blinded']),target,context:{kwmStealthAttack:{targetState:'concealed'}}}).dc,11);});
for(const version of ['1.3.11','1.4.13'])test('See the Unseen + Disappearance produces one Concealed DC5 check through reviewed provider '+version,async()=>{
 const target=actor([],['kwm-disappearance'],['invisible','hidden']),attacker=actor([],['spell-effect-see-the-unseen']);let wrapped,unrelated=0,duplicates=0,rolls=0;
 const provider={listen(message){unrelated++;if(message.flags.pf2e.context.domains&&message.target.actor.hasCondition('invisible'))duplicates++;}};
 function preCreateChatMessage(message){provider.listen(message);}
 globalThis.game={settings:{get:()=>true},modules:new Map([['pf2e-automations',{active:true,version}]]),user:{isGM:true}};globalThis.Hooks={events:{preCreateChatMessage:[{id:42,fn:preCreateChatMessage}]},off:(_name,id)=>assert.equal(id,42),on(name,fn){if(name==='preCreateChatMessage')wrapped=fn;},once:(_name,fn)=>fn()};globalThis.Roll=class{async evaluate(){rolls++;this.total=20;return this;}};installFlatChecks();
 const live={type:'attack-roll',outcome:'success',options:new Set(['target:condition:invisible','target:condition:hidden']),origin:{token:{actor:attacker,object:{distanceTo:()=>10}}},target:{token:{actor:target,object:{}}}};
 const context={type:'attack-roll',outcome:'success',options:['target:condition:concealed'],domains:['attack-roll'],kwmStealthAttack:{targetState:'concealed'}};
 const prepared=await prepareTargetingFlat({flags:{pf2e:{context}}},live,{options:{}});assert.equal(prepared.snapshot.state,'concealed');assert.equal(prepared.snapshot.dc,5);assert.equal(rolls,1);
 const message={flags:prepared.data.flags,target:{actor:target},getFlag:(ns,key)=>prepared.data.flags[ns]?.[key]};wrapped(message);assert.equal(unrelated,1);assert.equal(duplicates,0);assert.deepEqual(message.flags.pf2e.context.domains,['attack-roll']);assert.ok(target.hasCondition('invisible'));
});
for(const state of ['concealed','hidden','undetected','unnoticed'])for(const die of [1,20])test(state+' flat check '+(die===20?'success':'failure')+' is public, and only failure changes the Strike outcome',async()=>{
 gameFixture();const cards=[];globalThis.Roll=class{async evaluate(){this.total=die;return this;}};globalThis.ChatMessage={create:async(data,options)=>{cards.push({data,options});}};
 const a=actor(),target=actor(),live={type:'attack-roll',outcome:'criticalSuccess',options:['target:condition:'+state],origin:{token:{actor:a,object:{distanceTo:()=>10}}},target:{token:{actor:target,object:{}}}},native={options:{degreeOfSuccess:3,damaging:true}};
 const data={flags:{pf2e:{context:{type:'attack-roll',outcome:'criticalSuccess'}}}};const result=await prepareTargetingFlat(data,live,native);assert.equal(result.snapshot.secret,false);if(die===20){assert.equal(result.snapshot.failed,false);assert.equal(live.outcome,'criticalSuccess');assert.equal(native.options.degreeOfSuccess,3);assert.equal(native.options.damaging,true);assert.equal(result.data.flags.pf2e.flatCheck?.result,undefined);}else{assert.equal(live.outcome,'failure');assert.equal(native.options.damaging,false);}
 await postTargetingFlat(result,{id:'strike',blind:true,whisper:['gm']},{});assert.equal(cards.length,1);assert.equal(cards[0].data.blind,false);assert.deepEqual(cards[0].data.whisper,[]);assert.equal(cards[0].options.rollMode,'publicroll');assert.match(cards[0].data.content,die===20?/SUCCESS/:/FAILURE/);
});
