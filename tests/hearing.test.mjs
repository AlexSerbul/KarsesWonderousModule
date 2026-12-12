import {test} from 'node:test';
import assert from 'node:assert/strict';
import {hearingConfiguration,hearingSense,saveHearing,soundless,silenceAura,silenceVolumes,silenceCollision,segmentBoxDistance,extendSenseSelector,renderHearingBadge} from '../scripts/hearing.mjs';
const ID='multi-point-token-vision';
test('Hearing defaults to vague 30 feet, preserves explicit acuity/range, and supports disabling',async()=>{
 const actor={isOwner:true,flags:{},setFlag:async(id,key,value)=>{actor.flags[id]??={};actor.flags[id][key]=value;}};
 assert.deepEqual(hearingSense(actor),{type:'hearing',acuity:'vague',range:30});
 actor.system={perception:{senses:[{type:'hearing',acuity:'imprecise',range:60}]}};
 assert.equal(hearingSense(actor).range,60);assert.equal(hearingSense(actor).acuity,'imprecise');
 await saveHearing(actor,{enabled:true,acuity:'precise',range:15});assert.equal(hearingSense(actor).acuity,'precise');assert.equal(hearingSense(actor).range,15);
 await saveHearing(actor,{enabled:false,acuity:'vague',range:30});assert.equal(hearingSense(actor),null);
 await assert.rejects(saveHearing(actor,{enabled:true,acuity:'precise',range:-1}));actor.isOwner=false;await assert.rejects(saveHearing(actor,{enabled:true,acuity:'vague',range:30}));
});
test('Deafened suppresses configured Hearing without erasing its settings; rank-2 Silence mutes its target without deafening it',()=>{
 const actor={statuses:new Set(),itemTypes:{effect:[]},flags:{[ID]:{hearing:{enabled:true,acuity:'imprecise',range:60}}}};
 actor.statuses.add('deafened');assert.equal(hearingSense(actor),null);actor.statuses.clear();assert.equal(hearingSense(actor).range,60);
 actor.itemTypes.effect.push({slug:'spell-effect-silence',system:{level:{value:2}}});assert.equal(soundless(actor),true);assert.equal(silenceAura(actor),false);assert.ok(hearingSense(actor));
 actor.itemTypes.effect[0].system.level.value=4;assert.equal(silenceAura(actor),true);actor.itemTypes.effect[0].isExpired=true;assert.equal(soundless(actor),false);assert.equal(silenceAura(actor),false);
 actor.perception={hasHearing:false};assert.equal(hearingSense(actor),null);
});
test('rank-4 Silence blocks 3D sound segments inside or crossing its emanation, without blocking routes outside it',()=>{
 const actor={itemTypes:{effect:[{slug:'spell-effect-silence',system:{level:{value:4}}}]}};
 const token={actor,x:0,y:0,width:1,height:1,elevation:10,object:{center:{x:50,y:50},w:100,h:100}};
 const volumes=silenceVolumes({scene:{tokens:[token]},grid:{size:100,distance:5},dimensions:{distancePixels:20}});
 assert.equal(volumes.length,1);
 assert.equal(silenceCollision(volumes,{x:-400,y:50,elevation:12},{x:400,y:50,elevation:12}),true);
 assert.equal(silenceCollision(volumes,{x:-400,y:50,elevation:40},{x:400,y:50,elevation:40}),false);
 assert.equal(silenceCollision(volumes,{x:50,y:50,elevation:12},{x:800,y:50,elevation:12}),true);
 assert.equal(silenceCollision(volumes,{x:-400,y:400,elevation:12},{x:400,y:400,elevation:12}),false);
 assert.equal(segmentBoxDistance([0,0,0],[0,0,0],[2,0,0],[3,1,1]),4);
 actor.itemTypes.effect[0].isExpired=true;assert.equal(silenceVolumes({scene:{tokens:[token]},dimensions:{distancePixels:20}}).length,0);
});
test('native senses menu saves Hearing separately, invokes native submit once, and never registers a second wrapper on rerender',async()=>{
 const previous=globalThis.document;let native=0,saved,rows=0;
 const controls={querySelector:selector=>({'[data-hearing-enabled]':{checked:true},'[data-hearing-acuity]':{value:'precise'},'[data-hearing-range]':{value:'45'}}[selector])};
 const body={firstElementChild:{after:()=>rows++}};
 const root={querySelector:selector=>selector==='tbody'?body:selector==='[data-kwm-hearing]'?null:undefined};
 const actor={isOwner:true,setFlag:async(id,key,data)=>{saved=data;}};
 const app={document:actor,element:{querySelector:()=>controls},_updateObject:async()=>{native++;return 'native-result';},setPosition(){}};
 globalThis.document={createElement:()=>({dataset:{},innerHTML:''})};
 try{extendSenseSelector(app,root);const wrapper=app._updateObject;extendSenseSelector(app,root);assert.equal(app._updateObject,wrapper);assert.equal(await app._updateObject({},{}),'native-result');assert.equal(native,1);assert.deepEqual(saved,{enabled:true,acuity:'precise',range:45});assert.equal(rows,2);assert.equal(hearingConfiguration(actor).range,30);}finally{globalThis.document=previous;}
});

test('PC Hearing uses the native blue sense badge list, preserves label and avoids duplicate insertion',()=>{
 const previous=globalThis.document;const nodes=[];globalThis.document={createElement:tag=>{const node={tag,dataset:{},style:{},children:[],setAttribute(){},addEventListener(){},append(child){this.children.push(child);}};nodes.push(node);return node;}};
 let list,inserted=false;const section={querySelector:()=>list??null,append:child=>{list=child;}};
 const root={querySelector:s=>s==='section.perception'?section:s==='[data-kwm-hearing-sheet]'&&inserted?{}:null};
 try{const actor={isOwner:true};renderHearingBadge({actor},root);inserted=true;renderHearingBadge({actor},root);assert.equal(list.className,'tags senses');assert.equal(list.children.length,1);assert.equal(list.children[0].className,'tag tag_secondary');const link=list.children[0].children[0];assert.equal(link.textContent,'Hearing (vague) 30 feet');assert.equal(link.style.color,'inherit');assert.equal(link.tabIndex,0);assert.equal(nodes.filter(n=>n.tag==='a').length,1);}finally{globalThis.document=previous;}
});
