import {test} from 'node:test';
import assert from 'node:assert/strict';
import {doorConfig,configPatch,lockPreset} from '../scripts/doors/rules.mjs';
import {doorConfigHTML} from '../scripts/doors/config-ui.mjs';
import {doorSummary} from '../scripts/doors/detection.mjs';
import {doorActionsHTML,doorMenuHTML} from '../scripts/doors/presentation.mjs';
import {resolveStealth} from '../scripts/stealth-rules.mjs';

test('compact door editor exposes one DC and three typed drop zones, retains key generation and mixed values',()=>{
  const html=doorConfigHTML([doorConfig({secretDC:20}),doorConfig({secretDC:30})],2);
  assert.equal((html.match(/type="number"/g)??[]).length,1);
  assert.equal((html.match(/data-door-drop=/g)??[]).length,3);
  assert.match(html,/Mixed — unchanged/);assert.match(html,/data-generate-key/);
  for(const field of ['forceDC','trapDC','complexity','progress'])assert.ok(!html.includes(`data-door-field="${field}"`));
  assert.equal(configPatch({lockUuid:'Compendium.pf2e.equipment-srd.Item.JZXCTwoIWoGKjMX6'}).lockUuid,'Compendium.pf2e.equipment-srd.Item.JZXCTwoIWoGKjMX6');
  assert.throws(()=>configPatch({lockUuid:'javascript:bad'}));
  assert.deepEqual(lockPreset({system:{slug:'lock-good'}}),{lockDC:30,complexity:5});
});
test('door Seek reports use creature-style colored degrees and margins for all four outcomes',()=>{
  const html=doorSummary([0,1,2,3].map((degree,i)=>({name:i===0?'<trap>':'Door',total:[5,15,25,35][i],dc:20,degree,hazardUuid:i===0?'Actor.trap':undefined})));
  for(const label of ['Critical Failure','Failure','Critical Success','Success'])assert.ok(html.includes(label));
  assert.match(html,/by -15/);assert.match(html,/by \+15/);assert.match(html,/data-uuid="Actor.trap"/);
  assert.ok(!html.includes('<trap>'));assert.match(html,/not discovered/);assert.match(html,/— discovered/);
});
test('interaction menu renders only validated actions, escapes actor names and contains no private DCs',()=>{
  const html=doorMenuHTML({ds:2},{name:'<actor>'})+doorActionsHTML(['peek','pick','force']);
  assert.match(html,/&lt;actor&gt;/);assert.match(html,/Locked/);assert.match(html,/fa-hammer/);
  assert.ok(!html.includes('data-door-action="open"'));assert.ok(!html.includes('DC'));
});
test('Avoid Notice outcomes preserve per-observer awareness and special-sense ceilings',()=>{
  const base={action:'avoid-notice',total:25,dc:20,natural:10,cover:'standard'};
  for(const previous of ['observed','concealed','hidden','undetected'])assert.equal(resolveStealth({...base,previous}).state,'undetected');
  assert.equal(resolveStealth({...base,previous:'unnoticed'}).state,'unnoticed');
  assert.equal(resolveStealth({...base,total:15}).state,'hidden');assert.equal(resolveStealth({...base,total:5}).state,'observed');
  const specialSenses=[{type:'scent',acuity:'imprecise',inRange:true,applicable:true}];
  assert.equal(resolveStealth({...base,specialSenses}).state,'hidden');
  assert.equal(resolveStealth({...base,specialSenses,foilSenses:true}).state,'undetected');
});
import {installDoors} from '../scripts/doors/index.mjs';
import {MODULE_ID as ID} from '../scripts/settings.mjs';
test('authority validates dropped documents, preserves bulk differences and removes only the chosen assignment',async()=>{
  const gm={id:'gm',isGM:true},users=new Map([['gm',gm]]);users.activeGM=gm;
  globalThis.game={user:gm,users,settings:{get:()=>true},modules:new Map([[ID,{api:{}}]])};
  globalThis.Hooks={on(){},once(){}};
  class Control{async draw(){} _onMouseDown(){} _onRightDown(){}}
  class Backend{_testEdgeInclusion(){return true;}}
  globalThis.CONFIG={Canvas:{doorControlClass:Control,polygonBackends:{sight:Backend},detectionModes:{}}};
  const docs=new Map();const walls=['a','b'].map((id)=>({uuid:'Wall.'+id,documentName:'Wall',door:1,async update(patch){Object.assign(this,patch);}}));
  for(const doc of walls)docs.set(doc.uuid,doc);
  docs.set('Item.lock',{uuid:'Item.lock',documentName:'Item',system:{slug:'lock-good'}});
  docs.set('Item.bad',{uuid:'Item.bad',documentName:'Item',type:'equipment',system:{slug:'sword'}});
  docs.set('Actor.trap',{uuid:'Actor.trap',type:'hazard',system:{attributes:{stealth:{dc:24}},details:{disable:'@Check[thievery|dc:22]',isComplex:false}}});
  globalThis.fromUuid=async uuid=>docs.get(uuid);
  const {handle,store}=installDoors();store.records={'Wall.a':{config:{secretDC:20,lockDC:15,keys:['a']},revision:1},'Wall.b':{config:{secretDC:30,lockDC:25,keys:['b'],hazardUuid:'Actor.other',trapDC:30},revision:1}};
  store.page={ownership:{default:0},update:async()=>{}};
  const request=(op,extra={})=>handle({op,walls:walls.map(w=>w.uuid),...extra},gm);
  await assert.rejects(handle({op:'assign-lock',walls:['Wall.a'],item:'Item.lock'},{isGM:false}),/GM-only/);
  await assert.rejects(request('assign-lock',{item:'Item.bad'}),/validated lock/);
  await request('assign-lock',{item:'Item.lock'});assert.equal((await store.get(walls[0])).lockDC,30);assert.equal((await store.get(walls[1])).complexity,5);
  assert.equal((await store.get(walls[0])).secretDC,20);assert.equal((await store.get(walls[1])).secretDC,30);
  await request('assign-hazard',{item:'Actor.trap'});assert.equal((await store.get(walls[1])).trapDC,24);assert.deepEqual((await store.get(walls[1])).keys,['b']);
  assert.equal(walls[0][`flags.${ID}.doorPublic.trapDiscovered`],false);
  await store.patch([walls[1]],{lockUuid:'Item.other',lockDC:40});
  await request('clear-lock',{item:'Item.lock'});assert.equal((await store.get(walls[0])).lockUuid,'');assert.equal((await store.get(walls[1])).lockDC,40);
  await request('clear-hazard',{item:'Actor.trap'});assert.equal((await store.get(walls[0])).trapDC,null);
  await request('save',{patch:{secretDC:28}});assert.equal((await store.get(walls[1])).lockDC,40);assert.equal((await store.get(walls[0])).secretDC,28);
  for(const key of ['game','Hooks','CONFIG','fromUuid'])delete globalThis[key];
});
