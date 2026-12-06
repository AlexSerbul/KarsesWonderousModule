import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ScentGraph3D,scentReach3D,distance3D} from '../scripts/scent-3d.mjs';
import {surfaceCollision} from '../scripts/surface-collision.mjs';
const policy={mode:'block',penalty:10};
function graph({walls=[],surface=()=>false}={}){
  return new ScentGraph3D({size:100,feet:5,z:2.5,bounds:{x:0,y:0,width:600,height:600},queryWalls:()=>walls,surface});
}
const point=(x=250,y=250,elevation=2.5)=>({x,y,elevation});
test('open 3D reach uses vertical range and cached connections, not exact elevation equality',()=>{
  const g=graph(),a=point(),b=point(250,250,27.5);
  assert.equal(scentReach3D(g,[a],[b],30,policy).reachable,true);
  const queries=g.stats.queries;scentReach3D(g,[a],[b],30,policy);assert.equal(g.stats.queries,queries);
  assert.equal(scentReach3D(g,[a],[point(250,250,42.5)],30,policy).reachable,false);
  assert.equal(distance3D(a,point(450,450,12.5),100,5),15);
});
test('sealed sight-blocking floor separates scent; an opening permits it',()=>{
  let hole=false;
  const g=graph({surface:(a,b)=>a.elevation<10&&b.elevation>=10 || b.elevation<10&&a.elevation>=10});
  assert.equal(scentReach3D(g,[point()],[point(250,250,17.5)],15,policy).reachable,false);
  const c={scene:{testSurfaceCollision:()=>false},tiles:{placeables:[{document:{x:0,y:0,width:600,height:600,elevation:10,restrictions:{light:true}},mesh:{containsCanvasPoint:()=>!hole}}]}};
  assert.equal(surfaceCollision(c,point(),point(250,250,17.5)),true);
  hole=true;assert.equal(surfaceCollision(c,point(),point(250,250,17.5)),false);
  assert.equal(surfaceCollision(c,point(),point(250,250,17.5),'sound'),false,'visual roof policy does not invent a sound restriction');
});
test('3D paths can climb above finite walls but not through sealed wall/floor/roof edges',()=>{
  const wall={id:'wall',c:[300,0,300,600],move:1,flags:{'wall-height':{bottom:-Infinity,top:5}}};
  const g=graph({walls:[wall]});
  assert.equal(scentReach3D(g,[point(250)],[point(350)],20,policy).reachable,true);
  const sealed=graph({walls:[wall],surface:(a,b)=>(a.elevation<5&&b.elevation>=5)||(b.elevation<5&&a.elevation>=5)});
  assert.equal(scentReach3D(sealed,[point(250)],[point(350)],15,policy).reachable,false);
});
test('3D door crossings retain shared block, fixed penalty and half-range policies',()=>{
  const g=graph({walls:[{id:'door',c:[300,0,300,600],door:1,ds:0,move:1}]});
  assert.equal(scentReach3D(g,[point(250)],[point(350)],10,policy).reachable,false);
  assert.equal(scentReach3D(g,[point(250)],[point(350)],20,{mode:'penalty',penalty:10}).reachable,true);
  assert.equal(scentReach3D(g,[point(250)],[point(350)],10,{mode:'half',penalty:10}).reachable,true);
});
test('3D surfaces delegate native restriction types; decorative tiles do not block and rotated legacy roofs do',()=>{
  const seen=[],c={scene:{testSurfaceCollision:(a,b,options)=>{seen.push(options.type);return options.type==='sight';}},tiles:{placeables:[]}};
  assert.equal(surfaceCollision(c,point(),point(250,250,15)),true);assert.equal(seen[0],'sight');
  assert.equal(surfaceCollision(c,point(),point(250,250,15),'sound'),false);
  c.scene={};c.tiles.placeables=[{x:200,y:200,width:100,height:100,elevation:10,overhead:false,rotation:45}];
  assert.equal(surfaceCollision(c,point(),point(250,250,15)),false);
  c.tiles.placeables[0].overhead=true;assert.equal(surfaceCollision(c,point(),point(250,250,15)),true);
});
test('bounded ambiguous 3D searches return unknown rather than a false unreachable result',()=>{
  const g=graph({surface:(a,b)=>(a.elevation<10&&b.elevation>=10)||(b.elevation<10&&a.elevation>=10)});
  assert.equal(scentReach3D(g,[point()],[point(250,250,17.5)],30,policy,{maxStates:1}).reachable,null);
});

test('completed observer components are reused across blocked targets without new volume expansion',()=>{
  const g=graph({walls:[{id:'wall',c:[300,0,300,600],move:1}]});const cache={};
  const first=scentReach3D(g,[point(250)],[point(350)],15,policy,{cache});assert.equal(first.reachable,false);assert.equal(cache.complete,true);
  const expanded=g.stats.expansions;
  assert.equal(scentReach3D(g,[point(250)],[point(450)],15,policy,{cache}).reachable,false);assert.equal(g.stats.expansions,expanded);
  assert.equal(scentReach3D(g,[point(250)],[point(150)],15,policy,{cache}).reachable,true);
});

test('native wall level intervals constrain the occupied height without sealing empty levels',()=>{
  const levels=new Map([['floor',{elevation:{bottom:10,top:20}}]]);
  const wall={id:'wall',c:[300,0,300,600],move:1,levels:new Set(['floor']),parent:{levels}};
  const g=graph({walls:[wall]});
  assert.equal(g.segment(point(250),point(350)).length,0);
  assert.equal(g.segment(point(250,250,15),point(350,250,15)).length,1);
  assert.equal(g.segment(point(250,250,25),point(350,250,25)).length,0);
});


test('gridless sensory paths retain Euclidean lengths rather than square-grid diagonal costs',()=>{
 const g=graph();g.gridless=true;
 const result=scentReach3D(g,[point(50,50)],[point(250,250)],30,policy);
 assert.equal(result.reachable,true);assert.equal(result.cost,10,'14.14 feet rounds down to 10; square-grid distance would be 15');
});
