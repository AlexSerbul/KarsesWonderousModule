import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {customContentPlan,importDragonPatronForm,installCustomContent} from '../scripts/custom-content.mjs';
const ID='multi-point-token-vision';
const bundle=JSON.parse(await readFile(new URL('../content/dragon-patron-form.json',import.meta.url),'utf8'));

test('Dragon Patron Form preserves base scaling and restricts both text and native picker to nine occult dragons',()=>{
  const spell=bundle.items.find(item=>item.data.type==='spell').data;
  assert.equal(spell.name,'Dragon Patron Form');assert.equal(spell.system.level.value,6);
  const forms=['conspirator','despair','mocking','omen','sage','sovereign','umbral','vizier','whisper'];
  for(const {data} of bundle.items.filter(item=>item.data.type==='effect')){
    assert.ok(data.system.rules.some(rule=>rule.key==='RollOption'&&rule.domain==='all'&&rule.option==='self:effect:dragon-form'));
    assert.doesNotMatch(JSON.stringify(data),/flags\.system\./);
    const choices=data.system.rules.find(rule=>rule.key==='ChoiceSet').choices;
    assert.deepEqual(choices.map(choice=>choice.value.dragonType),forms);assert.ok(choices.every(choice=>choice.value.tradition==='occult'));
    assert.equal(choices.find(choice=>choice.value.dragonType==='despair').value.saveType,'will');
    const brackets=data.system.rules.find(rule=>rule.key==='BattleForm').brackets;
    assert.deepEqual(brackets.map(rule=>[rule.start,rule.value.strikes.jaws.modifier,rule.value.strikes.jaws.damage.modifier]),[[6,22,6],[8,28,12],[10,34,18]]);
    assert.equal(brackets[2].value.skills.athletics.modifier,36);assert.equal(brackets[2].value.tempHP,30);
    assert.equal(brackets[2].value.armorClass.modifier,'25 + @actor.level');
    const flight=data.system.rules.filter(rule=>rule.key==='FlatModifier'&&rule.selector==='fly-speed');
    assert.equal(flight.length,1);assert.equal(flight[0].type,'status');assert.equal(flight[0].value,'match(when(gte(@item.level, 10), 40), when(gte(@item.level, 8), 20))');
    assert.equal(data.system.rules.find(rule=>rule.key==='BattleForm').overrides.speeds.fly,100);
    assert.deepEqual(data.system.rules.filter(rule=>rule.key==='DamageAlteration'&&rule.property==='dice-number').map(rule=>rule.value),[4,4]);
  }
  assert.equal((spell.system.description.value.match(/<td>Occult<\/td>/g)??[]).length,9);
  assert.doesNotMatch(spell.system.description.value,/<td>(Arcane|Divine|Primal)<\/td>/);
});

test('custom content plans resolve every native link and grant, preserve edits and repair deleted helpers with reserved IDs',()=>{
  let index=0;const random=()=>String(++index).padStart(16,'0');
  const first=customContentPlan(bundle,[],random);assert.equal(first.documents.length,5);
  assert.ok(!JSON.stringify(first.documents).includes('@KWM['));
  const effect=first.documents.find(item=>item.type==='effect');
  assert.equal(effect.system.rules.find(rule=>rule.key==='GrantItem').uuid,'Item.'+first.ids['dragon-patron-form-breath']);
  const existing=structuredClone(first.documents);existing[0].name='My edited spell';
  assert.equal(customContentPlan(bundle,existing,random).documents.length,0);assert.equal(existing[0].name,'My edited spell');
  const missing=existing.filter(item=>item._id!==first.ids['dragon-patron-form-breath']);
  const repaired=customContentPlan(bundle,missing,random);assert.equal(repaired.documents.length,1);assert.equal(repaired.documents[0]._id,first.ids['dragon-patron-form-breath']);
});

test('GM custom-content import creates one native item folder and linked documents; repeated imports do not overwrite',async()=>{
  const items=new Map(),folders=[],created=[];let index=0;
  globalThis.game={user:{isGM:true},items,folders};
  globalThis.foundry={utils:{randomID:()=>String(++index).padStart(16,'0')}};
  const savedFetch=globalThis.fetch;globalThis.fetch=async()=>({ok:true,json:async()=>structuredClone(bundle)});
  globalThis.Folder={create:async data=>{const folder={...data,id:'folder'};folders.push(folder);return folder;}};
  globalThis.Item={createDocuments:async(data,options)=>{assert.equal(options.keepId,true);created.push(...data);for(const doc of data)items.set(doc._id,{...doc,id:doc._id});}};
  globalThis.ui={notifications:{info(){}}};
  try {
    const spell=await importDragonPatronForm();assert.equal(spell.name,'Dragon Patron Form');assert.equal(created.length,5);assert.equal(folders.length,1);
    await importDragonPatronForm();assert.equal(created.length,5);assert.equal(folders.length,1);
    game.user.isGM=false;assert.throws(()=>importDragonPatronForm(),/Only a GM/);
  } finally {globalThis.fetch=savedFetch;for(const key of ['game','foundry','Folder','Item','ui'])delete globalThis[key];}
});

test('custom-content menu uses native GM-restricted settings and exposes an import API',()=>{
  let menu;
  globalThis.foundry={applications:{api:{DialogV2:class{}}}};
  globalThis.game={settings:{registerMenu:(_id,_key,data)=>{menu=data;}},modules:new Map([[ID,{api:{}}]])};
  installCustomContent();assert.equal(menu.restricted,true);assert.equal(typeof game.modules.get(ID).api.importDragonPatronForm,'function');
  delete globalThis.foundry;delete globalThis.game;
});
