import {test} from 'node:test';
import assert from 'node:assert/strict';
import {auditSenses} from '../scripts/stealth-senses.mjs';
import {seekReach,resolveSeek} from '../scripts/seek.mjs';
import {geometry3D} from '../scripts/vision-3d.mjs';
import {invalidateExplorationEnvironment} from '../scripts/exploration-session.mjs';
function fixture(senses){
  let queries=0,sound=0,distance=10;
  const scene={id:'sense-audit'};
  const actor=()=>({modeOfBeing:'living',emitsSound:false,itemTypes:{effect:[],feat:[]},system:{traits:{value:[],size:{value:'med'}}},perception:{senses:new Map(),hasVision:true},statuses:new Set(),hasCondition(slug){return this.statuses.has(slug);}});
  const token=(id,x)=>{const d={id,uuid:id,parent:scene,x,y:0,width:1,height:1,elevation:0,actor:actor(),getFlag(){}};
    d.object={document:d,actor:d.actor,center:{x:x+50,y:50},w:100,h:100,distanceTo:()=>distance};
    d.object.vision={object:d.object,origin:d.object.center,los:{contains:()=>false},data:{angle:360}};return d;};
  const observer=token('observer',200),target=token('target',0),wall={c:[150,-500,150,500],sight:20,move:1,door:1,ds:1};
  observer.detectionModes=[{id:'basicSight',enabled:true,range:0}];
  observer.actor.perception.senses=new Map(senses.map((s,i)=>[String(i),s]));
  globalThis.game={settings:{get:()=>undefined},release:{generation:14}};
  globalThis.canvas={ready:true,scene,grid:{size:100,distance:5,isSquare:true},dimensions:{distancePixels:20},walls:{quadtree:{getObjects:()=>{queries++;return new Set([wall]);}}}};
  globalThis.CONFIG={Canvas:{detectionModes:{basicSight:{_testPoint:()=>false}},polygonBackends:{sound:{testCollision:()=>{sound++;return wall.ds!==1;}}}}};
  geometry3D.clear();invalidateExplorationEnvironment();
  return {observer,target,wall,queries:()=>queries,sound:()=>sound,distance:v=>{distance=v;}};
}

for(const type of ['lifesense','thoughtsense','spiritsense'])for(const acuity of ['vague','imprecise','precise']){
  test(`${type} ${acuity}: native range, physical barrier and Seek ceiling`,()=>{
    const f=fixture([{type,acuity,range:30}]),expected={vague:'undetected',imprecise:'hidden',precise:'observed'}[acuity];
    let reach=seekReach(f.observer,f.target,{body3D:true});assert.equal(reach.ceiling,expected);
    assert.equal(resolveSeek({previous:'unnoticed',total:40,dc:20,natural:12,ceiling:reach.ceiling}).state,expected);
    const before=f.queries();for(let i=0;i<100;i++)auditSenses(f.observer,f.target);assert.equal(f.queries(),before,'warm reads add no physical rays');
    f.wall.ds=0;geometry3D.clear();invalidateExplorationEnvironment();
    assert.equal(auditSenses(f.observer,f.target)[0].applicable,false,'closed walls do not become precise sensory contact');
    f.distance(31);const q=f.queries();assert.equal(auditSenses(f.observer,f.target)[0].inRange,false);assert.equal(f.queries(),q,'range rejection precedes pathfinding');
  });
}

test('echolocation is cached, respects deafness/silence and cannot see through a closed sound wall',()=>{
  const f=fixture([{type:'echolocation',acuity:'imprecise',range:30}]);
  assert.equal(auditSenses(f.observer,f.target)[0].acuity,'precise');assert.equal(f.sound(),1);
  for(let i=0;i<100;i++)auditSenses(f.observer,f.target);assert.equal(f.sound(),1);
  f.wall.ds=0;invalidateExplorationEnvironment();assert.equal(auditSenses(f.observer,f.target)[0].applicable,false);assert.equal(f.sound(),2);
  f.observer.actor.statuses.add('deafened');assert.equal(auditSenses(f.observer,f.target)[0].applicable,false);assert.equal(f.sound(),2);
  f.observer.actor.statuses.clear();f.target.actor.itemTypes.effect.push({slug:'spell-effect-silence'});
  assert.equal(auditSenses(f.observer,f.target)[0].applicable,false);assert.equal(f.sound(),2);
});

test('infrared ignores illumination but respects sight barriers, range and blindness',()=>{
  const f=fixture([{type:'infrared-vision',acuity:'vague',range:30}]);
  let sense=auditSenses(f.observer,f.target)[0];assert.equal(sense.acuity,'precise');assert.equal(sense.uncertain,false);
  f.wall.ds=0;geometry3D.clear();invalidateExplorationEnvironment();assert.equal(auditSenses(f.observer,f.target)[0].applicable,false);
  f.observer.actor.statuses.add('blinded');assert.equal(auditSenses(f.observer,f.target)[0].applicable,false);
});

test('multiple senses reuse one physical channel without duplicating wall queries',()=>{
  const f=fixture(['lifesense','thoughtsense','spiritsense'].map(type=>({type,acuity:'imprecise',range:30})));
  const result=auditSenses(f.observer,f.target);assert.ok(result.every(s=>s.applicable===true&&!s.uncertain));assert.equal(f.queries(),1);
  f.target.x+=25;f.target.object.center.x+=25;auditSenses(f.observer,f.target);assert.equal(f.queries(),2);
});


test('Disappearance suppresses all confirmed precise nonvisual channels, while ordinary invisibility does not',()=>{
 for(const type of ['lifesense','thoughtsense','spiritsense','infrared-vision','echolocation']){
  const f=fixture([{type,acuity:'precise',range:30}]);f.target.actor.statuses.add('invisible');
  assert.equal(seekReach(f.observer,f.target,{body3D:true}).ceiling,'observed',type);
  f.target.actor.itemTypes.effect.push({slug:'kwm-disappearance'});
  const sense=auditSenses(f.observer,f.target)[0];assert.equal(sense.suppressedBy,'Disappearance');
  assert.equal(seekReach(f.observer,f.target,{body3D:true}).ceiling,'hidden',type);
 }
});

test('surface, liquid, energy and magical counteract requirements stay explicit rather than auto-revealing targets',()=>{
 for(const type of ['tremorsense','wavesense','motion-sense','electromagnetic-sense','magicsense','bloodsense','truesight']){
  const f=fixture([{type,acuity:'precise',range:30}]);f.target.actor.statuses.add('invisible');
  const sense=auditSenses(f.observer,f.target)[0];assert.equal(sense.uncertain,true,type);
  assert.notEqual(seekReach(f.observer,f.target,{body3D:true}).ceiling,'observed',type);
 }
});

test('Eclipsed Vitality supplies lifesense precautions and conceals only against precise lifesense',()=>{
 const f=fixture([{type:'lifesense',acuity:'precise',range:30}]);f.target.actor.itemTypes.feat.push({slug:'eclipsed-vitality'});
 const sense=auditSenses(f.observer,f.target)[0];assert.equal(sense.requiresPrecautions,false);assert.equal(sense.conceals,true);
 assert.equal(seekReach(f.observer,f.target,{body3D:true}).ceiling,'concealed');
 f.observer.actor.perception.senses.set('echo',{type:'echolocation',acuity:'precise',range:30});
 assert.equal(seekReach(f.observer,f.target,{body3D:true}).ceiling,'observed','a second applicable precise sense is not concealed by lifesense-specific protection');
});


test('native essence-registration feats override the creatures actual living/undead category',()=>{
 for(const slug of ['the-immortal-attains-the-summit','the-bitter-scholars-promotion']){
  const f=fixture(['lifesense','spiritsense'].map(type=>({type,acuity:'imprecise',range:30})));
  f.target.actor.modeOfBeing='construct';f.target.actor.system.traits.value=['construct'];f.target.actor.itemTypes.feat.push({slug});
  assert.ok(auditSenses(f.observer,f.target).every(s=>s.applicable===true&&!s.uncertain));
 }
});

test('Truesight requires a verified counteract and precise visual contact; confirmation never bypasses walls or blindness',()=>{
 const f=fixture([{type:'truesight',acuity:'precise',range:60}]);f.target.actor.statuses.add('invisible');
 let confirmed=false;game.modules=new Map([['karses-pf2e-automations',{active:true,api:{truesight:{confirmed:()=>confirmed}}}]]);
 assert.equal(auditSenses(f.observer,f.target,{visualContact:true})[0].uncertain,true);
 confirmed=true;
 let result=auditSenses(f.observer,f.target,{visualContact:true})[0];
 assert.equal(result.applicable,true);assert.equal(result.uncertain,false);
 result=auditSenses(f.observer,f.target,{visualContact:false})[0];assert.equal(result.applicable,false);
 f.wall.ds=0;geometry3D.clear();assert.equal(auditSenses(f.observer,f.target,{visualContact:true})[0].applicable,false);
 f.wall.ds=1;geometry3D.clear();f.observer.actor.statuses.add('blinded');assert.equal(auditSenses(f.observer,f.target,{visualContact:true})[0].applicable,false);
});
