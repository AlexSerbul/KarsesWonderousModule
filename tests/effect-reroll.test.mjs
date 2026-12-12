import {test} from 'node:test';
import assert from 'node:assert/strict';
import {effectRerollButton,secretEffectTotal} from '../scripts/stealth-ui.mjs';
const ID='multi-point-token-vision';
function setup(search=true){
 const buttons=[],events={},actor={uuid:'Actor.pc',isOwner:true};
 const token={actor,parent:{id:'scene'}};
 const effect={actor,getFlag:(_id,key)=>key==='explorationActivity'&&search?'search':key==='stealthToken'&&!search?'Token.pc':null};
 globalThis.fromUuidSync=()=>token;
 globalThis.canvas={scene:{id:'scene',tokens:[token]},tokens:{controlled:[{document:token}]}};
 const calls=[];
 globalThis.game={user:{isGM:false},modules:new Map([[ID,{api:{rollSearch:async t=>calls.push(['search',t]),rerollStealth:async t=>calls.push(['stealth',t])}}]])};
 globalThis.document={createElement:()=>({dataset:{},setAttribute(){},removeAttribute(){},addEventListener:(name,fn)=>events[name]=fn})};
 const entry={classList:{contains:c=>c==='effect-item',add:c=>buttons.managedClass=c},querySelector:q=>q===':scope > .icon'?{append:b=>buttons.push(b)}:buttons[0]??null};
 const click={preventDefault(){},stopPropagation(){}};
 return {buttons,events,entry,effect,actor,calls,token,click};
}
for(const search of [true,false])test((search?'Search':'Stealth')+' reroll control is attached to the effect icon, once, with owner permissions',async()=>{
 const f=setup(search);effectRerollButton(f.entry,f.effect);effectRerollButton(f.entry,f.effect);assert.equal(f.buttons.length,1);
 assert.equal(f.buttons[0].className,'kwm-effect-reroll');await f.events.click(f.click);assert.deepEqual(f.calls,[[search?'search':'stealth',f.token]]);
 f.actor.isOwner=false;await f.events.click(f.click);assert.equal(f.calls.length,1);
});
test('unrelated and unowned effects receive no reroll control',()=>{
 const f=setup();f.actor.isOwner=false;effectRerollButton(f.entry,f.effect);assert.equal(f.buttons.length,0);
});
test('Search badge reads the current private scene result only on the GM client',()=>{
 const f=setup();f.actor.getFlag=()=>({scene:{search:{message:'private'}}});
 game.messages={get:()=>assert.fail('player cannot read secret results')};assert.equal(secretEffectTotal(f.effect),null);
 game.user.isGM=true;game.messages=new Map([['private',{rolls:[{total:28}]}]]);assert.equal(secretEffectTotal(f.effect),28);
 canvas.scene.id='other';assert.equal(secretEffectTotal(f.effect),null,'do not display another scene result');
});

test('stopped exploration results are not displayed while a fresh activation awaits its roll',()=>{
 const f=setup();game.user.isGM=true;f.actor.getFlag=()=>({scene:{search:{message:'old',active:false}}});
 game.messages={get:()=>assert.fail('inactive Search must not read its obsolete result')};assert.equal(secretEffectTotal(f.effect),null);
});

test('managed rerolls mark only their own effect rows to suppress foreign formula-hover dice',()=>{const f=setup();effectRerollButton(f.entry,f.effect);assert.equal(f.buttons.managedClass,'kwm-managed-reroll');});
