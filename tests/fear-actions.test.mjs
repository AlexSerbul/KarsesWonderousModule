import {test} from 'node:test';
import assert from 'node:assert/strict';
import {FearActions,actionFeat,fearOutcome,applyFearOutcome,sharedDegree,fearSummary} from '../scripts/fear-actions.mjs';
const ID='multi-point-token-vision';
function fixture(action='disturbing-knowledge',degree=2){
 const docs=new Map(),calls=[],user={active:true,isGM:false},scene={id:'scene'};
 globalThis.canvas={scene};globalThis.fromUuid=async uuid=>docs.get(uuid);
 globalThis.game={time:{worldTime:100},pf2e:{Modifier:class{constructor(data){Object.assign(this,data);}},ConditionManager:{getCondition:slug=>({id:'native-'+slug,sourceId:'Compendium.pf2e.conditionitems.Item.native-'+slug})}}};
 function actor(id){const a={uuid:id,itemTypes:{feat:[],action:[],effect:[]},languages:new Set(['common']),modeOfBeing:'living',system:{attributes:{immunities:[]}},conditions:{},created:[],dead:false,rank:4,
 isOfType:type=>['creature','character'].includes(type),testUserPermission:()=>true,isAllyOf:()=>false,
 getCondition(slug){return this.conditions[slug]?{value:this.conditions[slug]}:null;},
 async increaseCondition(slug,{value}){this.conditions[slug]=(this.conditions[slug]??0)+value;},
 async toggleStatusEffect(slug,{active}){assert.equal(slug,'dead');this.dead=active;},
 async createEmbeddedDocuments(type,items){assert.equal(type,'Item');this.created.push(...items);for(const item of items)this.itemTypes.effect.push({...item,getFlag:(scope,key)=>item.flags?.[scope]?.[key]});},
 getStatistic(skill){return {rank:this.rank,dc:{value:skill==='intimidation'?35:25},withRollOptions(){return this;},check:{roll:async args=>{
 calls.push({actor:a,skill,args});if(a.cancel)return null;const roll={degreeOfSuccess:a.degree??degree,total:a.total??30,naturalResult:10};const message={flavor:'Native result',flags:{pf2e:{context:{}}},getFlag(scope,key){return this.flags[scope]?.[key];},async update(data){this.flavor=data.flavor;for(const [key,value] of Object.entries(data))if(key.startsWith('flags.')){this.flags[ID]??={};this.flags[ID][key.slice(('flags.'+ID+'.').length)]=value;}}};a.lastMessage=message;args.callback(roll,['criticalFailure','failure','success','criticalSuccess'][roll.degreeOfSuccess],message);return roll;
 }}};}};return a;}
 function token(id){const a=actor(id+'actor'),t={uuid:id,name:id,actor:a,parent:scene,object:{distanceTo:()=>25}};docs.set(id,t);return t;}
 const source=token('source'),target=token('target'),second=token('second');source.actor.itemTypes.feat=[{slug:action,name:action}];
 const service=new FearActions({mutualPerception:async()=>true,hearing:()=>({reachable:true})});
 return {source,target,second,calls,user,service,request:{action,source:source.uuid,targets:[target.uuid],language:'common'}};
}
test('fear outcome matrix follows current PF2e rules including death only on critical Fortitude failure',()=>{
 assert.deepEqual([0,1,2,3].map(d=>fearOutcome('disturbing-knowledge',d)),[{selfFrightened:1},{},{frightened:1},{frightened:1,timed:'confused'}]);
 assert.deepEqual([0,1,2].map(d=>fearOutcome('scare-to-death',d)),[{}, {frightened:1},{frightened:2}]);
 assert.deepEqual(fearOutcome('scare-to-death',3),{fortitude:true});
 for(const d of [1,2,3])assert.deepEqual(fearOutcome('scare-to-death',3,d),{frightened:2,timed:'fleeing'});
 assert.deepEqual(fearOutcome('scare-to-death',3,0),{dead:true});
});
test('PC actions require actual feat, never a similarly named action item; original source UUID supports renamed feats',()=>{
 const {source}=fixture();assert.ok(actionFeat(source.actor,'disturbing-knowledge'));
 source.actor.itemTypes.feat=[];source.actor.itemTypes.action=[{slug:'disturbing-knowledge'}];assert.equal(actionFeat(source.actor,'disturbing-knowledge'),null);
 source.actor.itemTypes.feat=[{name:'Renamed',sourceId:'Compendium.pf2e.feats-srd.Item.hkSuxXOc9qBleJbd'}];assert.ok(actionFeat(source.actor,'disturbing-knowledge'));
});
test('fear actions validate ownership, proficiency, range, enemy and immunity before rolling',async()=>{
 const f=fixture();f.source.actor.testUserPermission=()=>false;await assert.rejects(f.service.use(f.request,f.user),/owned/);
 f.source.actor.testUserPermission=()=>true;f.source.actor.rank=2;await assert.rejects(f.service.use(f.request,f.user),/proficiency/);
 f.source.actor.rank=3;f.source.object.distanceTo=()=>31;await assert.rejects(f.service.use(f.request,f.user),/30 feet/);
 f.source.object.distanceTo=()=>30;f.source.actor.isAllyOf=()=>true;await assert.rejects(f.service.use(f.request,f.user),/enemies/);
 f.source.actor.isAllyOf=()=>false;f.target.actor.system.attributes.immunities=[{type:'fear'}];await assert.rejects(f.service.use(f.request,f.user),/immune/);assert.equal(f.calls.length,0);
});
test('Disturbing Knowledge rolls once for legendary enemies, keeps hidden native DC and public prompted check, tracks immunity',async()=>{
 const f=fixture();f.request.targets.push(f.second.uuid);await f.service.use(f.request,f.user);
 assert.equal(f.calls.length,1);const args=f.calls[0].args;assert.equal(args.skipDialog,false);assert.equal(args.rollMode,'publicroll');assert.equal(args.dc.visible,false);assert.equal(args.dc.slug,'will');assert.equal(args.action,'disturbing-knowledge');assert.ok(args.extraRollOptions.includes('action:disturbing-knowledge'));
 assert.equal(f.target.actor.conditions.frightened,1);assert.equal(f.second.actor.conditions.frightened,1);
 assert.equal(f.target.actor.created[0].system.duration.value,1440);await assert.rejects(f.service.use(f.request,f.user),/temporarily immune/);
 game.time.worldTime+=86401;await f.service.use(f.request,f.user);assert.equal(f.calls.length,2);assert.equal(f.target.actor.conditions.frightened,1);
});
test('master Disturbing Knowledge cannot hit multiple targets; cancellation has no effects or immunity',async()=>{
 const f=fixture();f.source.actor.rank=3;f.request.targets.push(f.second.uuid);await assert.rejects(f.service.use(f.request,f.user),/legendary/);
 f.request.targets.pop();f.source.actor.cancel=true;assert.deepEqual(await f.service.use(f.request,f.user),{cancelled:true});assert.equal(f.target.actor.created.length,0);assert.deepEqual(f.target.actor.conditions,{});
});
test('frightened uses minimum value without adding to an existing greater condition and timed conditions have one-round native duration',async()=>{
 const f=fixture();f.target.actor.conditions.frightened=3;
 await applyFearOutcome(f.source,f.target,'disturbing-knowledge',{frightened:1,timed:'confused'});
 assert.equal(f.target.actor.conditions.frightened,3);const e=f.target.actor.created[0];assert.equal(e.system.duration.unit,'rounds');assert.equal(e.system.duration.value,1);assert.equal(e.system.rules[0].inMemoryOnly,true);assert.match(e.system.rules[0].uuid,/Item.native-confused$/);
 f.target.actor.conditions.frightened=1;await applyFearOutcome(f.source,f.target,'scare-to-death',{frightened:2});assert.equal(f.target.actor.conditions.frightened,2);
});
test('Disturbing Knowledge critical failure frightens only the user and still grants target immunity',async()=>{
 const f=fixture('disturbing-knowledge',0);await f.service.use(f.request,f.user);assert.equal(f.source.actor.conditions.frightened,1);assert.deepEqual(f.target.actor.conditions,{});assert.equal(f.target.actor.created.length,1);
});
test('Scare to Death enforces living target and mutual perception, not hearing or a shared language',async()=>{
 const f=fixture('scare-to-death');f.target.actor.modeOfBeing='undead';await assert.rejects(f.service.use(f.request,f.user),/living/);
 f.target.actor.modeOfBeing='living';f.service.mutualPerception=async()=>false;await assert.rejects(f.service.use(f.request,f.user),/sense or observe/);
 f.service.mutualPerception=async()=>true;f.service.hearing=()=>({reachable:false});f.request.language='';await f.service.use(f.request,f.user);
 assert.equal(f.calls[0].args.modifiers[0].modifier,-4);assert.equal(f.calls[0].args.modifiers.length,1);assert.ok(f.calls[0].args.extraRollOptions.includes('item:trait:incapacitation'));assert.equal(f.target.actor.conditions.frightened,2);assert.equal(f.target.actor.created[0].system.duration.value,1);
});
test('Scare critical success opens native prompted save with source, feat and incapacitation context; failed save does not kill',async()=>{
 const f=fixture('scare-to-death',3);f.target.actor.degree=1;await f.service.use(f.request,f.user);
 assert.equal(f.calls.length,2);const save=f.calls[1].args;assert.equal(save.skipDialog,false);assert.equal(save.origin,f.source.actor);assert.equal(save.dc.value,35);assert.equal(save.dc.visible,false);assert.ok(save.extraRollOptions.includes('item:trait:incapacitation'));
 assert.equal(f.target.actor.dead,false);assert.equal(f.target.actor.conditions.frightened,2);assert.ok(f.target.actor.created.some(i=>i.system.rules?.[0]?.uuid.endsWith('native-fleeing')));
 await f.service.fortitude(f.source.actor.lastMessage,f.target.uuid);assert.equal(f.calls.length,2);
});
test('cancelled Scare follow-up is resumable once, uses original Intimidation DC and critical failure kills',async()=>{
 const f=fixture('scare-to-death',3);f.target.actor.cancel=true;await f.service.use(f.request,f.user);
 const message=f.source.actor.lastMessage;assert.equal(message.getFlag(ID,'fearAction').rows[0].fortitudePending,true);assert.match(message.flavor,/Fortitude save required/);
 f.target.actor.cancel=false;f.target.actor.degree=0;f.source.actor.getStatistic=(skill)=>({dc:{value:99}});await f.service.fortitude(message,f.target.uuid);
 assert.equal(f.calls.at(-1).args.dc.value,35);assert.equal(f.target.actor.dead,true);assert.equal(message.getFlag(ID,'fearAction').rows[0].fortitudePending,false);
 const count=f.calls.length;await f.service.fortitude(message,f.target.uuid);assert.equal(f.calls.length,count);
});
test('death immunity blocks only lethal result and summaries escape names without leaking DCs',async()=>{
 const f=fixture('scare-to-death');f.target.actor.system.attributes.immunities=[{type:'death'}];await applyFearOutcome(f.source,f.target,'scare-to-death',{dead:true});assert.equal(f.target.actor.dead,false);
 const html=fearSummary([{name:'<target>',degree:2,result:'Frightened 2',dc:25}]);assert.match(html,/&lt;target&gt;/);assert.match(html,/Success/);assert.doesNotMatch(html,/25|DC/);
});
test('shared roll degrees preserve natural d20 and native DOS adjustment data',()=>{
 assert.equal(sharedDegree({total:30,naturalResult:10},25),2);
 assert.equal(sharedDegree({total:30,naturalResult:10},25,{success:{label:'Upgrade',amount:1}}),3);
 assert.equal(sharedDegree({total:30,naturalResult:1},25),1);
 assert.equal(sharedDegree({total:30,naturalResult:20},25),3);
});
