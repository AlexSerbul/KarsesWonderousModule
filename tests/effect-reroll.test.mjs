import {test} from 'node:test';
import assert from 'node:assert/strict';
import {effectRerollButton} from '../scripts/stealth-ui.mjs';
const ID='multi-point-token-vision';
function setup(search=true){
 const buttons=[],events={},actor={uuid:'Actor.pc',isOwner:true};
 const token={actor,parent:{id:'scene'}};
 const effect={actor,getFlag:(_id,key)=>key==='explorationActivity'&&search?'search':key==='stealthToken'&&!search?'Token.pc':null};
 globalThis.fromUuidSync=uuid=>{assert.ok(uuid);return uuid==='Item.effect'?effect:token;};
 globalThis.canvas={scene:{id:'scene',tokens:[token]},tokens:{controlled:[{document:token}]}};
 const calls=[];
 globalThis.game={user:{isGM:false},modules:new Map([[ID,{api:{rollSearch:async t=>calls.push(['search',t]),rerollStealth:async t=>calls.push(['stealth',t])}}]])};
 globalThis.document={createElement:()=>({dataset:{},setAttribute(){},removeAttribute(){},addEventListener:(name,fn)=>events[name]=fn})};
 const root={dataset:{itemUuid:'Item.effect'},querySelector:q=>q==='h1'?{append:b=>buttons.push(b)}:buttons[0]??null};
 const click={preventDefault(){},stopPropagation(){}};
 return {buttons,events,root,actor,calls,token,click};
}
for(const search of [true,false])test((search?'Search':'Stealth')+' native effect tooltip has one owner-accessible reroll control',async()=>{
 const f=setup(search);effectRerollButton(null,{html:f.root});effectRerollButton(null,{html:f.root});assert.equal(f.buttons.length,1);
 await f.events.click(f.click);assert.deepEqual(f.calls,[[search?'search':'stealth',f.token]]);
 f.actor.isOwner=false;await f.events.click(f.click);assert.equal(f.calls.length,1);
});
test('unrelated tooltips and unowned effects receive no reroll control',()=>{
 const f=setup();f.actor.isOwner=false;effectRerollButton(null,{html:f.root});assert.equal(f.buttons.length,0);
 fromUuidSync=()=>assert.fail('unrelated tooltip must not resolve an undefined UUID');
 effectRerollButton(null,{html:{dataset:{},querySelector:()=>null}});
});
