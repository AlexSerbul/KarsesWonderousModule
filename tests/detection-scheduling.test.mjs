import {test} from 'node:test';
import assert from 'node:assert/strict';
import {afterVisionFrame} from '../scripts/detection-scheduling.mjs';

test('sensory work waits until after a native animation frame, with a suspended-tab fallback',async()=>{
  const old={raf:globalThis.requestAnimationFrame,cancel:globalThis.cancelAnimationFrame,set:globalThis.setTimeout,clear:globalThis.clearTimeout};
  const timers=new Map();let next=0,frame,finished=false;
  globalThis.requestAnimationFrame=fn=>{frame=fn;return 1;};
  globalThis.cancelAnimationFrame=()=>{};
  globalThis.setTimeout=(fn,ms)=>{const id=++next;timers.set(id,{fn,ms});return id;};
  globalThis.clearTimeout=id=>timers.delete(id);
  try{
    const pending=afterVisionFrame().then(()=>{finished=true;});
    await Promise.resolve();assert.equal(finished,false);
    frame();await Promise.resolve();assert.equal(finished,false,'RAF callback alone must not block the pending paint');
    [...timers.values()].find(t=>t.ms===0).fn();await pending;assert.equal(finished,true);
    finished=false;const suspended=afterVisionFrame().then(()=>{finished=true;});
    [...timers.values()].find(t=>t.ms===50).fn();await suspended;assert.equal(finished,true);
  }finally{
    globalThis.requestAnimationFrame=old.raf;globalThis.cancelAnimationFrame=old.cancel;
    globalThis.setTimeout=old.set;globalThis.clearTimeout=old.clear;
  }
});
