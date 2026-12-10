import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rippleMilliseconds,hearingOriginError,hearingConeGeometry, installHearingRipples, hearingRippleEligible,sendHearingRipple,drawHearingRipple} from '../scripts/hearing-ripple.mjs';

test('ripple duration defaults to five seconds, can be disabled and is bounded', () => {
  assert.equal(rippleMilliseconds(undefined),5000);
  assert.equal(rippleMilliseconds(9),9000);
  assert.equal(rippleMilliseconds(0),0);
  assert.equal(rippleMilliseconds(-1),0);
  assert.equal(rippleMilliseconds(300),30000);
});

test('successful hearing location gets a ripple even when another locating sense exists',()=>{
  const base={apply:true,degree:2,computed:'hidden',state:'hidden',hearing:true,visualLOS:false,senses:[{type:'scent',acuity:'imprecise',inRange:true}]};
  assert.equal(hearingRippleEligible(base),true);
  for(const change of [{apply:false},{degree:1},{state:'undetected'},{computed:'observed'},{hearing:false},{visualLOS:true},{override:'hidden'},{recheck:true}])
    assert.equal(hearingRippleEligible({...base,...change}),false);
});

test('private ripple transport snapshots the duration and waits to clean up for slower clients',async()=>{
  let packet,deleted=0,timer,delay;
  const oldTimer=globalThis.setTimeout;
  const users=[{id:'gm',isGM:true},{id:'owner'},{id:'other'}];users.activeGM=users[0];
  globalThis.game={user:users[0],users,settings:{get:()=>5}};
  globalThis.ChatMessage={create:async data=>{packet=data;return{delete:async()=>{deleted++;}};}};
  globalThis.setTimeout=(fn,ms)=>{timer=fn;delay=ms;};
  try {
    await sendHearingRipple({parent:{id:'scene'},actor:{testUserPermission:user=>user.id==='owner'}},{object:{center:{x:50,y:60}}},{action:'seek'});
    assert.deepEqual(packet.whisper,['gm','owner']);assert.equal(packet.flags['multi-point-token-vision'].hearingRipple.duration,5000);
    assert.equal(deleted,0);assert.equal(delay,6000);await timer();assert.equal(deleted,1);
  } finally {globalThis.setTimeout=oldTimer;delete globalThis.game;delete globalThis.ChatMessage;}
});
test('only a GM-authorized private delivery draws a local native ripple using the current setting', async () => {
  const hooks={},calls=[];
  globalThis.Hooks={on:(name,fn)=>hooks[name]=fn};
  globalThis.game={user:{id:'player'},users:new Map([['gm',{isGM:true}],['player',{isGM:false}]]),settings:{get:()=>7}};
  globalThis.canvas={scene:{id:'scene'},controls:{drawPing:(...args)=>calls.push(args)}};
  installHearingRipples();
  const message={author:{id:'gm'},whisper:['player'],getFlag:()=>({action:'seek',scene:'scene',x:10,y:20})};
  await hooks.createChatMessage(message,{},'gm');
  assert.equal(calls.length,1);assert.equal(calls[0][1].duration,7000);
  await hooks.createChatMessage(message,{},'player');
  await hooks.createChatMessage({...message,whisper:['other']},{},'gm');
  await hooks.createChatMessage({...message,getFlag:()=>({scene:'other',x:10,y:20})},{},'gm');
  assert.equal(calls.length,1);
  delete globalThis.Hooks;delete globalThis.game;delete globalThis.canvas;
});

test('authorized local hearing markers use the native pulse class directly and clean it up, independent of sight testing',async()=>{
 const events=[];class Pulse{constructor(point,options){events.push(['create',point,options.duration]);}async animate(){events.push('animate');return true;}destroy(){events.push('destroy');}}
 globalThis.CONFIG={Canvas:{pings:{styles:{pulse:{class:Pulse}}}}};globalThis.canvas={grid:{size:100},controls:{pings:{addChild:()=>events.push('attach')},drawPing:()=>assert.fail('do not run native visibility-gated ping delivery')}};
 await drawHearingRipple({x:4,y:5},5000,{});assert.deepEqual(events,[['create',{x:4,y:5},5000],'attach','animate','destroy']);
 delete globalThis.CONFIG;delete globalThis.canvas;
});

test('hearing pulse attaches above canvas masks and does not double-destroy native self-cleaning animations',async()=>{
 let destroyed=0,attached=0;class Pulse{constructor(_point,options){assert.equal(options.class,undefined);}async animate(){this.destroy();return true;}destroy(){this.destroyed=true;destroyed++;}}
 globalThis.CONFIG={Canvas:{pings:{styles:{pulse:{class:Pulse}}}}};globalThis.canvas={stage:{addChild:()=>attached++},controls:{pings:{addChild:()=>assert.fail('do not inherit layer masks')}}};
 await drawHearingRipple({x:5,y:6},5000,{});assert.equal(attached,1);assert.equal(destroyed,1);delete globalThis.CONFIG;delete globalThis.canvas;
});

test('saved hearing checks never replay, even when the target moves',()=>{
 const base={recheck:true,apply:true,degree:2,computed:'hidden',state:'hidden',hearing:true,visualLOS:false,activeSearch:true};
 assert.equal(hearingRippleEligible(base),false);
 assert.equal(hearingRippleEligible({...base,targetMoved:true}),false);
 assert.equal(hearingRippleEligible({...base,recheck:false}),true);
});




test('cone anchors 15 feet from the listener, or at a closer randomized source',()=>{
 const listener={x:0,y:0};
 const distant=hearingConeGeometry({x:600,y:0},listener,20,0,()=>0);
 assert.deepEqual(distant,{x:300,y:0,listener});
 assert.deepEqual(hearingConeGeometry({x:100,y:0},listener,20,0,()=>0),{x:100,y:0,listener});
 const jitter=hearingConeGeometry({x:100,y:0},listener,20,1,()=>.25);
 assert.ok(Math.abs(jitter.x-100)<1e-8);assert.ok(Math.abs(jitter.y-10)<1e-8);
 assert.equal(hearingOriginError(undefined),1);assert.equal(hearingOriginError(99),5);assert.equal(hearingOriginError(-1),0);
 assert.equal(hearingConeGeometry(listener,listener,20,0,()=>0),null);
});

test('cone sends only the listener-side directional anchor, privately, with fresh random sampling',async()=>{
 const saved={game:globalThis.game,canvas:globalThis.canvas,ChatMessage:globalThis.ChatMessage,random:Math.random};
 const users=[{id:'gm',isGM:true},{id:'owner'},{id:'other'}];users.activeGM=users[0];const packets=[];let randomCalls=0;
 globalThis.game={user:users[0],users,settings:{get:(_id,key)=>({hearingRippleDuration:5,hearingRippleShape:'cone',hearingRippleOriginError:1}[key])}};
 globalThis.canvas={dimensions:{distancePixels:20}};
 globalThis.ChatMessage={create:async packet=>{packets.push(packet);return null;}};
 Math.random=()=>{randomCalls++;return randomCalls<3?.25:.75;};
 try{
  const observer={parent:{id:'scene'},object:{center:{x:0,y:0}},actor:{testUserPermission:user=>user.id==='owner'}};
  const target={uuid:'Secret.target',object:{center:{x:600,y:0}}};
  await sendHearingRipple(observer,target,{action:'seek'});await sendHearingRipple(observer,target,{action:'seek'});
  assert.equal(randomCalls,4);assert.equal(packets.length,2);assert.deepEqual(packets[0].whisper,['gm','owner']);
  const a=packets[0].flags['multi-point-token-vision'].hearingRipple,b=packets[1].flags['multi-point-token-vision'].hearingRipple;
  assert.equal(a.shape,'cone');assert.ok(Math.abs(Math.hypot(a.x,a.y)-300)<1e-8);assert.notEqual(a.y,b.y);
  assert.ok(!JSON.stringify(packets).includes('Secret.target'));assert.ok(!JSON.stringify(packets).includes('600'));
 }finally{globalThis.game=saved.game;globalThis.canvas=saved.canvas;globalThis.ChatMessage=saved.ChatMessage;Math.random=saved.random;}
});

test('directional native pulse draws open 60-degree arcs expanding toward the listener, without dots or radial edges',async()=>{
 const saved={CONFIG:globalThis.CONFIG,canvas:globalThis.canvas};const arcs=[],moves=[],styles=[];let destroyed=0;
 const graphics={lineStyle:s=>styles.push(s),moveTo:(x,y)=>moves.push({x,y}),arc:(x,y,r,start,end)=>arcs.push({x,y,r,start,end})};
 class Pulse{constructor(point,options){assert.equal(options.rings,6);this.options=options;this.point=point;}async animate(){for(const r of [10,50,150])this._drawShape(graphics,0x78c8ff,.7,r);return true;}destroy(){this.destroyed=true;destroyed++;}}
 globalThis.CONFIG={Canvas:{pings:{styles:{pulse:{class:Pulse}}}}};globalThis.canvas={stage:{addChild(){}},dimensions:{uiScale:1}};
 try{
  await drawHearingRipple({x:0,y:0},5000,{}, {shape:'cone',listener:{x:100,y:0}});
  assert.equal(arcs.length,3);assert.deepEqual(arcs.map(a=>a.r),[10,50,100]);assert.equal(destroyed,1);
  for(let i=0;i<arcs.length;i++){assert.ok(Math.abs(arcs[i].end-arcs[i].start-Math.PI/3)<1e-8);assert.ok(moves[i].x>0);assert.equal(styles[i].cap,'round');}
 }finally{globalThis.CONFIG=saved.CONFIG;globalThis.canvas=saved.canvas;}
});


test('vague contacts cue Undetected presence without upgrading location, and imprecise non-hearing contacts share the cue',()=>{
 const base={apply:true,degree:2,visualLOS:false,computed:'undetected',state:'undetected',vague:true};
 assert.equal(hearingRippleEligible(base),true);
 for(const change of [{degree:1},{state:'observed'},{visualLOS:true},{override:'hidden'},{recheck:true}])assert.equal(hearingRippleEligible({...base,...change}),false);
 assert.equal(hearingRippleEligible({...base,recheck:true,targetMoved:true}),false);
 assert.equal(hearingRippleEligible({...base,vague:false,nonvisualLocation:true,computed:'hidden',state:'hidden'}),true);
});

test('one check delivers once per pair across concurrent attempts; rerolls and another creature have distinct cues',async()=>{
 const previous={game:globalThis.game,ChatMessage:globalThis.ChatMessage};
 const gm={id:'gm',isGM:true},users=[gm];users.activeGM=gm;const packets=[];
 globalThis.game={user:gm,users,settings:{get:(_id,key)=>key==='hearingRippleDuration'?5:key==='hearingRippleShape'?'round':0}};
 globalThis.ChatMessage={create:async data=>{packets.push(data);await Promise.resolve();return null;}};
 const observer={uuid:'Scene.unique.Token.listener',parent:{id:'unique'},actor:{testUserPermission:()=>true}};
 const target={uuid:'Scene.unique.Token.hidden',object:{center:{x:25,y:30}}};
 try{
  await Promise.all([sendHearingRipple(observer,target,{action:'seek',checkId:'check1'}),sendHearingRipple(observer,target,{action:'seek',checkId:'check1'})]);
  assert.equal(packets.length,1);
  await sendHearingRipple(observer,target,{action:'seek',checkId:'check2'});
  await sendHearingRipple(observer,{...target,uuid:'Scene.unique.Token.other'},{action:'seek',checkId:'check2'});
  assert.equal(packets.length,3);
  assert.ok(packets.every(p=>!p.flags['multi-point-token-vision'].hearingRipple.key.includes('hidden')));
 }finally{Object.assign(globalThis,previous);}
});
test('installing hearing receipt handling twice on the same hook bus registers only one listener',()=>{
 const previous={Hooks:globalThis.Hooks};const hooks=[];
 globalThis.Hooks={on:(...args)=>hooks.push(args)};
 try{installHearingRipples();installHearingRipples();assert.equal(hooks.filter(([name])=>name==='createChatMessage').length,1);}
 finally{Object.assign(globalThis,previous);}
});
