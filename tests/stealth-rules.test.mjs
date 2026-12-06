import {test} from 'node:test';
import assert from 'node:assert/strict';

import {peekNotice} from '../scripts/stealth-rules.mjs';
test('failed peeking reveals a location only through an applicable hearing path, without visual observation',()=>{
 for(const degree of [0,1])assert.equal(peekNotice({degree,state:'observed'},{hearing:true,ceiling:'hidden'}).state,'hidden');
 assert.equal(peekNotice({degree:1,state:'observed'},{hearing:false,ceiling:null}).state,'undetected');
 assert.equal(peekNotice({degree:1,state:'observed'},{nativeVisualState:'observed',hearing:true}).state,'observed');
 assert.equal(peekNotice({degree:2,state:'undetected'},{hearing:true}).state,'undetected');
});
