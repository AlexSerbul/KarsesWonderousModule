import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rippleMilliseconds, installHearingRipples} from '../scripts/hearing-ripple.mjs';

test('ripple duration defaults to five seconds, can be disabled and is bounded', () => {
  assert.equal(rippleMilliseconds(undefined),5000);
  assert.equal(rippleMilliseconds(9),9000);
  assert.equal(rippleMilliseconds(0),0);
  assert.equal(rippleMilliseconds(-1),0);
  assert.equal(rippleMilliseconds(300),30000);
});
test('only a GM-authorized private delivery draws a local native ripple using the current setting', async () => {
  const hooks={},calls=[];
  globalThis.Hooks={on:(name,fn)=>hooks[name]=fn};
  globalThis.game={user:{id:'player'},users:new Map([['gm',{isGM:true}],['player',{isGM:false}]]),settings:{get:()=>7}};
  globalThis.canvas={scene:{id:'scene'},controls:{drawPing:(...args)=>calls.push(args)}};
  installHearingRipples();
  const message={author:{id:'gm'},whisper:['player'],getFlag:()=>({scene:'scene',x:10,y:20})};
  await hooks.createChatMessage(message,{},'gm');
  assert.equal(calls.length,1);assert.equal(calls[0][1].duration,7000);
  await hooks.createChatMessage(message,{},'player');
  await hooks.createChatMessage({...message,whisper:['other']},{},'gm');
  await hooks.createChatMessage({...message,getFlag:()=>({scene:'other',x:10,y:20})},{},'gm');
  assert.equal(calls.length,1);
  delete globalThis.Hooks;delete globalThis.game;delete globalThis.canvas;
});
