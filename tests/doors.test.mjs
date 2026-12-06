import {test} from 'node:test';
import assert from 'node:assert/strict';
import {actionsFor, adjacent, farOrigin, sideOf, doorConfig, configPatch, mergeDoorConfig, possessesKey, thievesToolkit, lockOutcome, forceOutcome, disableOutcome, lockPreset, nativeLevelDC, matchesDoorClick} from '../scripts/doors/rules.mjs';
import {DoorService, doorStamp} from '../scripts/doors/service.mjs';
import {DoorStore, privateOwnership} from '../scripts/doors/store.mjs';
import {latestThrottle, conePoints} from '../scripts/doors/peek.mjs';
import {generatedKey, createKey, assignKey} from '../scripts/doors/keys.mjs';
import {installDoorTransport, nativeDoorRoll, wrapDoorRoll, installDoorClicks, installDoorState,activeAvoidNotice} from '../scripts/doors/platform.mjs';
const ID='multi-point-token-vision';

test('libWrapper contract: repeated modifier-clicks remain installed while ordinary door clicks chain exactly once',async()=>{
  const registrations=[],warnings=[];let native=0,opened=0,stopped=0,enabled=true,combination='alt+left',fail=false;
  class Control{_onMouseDown(){native++;return 'native-left';}_onRightDown(){native++;return 'native-right';}}
  globalThis.CONFIG={Canvas:{doorControlClass:Control}};
  globalThis.game={settings:{get:(_id,key)=>key==='doorsEnabled'?enabled:combination}};
  globalThis.ui={notifications:{warn:message=>warnings.push(message)}};
  globalThis.libWrapper={register:(_id,path,handler,type)=>{
    registrations.push({path,type});const key=path.split('.').at(-1),previous=Control.prototype[key];
    Control.prototype[key]=async function(...args){
      let chained=false;const next=(...values)=>{chained=true;return previous.apply(this,values);};
      const result=await handler.call(this,next,...args);
      if(type==='WRAPPER'&&!chained){Control.prototype[key]=previous;throw Error('WRAPPER unregistered: call chain was skipped');}
      return result;
    };
  }};
  installDoorClicks(async control=>{assert.ok(control instanceof Control);opened++;if(fail)throw Error('Select a creature');});
  const control=new Control(),event=(button=0,altKey=false,ctrlKey=false)=>({button,altKey,ctrlKey,stopPropagation(){stopped++;}});
  assert.equal(await control._onMouseDown(event()),'native-left');
  await control._onMouseDown(event(0,true));await control._onMouseDown(event(0,true));
  assert.equal(opened,2);assert.equal(native,1);assert.equal(stopped,2);
  fail=true;await control._onMouseDown(event(0,true));assert.deepEqual(warnings,['Select a creature']);fail=false;
  await control._onMouseDown(event(0,true));assert.equal(opened,4,'failed validation cannot unregister the handler');
  enabled=false;await control._onMouseDown(event(0,true));assert.equal(native,2);
  enabled=true;combination='ctrl+right';await control._onRightDown(event(2,false,true));assert.equal(opened,5);
  assert.equal(await control._onRightDown(event(2)), 'native-right');assert.equal(native,3);
  assert.ok(registrations.every(r=>r.type==='MIXED'));
  for(const key of ['CONFIG','game','ui','libWrapper'])delete globalThis[key];
});

test('door menu only shows applicable actions, never exposes secret-door interactions to players',()=>{
  const config=doorConfig({peekable:true,keys:['key']});const wall={door:1,ds:0};
  const options={inReach:true,hasKey:true,hasTools:true};
  assert.deepEqual(new Set(actionsFor(wall,config,options)),new Set(['open','peek','lock']));
  assert.ok(!actionsFor({...wall,ds:2},config,options).includes('open'));
  assert.ok(actionsFor({...wall,ds:2},config,options).includes('pick'));
  assert.ok(actionsFor({...wall,ds:2},config,options).includes('unlock'));
  assert.deepEqual(actionsFor({...wall,door:2},config,options),[]);
  assert.deepEqual(actionsFor(wall,config,{...options,inReach:false}),[]);
  assert.ok(!actionsFor(wall,{...config,soundproof:true},options).includes('listen'));
  assert.deepEqual(actionsFor({...wall,ds:1},config,options),['close']);
});
test('all configured click combinations require exact modifiers and preserve ordinary native clicks',()=>{
  assert.equal(matchesDoorClick({button:0,altKey:true},'alt+left'),true);
  assert.equal(matchesDoorClick({button:0},'alt+left'),false);
  assert.equal(matchesDoorClick({button:0,altKey:true,shiftKey:true},'alt+left'),false);
  assert.equal(matchesDoorClick({button:2,ctrlKey:true},'ctrl+right'),true);
  assert.equal(matchesDoorClick({button:0,ctrlKey:true,shiftKey:true},'ctrl+shift+left'),true);
});
test('adjacency respects footprint distance, height, and picks the opposite doorway side',()=>{
  const wall={c:[100,0,100,100]},token={elevation:0,object:{center:{x:0,y:50},w:100,h:100}};
  assert.equal(adjacent(wall,token,10),true);
  token.object.center.x=-1;assert.equal(adjacent(wall,token,10),false);
  token.object.center.x=0;const p=farOrigin(wall,token.object.center);
  assert.ok(sideOf(wall,p)*sideOf(wall,token.object.center)<0);
  wall.flags={'wall-height':{bottom:10,top:20}};assert.equal(adjacent(wall,token,10),false);
  assert.equal(adjacent({c:[-550.5,-50,-450.5,50]}, {elevation:0,object:{center:{x:0,y:0},w:1001,h:100}},20),true,'off-grid elongated footprints use exact segment-to-footprint distance');
});
test('inventory key copies use persistent IDs and native source ancestry, never item names',()=>{
  const item={name:'Renamed',system:{quantity:1},flags:{[ID]:{doorKey:'persistent'}}};
  assert.equal(possessesKey({items:[item]},['persistent']),true);
  assert.equal(possessesKey({items:[{...item,flags:{},_stats:{duplicateSource:'Item.original'}}]},['Item.original']),true);
  assert.equal(possessesKey({items:[{...item,flags:{},_stats:{compendiumSource:'Compendium.keys.Item.key'}}]},['Compendium.keys.Item.key']),true);
  assert.equal(possessesKey({items:[{name:'persistent',system:{quantity:1}}]},['persistent']),false);
  assert.equal(possessesKey({items:[{...item,system:{quantity:0}}]},['persistent']),false);
  assert.equal(item.system.quantity,1,'possession checks never consume keys');
});

test("picking requires a real usable thieves' toolkit, including renamed native copies but not replacement picks",()=>{
  assert.ok(thievesToolkit({items:[{slug:'thieves-toolkit',system:{quantity:1}}]}));
  assert.ok(thievesToolkit({items:[{name:'Translated and renamed',_stats:{compendiumSource:'Compendium.pf2e.equipment-srd.Item.zvLyCVD8g2PdHJAc'},system:{quantity:1}}]}));
  for(const item of [{slug:'thieves-toolkit-replacement-picks'},{slug:'thieves-toolkit',isBroken:true},{slug:'thieves-toolkit',system:{quantity:0}},{name:"Thieves' Toolkit"}])assert.equal(thievesToolkit({items:[item]}),undefined);
});
test('lock picking accumulates native successes without resetting progress on failure or critical failure',()=>{
  const config=doorConfig({complexity:3,progress:1});
  assert.deepEqual(lockOutcome(config,3),{progress:3,unlocked:true,toolkitBroken:false});
  assert.equal(lockOutcome(config,2).progress,2);
  assert.equal(lockOutcome(config,1).progress,1);
  assert.deepEqual(lockOutcome(config,0),{progress:1,unlocked:false,toolkitBroken:true});
  assert.equal(forceOutcome(config,3).broken,false);assert.equal(forceOutcome(config,2).broken,true);
  assert.equal(forceOutcome(config,0).jammed,true);
});
test('bulk patches preserve untouched values, keys and individual secret DCs',()=>{
  const a=doorConfig({lockDC:15,secretDC:24,keys:['a']}),b=doorConfig({lockDC:30,secretDC:null,keys:['b']});
  const patch={peekable:true,soundproof:true,complexity:6};
  const aa=mergeDoorConfig(a,patch),bb=mergeDoorConfig(b,patch);
  assert.equal(aa.lockDC,15);assert.equal(bb.lockDC,30);assert.equal(aa.secretDC,24);assert.equal(bb.secretDC,null);
  assert.deepEqual(aa.keys,['a']);assert.deepEqual(bb.keys,['b']);
  assert.deepEqual(mergeDoorConfig(a,{keys:['shared']},{appendKeys:true}).keys,['a','shared']);
  assert.deepEqual(mergeDoorConfig(b,{keys:['shared']},{appendKeys:true}).keys,['b','shared']);
  assert.equal(mergeDoorConfig(a,{secretDC:''}).secretDC,null);
  assert.throws(()=>configPatch({complexity:0}));assert.throws(()=>configPatch({lockDC:'NaN'}));assert.throws(()=>configPatch({privateField:5}));
});
test('validated lock presets and native-derived level DC table remain editable and respect PWoL',()=>{
  assert.deepEqual(lockPreset({slug:'lock-simple'}),{lockDC:20,complexity:3});
  assert.deepEqual(lockPreset({id:'8xWA0demi2yQsl3C',pack:'pf2e.equipment-srd',slug:'translated'}),{lockDC:40,complexity:6});
  assert.throws(()=>lockPreset({slug:'arbitrary-item'}),/manual/);
  assert.equal(nativeLevelDC(5,'hard'),22);assert.equal(nativeLevelDC(5,'hard',{pwol:true}),17);
  assert.equal(nativeLevelDC(25,'normal'),50);assert.equal(nativeLevelDC(-1,'normal'),13);
  assert.equal(mergeDoorConfig(lockPreset({slug:'lock-simple'}),{lockDC:23}).lockDC,23);
});
test('peeking mouse throttle keeps only the latest input and stops queued work',()=>{
  let scheduled,cancelled=false,time=0;const calls=[];
  const throttle=latestThrottle(value=>calls.push(value),{now:()=>time,schedule:fn=>{scheduled=fn;return 1;},cancel:()=>{cancelled=true;}});
  for(let i=0;i<100;i++)throttle.push(i);scheduled();assert.deepEqual(calls,[99]);
  time=5;throttle.push(100);throttle.stop();assert.equal(cancelled,true);
  const points=conePoints({x:0,y:0},100,0);assert.equal(points.length,52);assert.equal(points[0],0);
});
function serviceFixture({state=2,secret=false,key=true}={}){
  const scene={id:'scene'},user={id:'player',active:true,isGM:false,can:()=>true};
  const wall={uuid:'Scene.scene.Wall.door',id:'door',documentName:'Wall',parent:scene,door:secret?2:1,ds:state,c:[100,0,100,100],_stats:{modifiedTime:1},
    async update(patch,options){Object.assign(this,patch);this.lastOptions=options;this._stats.modifiedTime++;}};
  const actor={uuid:'Actor.pc',isOfType:()=>true,testUserPermission:who=>who.id==='player',items:[{slug:'thieves-toolkit',system:{quantity:1}},...(key?[{flags:{[ID]:{doorKey:'key'}},system:{quantity:1}}]:[])]};
  const token={uuid:'Scene.scene.Token.pc',id:'pc',documentName:'Token',parent:scene,actor,elevation:0,object:{center:{x:0,y:50},w:100,h:100}};
  let config={...doorConfig({keys:['key'],peekable:true,complexity:3}),revision:1},degree=2,rollHook=()=>{},reviews=0,triggers=0;
  const store={get:async()=>structuredClone(config),patch:async(_walls,patch)=>{config={...config,...patch,revision:config.revision+1};}};
  const service=new DoorService({document:async uuid=>uuid===wall.uuid?wall:uuid===token.uuid?token:null,scene:()=>scene,scale:()=>10,paused:()=>false,approach:()=>true,store,
    roll:async()=>{rollHook();return{degree};},detect:async()=>{},review:async()=>{reviews++;},trigger:async()=>{triggers++;}});
  const request=action=>({op:'execute',wall:wall.uuid,token:token.uuid,stamp:doorStamp(wall),action});
  return {scene,user,wall,token,service,request,config:()=>config,degree:value=>{degree=value;},rollHook:fn=>{rollHook=fn;},reviews:()=>reviews,triggers:()=>triggers};
}
test('GM door authority rechecks ownership, adjacency, secret visibility, keys and state changes',async()=>{
  const f=serviceFixture();
  const menu=await f.service.execute({...f.request('pick'),op:'menu'},f.user);
  assert.ok(menu.actions.includes('unlock'));assert.equal(JSON.stringify(menu).includes('lockDC'),false);
  await assert.rejects(f.service.execute(f.request('unlock'),{...f.user,id:'other'}),/own/);
  f.token.object.center.x=-500;await assert.rejects(f.service.execute(f.request('pick'),f.user),/next/);f.token.object.center.x=0;
  f.wall.door=2;await assert.rejects(f.service.execute(f.request('pick'),f.user),/unavailable/);f.wall.door=1;
  const old=f.request('pick');await f.wall.update({ds:0});await assert.rejects(f.service.execute(old,f.user),/changed/);
  const noKey=serviceFixture({key:false});await assert.rejects(noKey.service.execute(noKey.request('unlock'),noKey.user),/changed/);
});

test('Peek reuses active Avoid Notice without rolling or replacing per-observer records',async()=>{
  const f=serviceFixture({state:0});let rolls=0,assessments=0;
  f.service.assessPeek=async()=>{assessments++;};
  const session={active:true,activity:'avoid-notice',report:'saved',observers:{guard:{state:'observed',stealth:{valid:false}},other:{state:'undetected'}}};
  f.token.getFlag=()=>session;globalThis.game={messages:new Map([['saved',{rolls:[{total:31}]}]])};
  f.service.reusePeek=activeAvoidNotice;f.service.roll=async()=>{rolls++;return{degree:2};};
  const before=structuredClone(session);
  const menu=await f.service.execute({...f.request('peek'),op:'menu'},f.user);assert.equal(menu.reusePeek,true);
  assert.ok((await f.service.execute(f.request('peek'),f.user)).peek);assert.equal(rolls,0);assert.equal(assessments,1);assert.deepEqual(session,before);
  session.active=false;await f.service.execute(f.request('peek'),f.user);assert.equal(rolls,1);
  delete globalThis.game;
});
test('shared lock progress unlocks once, force DC follows the current lock DC, and changed doors reject pending rolls',async()=>{
  const f=serviceFixture();
  await f.service.execute(f.request('pick'),f.user);assert.equal(f.config().progress,1);assert.equal(f.wall.ds,2);
  f.degree(3);await f.service.execute(f.request('pick'),f.user);assert.equal(f.config().progress,3);assert.equal(f.wall.ds,0);
  const changed=serviceFixture();changed.rollHook(()=>{changed.wall.ds=1;});
  assert.deepEqual(await changed.service.execute(changed.request('pick'),changed.user),{cancelled:true});assert.equal(changed.config().progress,0);assert.equal(changed.reviews(),1);
});

test('failure cannot unlock a relocked door with old completed progress, and toolkit removal prevents a roll',async()=>{
  const f=serviceFixture();f.config().progress=3;f.degree(1);
  await f.service.execute(f.request('pick'),f.user);assert.equal(f.wall.ds,2,'failure must never unlock');
  f.degree(0);await f.service.execute(f.request('pick'),f.user);assert.equal(f.wall.ds,2);
  f.token.actor.items=f.token.actor.items.filter(item=>item.slug!=='thieves-toolkit');
  await assert.rejects(f.service.execute(f.request('pick'),f.user),/toolkit/);
  assert.ok(!(await f.service.execute({...f.request('pick'),op:'menu'},f.user)).actions.includes('pick'));
});

test('Force Open success publishes broken state, blocks closing, and checks the trap before opening',async()=>{
  const f=serviceFixture();f.degree(2);await f.service.execute(f.request('force'),f.user);
  assert.equal(f.wall.ds,1);assert.equal(f.config().broken,true);assert.equal(f.wall[`flags.${ID}.doorPublic.broken`],true);
  assert.equal(f.triggers(),1);assert.equal(f.wall.lastOptions[ID].trapHandled,true);
  await assert.rejects(f.service.execute(f.request('close'),f.user),/changed/);
  const critical=serviceFixture();critical.degree(3);await critical.service.execute(critical.request('force'),critical.user);
  assert.equal(critical.wall.ds,1);assert.equal(critical.config().broken,false);
  const normal=serviceFixture({state:0});await normal.service.execute(normal.request('open'),normal.user);assert.equal(normal.triggers(),1);
});

test('native relocking resets partial picking progress and native closing is rejected while broken',async()=>{
  const f=serviceFixture(),hooks=new Map(),warnings=[];f.config().progress=2;
  const gm={id:'gm',isGM:true};globalThis.game={user:gm,users:{activeGM:gm},settings:{get:()=>true}};
  globalThis.Hooks={on:(name,fn)=>hooks.set(name,fn)};globalThis.ui={notifications:{warn:m=>warnings.push(m)}};
  installDoorState(f.service.store);await hooks.get('updateWall')(f.wall,{ds:2});assert.equal(f.config().progress,0);
  f.wall.flags={[ID]:{doorPublic:{broken:true}}};assert.equal(hooks.get('preUpdateWall')(f.wall,{ds:0}),false);
  assert.equal(hooks.get('preUpdateWall')(f.wall,{ds:2}),false);assert.equal(hooks.get('preUpdateWall')(f.wall,{ds:1}),undefined);assert.equal(warnings.length,2);
  for(const key of ['game','Hooks','ui'])delete globalThis[key];
});
test('using a valid key only changes door lock state and never consumes inventory',async()=>{
  const f=serviceFixture();const item=f.token.actor.items[1];await f.service.execute(f.request('unlock'),f.user);assert.equal(f.wall.ds,0);
  await f.service.execute(f.request('lock'),f.user);assert.equal(f.wall.ds,2);assert.equal(item.system.quantity,1);
});
test('generated key pools produce editable names, descriptions and an image',()=>{
  const key=generatedKey(()=>0);assert.match(key.name,/Key$/);assert.ok(key.description.length>20);assert.match(key.img,/\.webp$/);
});

test('only discovered active door traps offer disabling; empty trap DC means untrapped',()=>{
  const wall={door:1,ds:0},config=doorConfig({trapDC:22,disableDC:20,disableComplexity:3});
  assert.ok(!actionsFor(wall,config,{inReach:true}).includes('disable'));
  assert.ok(actionsFor(wall,config,{inReach:true,trapFound:true}).includes('disable'));
  assert.ok(!actionsFor(wall,{...config,trapDisabled:true},{inReach:true,trapFound:true}).includes('disable'));
  assert.ok(!actionsFor(wall,{...config,trapDC:null},{inReach:true,trapFound:true}).includes('disable'));
  assert.equal(mergeDoorConfig(config,{trapDC:''}).trapDC,null);
  assert.deepEqual(disableOutcome({...config,disableProgress:1},3),{progress:3,disabled:true,triggered:false});
  assert.deepEqual(disableOutcome({...config,disableProgress:1},0),{progress:1,disabled:false,triggered:true});
  assert.equal(disableOutcome({...config,disableComplexity:null},3).disabled,false,'unstructured complexity needs GM configuration');
});

test('native disabling outcomes advance only the discovered trap and critical failure uses the shared trigger handler',async()=>{
  const f=serviceFixture({state:0});Object.assign(f.config(),{trapDC:20,disableDC:20,disableComplexity:3});
  f.wall.flags={[ID]:{doorPublic:{trapDiscovered:true}}};
  await f.service.execute(f.request('disable'),f.user);assert.equal(f.config().disableProgress,1);assert.equal(f.config().trapDisabled,false);
  f.degree(0);await f.service.execute(f.request('disable'),f.user);assert.equal(f.triggers(),1);assert.equal(f.config().disableProgress,1);
  f.degree(3);await f.service.execute(f.request('disable'),f.user);assert.equal(f.config().trapDisabled,true);assert.equal(f.wall[`flags.${ID}.doorPublic.trapDiscovered`],false);
  await assert.rejects(f.service.execute(f.request('disable'),f.user),/changed/);
  const unknown=serviceFixture({state:0});Object.assign(unknown.config(),{trapDC:20,disableDC:null});unknown.wall.flags={[ID]:{doorPublic:{trapDiscovered:true}}};
  await unknown.service.execute(unknown.request('disable'),unknown.user);assert.equal(unknown.config().trapDisabled,false);assert.equal(unknown.reviews(),1);
});

test('private door storage rejects explicit player grants and bulk writes preserve individual values',async()=>{
  globalThis.game={user:{isGM:true},users:new Map([['gm',{isGM:true}],['player',{isGM:false}]])};
  assert.equal(privateOwnership({ownership:{default:0,gm:3}}),true);
  assert.equal(privateOwnership({ownership:{default:0,player:1}}),false);
  assert.equal(privateOwnership({ownership:{default:1}}),false);
  const store=new DoorStore(), a={uuid:'Wall.a'},b={uuid:'Wall.b'};let saved;
  store.records={'Wall.a':{config:{lockDC:15,secretDC:29,keys:['a']},revision:1},'Wall.b':{config:{lockDC:30,keys:['b']},revision:3}};
  store.page={update:async data=>{saved=JSON.parse(data['text.content']);}};
  await store.patch([a,b],{peekable:true,soundproof:true});
  assert.equal(saved['Wall.a'].config.secretDC,29);assert.equal(saved['Wall.b'].config.lockDC,30);
  await store.patch([a,b],{keys:['shared']},{appendKeys:true});
  await store.patch([a,b],{keys:['a','shared']},{removeKeys:true});
  assert.deepEqual((await store.get(a)).keys,[]);assert.deepEqual((await store.get(b)).keys,['b']);
  game.user.isGM=false;await assert.rejects(store.get(a),/GM-only/);delete globalThis.game;
});

test('concurrent initial door reads create one private vault and concurrent writes cannot lose settings',async()=>{
  let creates=0;const journals=[];
  globalThis.game={user:{isGM:true},journal:journals,users:new Map()};
  globalThis.CONFIG={JournalEntry:{documentClass:{create:async data=>{
    creates++;await new Promise(resolve=>setImmediate(resolve));
    const page={ownership:{default:0},text:{content:'{}'},async update(update){await new Promise(resolve=>setImmediate(resolve));this.text.content=update['text.content'];}};
    const journal={...data,pages:{contents:[page]},getFlag:()=>true};page.parent=journal;journals.push(journal);return journal;
  }}}};
  const store=new DoorStore(),wall={uuid:'Wall.a'};
  await Promise.all([store.get(wall),store.get(wall),store.get(wall)]);assert.equal(creates,1);
  await Promise.all([store.patch([wall],{lockDC:27}),store.patch([wall],{trapDC:24}),store.patch([wall],{keys:['key']})]);
  const result=await store.get(wall);assert.equal(result.lockDC,27);assert.equal(result.trapDC,24);assert.deepEqual(result.keys,['key']);assert.equal(result.revision,3);
  store.page.parent.ownership.default=1;await assert.rejects(store.get(wall),/private/);
  delete globalThis.game;delete globalThis.CONFIG;
});

test('generated keys create native equipment in Keys, retain copy identity and safely escape edited descriptions',async()=>{
  let folderData,itemData,patch;const folders=[];
  globalThis.game={user:{isGM:true},folders};
  globalThis.foundry={utils:{randomID:()=> 'stable-key',escapeHTML:s=>s.replaceAll('<','&lt;').replaceAll('>','&gt;')}};
  globalThis.CONFIG={Folder:{documentClass:{create:async data=>{folderData=data;const f={...data,id:'keys'};folders.push(f);return f;}}},
    Item:{documentClass:{create:async data=>{itemData=data;return {...data,uuid:'Item.key',documentName:'Item',getFlag:()=>data.flags[ID].doorKey};}}}};
  const store={patch:async(walls,data,opts)=>{patch={walls,data,opts};}};
  await createKey({name:'Edited key',description:'<script>edited</script>',img:'icons/key.webp'},[{uuid:'Wall.a'},{uuid:'Wall.b'}],store);
  assert.equal(folderData.name,'Keys');assert.equal(itemData.folder,'keys');assert.equal(itemData.type,'equipment');
  assert.equal(itemData.system.quantity,1);assert.ok(!itemData.system.description.value.includes('<script>'));
  assert.equal(patch.walls.length,2);assert.equal(patch.opts.appendKeys,true);
  assert.equal(possessesKey({items:[{...itemData,uuid:'Actor.pc.Item.copy'}]},patch.data.keys),true);
  const compendium={documentName:'Item',pack:'keys',uuid:'Compendium.keys.Item.test',getFlag:()=>null};
  await assignKey(compendium,[{uuid:'Wall.a'}],store);assert.ok(patch.data.keys.includes(compendium.uuid));
  for(const key of ['game','foundry','CONFIG'])delete globalThis[key];
});

test('door checks call native PF2e actions with private DCs and isolate the roll scope from normal Seek',async()=>{
  const token={uuid:'Token.pc',actor:{uuid:'Actor.pc'}},wall={uuid:'Wall.door'};let options,context,slug;
  const wrapped=wrapDoorRoll((_check,c)=>{context=c;return c;});
  globalThis.MouseEvent=class {constructor(type,options){Object.assign(this,{type},options);}};
  globalThis.game={pf2e:{Modifier:class {constructor(data){Object.assign(this,data);}},actions:{get:key=>{slug=key;return{use:async opts=>{
    options=opts;wrapped({}, {actor:token.actor,options:new Set(['action:'+key])});return[{roll:{total:25},outcome:'criticalSuccess'}];
  }};}}}};
  const result=await nativeDoorRoll('force',token,wall,doorConfig({lockDC:27,forceDC:45,jammed:true}),{id:'player'});
  assert.equal(slug,'force-open');assert.equal(result.degree,3);assert.deepEqual(options.difficultyClass,{value:45,visible:false});
  assert.equal(options.modifiers[0].modifier,-2);assert.equal(context.rollMode,'publicroll');assert.equal(context.skipDialog,false);
  assert.equal(options.skipDialog,false);assert.equal(options.event,undefined);
  assert.equal(context.kwmDoorInteraction.requester,'player');
  wrapped({}, {actor:token.actor,type:'perception-check'});assert.equal(context.kwmDoorInteraction,undefined);
  await nativeDoorRoll('force',token,wall,doorConfig({lockDC:31,forceDC:null}),{id:'player'});assert.deepEqual(options.difficultyClass,{value:31,visible:false});
  delete globalThis.game;delete globalThis.MouseEvent;
});

test('door transport trusts the server creator, rejects forged authors, and processes duplicate delivery once',async()=>{
  const hooks=new Map(),replies=[];let calls=0;
  const users=new Map([['gm',{id:'gm',isGM:true,active:true}],['player',{id:'player',isGM:false,active:true}]]);users.activeGM=users.get('gm');
  globalThis.game={user:users.get('gm'),users,socket:{emit:(_channel,data)=>replies.push(data)}};
  globalThis.Hooks={on:(name,fn)=>hooks.set(name,fn),once:()=>{}};
  installDoorTransport(async(_payload,user)=>{calls++;return{for:user.id};});
  const packet={id:'request',payload:{op:'menu'}};
  const message={id:'message',author:{id:'player'},blind:true,whisper:['gm'],getFlag:()=>packet,delete:async()=>{}};
  hooks.get('createChatMessage')(message,{},'player');hooks.get('createChatMessage')(message,{},'player');
  await new Promise(resolve=>setImmediate(resolve));assert.equal(calls,1);assert.equal(replies.length,1);assert.equal(replies[0].user,'player');
  hooks.get('createChatMessage')({...message,id:'forged',author:{id:'gm'}},{},'player');
  await new Promise(resolve=>setImmediate(resolve));assert.equal(calls,1);assert.match(replies[1].error,/author/);
  delete globalThis.game;delete globalThis.Hooks;
});

test('linked method DC completes disabling even when an older saved trap has no Disable DC',async()=>{
  const f=serviceFixture({state:0});Object.assign(f.config(),{trapDC:40,disableDC:null,hazardUuid:'Actor.haunt'});
  f.wall.flags={[ID]:{doorPublic:{trapDiscovered:true}}};let method;
  f.service.methods=async()=>[{id:'0:athletics',skill:'athletics',minRank:1,dc:40}];
  const menu=await f.service.execute({...f.request('disable'),op:'menu'},f.user);
  assert.deepEqual(menu.disableMethods,[{id:'0:athletics',skill:'athletics',minRank:1}]);
  f.service.roll=async(_action,_token,_wall,_config,_user,chosen)=>{method=chosen;return{degree:2,disableDC:40};};
  await f.service.execute({...f.request('disable'),method:'0:athletics'},f.user);
  assert.equal(method,'0:athletics');assert.equal(f.config().trapDisabled,true);assert.equal(f.reviews(),0);
});
