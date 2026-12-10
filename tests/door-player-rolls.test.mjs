import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DoorRollBroker,doorDegreeAdjustments} from '../scripts/doors/player-rolls.mjs';
import {nativeDoorRoll,wrapDoorRoll} from '../scripts/doors/platform.mjs';
import {doorStamp} from '../scripts/doors/service.mjs';
const ID='multi-point-token-vision';
function fixture(){
 const gm={id:'gm',active:true,isGM:true},player={id:'player',active:true,isGM:false},users=[gm,player];users.get=id=>users.find(u=>u.id===id);users.activeGM=gm;
 const documents=new Map(),calls=[],assess=[];let seq=0,total=42,natural=12;
 const token={uuid:'Scene.scene.Token.pc',actor:{id:'pc',uuid:'Actor.pc',getStatistic:()=>({rank:3})}},wall={uuid:'Scene.scene.Wall.door',door:1,ds:2,c:[0,0,0,100],_stats:{modifiedTime:1}};
 const config={lockDC:35,forceDC:null,jammed:false,revision:1},hazard={uuid:'Actor.hazard',type:'hazard',name:'Plummeting Doom',getSelfRollOptions:()=>['target:trait:haunt','target:level:15'],system:{details:{disable:'@Check[athletics|dc:40] (trained)'}}};documents.set(hazard.uuid,hazard);
 globalThis.game={user:gm,users,modules:new Map([[ID,{api:{assessStealth:async(message,t)=>assess.push({message,t})}}]]),pf2e:{Modifier:class{constructor(data){Object.assign(this,data);}},actions:new Map()}};
 globalThis.fromUuid=async uuid=>documents.get(uuid);globalThis.foundry={utils:{randomID:()=>String(++seq)}};
 const check=wrapDoorRoll(async(_check,context)=>{
  calls.push({user:game.user.id,context});const message={id:String(++seq),uuid:'ChatMessage.'+seq,author:game.user,blind:context.rollMode==='blindroll',whisper:context.rollMode==='blindroll'?['gm']:[],flags:{pf2e:{context:{...context,actor:context.actor.id,options:Array.from(context.options??[])}}},rolls:[{total,naturalResult:natural}],flavor:'',update:async patch=>{message.patch=patch;}};
  documents.set(message.uuid,message);return {roll:message.rolls[0],message};
 });
 for(const [slug,action] of [['force-open','force'],['pick-a-lock','pick'],['hide','peek'],['disable-device','disable']])game.pf2e.actions.set(slug,{use:async options=>check(null,{actor:token.actor,type:'skill-check',options:options.rollOptions,dosAdjustments:[{predicate:[],adjustments:{criticalSuccess:{amount:'criticalSuccess',label:'Native adjustment'}}}],...options,dc:options.difficultyClass})});
 const service={resolve:async()=>({wall,token,config,actions:['force','pick','peek','disable']})},broker=new DoorRollBroker(service);
 const request=action=>({wall:wall.uuid,token:token.uuid,action,stamp:doorStamp(wall)});
 return {gm,player,documents,calls,assess,token,wall,config,hazard,broker,request,setRoll:(t,n=12)=>{total=t;natural=n;}};
}
for(const action of ['force','pick','peek'])test(action+' opens the native check on the requester, never sends the private DC, and resolves on GM',async()=>{
 const f=fixture(),request=f.request(action);const plan=await f.broker.issue(request,f.player);
 assert.ok(!JSON.stringify(plan).includes('lockDC'));assert.ok(!JSON.stringify(plan).includes('35'));assert.ok(!JSON.stringify(plan).includes('difficultyClass'));
 game.user=f.player;const result=await nativeDoorRoll(action,f.token,f.wall,plan.config,f.player);
 assert.equal(f.calls.length,1);assert.equal(f.calls[0].user,'player');assert.equal(f.calls[0].context.skipDialog,false);assert.equal(f.calls[0].context.dc,null);assert.equal(f.calls[0].context.rollMode,action==='peek'?'blindroll':'publicroll');assert.equal(result.message.flags.pf2e.context.kwmDoorTicket,plan.ticket);
 game.user=f.gm;const resolved=await f.broker.resolve(action,f.token,f.wall,f.config,f.player,'',{...request,ticket:plan.ticket,check:result.message.uuid});
 assert.equal(f.calls.length,1,'GM does not make another roll');
 if(action==='peek')assert.equal(f.assess.length,1);else{assert.equal(resolved.degree,2);assert.equal(result.message.patch.blind,false);assert.deepEqual(result.message.patch.whisper,[]);assert.ok(!JSON.stringify(result.message.patch).includes('35'));}
 await assert.rejects(f.broker.resolve(action,f.token,f.wall,f.config,f.player,'',{...request,ticket:plan.ticket,check:result.message.uuid}),/expired|changed/);
});
test('hazard alternative skill rolls on the player with native traits/options and proficiency, while the disabling DC stays on GM',async()=>{
 const f=fixture();Object.assign(f.config,{hazardUuid:f.hazard.uuid,disableDC:null});const request={...f.request('disable'),method:'0:athletics'},plan=await f.broker.issue(request,f.player);assert.equal(plan.config.clientMethod.skill,'athletics');assert.equal(plan.config.clientMethod.dc,undefined);assert.ok(!JSON.stringify(plan).includes('40'));
 let args;f.token.actor.getStatistic=skill=>({rank:3,check:{roll:async options=>{args={skill,options};const result=await wrapDoorRoll(async(_c,context)=>{const message={uuid:'ChatMessage.disable',author:f.player,blind:false,whisper:[],flavor:'',flags:{pf2e:{context:{...context,actor:'pc',type:'skill-check',options:context.options}}},rolls:[{total:45,naturalResult:20}],update:async()=>{}};f.documents.set(message.uuid,message);options.callback(message.rolls[0],undefined,message);return message.rolls[0];})(null,{actor:f.token.actor,options:options.extraRollOptions});return result;}}});
 game.user=f.player;const rolled=await nativeDoorRoll('disable',f.token,f.wall,plan.config,f.player,'0:athletics');assert.equal(args.skill,'athletics');assert.equal(args.options.skipDialog,false);assert.equal(args.options.dc,undefined);assert.ok(args.options.extraRollOptions.includes('target:trait:haunt'));
 game.user=f.gm;const resolved=await f.broker.resolve('disable',f.token,f.wall,f.config,f.player,'0:athletics',{...request,ticket:plan.ticket,check:rolled.message.uuid});assert.equal(resolved.degree,3);assert.equal(resolved.disableDC,40);
});
test('native degree predicates are replayed with the real private DC delta, preserving feats without sharing that DC',()=>{
 fixture();game.pf2e.Predicate=class extends Array{constructor(data){super(...data);}test(options){return this.every(value=>options.has(value));}};
 const context={options:['action:pick-a-lock'],kwmDoorAdjustments:[{predicate:['check:total:delta:5'],adjustments:{success:{label:'Native feat',amount:'criticalSuccess'}}},{predicate:['not-present'],adjustments:{success:{label:'Must not apply',amount:'failure'}}}]};
 assert.equal(doorDegreeAdjustments(context,{total:40},35,12).success.amount,'criticalSuccess');assert.deepEqual(doorDegreeAdjustments(context,{total:40},36,12),{});
});
test('forged author, stale door revision, expired ticket and changed hazard method are refused before modifying the door',async()=>{
 const f=fixture(),request=f.request('force'),plan=await f.broker.issue(request,f.player);game.user=f.player;const result=await nativeDoorRoll('force',f.token,f.wall,plan.config,f.player);game.user=f.gm;const execute={...request,ticket:plan.ticket,check:result.message.uuid};
 result.message.author=f.gm;await assert.rejects(f.broker.resolve('force',f.token,f.wall,f.config,f.player,'',execute),/Invalid/);result.message.author=f.player;
 f.config.revision++;await assert.rejects(f.broker.resolve('force',f.token,f.wall,f.config,f.player,'',execute),/changed/);f.config.revision--;
 f.broker.tickets.get(plan.ticket).expires=0;await assert.rejects(f.broker.resolve('force',f.token,f.wall,f.config,f.player,'',execute),/expired/);assert.equal(result.message.patch,undefined);
});
test('a cancelled native prompt produces no check and never changes private progress',async()=>{
 const f=fixture(),plan=await f.broker.issue(f.request('pick'),f.player);game.pf2e.actions.set('pick-a-lock',{use:async()=>null});game.user=f.player;assert.equal(await nativeDoorRoll('pick',f.token,f.wall,plan.config,f.player),null);assert.equal(f.config.progress,undefined);
});

test('changed hazard disabling text is rejected even when the door configuration itself did not change',async()=>{
 const f=fixture();f.config.hazardUuid=f.hazard.uuid;const request={...f.request('disable'),method:'0:athletics'},plan=await f.broker.issue(request,f.player);
 const message={author:f.player,rolls:[{total:45,naturalResult:20}],blind:false,whisper:[],flags:{pf2e:{context:{type:'skill-check',actor:'pc',options:['door:disable'],kwmDoorTicket:plan.ticket,dc:null}}}};
 f.documents.set('ChatMessage.changed',message);f.hazard.system.details.disable='@Check[athletics|dc:41] (trained)';
 await assert.rejects(f.broker.resolve('disable',f.token,f.wall,f.config,f.player,'0:athletics',{...request,ticket:plan.ticket,check:'ChatMessage.changed'}),/changed/);
});
