import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hazardPreset,installDoorTraps,installTrapMarkers} from '../scripts/doors/traps.mjs';
import {connectSecretDoorStore,discoverSecretDoors,doorFaces} from '../scripts/doors/detection.mjs';
import {DoorService,doorStamp} from '../scripts/doors/service.mjs';
import {doorConfig} from '../scripts/doors/rules.mjs';
const ID='multi-point-token-vision';

test('hazard drop uses native Stealth DC and an unambiguous Thievery check, without guessing complex requirements',()=>{
  const hazard={type:'hazard',name:'Dart trap',uuid:'Actor.trap',system:{attributes:{stealth:{value:9}},details:{disable:'@Check[thievery|dc:18|traits:action:disable-a-device]',isComplex:false}}};
  assert.deepEqual(hazardPreset(hazard).patch,{hazardUuid:'Actor.trap',trapDC:19,disableDC:18,disableComplexity:1,disableProgress:0,trapDisabled:false});
  hazard.system.attributes.stealth.dc=21;assert.equal(hazardPreset(hazard).patch.trapDC,21);
  hazard.system.details.isComplex=true;assert.equal(hazardPreset(hazard).patch.disableComplexity,null);
  hazard.system.details.disable+=' @Check[thievery|dc:24]';assert.equal(hazardPreset(hazard).patch.disableDC,null);
  assert.throws(()=>hazardPreset({type:'npc'}),/hazard/);
  assert.throws(()=>hazardPreset({type:'hazard',system:{attributes:{stealth:{value:null}}}}),/no Stealth DC/);
});

test('native door opening pauses once and posts a short GM-only message with a clickable hazard link',async()=>{
  const hooks=new Map(),messages=[];let pauses=0;
  const users=new Map([['gm',{id:'gm',isGM:true}],['player',{id:'player',isGM:false,name:'Andy'}]]);users.activeGM=users.get('gm');users.filter=fn=>[...users.values()].filter(fn);
  const config={trapDC:20,trapDisabled:false,hazardUuid:'Compendium.traps.Actor.hazard'};
  globalThis.game={user:users.get('gm'),users,settings:{get:()=>true},togglePause:(value,options)=>{assert.equal(value,true);assert.equal(options.broadcast,true);pauses++;}};
  globalThis.Hooks={on:(name,fn)=>hooks.set(name,fn)};
  globalThis.ChatMessage={getSpeaker:()=>({}),create:async data=>messages.push(data)};
  globalThis.fromUuid=async()=>({name:'Poison Dart Trap'});
  const traps=installDoorTraps({get:async()=>config});
  const wall={id:'door',uuid:'Wall.door',door:1,ds:1,flags:{},parent:{id:'scene'},_stats:{modifiedTime:1}};
  const opened=hooks.get('updateWall'),event={ds:1};opened(wall,event,{},'player');opened(wall,event,{},'player');
  await new Promise(resolve=>setImmediate(resolve));assert.equal(pauses,1);assert.equal(messages.length,1);
  assert.equal(messages[0].blind,true);assert.deepEqual(messages[0].whisper,['gm']);
  assert.match(messages[0].content,/data-uuid="Compendium.traps.Actor.hazard"/);assert.match(messages[0].content,/Poison Dart Trap/);
  assert.ok(messages[0].content.length<400);assert.ok(!messages[0].content.includes('20'));
  wall.flags={[ID]:{doorPublic:{trapDiscovered:true}}};wall._stats.modifiedTime=2;opened(wall,{ds:1},{},'player');
  await new Promise(resolve=>setImmediate(resolve));assert.equal(pauses,2,'discovery reveals the trap but does not disarm it');
  config.trapDisabled=true;await traps.trigger(wall,{user:'player'});assert.equal(pauses,2);
  config.trapDisabled=false;config.trapDC=null;await traps.trigger(wall,{user:'player'});assert.equal(pauses,2);
  config.trapDC=20;game.user=users.get('player');await traps.trigger(wall,{user:'player'});assert.equal(pauses,2);
  for(const key of ['game','Hooks','ChatMessage','fromUuid'])delete globalThis[key];
});

test('opening before trap setup cannot permanently suppress later native trap alerts on walls without metadata',async()=>{
  const hooks=new Map(),messages=[];let pauses=0;
  const gm={id:'gm',isGM:true},player={id:'player',name:'PC'},users=new Map([['gm',gm],['player',player]]);users.activeGM=gm;users.filter=fn=>[...users.values()].filter(fn);
  globalThis.game={user:gm,users,settings:{get:()=>true},togglePause:()=>{pauses++;}};
  globalThis.Hooks={on:(name,fn)=>hooks.set(name,fn)};globalThis.ChatMessage={getSpeaker:()=>({}),create:async data=>messages.push(data)};
  const config={trapDC:null,trapDisabled:false};installDoorTraps({get:async()=>({...config})});
  const wall={id:'door',uuid:'Wall.door',door:1,flags:{},parent:{id:'scene'}};
  const opened=hooks.get('updateWall');opened(wall,{ds:1},{},'player');await new Promise(resolve=>setImmediate(resolve));assert.equal(pauses,0);
  config.trapDC=24;opened(wall,{ds:1},{},'player');await new Promise(resolve=>setImmediate(resolve));assert.equal(pauses,1);
  opened(wall,{ds:'1'},{},'player');await new Promise(resolve=>setImmediate(resolve));assert.equal(pauses,2);assert.equal(messages.length,2);
  await hooks.get('updateWall')(wall,{ds:1},{[ID]:{trapHandled:true}},'gm');assert.equal(pauses,2,'a checked menu opening is not alerted twice by the native hook');
  for(const key of ['game','Hooks','ChatMessage'])delete globalThis[key];
});

test('menu Open pauses and sends one hazard-linked GM alert before opening, without a duplicate native-hook message',async()=>{
  const hooks=new Map(),messages=[],gm={id:'gm',isGM:true,active:true},player={id:'player',name:'Player',active:true,isGM:false,can:()=>true};
  const users=new Map([['gm',gm],['player',player]]);users.activeGM=gm;users.filter=fn=>[...users.values()].filter(fn);
  const scene={id:'scene'},wall={id:'door',uuid:'Wall.door',documentName:'Wall',parent:scene,door:1,ds:0,c:[100,0,100,100],flags:{[ID]:{doorPublic:{trapDiscovered:true}}},
    async update(change,options){Object.assign(this,change);hooks.get('updateWall')(this,change,options,'gm');}};
  const token={uuid:'Token.pc',documentName:'Token',parent:scene,name:'PC',actor:{items:[],isOfType:()=>true,testUserPermission:()=>true},object:{center:{x:0,y:50},w:100,h:100}};
  let pauses=0;globalThis.game={user:gm,users,settings:{get:()=>true},togglePause:()=>{assert.equal(wall.ds,0);pauses++;}};
  globalThis.Hooks={on:(name,fn)=>hooks.set(name,fn)};globalThis.ChatMessage={getSpeaker:()=>({}),create:async data=>messages.push(data)};
  globalThis.fromUuid=async()=>({name:'Dart Trap'});
  const store={get:async()=>({...doorConfig({trapDC:20,hazardUuid:'Actor.trap'}),revision:1})};
  const traps=installDoorTraps(store),service=new DoorService({document:async uuid=>uuid===wall.uuid?wall:token,scene:()=>scene,scale:()=>10,paused:()=>false,approach:()=>true,store,trigger:traps.trigger});
  await service.execute({op:'execute',wall:wall.uuid,token:token.uuid,action:'open',stamp:doorStamp(wall)},player);
  await new Promise(resolve=>setImmediate(resolve));assert.equal(wall.ds,1);assert.equal(pauses,1);assert.equal(messages.length,1);assert.match(messages[0].content,/data-uuid="Actor.trap"/);
  for(const key of ['game','Hooks','ChatMessage','fromUuid'])delete globalThis[key];
});

test('trap marker is a native door-control child, reuses its texture, and stays absent on undiscovered doors',async()=>{
  const hooks=new Map();let loads=0;
  class Control{constructor(wall){this.wall={document:wall};this.children=[];}addChild(child){this.children.push(child);return child;}async draw(){return this;}}
  globalThis.CONFIG={Canvas:{doorControlClass:Control}};
  globalThis.Hooks={on:(name,fn)=>hooks.set(name,fn)};
  globalThis.game={user:{isGM:false},settings:{get:()=>true}};
  globalThis.canvas={dimensions:{uiScale:1}};
  globalThis.foundry={canvas:{loadTexture:async()=>{loads++;return{};}}};globalThis.PIXI={Sprite:class{}};
  installTrapMarkers();
  const wall={door:1,flags:{[ID]:{doorPublic:{trapDiscovered:false}}}},control=new Control(wall);
  await control.draw();assert.equal(control.children.length,0);assert.equal(loads,0);
  wall.flags[ID].doorPublic.trapDiscovered=true;await control.draw();await control.draw();
  assert.equal(control.children.length,1);assert.equal(loads,1);assert.equal(control._kwmTrapIcon.eventMode,'none');
  assert.equal(control._kwmTrapIcon.x,28);assert.equal(control._kwmTrapIcon.y,-6);assert.equal(control._kwmTrapIcon.width,18);
  control.children=[];control._kwmTrapIcon.destroyed=true;
  wall.uuid='Scene.test.Wall.door';canvas.controls={doors:{children:[control]}};
  await hooks.get('updateWall')(wall);
  assert.equal(control.children.length,1,'discovery refresh finds the current native control without requiring a redraw or wall.object');
  assert.equal(control._kwmTrapIcon.destroyed,undefined);
  canvas.dimensions.uiScale=2;await control.draw();assert.equal(control._kwmTrapIcon.x,56);assert.equal(control._kwmTrapIcon.y,-12);
  wall.flags[ID].doorPublic.trapDiscovered=false;await control.draw();assert.equal(control._kwmTrapIcon.visible,false);
  wall.flags[ID].doorPublic.trapDiscovered=true;wall.door=2;await control.draw();assert.equal(control._kwmTrapIcon.visible,false);
  for(const key of ['CONFIG','Hooks','game','canvas','foundry','PIXI'])delete globalThis[key];
});

test('the same Seek roll can discover a door and its trap without revealing DCs to players',async()=>{
  const scene={id:'scene',walls:[]},seeker={parent:scene,actor:{perception:{hasVision:true}},object:{center:{x:0,y:0},vision:{los:{contains:()=>true}}}};
  const updates=[];const wall={uuid:'Wall.trap',door:2,parent:scene,c:[50,0,50,100],flags:{},update:async data=>updates.push(data)};scene.walls.push(wall);
  globalThis.game={user:{isGM:true},settings:{get:()=>true}};globalThis.canvas={dimensions:{maxR:1000}};
  connectSecretDoorStore({get:async()=>({secretDC:15,trapDC:20})});
  const rows=await discoverSecretDoors({seeker,roll:{total:25,naturalResult:12}});
  assert.equal(rows.length,2);assert.deepEqual(updates,[{door:1,[`flags.${ID}.doorPublic.trapDiscovered`]:true}]);
  assert.ok(Object.values(updates[0]).every(value=>value===1||value===true),'only the discovered marker is public, never the DC');
  connectSecretDoorStore(null);delete globalThis.game;delete globalThis.canvas;
});

test('Seek discovers a saved trap on the visible face even when exact wall-line points fail native LOS',async()=>{
  const scene={id:'scene',walls:[]},seeker={parent:scene,actor:{perception:{hasVision:true}},object:{center:{x:0,y:50},vision:{los:{contains:(x)=>x<50}}}};
  const updates=[],wall={uuid:'Wall.trap',door:1,parent:scene,c:[50,0,50,100],flags:{},update:async data=>updates.push(data)};scene.walls.push(wall);
  assert.ok(doorFaces(wall,seeker).every(point=>point.x<50));
  globalThis.game={user:{isGM:true},settings:{get:()=>true}};globalThis.canvas={dimensions:{maxR:1000}};
  connectSecretDoorStore({get:async()=>({secretDC:null,trapDC:20})});
  const rows=await discoverSecretDoors({seeker,roll:{total:43,naturalResult:15}});
  assert.equal(rows.length,1);assert.equal(rows[0].name,'Door trap');assert.equal(updates[0][`flags.${ID}.doorPublic.trapDiscovered`],true);
  connectSecretDoorStore(null);delete globalThis.game;delete globalThis.canvas;
});

test('broken doors use a distinct native-control texture and restore it after GM repair',async()=>{
  const paths=[],native={native:true};class Control{constructor(){this.wall={document:{door:1,flags:{[ID]:{doorPublic:{broken:true}}}}};this.icon={texture:native};}async draw(){return this;}_getTexture(){return native;}}
  globalThis.CONFIG={Canvas:{doorControlClass:Control}};globalThis.Hooks={on(){}};
  globalThis.game={user:{isGM:false},settings:{get:()=>true}};globalThis.canvas={dimensions:{uiScale:1}};
  globalThis.foundry={canvas:{loadTexture:async path=>{paths.push(path);return{broken:true};}}};
  installTrapMarkers();const control=new Control();await control.draw();assert.deepEqual(control.icon.texture,{broken:true});assert.match(paths[0],/door-broken\.svg$/);
  control.wall.document.flags[ID].doorPublic.broken=false;await control.draw();assert.equal(control.icon.texture,native);
  for(const key of ['CONFIG','Hooks','game','canvas','foundry'])delete globalThis[key];
});
