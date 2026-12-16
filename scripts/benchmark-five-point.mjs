import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {install,corners,safeOrigin} from './main.mjs';
import {wallIntersection3D} from './geometry-3d.mjs';
// Optional private scene export is read locally; output never includes its geometry or actor data.
const scene=process.argv[2]?JSON.parse(await readFile(process.argv[2],'utf8')):{grid:{size:100},tokens:[{x:100,y:100,width:1,height:1}],walls:Array.from({length:634},(_,i)=>({c:[1000+i*3,0,1000+i*3,200],sight:20,move:20}))};
const walls=scene.walls??[],size=scene.grid?.size??100,t=scene.tokens?.[0]??{x:100,y:100,width:1,height:1},level={id:'benchmark'};
function run(reference){
 const sources=new Map(),stats={safetyRays:0,cornerInitializations:0,fullResets:0,incrementalUpdates:0,registrations:0};
 const backend=type=>({testCollision(a,b){stats.safetyRays++;return walls.some(w=>w[type]>0&&wallIntersection3D(a,b,w)!==null);}}),sight=backend('sight'),move=backend('move');
 globalThis.CONFIG={Canvas:{polygonBackends:{move}}};globalThis.game={settings:{get:()=>false}};
 class Native{constructor({object,sourceId}){this.object=object;this.sourceId=sourceId;this.data={};this.blinded={};this.suppression={};}get attached(){return sources.get(this.sourceId)===this;}get active(){return this.attached;}get x(){return this.data.x;}get y(){return this.data.y;}get elevation(){return this.data.elevation;}get level(){return level;}initialize(data,options={}){this.data={...this.data,...data};if(this.object.vision!==this){stats.cornerInitializations++;stats[options.reset?'fullResets':'incrementalUpdates']++;}return this;}add(){sources.set(this.sourceId,this);if(this.object.vision!==this)stats.registrations++;}remove(){sources.delete(this.sourceId);}destroy(){this.remove();}}
 const Class=reference?Native:install({Base:Native,enabled:()=>true,backend:()=>sight,clone:structuredClone,report:e=>{throw e;}}),token={w:(t.width??1)*size,h:(t.height??1)*size},source=new Class({object:token,sourceId:'benchmark'});token.vision=source;
 const snapshots=[];
 for(let frame=0;frame<40;frame++){
  source.initialize({x:t.x+token.w/2+frame*.7,y:t.y+token.h/2+frame*.3,elevation:t.elevation??0});source.add();
  if(reference){let points;for(let callback=0;callback<3;callback++){points=corners(source,token).filter(p=>safeOrigin(source,p,sight,14)&&safeOrigin(source,p,move,14,'move'));stats.cornerInitializations+=points.length;stats.fullResets+=points.length;stats.registrations+=points.length;}snapshots.push(points);}
  else{source.syncCorners({reuse:true});snapshots.push(source._mpvChildren.map(c=>({x:c.x,y:c.y,elevation:c.elevation})));}
 }
 return {stats,snapshots};
}
const reference=run(true),optimized=run(false);assert.deepEqual(optimized.snapshots,reference.snapshots);
const output={description:'Operation-count replay: 40 fractional movement steps and three native synchronization callbacks per step. Native source/polygon rendering is stubbed; not browser FPS. Accepted corner positions must match the legacy safety tests.',sceneCounts:{walls:walls.length,lights:scene.lights?.length??0,animatedLights:scene.lights?.filter(l=>l.config?.animation?.type).length??0,tiles:scene.tiles?.length??0},reference:reference.stats,optimized:optimized.stats};
await mkdir(new URL('../dist/',import.meta.url),{recursive:true});await writeFile(new URL('../dist/five-point-movement-benchmark.json',import.meta.url),JSON.stringify(output,null,2));console.log(JSON.stringify(output,null,2));
