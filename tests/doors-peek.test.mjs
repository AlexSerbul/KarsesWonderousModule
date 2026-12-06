import {peekPointVisible} from '../scripts/doors/rules.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {installPeeking} from '../scripts/doors/peek.mjs';
import {doorStamp} from '../scripts/doors/service.mjs';
import {connectSecretDoorStore, discoverSecretDoors} from '../scripts/doors/detection.mjs';

for(const useLibWrapper of [false,true])test(`peeking adapter (${useLibWrapper?'libWrapper':'fallback'}) caches LOS, coalesces mouse events, and cleans up`,async()=>{
  const hooks=new Map(),stage=new Map(),keys=new Map(),sources=[];let casts=0,paints=0,destroyed=0;
  let inCone=true;
  const polygon={clone(){return this;},applyConstraint(){paints++;return this;},contains:()=>inCone};
  class Source {
    constructor(options){Object.assign(this,options);sources.push(this);}
    initialize(data){this.data={...data};this.x=data.x;this.y=data.y;this._createShapes();}
    _createShapes(){casts++;this.los=polygon;}
    _createLightPolygon(){return this.los;}_createRestrictedPolygon(){return this.los;}
    add(){this.active=true;}remove(){this.active=false;}destroy(){destroyed++;}
  }
  class Backend {_testEdgeInclusion(){return true;}}
  const scene={id:'scene'},wall={uuid:'Wall.door',parent:scene,door:1,ds:0,c:[100,0,100,100]},
    token={uuid:'Token.pc',parent:scene,x:0,y:0,elevation:0,width:1,height:1,actor:{isOwner:true},object:{center:{x:50,y:50},w:100,h:100,
      vision:{active:true,data:{x:50,y:50,elevation:4.5,radius:200,visionMode:'basic'},blinded:{},suppression:{}}}};
  globalThis.CONFIG={Canvas:{polygonBackends:{sight:Backend},visionSourceClass:Source,detectionModes:{basicSight:{testVisibility:()=>true},lightPerception:{testVisibility:()=>true},scent:{testVisibility:()=>true}}}};
  globalThis.canvas={ready:true,scene,dimensions:{distancePixels:20,maxR:1000},stage:{on:(n,f)=>stage.set(n,f),off:n=>stage.delete(n)},perception:{update(){}}};
  globalThis.window={addEventListener:(n,f)=>keys.set(n,f),removeEventListener:n=>keys.delete(n)};
  globalThis.Hooks={on:(n,f)=>hooks.set(n,f)};globalThis.game={user:{id:'player'}};
  globalThis.foundry={utils:{deepClone:structuredClone}};globalThis.PIXI={Polygon:class {constructor(points){this.points=points;}}};
  globalThis.fromUuid=async uuid=>uuid===wall.uuid?wall:token;globalThis.ui={notifications:{info(){}}};
  if(useLibWrapper)globalThis.libWrapper={register:(_id,_path,handler,type)=>{
    if(_path.includes("detectionModes")){const match=/detectionModes\["([^"]+)"\]/.exec(_path),mode=CONFIG.Canvas.detectionModes[match[1]],previous=mode.testVisibility;mode.testVisibility=function(...args){return handler.call(this,previous.bind(this),...args);};return;}
    const previous=Backend.prototype._testEdgeInclusion;
    Backend.prototype._testEdgeInclusion=function(...args){let chained=false;
      const result=handler.call(this,(...values)=>{chained=true;return previous.apply(this,values);},...args);
      if(type==='WRAPPER'&&!chained)throw Error('WRAPPER unregistered: peek door skipped chain');return result;
    };
  }};
  const peek=installPeeking(),grant={wall:wall.uuid,token:token.uuid,stamp:doorStamp(wall)};
  await peek.start(grant);assert.equal(casts,1);assert.equal(wall.ds,0);assert.equal(token.x,0);
  const source=sources[0];assert.ok(source.x>100);assert.equal(source.data.elevation,4.5);assert.equal(source.data.angle,360);
  assert.deepEqual(token.object.vision._kwmPeekSources,[source],'local roof mask includes the clipped doorway source');
  assert.equal(CONFIG.Canvas.detectionModes.scent.testVisibility(source),false);
  assert.equal(CONFIG.Canvas.detectionModes.scent.testVisibility({}),true);
  const visible={tests:[{point:{x:150,y:50}}]};
  assert.equal(CONFIG.Canvas.detectionModes.lightPerception.testVisibility(source,{},visible),true);
  inCone=false;assert.equal(CONFIG.Canvas.detectionModes.lightPerception.testVisibility(source,{},visible),false,'angle-ignoring native visual modes cannot retain tokens after the cone moves away');
  assert.equal(CONFIG.Canvas.detectionModes.basicSight.testVisibility(source,{},visible),false);
  assert.equal(CONFIG.Canvas.detectionModes.lightPerception.testVisibility({}, {},visible),true,'ordinary native sight is unchanged');inCone=true;
  assert.equal(new Backend()._testEdgeInclusion({object:{uuid:wall.uuid}}),true,'ordinary native sources keep the door');
  const backend=new Backend();backend.config={source};assert.equal(backend._testEdgeInclusion({object:{uuid:wall.uuid}}),false);
  for(let i=0;i<200;i++)stage.get('pointermove')({getLocalPosition:()=>({x:200+i,y:90})});
  await new Promise(resolve=>setTimeout(resolve,65));
  assert.equal(casts,1,'mouse rotation must not rebuild wall LOS');assert.ok(paints<=3,'200 input events become a bounded number of updates');
  keys.get('keydown')({key:'Escape',preventDefault(){}});assert.equal(destroyed,1);assert.equal(stage.size,0);assert.equal(keys.size,0);
  assert.deepEqual(token.object.vision._kwmPeekSources,[],'ending peeking removes its roof cutout');
  await peek.start(grant);hooks.get('updateToken')(token);assert.equal(destroyed,2);
  token.object.vision.isBlinded=true;await assert.rejects(peek.start(grant),/suppressed/);
  for(const key of ['CONFIG','canvas','window','Hooks','game','foundry','PIXI','fromUuid','ui','libWrapper'])delete globalThis[key];
});

test('native Seek result discovers only configured reachable secret doors and preserves locks and other settings',async()=>{
  const scene={id:'scene',walls:[]},seeker={id:'pc',parent:scene,actor:{perception:{hasVision:true}},object:{center:{x:0,y:0},vision:{los:{contains:()=>true}}}};
  const make=(id,dc)=>{const wall={id,uuid:'Wall.'+id,parent:scene,door:2,ds:2,c:[50,0,50,100],flags:{native:'preserved'},dc,
    async update(patch){Object.assign(this,patch);}};scene.walls.push(wall);return wall;};
  const found=make('found',20),ignored=make('ignored',null),failed=make('failed',40);
  globalThis.game={user:{isGM:true},settings:{get:()=>true}};
  globalThis.canvas={grid:{measurePath:()=>({distance:5})},dimensions:{maxR:1000}};
  connectSecretDoorStore({get:async wall=>({secretDC:wall.dc})});
  const rows=await discoverSecretDoors({seeker,roll:{total:25,naturalResult:12},area:{scene:'scene',x:0,y:0,radius:30}});
  assert.equal(rows.length,2);assert.equal(found.door,1);assert.equal(found.ds,2);assert.deepEqual(found.flags,{native:'preserved'});
  assert.equal(ignored.door,2);assert.equal(failed.door,2);
  game.user.isGM=false;assert.deepEqual(await discoverSecretDoors({seeker,roll:{total:50}}),[]);
  connectSecretDoorStore(null);delete globalThis.game;delete globalThis.canvas;
});

test('peek direction excludes tokens outside the cone even with an overly broad native LOS cache',()=>{
 const source={x:0,y:0,_kwmBearing:0,los:{contains:()=>true}};
 assert.equal(peekPointVisible(source,{x:10,y:0}),true);assert.equal(peekPointVisible(source,{x:-10,y:0}),false);assert.equal(peekPointVisible(source,{x:10,y:10}),false);
 source._kwmBearing=180;assert.equal(peekPointVisible(source,{x:10,y:0}),false);assert.equal(peekPointVisible(source,{x:-10,y:0}),true);
});
