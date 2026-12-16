import {test} from "node:test";
import assert from "node:assert/strict";
import {setDebugMode, beginProfile, finishProfile, profileRay, cacheSample, debugSnapshot} from "../scripts/detection-debug.mjs";
test('debug export reports actual corner rebuild/reuse counters without requiring profiling',()=>{const previous=globalThis.canvas;globalThis.game={user:{isGM:true}};const owner={},source={object:owner,_mpvSyncStats:{builds:7,reused:14},_mpvChildren:[{},{}]};owner.vision=source;globalThis.canvas={effects:{visionSources:new Map([['parent',source],['child',{}]])}};try{assert.deepEqual(debugSnapshot().visionWork,{parents:1,cornerSources:2,cornerBuilds:7,duplicateSyncsSkipped:14,nativeFullResets:0,nativeIncrementalUpdates:0,sourceRegistrations:0});}finally{globalThis.canvas=previous;}});
test("disabled debugging collects nothing and enabled profiles are bounded and GM-only", () => {
  globalThis.game = {user: {isGM: true}};
  setDebugMode(false); assert.equal(beginProfile("disabled"), null); cacheSample("none", true);
  assert.deepEqual(debugSnapshot().profiles, []); assert.deepEqual(debugSnapshot().caches, {});
  setDebugMode(true);
  try {
    const profile = beginProfile("cover"); profile.points.push({x: 1, y: 2});
    for (let n = 0; n < 600; n++) profileRay(profile, {x: 1, y: 2}, {x: 3, y: 4}, false);
    finishProfile(profile, {visible: 5}); cacheSample("area", true); cacheSample("area", false);
    const data = debugSnapshot(); assert.equal(data.profiles[0].rays.length, 500); assert.ok(data.profiles[0].milliseconds >= 0);
    assert.equal(data.caches.area.hitRate, .5);
    game.user.isGM = false; assert.throws(debugSnapshot, /Only a GM/);
  } finally {setDebugMode(false);}
});

test("disabled instrumentation does not read the profiling clock", () => {
  setDebugMode(false); const previous = globalThis.performance;
  globalThis.performance = {now() {throw Error("disabled profiling must not read the clock");}};
  try {assert.equal(beginProfile("disabled"), null); finishProfile(null); cacheSample("disabled", true);}
  finally {globalThis.performance = previous;}
});

test('one debug tool click opens one dialog on controls that invoke both callback names',async()=>{
  const previous={game:globalThis.game,Hooks:globalThis.Hooks,foundry:globalThis.foundry,canvas:globalThis.canvas};
  const handlers=new Map();let dialogs=0;
  globalThis.game={user:{isGM:true},settings:{get:()=>true},modules:new Map([['multi-point-token-vision',{api:{}}]])};
  globalThis.canvas={scene:{id:'scene',tokens:[]}};
  globalThis.Hooks={once:(n,fn)=>handlers.set(n,fn),on:(n,fn)=>handlers.set(n,fn)};
  globalThis.foundry={applications:{api:{DialogV2:class {constructor(){dialogs++;}async render(){}}}}};
  try{
    const {installDebugger}=await import('../scripts/detection-debug.mjs');
    installDebugger();handlers.get('ready')();
    for(const controls of [{tokens:{tools:{}}},[{name:'token',tools:[]}]]){
      handlers.get('getSceneControlButtons')(controls);
      const tool=Array.isArray(controls)?controls[0].tools[0]:controls.tokens.tools['kwm-debug'];
      const before=dialogs;
      await tool.onChange?.();await tool.onClick?.();
      assert.equal(dialogs-before,1);
    }
  }finally{Object.assign(globalThis,previous);setDebugMode(false);}
});
