import {test} from 'node:test';
import assert from 'node:assert/strict';
import {explorationCheck,rememberExplorationCheck,explorationStarter,contextualCheckTotal,canSearchHazard,stealthInitiative,stopSearchCheck,stopExplorationCheck,cachedExplorationMessage} from '../scripts/exploration-session.mjs';
import {degreeOfSuccess,knownDegreeAdjustments} from '../scripts/stealth-rules.mjs';
import {visualSenseAllows} from '../scripts/seek.mjs';
const ID='multi-point-token-vision';
function fixture(){
  const actor={uuid:'Actor.pc',flags:{},getFlag(scope,key){return this.flags[scope]?.[key];},setFlag(){},async update(change){for(const [path,value]of Object.entries(change)){const parts=path.split('.');let target=this;for(const key of parts.slice(0,-1))target=target[key]??={};target[parts.at(-1)]=value;}}};
  globalThis.game={messages:new Map()};return actor;
}
test('scene-specific pointers replace only their own check, retain other scenes/activities, and contain no secret total',async()=>{
  const actor=fixture();for(const [scene,action,id,total]of [['one','search','old',28],['one','avoid-notice','avoid',27],['two','search','elsewhere',35],['one','search','kept',22]])
    await rememberExplorationCheck(actor,scene,action,{id,rolls:[{total}],timestamp:game.messages.size+1});
  assert.equal(explorationCheck(actor,'one','search').message,'kept');
  assert.equal(explorationCheck(actor,'one','avoid-notice').message,'avoid');
  assert.equal(explorationCheck(actor,'two','search').message,'elsewhere');
  assert.equal(explorationCheck(actor,'unknown','search'),null);
  assert.equal(JSON.stringify(actor.flags).includes('total'),false);
});
test('simultaneous activation and subsequent repeated activation share one native roll per actor/scene',async()=>{
  const actor=fixture(),start=explorationStarter(),subject={actor,parent:{id:'one'}};let calls=0,release;
  const roll=()=>{calls++;return new Promise(resolve=>{release=resolve;});};
  const first=start(subject,'search',roll),second=start(subject,'search',roll);assert.equal(calls,1);
  release({nativeRoll:true});await Promise.all([first,second]);await start(subject,'search',roll);assert.equal(calls,1);
  subject.parent.id='two';await start(subject,'search',()=>{calls++;return {nativeRoll:true};});assert.equal(calls,2);
});
test('cancelled native activity prompts do not poison the scene cache',async()=>{
  const actor=fixture(),start=explorationStarter(),subject={actor,parent:{id:'one'}};let calls=0;
  await start(subject,'avoid-notice',()=>{calls++;return null;});
  await start(subject,'avoid-notice',()=>{calls++;return {};});assert.equal(calls,2);
});
test('cached totals keep the native die/custom modifiers but recompute current target predicates and stacking',()=>{
  const actor=fixture();actor.itemTypes={feat:[{slug:'trap-finder'}]};
  actor.getStatistic=()=>({withRollOptions:({target,extraRollOptions})=>({check:{mod:15+(target?.spooky?3:0)+(extraRollOptions.includes('trap-finder')?2:0)}})});
  const context={kwmExplorationBase:10,options:['action:search','target:old','trap-finder']};
  assert.equal(contextualCheckTotal(actor,'perception',{actor:{spooky:true,system:{traits:{value:['trap']}}}},{total:27},context),37);
  assert.equal(contextualCheckTotal(actor,'perception',{actor:{system:{traits:{value:[]}}}},{total:27},context),32);
});
test('native hazard minimum Perception proficiency is retained',()=>{
  const hazard={system:{attributes:{stealth:{details:'<p>(master) to hear the echoes</p>'}}}};
  assert.equal(canSearchHazard({perception:{rank:2}},hazard),false);
  assert.equal(canSearchHazard({perception:{rank:3}},hazard),true);
});
test('native degree adjustments respect precedence, natural die changes and fixed outcomes',()=>{
  const adjustment={success:{label:'Native feat',amount:1}};
  assert.equal(knownDegreeAdjustments(adjustment),true);assert.equal(degreeOfSuccess(25,20,12,adjustment),3);
  assert.equal(degreeOfSuccess(25,20,1,adjustment),1);
  assert.equal(degreeOfSuccess(5,20,12,{criticalFailure:{label:'Native feat',amount:'success'}}),2);
  assert.equal(knownDegreeAdjustments({unknown:[{value:1}]}),false);
});
test('native Stealth initiative is recognized without misclassifying Perception initiative or manual Seek',()=>{
  assert.equal(stealthInitiative({type:'initiative',options:['stealth']}),true);
  assert.equal(stealthInitiative({type:'initiative',options:['perception']}),false);
  assert.equal(stealthInitiative({type:'perception-check',options:['action:seek']}),false);
});
test('visual sensory eligibility keeps native light/range checks, without a hidden target condition veto',()=>{
  let light=false,range=true,calls=0;const source={};
  globalThis.canvas={};globalThis.CONFIG={Canvas:{detectionModes:{basicSight:{_testPoint(s,mode,target,test){calls++;assert.equal(s,source);assert.equal(target,null);assert.equal(test.los.get(source),true);return light&&range;}}}}};
  const seeker={object:{vision:source},detectionModes:[{id:'basicSight',enabled:true,range:30}]};
  assert.equal(visualSenseAllows(seeker,{}, {x:1,y:1}),false);
  light=true;assert.equal(visualSenseAllows(seeker,{}, {x:1,y:1}),true);
  range=false;assert.equal(visualSenseAllows(seeker,{}, {x:1,y:1}),false);assert.equal(calls,3);
  seeker.detectionModes.push({id:'seeInvisibility',enabled:true,range:30});CONFIG.Canvas.detectionModes.seeInvisibility={_testPoint:()=>true};
  assert.equal(visualSenseAllows(seeker,{}, {x:1,y:1}),false,'See the Unseen does not supply light or darkvision');
});

test('explicitly stopping Search starts a fresh blind-check session, while duplicate activation shares it',async()=>{
 const actor=fixture(),start=explorationStarter(),subject={actor,parent:{id:'one'}};let rolls=0;
 const roll=async()=>{rolls++;const message={id:'check'+rolls,timestamp:rolls,speaker:{scene:'one'}};await rememberExplorationCheck(actor,'one','search',message);return message;};
 await start(subject,'search',roll);await start(subject,'search',roll);assert.equal(rolls,1);
 await stopSearchCheck(actor);await stopSearchCheck(actor);
 assert.equal(explorationCheck(actor,'one','search').generation,1);
 await Promise.all([start(subject,'search',roll),start(subject,'search',roll)]);assert.equal(rolls,2);
 await start(subject,'search',roll);assert.equal(rolls,2);
 assert.equal(explorationCheck(actor,'one','search').message,'check2');
});

test('stopping Avoid Notice invalidates its activation cache without touching Search',async()=>{
 const actor=fixture(),start=explorationStarter(),subject={actor,parent:{id:'one'}};let count=0;
 await rememberExplorationCheck(actor,'one','search',{id:'search',timestamp:1});
 await rememberExplorationCheck(actor,'one','avoid-notice',{id:'old-avoid',timestamp:1});
 await stopExplorationCheck(actor,'avoid-notice');
 await start(subject,'avoid-notice',async()=>{count++;return {native:true};});
 assert.equal(count,1);assert.equal(explorationCheck(actor,'one','search').active,true);
});

test('stopped exploration messages cannot be reused by explicit updates while prior discovery data remains intact',()=>{
 const actor=fixture(),message={id:'saved',speaker:{scene:'scene'}};game.messages.set(message.id,message);actor.flags[ID]={explorationChecks:{scene:{search:{message:'saved',active:false}}},discoveries:{door:true}};const token={actor,parent:{id:'scene'}};assert.equal(cachedExplorationMessage(token,'search'),null);assert.deepEqual(actor.flags[ID].discoveries,{door:true});actor.flags[ID].explorationChecks.scene.search.active=true;assert.equal(cachedExplorationMessage(token,'search'),message);
});
