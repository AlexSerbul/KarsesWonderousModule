import {test} from "node:test";
import assert from "node:assert/strict";
import {installExplorationCompatibility,deduplicateSearchEffects,ensureActivityEffect} from "../scripts/exploration-compatibility.mjs";
const ID = "multi-point-token-vision";
function fixture() {
  const hooks = new Map(), rolls = [], searches = [], deleted = [];
  const actor = {uuid: "Actor.pc", system: {exploration: []}, itemTypes: {effect: []}, items: new Map(),
    getStatistic: () => ({check: {roll: options => {rolls.push(options); return "native roll";}}}),
    deleteEmbeddedDocuments: (_type, ids) => {deleted.push(...ids);}};
  const token = {actor, id: "pc"};
  globalThis.game = {user: {id: "gm", isGM: true}, users: {activeGM: {id: "gm"}}, actors: [actor],
    settings: {get: () => true}, modules: new Map([["pf2e-automations", {active: true, version: "1.4.13"}], [ID, {api: {rollSearch: t => searches.push(t)}}]])};
  globalThis.canvas = {scene: {tokens: [token]}, tokens: {controlled: [{document: token}]}};
  globalThis.ui = {notifications: {warn: message => {throw Error(message);}}};
  globalThis.Hooks = {on(name, fn) {hooks.set(name, fn);}, once(name, fn) {hooks.set(name, fn);}};
  const effect = (slug, id = slug) => ({id, type: "effect", parent: actor, actor, flags: {}, _stats: {compendiumSource: "Compendium.pf2e-automations.effects.Item." + id},
    system: {slug, rules: [{key: "ActiveEffectLike", path: "system.attributes.speed.value"}]},
    get sourceId() {return this._stats.compendiumSource;},
    getFlag(scope, key) {return this.flags[scope]?.[key];},
    updateSource(data) {for (const [path, value] of Object.entries(data)) {const keys = path.split("."); let obj = this; for (const key of keys.slice(0, -1)) obj = obj[key] ??= {}; obj[keys.at(-1)] = value;}},
    async update(data) {this.updateSource(data);}});
  installExplorationCompatibility(); return {hooks, rolls, searches, deleted, actor, token, effect};
}
test("new Avoid Notice/Search markers roll blind exactly once; adding the second activity never rerolls the first", async () => {
  const f = fixture(), avoid = f.effect("action-effect-avoid-notice"), search = f.effect("action-effect-search");
  const originalRules = avoid.system.rules;
  f.hooks.get("preCreateItem")(avoid); f.actor.itemTypes.effect.push(avoid);
  assert.equal(avoid.system.slug, "kwm-activity-avoid-notice"); assert.equal(avoid.sourceId, null);
  assert.equal(avoid.system.rules, originalRules); assert.match(avoid.getFlag(ID, "explorationSource"), /pf2e-automations/);
  await f.hooks.get("createItem")(avoid, {}, "gm");
  assert.equal(f.rolls.length, 1); assert.equal(f.rolls[0].rollMode, "blindroll"); assert.equal(f.rolls[0].messageMode, "blind");
  assert.deepEqual(f.rolls[0].extraRollOptions, ["action:avoid-notice"]);
  assert.equal(f.hooks.get("preCreateItem")(f.effect("action-effect-avoid-notice")), false);
  f.hooks.get("preCreateItem")(search); f.actor.itemTypes.effect.push(search);
  await f.hooks.get("createItem")(search, {}, "gm");
  assert.deepEqual(f.searches, [f.token]); assert.equal(f.rolls.length, 1);
  assert.equal(f.hooks.get("preCreateItem")(f.effect("action-effect-search")), false);
  await f.hooks.get("createItem")(search, {}, "other-client"); assert.equal(f.searches.length, 1);
});
test("existing activity markers are adopted on reload without rolling; deactivation cleans only the removed marker", async () => {
  const f = fixture(), avoid = f.effect("action-effect-avoid-notice"), search = f.effect("action-effect-search");
  f.actor.itemTypes.effect.push(avoid, search); await f.hooks.get("ready")();
  assert.equal(f.rolls.length, 0); assert.equal(f.searches.length, 0); assert.equal(avoid.sourceId, null);
  f.actor.items.set("avoid-action", {slug: "avoid-notice"}); f.actor.system.exploration = ["avoid-action"];
  await f.hooks.get("updateActor")(f.actor, {"system.exploration": ["avoid-action"]}, {}, "gm");
  assert.deepEqual(f.deleted, [search.id]); assert.equal(f.rolls.length, 1, "native activation without a cached check starts the selected activity");
});
test("Scout duplicates from the same origin are rejected; other origins and unrelated effects remain native", () => {
  const f = fixture(), scout = f.effect("scout"); scout._stats.compendiumSource = "Compendium.pf2e.other-effects.Item.EMqGwUi3VMhCjTlF";
  scout.system.context = {origin: {actor: "Actor.scout"}}; f.actor.itemTypes.effect.push(scout);
  const duplicate = f.effect("scout"); duplicate._stats.compendiumSource = scout.sourceId; duplicate.system.context = scout.system.context;
  assert.equal(f.hooks.get("preCreateItem")(duplicate), false);
  duplicate.system.context = {origin: {actor: "Actor.other"}}; assert.equal(f.hooks.get("preCreateItem")(duplicate), undefined);
  const homebrew = f.effect("action-effect-avoid-notice"); homebrew._stats.compendiumSource = "Compendium.custom.effects.Item.homebrew";
  f.hooks.get("preCreateItem")(homebrew); assert.equal(homebrew.system.slug, "action-effect-avoid-notice");
});

test("deleting an activity effect deactivates only that activity and reveals Avoid Notice without rerolling", async () => {
  const f = fixture(), effect = f.effect("action-effect-avoid-notice");
  f.hooks.get("preCreateItem")(effect);
  f.actor.items.set("avoid", {slug: "avoid-notice"}); f.actor.items.set("scout", {slug: "scout"});
  f.actor.items.set("search", {slug: "search"}); f.actor.system.exploration = ["avoid", "scout", "search"];
  f.actor.update = async change => {f.actor.system.exploration = change["system.exploration"];};
  f.token.getFlag = () => ({activity: "avoid-notice", phase: "exploration"});
  const revealed = []; game.modules.get(ID).api.reveal = async token => revealed.push(token);
  await f.hooks.get("deleteItem")(effect, {}, "gm");
  assert.deepEqual(f.actor.system.exploration, ["scout", "search"]); assert.deepEqual(revealed, [f.token]);
  assert.equal(f.rolls.length, 0); assert.equal(f.searches.length, 0);
});
test("bookkeeping removal does not deactivate an active exploration activity", async () => {
  const f = fixture(), effect = f.effect("action-effect-avoid-notice"); f.hooks.get("preCreateItem")(effect);
  f.actor.system.exploration = ["avoid"]; f.actor.items.set("avoid", {slug: "avoid-notice"});
  f.actor.update = () => {throw Error("bookkeeping must not stop the activity");};
  await f.hooks.get("deleteItem")(effect, {kwmExplorationPreserve: true}, "gm");
  assert.deepEqual(f.actor.system.exploration, ["avoid"]);
});

test('internally created Search marker never generates another activity roll and deduplicates provider emissions',async()=>{
  const f=fixture(),effect=f.effect('action-effect-search');f.hooks.get('preCreateItem')(effect);f.actor.itemTypes.effect.push(effect);
  await f.hooks.get('createItem')(effect,{kwmSearchInternal:true},'gm');assert.equal(f.searches.length,0);
  const duplicate=f.effect('action-effect-search');duplicate.system.context={origin:{actor:'Actor.pc'}};
  assert.equal(f.hooks.get('preCreateItem')(duplicate),false);
});

for(const source of ['EMqGwUi3VMhCjTlF','la8rWwUtReElgTS6','U7tuKcRePhSu2C2P'])test('removing own Scout effect '+source+' deactivates only Scout on the native sheet',async()=>{
  const f=fixture(),item=f.effect('scout');item._stats.compendiumSource='Compendium.pf2e.other-effects.Item.'+source;
  item.system.context={origin:{actor:f.actor.uuid}};
  f.actor.items.set('scout',{slug:'scout'});f.actor.items.set('search',{slug:'search'});f.actor.system.exploration=['scout','search'];
  f.actor.update=async change=>{f.actor.system.exploration=change['system.exploration'];};
  await f.hooks.get('deleteItem')(item,{},'gm');assert.deepEqual(f.actor.system.exploration,['search']);assert.equal(f.rolls.length,0);
});
test('a Scout buff granted by someone else never deactivates the recipient’s own Scout activity',async()=>{
  const f=fixture(),item=f.effect('scout');item._stats.compendiumSource='Compendium.pf2e.other-effects.Item.EMqGwUi3VMhCjTlF';
  item.system.context={origin:{actor:'Actor.other'}};f.actor.system.exploration=['scout'];f.actor.items.set('scout',{slug:'scout'});
  f.actor.update=()=>assert.fail('do not deactivate another source');await f.hooks.get('deleteItem')(item,{},'gm');
  assert.deepEqual(f.actor.system.exploration,['scout']);
});
test('native sheet activity buttons work without PF2e Automations installed and keep Blind GM defaults',async()=>{
  const f=fixture();game.modules.delete('pf2e-automations');game.user={id:'player',isGM:false};f.actor.isOwner=true;f.actor.items.set('avoid',{slug:'avoid-notice'});f.actor.system.exploration=['avoid'];
  await f.hooks.get('updateActor')(f.actor,{'system.exploration':['avoid']},{},'player');
  assert.equal(f.rolls.length,1);assert.equal(f.rolls[0].rollMode,'blindroll');assert.equal(f.rolls[0].messageMode,'blind');
});

test('duplicate Search effects are consolidated without deactivating Search or deleting unrelated effects',async()=>{
 const f=fixture(),first=f.effect('action-effect-search','first'),second=f.effect('action-effect-search','second'),other=f.effect('other','other');
 f.actor.itemTypes.effect=[first,second,other];let flags;
 f.actor.deleteEmbeddedDocuments=async(_type,ids,options)=>{flags=options;f.actor.itemTypes.effect=f.actor.itemTypes.effect.filter(i=>!ids.includes(i.id));};
 assert.equal(await deduplicateSearchEffects(f.actor),first);
 assert.deepEqual(f.actor.itemTypes.effect,[first,other]);assert.equal(flags.kwmExplorationPreserve,true);
});

test('only the activating owner receives the native activity prompt; the GM does not roll for a player',async()=>{
 const f=fixture();f.actor.isOwner=true;f.actor.items.set('avoid',{slug:'avoid-notice'});f.actor.system.exploration=['avoid'];
 await f.hooks.get('updateActor')(f.actor,{'system.exploration':['avoid']},{},'player');assert.equal(f.rolls.length,0,'GM ignores player-authored activation');
 game.user={id:'player',isGM:false};
 await f.hooks.get('updateActor')(f.actor,{'system.exploration':['avoid']},{},'player');assert.equal(f.rolls.length,1);
 assert.equal(f.rolls[0].skipDialog,false);assert.equal(f.rolls[0].rollMode,'blindroll');assert.equal(f.rolls[0].messageMode,'blind');
});

test('provider activity markers are rejected before creation while the sheet activity is module-managed',()=>{
 const f=fixture();
 for(const action of ['search','avoid-notice']){
 f.actor.items.set(action,{slug:action});f.actor.system.exploration=[action];
 assert.equal(f.hooks.get('preCreateItem')(f.effect('action-effect-'+action)),false,'no duplicate marker is created, even before the own marker arrives');
 }
});

test('removing a combined Avoid Notice effect deactivates the sheet activity even after combat conversion',async()=>{
 const f=fixture(),item=f.effect('kwm-activity-avoid-notice');
 item.flags[ID]={stealthToken:'Token.pc'};f.token.getFlag=()=>({activity:'avoid-notice',phase:'combat'});
 globalThis.fromUuidSync=()=>f.token;f.actor.system.exploration=['avoid'];f.actor.items.set('avoid',{slug:'avoid-notice'});
 f.actor.update=async change=>{if(change['system.exploration'])f.actor.system.exploration=change['system.exploration'];};
 await f.hooks.get('deleteItem')(item,{},'gm');assert.deepEqual(f.actor.system.exploration,[]);
});

test('reactivation rejects provider copies of already-adopted Search and Avoid Notice, not only native slugs',()=>{
 const f=fixture();for(const action of ['search','avoid-notice']){
 f.actor.items.set(action,{slug:action});f.actor.system.exploration=[action];
 const copy=f.effect('kwm-activity-'+action,'cached-copy');copy.flags[ID]={explorationActivity:action,report:'obsolete'};
 assert.equal(f.hooks.get('preCreateItem')(copy,{},{}),false);
 }
});

test('provider reroll cleanup preserves canonical activity markers but retains unrelated cleanup',()=>{
 const f=fixture(),marker=f.effect('kwm-activity-search','marker'),other=f.effect('unrelated','other');marker.flags[ID]={explorationActivity:'search'};
 f.actor.items.set('marker',marker);f.actor.items.set('other',other);let changes;
 const message={actor:f.actor,flags:{pf2e:{context:{isReroll:true},'pf2e-automations':{addedItems:['marker','other']}}},updateSource:data=>{changes=data;}};
 f.hooks.get('preCreateChatMessage')(message);assert.deepEqual(changes['flags.pf2e.pf2e-automations.addedItems'],['other']);
});

test('adopted exploration markers discard inherited formula badges, preserving rules and the active activity',async()=>{
 const f=fixture(),marker=f.effect('kwm-activity-search','marker');marker.flags[ID]={explorationActivity:'search'};marker.system.badge={type:'formula',value:'1d20'};f.actor.itemTypes.effect=[marker];f.actor.itemTypes.action=[{id:'search-action',system:{slug:'search'}}];f.actor.system.exploration=['search-action'];const rules=marker.system.rules;await ensureActivityEffect(f.actor,'search');assert.equal(marker.system.badge,null);assert.equal(marker.system.rules,rules);assert.deepEqual(f.actor.system.exploration,['search-action']);
});
