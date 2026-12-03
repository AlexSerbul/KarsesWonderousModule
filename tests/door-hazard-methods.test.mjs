import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hazardDisableMethods,hazardPreset} from '../scripts/doors/traps.mjs';
import {nativeDoorRoll,wrapDoorRoll} from '../scripts/doors/platform.mjs';
import {doorConfig} from '../scripts/doors/rules.mjs';
import {promptDoorRoll,doorCheckHTML,recordDoorCheck} from '../scripts/doors/presentation.mjs';
import {connectSecretDoorStore,discoverSecretDoors,doorSummary} from '../scripts/doors/detection.mjs';
const ID='multi-point-token-vision';
const hazard=()=>({name:'Plummeting Doom',uuid:'Actor.haunt',type:'hazard',system:{attributes:{stealth:{dc:40}},details:{isComplex:false,disable:'<p>@Check[athletics|dc:40|name:Push Spirits Back] (trained) or @Check[religion|dc:40|name:Seal Spirits] (expert)</p>'}}});
test('Plummeting Doom exposes Athletics/Religion DC 40, not a fabricated Thievery check',()=>{
  const methods=hazardDisableMethods(hazard());
  assert.deepEqual(methods.map(({skill,dc,minRank})=>({skill,dc,minRank})),[{skill:'athletics',dc:40,minRank:1},{skill:'religion',dc:40,minRank:2}]);
  assert.equal(hazardPreset(hazard()).patch.disableDC,40);
  const custom=hazard();custom.system.details.disable='<p>@Check[type:thievery|dc:22] (expert)</p>';
  assert.equal(hazardDisableMethods(custom)[0].minRank,2);
});
test('linked hazard methods use native contextual skills, private DC and native degree; invalid methods never roll',async()=>{
  const h=hazard(),calls=[],token={uuid:'Token.pc',actor:{uuid:'Actor.pc',getStatistic:skill=>({rank:skill==='religion'?1:2,check:{roll:async args=>{calls.push({skill,args});return{total:45,degreeOfSuccess:2};}}})}};
  globalThis.game={pf2e:{actions:new Map()}};globalThis.fromUuid=async()=>h;
  const config=doorConfig({hazardUuid:h.uuid,trapDC:40,disableDC:null});
  await assert.rejects(nativeDoorRoll('disable',token,{uuid:'Wall.door'},config,{id:'player'}),/Choose one/);assert.equal(calls.length,0);
  await assert.rejects(nativeDoorRoll('disable',token,{},config,{},'made-up'),/Choose one/);
  await assert.rejects(nativeDoorRoll('disable',token,{},config,{},'1:religion'),/proficiency/);assert.equal(calls.length,0);
  const result=await nativeDoorRoll('disable',token,{uuid:'Wall.door'},config,{id:'player'},'0:athletics');
  assert.equal(result.degree,2);assert.equal(result.disableDC,40);assert.equal(calls[0].skill,'athletics');
  assert.equal(calls[0].args.target,h);assert.deepEqual(calls[0].args.dc,{value:40,visible:false});assert.equal(calls[0].args.messageMode,'public');
  assert.equal(calls[0].args.skipDialog,false);
  assert.ok(!calls[0].args.extraRollOptions.includes('action:disable-a-device'),'alternative skill keeps its own native context');
  for(const key of ['game','fromUuid'])delete globalThis[key];
});
test('every rolling door action prompts first; cancel stays cancelled and skill options do not expose DCs',async()=>{
  globalThis.game={};let dialog;
  globalThis.foundry={applications:{api:{DialogV2:{wait:async data=>{dialog=data;return 'cancel';}}}}};
  for(const action of ['peek','pick','force','disable']){assert.equal(await promptDoorRoll(action,{name:'PC'},hazardDisableMethods(hazard()).map(({id,skill,minRank})=>({id,skill,minRank}))),null);assert.equal(dialog.buttons[0].label,'Roll');assert.ok(!dialog.content.includes('40'));}
  foundry.applications.api.DialogV2.wait=async data=>data.buttons[0].callback(null,null,{element:{querySelector:()=>({value:'1:religion'})}});
  assert.deepEqual(await promptDoorRoll('disable',{name:'PC'},[{id:'1:religion',skill:'religion',minRank:2}]),{method:'1:religion'});
  delete globalThis.game;delete globalThis.foundry;
});
test('failed Seek lists an undiscovered and a previously discovered active trap without erasing its marker',async()=>{
  const scene={id:'scene',walls:[]},seeker={parent:scene,actor:{perception:{hasVision:true}},object:{center:{x:0,y:50},vision:{los:{contains:()=>true}}}};
  let updates=0;const wall={uuid:'Wall.trap',door:1,c:[50,0,50,100],parent:scene,flags:{},update:async()=>{updates++;}};scene.walls.push(wall);
  globalThis.game={user:{isGM:true},settings:{get:()=>true}};globalThis.canvas={dimensions:{maxR:1000}};globalThis.fromUuid=async()=>hazard();
  connectSecretDoorStore({get:async()=>({trapDC:40,hazardUuid:'Actor.haunt'})});
  for(const discovered of [false,true]){
    wall.flags={[ID]:{doorPublic:{trapDiscovered:discovered}}};
    const rows=await discoverSecretDoors({seeker,roll:{total:32,naturalResult:12}});
    assert.equal(rows.length,1);assert.equal(rows[0].degree,1);assert.equal(rows[0].discovered,discovered);
    const html=doorSummary(rows);assert.match(html,/Failure/);assert.match(html,/by -8/);assert.match(html,/Plummeting Doom/);assert.equal(updates,0);
  }
  connectSecretDoorStore(null);for(const key of ['game','canvas','fromUuid'])delete globalThis[key];
});
test('native door degree cards retain adjusted outcomes and contain a clickable hazard',()=>{
  const html=doorCheckHTML({name:'Plummeting Doom',hazardUuid:'Actor.haunt',total:39,dc:40,degree:2});
  assert.match(html,/Success/);assert.match(html,/by -1/);assert.match(html,/data-uuid="Actor.haunt"/);
});

test('a linked Thievery method retains native Disable a Device and reads its current DC',async()=>{
  const h=hazard();h.system.details.disable='@Check[thievery|dc:24] (trained)';let called;
  const token={actor:{uuid:'Actor.pc',getStatistic:()=>({rank:2,check:{roll(){throw Error('Use native action');}}})}};
  globalThis.MouseEvent=class{};globalThis.fromUuid=async()=>h;
  globalThis.game={pf2e:{actions:new Map([['disable-device',{use:async options=>{called=options;return[{roll:{total:30},outcome:'success'}];}}]])}};
  const result=await nativeDoorRoll('disable',token,{uuid:'Wall.door'},doorConfig({hazardUuid:h.uuid,disableDC:18}),{id:'player'},'0:thievery');
  assert.equal(result.disableDC,24);assert.equal(result.degree,2);assert.equal(called.target,h);assert.deepEqual(called.difficultyClass,{value:24,visible:false});
  for(const key of ['game','fromUuid','MouseEvent'])delete globalThis[key];
});

test('all native door actions wait for the check dialog and cancellation never produces a roll',async()=>{
  const token={uuid:'Token.pc',actor:{uuid:'Actor.pc'}},wall={uuid:'Wall.door'};
  for(const action of ['peek','pick','force','disable']){
    let release,captured,finished=false;
    const wrapped=wrapDoorRoll((_check,context,event)=>{captured={context,event};return new Promise(resolve=>{release=resolve;});});
    globalThis.game={pf2e:{actions:{get:()=>({use:()=>wrapped({}, {actor:token.actor,skipDialog:true}, {shiftKey:true,ctrlKey:true})})}}};
    const pending=nativeDoorRoll(action,token,wall,doorConfig({disableDC:24}),{id:'player'}).then(result=>{finished=true;return result;});
    assert.equal(finished,false);assert.equal(captured.context.skipDialog,false);assert.equal(captured.event,undefined);
    assert.equal(captured.context.messageMode,action==='peek'?'blind':'public');
    release(null);assert.equal(await pending,null);
  }
  delete globalThis.game;
});

test('public door results omit DCs and reconstructable margins from module chat and flags',async()=>{
  const patches=[];
  for(const action of ['pick','force','disable']){
    await recordDoorCheck({flavor:'',update:async patch=>patches.push(patch)}, {action,name:'Door',total:45,dc:40,degree:2,hazardUuid:'Actor.private'});
    const patch=patches.at(-1);assert.equal(patch.blind,false);assert.deepEqual(patch.whisper,[]);
    const data=patch[`flags.${ID}.doorCheck`];assert.equal(data.dc,undefined);assert.equal(data.hazardUuid,undefined);
    assert.doesNotMatch(patch.flavor,/DC|by \+5|40|Actor.private/);assert.match(patch.flavor,/Success/);
  }
});
