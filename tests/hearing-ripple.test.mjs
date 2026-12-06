import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rippleMilliseconds, installHearingRipples, hearingRippleEligible,hearingLocation,hearingLocationChanged,sendHearingRipple,drawHearingRipple} from '../scripts/hearing-ripple.mjs';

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

test('saved hearing checks repeat only for target movement',()=>{
 const base={recheck:true,apply:true,degree:2,computed:'hidden',state:'hidden',hearing:true,visualLOS:false,activeSearch:true};
 assert.equal(hearingRippleEligible(base),false);
 assert.equal(hearingRippleEligible({...base,targetMoved:true}),true);
 assert.equal(hearingRippleEligible({...base,recheck:false}),true);
});

test('hearing location signature ignores listener movement and includes elevation',()=>{
 const target={x:10,y:20,elevation:0};const before=hearingLocation(target);
 assert.equal(hearingLocationChanged(before,target),false);
 assert.equal(hearingLocationChanged(before,{...target,x:11}),true);
 assert.equal(hearingLocationChanged(before,{...target,elevation:5}),true);
 assert.equal(hearingLocationChanged(undefined,target),false);
});
