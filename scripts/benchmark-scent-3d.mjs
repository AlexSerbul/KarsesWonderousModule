import assert from 'node:assert/strict';
import {ScentGraph3D,scentReach3D} from './scent-3d.mjs';
import {writeFile} from 'node:fs/promises';
const policy={mode:'block',penalty:10};
const origin={x:550,y:550,elevation:2.5};
const targets=Array.from({length:20},(_,i)=>({x:650+i%4*100,y:350+Math.floor(i/4)*100,elevation:2.5+i%3*5}));
const scenarios={open:[],partition:[{id:'wall',c:[600,0,600,1200],move:1}]};
const results={};
for(const [name,walls] of Object.entries(scenarios)){
  const graph=new ScentGraph3D({size:100,feet:5,z:2.5,bounds:{x:0,y:0,width:1200,height:1200},queryWalls:()=>walls});
  const cache={};let start=performance.now();const cold=targets.map(target=>scentReach3D(graph,[origin],[target],30,policy,{cache}));
  const milliseconds=performance.now()-start,queries=graph.stats.queries;
  start=performance.now();const warm=targets.map(target=>scentReach3D(graph,[origin],[target],30,policy,{cache}));
  assert.deepEqual(warm,cold);assert.equal(graph.stats.queries,queries);
  results[name]={targets:targets.length,coldMilliseconds:milliseconds,warmMilliseconds:performance.now()-start,queries,cachedConnections:graph.links.size,expansions:graph.stats.expansions,detected:cold.filter(result=>result.reachable===true).length};
}
const report={description:'Synthetic 3D 12x12 scene, 20 elevated targets, 30-foot reach; no GPU or live Foundry claims',node:process.version,results};
await writeFile(new URL('../dist/benchmark-scent-3d.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
