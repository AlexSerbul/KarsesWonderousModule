import {test} from 'node:test';
import assert from 'node:assert/strict';
import {truesightConfirmed,rememberTruesightVisual,truesightVisual} from '../scripts/truesight-contact.mjs';
import {scentVisibility} from '../scripts/main.mjs';
test('verified Truesight views are pose/environment scoped and ordinary render reads do not trace geometry',()=>{
 let verified=true;globalThis.game={modules:new Map([['karses-pf2e-automations',{active:true,api:{truesight:{confirmed:()=>verified}}}]])};
 const observer={actor:{},x:0,y:0,width:1,height:1,elevation:0},target={actor:{},x:100,y:0,width:1,height:1,elevation:0};
 assert.equal(truesightConfirmed(observer,target),true);assert.equal(truesightVisual(observer,target),false);
 rememberTruesightVisual(observer,target,true);assert.equal(truesightVisual(observer,target),true);
 target.x++;assert.equal(truesightVisual(observer,target),false);target.x--;
 verified=false;assert.equal(truesightConfirmed(observer,target),false);
});
test('a confirmed unfiltered visual contact preserves the original token image instead of the hearing outline',()=>{
 const target={document:{},detectionFilter:'old-outline'},wrapped=scentVisibility({original:()=>false,isToken:()=>true,observers:()=>[],detect:()=>({state:'observed',unfiltered:true}),filter:()=>{throw Error('no hearing filter for actual Truesight');}});
 assert.equal(wrapped([],{object:target}),true);assert.equal(target.detectionFilter,null);
});
