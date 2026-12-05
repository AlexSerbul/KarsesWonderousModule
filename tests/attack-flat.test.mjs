import {test} from 'node:test';import assert from 'node:assert/strict';
import {wrapFlatRoll,wrapFlatMessage} from '../scripts/attack-flat.mjs';import {installFlatChecks} from '../scripts/flat-checks.mjs';
const ID='multi-point-token-vision';
test('Stealth & Cover alone retains targeting flat checks and waits for final failure',async()=>{
 const modules=new Map();globalThis.game={modules,settings:{get:()=>true},user:{id:'gm'}};globalThis.Hooks={on(){},once(_name,fn){fn();}};globalThis.foundry={utils:{randomID:()=> 'attempt'}};globalThis.CONST={CHAT_MESSAGE_STYLES:{OTHER:0}};installFlatChecks();
 const a={itemTypes:{feat:[],effect:[]},hasCondition:()=>false},target={...a,hasCondition:slug=>slug==='hidden'};globalThis.Roll=class{async evaluate(){this.total=1;return this;}};const cards=[];globalThis.ChatMessage={create:async data=>cards.push(data)};
 const wrapper=wrapFlatRoll(async(_check,live)=>{live.outcome='success';const roll={total:25,options:{degreeOfSuccess:2,damaging:true}};const result=await wrapFlatMessage(async data=>data).call(roll,{flags:{pf2e:{context:{...live}}}},{});assert.equal(roll.options.degreeOfSuccess,1);return result;});
 const result=await wrapper({}, {type:'attack-roll',options:['target:condition:hidden'],origin:{token:{actor:a,uuid:'origin',object:{distanceTo:()=>15}}},target:{token:{actor:target,uuid:'target',object:{}}}});assert.equal(result.flags[ID].targetingFlat.failed,true);assert.equal(result.flags.pf2e.context.outcome,'failure');assert.equal(cards.length,1);
});
test('the standalone wrapper defers to Automations when both modules are active',async()=>{
 globalThis.game={modules:new Map([['karses-pf2e-automations',{active:true}]]),settings:{get:()=>true}};let seen;const context={type:'attack-roll'};await wrapFlatRoll(async(_c,value)=>{seen=value;})({},context);assert.equal(seen,context);assert.equal(seen.kwmFlatAttempt,undefined);
});
