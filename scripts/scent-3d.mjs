import {ScentGraph,MinHeap,wallRecord,segmentHit,traverseScent,roundScentDistance} from './scent-path.mjs';
import {wallVolume} from './vision-3d.mjs';
import {wallIntersection3D} from './geometry-3d.mjs';
import {cacheSample,profileRay} from './detection-debug.mjs';
const EPS=1e-7,key=(i,j,k,p)=>`${i},${j},${k},${p}`;
/** Cached volumetric connections, retaining the shared door policy and wall index. */
export class ScentGraph3D extends ScentGraph {
  constructor(options){super(options);this.z=options.z??0;this.gridless=!!options.gridless;this.surface=options.surface??(()=>false);this.stats.direct=0;this.stats.searches=0;}
  point(i,j,k){return {...this.centerOf(i,j),elevation:this.z+k*this.feet};}
  cell(p){return {...this.cellOf(p),k:Math.round((p.elevation-this.z)/this.feet)};}
  segment(a,b){
    this.stats.queries++;this.stats.segments++;
    if(this.surface(a,b))return [{t:.5,door:false}];
    const rect={x:Math.min(a.x,b.x)-.01,y:Math.min(a.y,b.y)-.01,width:Math.abs(a.x-b.x)+.02,height:Math.abs(a.y-b.y)+.02};
    const hits=[],seen=new Set();
    for(const object of this.queryWalls(rect)){
      const wall=wallRecord(object);if(!wall || seen.has(wall.id))continue;seen.add(wall.id);
      const volume=wallVolume(object),flat=segmentHit(a,b,wall.a,wall.b);
      let t=wallIntersection3D(a,b,volume);
      if(t===null && flat){const z=a.elevation+(b.elevation-a.elevation)*flat.t;if((volume.ranges??[volume]).some(range=>z>=range.bottom&&z<=range.top))t=flat.t;}
      if(t!==null)hits.push({...wall,t,overlap:flat?.overlap});
    }
    return hits.sort((a,b)=>a.t-b.t);
  }
  link3D(a,b){
    const name=[a.x,a.y,a.elevation,b.x,b.y,b.elevation].join(',');
    cacheSample('3d-sensory-connections',this.links.has(name));
    if(!this.links.has(name)){
      if(this.links.size>=100000)this.links.clear();
      const hits=this.segment(a,b);this.links.set(name,hits);
      this.links.set([b.x,b.y,b.elevation,a.x,a.y,a.elevation].join(','),hits.map(hit=>({...hit,t:1-hit.t})).reverse());
    }
    return this.links.get(name);
  }
}
export const distance3D=(a,b,size,feet,{gridless=false}={})=>{
  if(gridless)return Math.hypot((a.x-b.x)/size*feet,(a.y-b.y)/size*feet,a.elevation-b.elevation);
  const axes=[Math.abs(a.x-b.x)/size,Math.abs(a.y-b.y)/size,Math.abs(a.elevation-b.elevation)/feet].sort((a,b)=>b-a);
  return (axes[0]+Math.floor((axes[1]+EPS)/2))*feet;
};
const length=(graph,a,b)=>distance3D(a,b,graph.size,graph.feet,{gridless:graph.gridless});
/** Goal-directed bounded search. No work occurs in token rendering or cache reads. */
export function scentReach3D(graph,origins,targets,range,policy,{maxStates=20000,profile=null,cache=null}={}) {
  const limit=range+5-EPS*10,heap=new MinHeap(),distances=new Map();
  if(cache && cache.range!==range){cache.range=range;cache.nodes=new Map();cache.complete=false;}
  const heuristic=p=>Math.min(...targets.map(t=>Math.max(Math.abs(t.x-p.x)/graph.size,Math.abs(t.y-p.y)/graph.size,Math.abs(t.elevation-p.elevation)/graph.feet)*graph.feet));
  const traverse=(a,b,cost,step=length(graph,a,b))=>{const result=traverseScent(graph.link3D(a,b),cost,step,range,policy);if(profile)profileRay(profile,a,b,!Number.isFinite(result),'3d-sense');return result;};
  // A validated direct route is sufficient for reachability; avoid expanding a
  // volume for creatures in open air. Cost describes this valid route.
  for(const a of origins)for(const b of targets){const cost=traverse(a,b,a.cost??0);if(cost<=limit){graph.stats.direct++;return {reachable:true,cost:roundScentDistance(cost)};}}
  if(cache){
    for(const target of targets){const c=graph.cell(target);
      for(let di=-1;di<=1;di++)for(let dj=-1;dj<=1;dj++)for(let dk=-1;dk<=1;dk++)for(let p=0;p<2;p++){
        const node=cache.nodes.get(key(c.i+di,c.j+dj,c.k+dk,p));if(!node)continue;
        const cost=traverse(graph.point(node.i,node.j,node.k),target,node.distance);
        if(cost<=limit)return {reachable:true,cost:roundScentDistance(cost)};
      }
    }
    if(cache.complete)return {reachable:false,cost:null};
  }
  graph.stats.searches++;
  const seed=(i,j,k,parity,distance)=>{
    if(!Number.isFinite(distance)||distance>limit||!graph.inside(i,j))return;
    const name=key(i,j,k,parity);if(distance>=(distances.get(name)??Infinity)-EPS)return;
    const p=graph.point(i,j,k);
    distances.set(name,distance);heap.push({i,j,k,parity,distance,cost:distance+heuristic(p)});
  };
  for(const origin of origins){const c=graph.cell(origin),p=graph.point(c.i,c.j,c.k);seed(c.i,c.j,c.k,0,traverse(origin,p,origin.cost??0,0));}
  let visited=0;
  while(heap.values.length){
    const node=heap.pop();if(node.distance!==distances.get(key(node.i,node.j,node.k,node.parity)))continue;
    if(++visited>maxStates)return {reachable:null,cost:null,incomplete:true};
    graph.stats.expansions++;
    if(cache){const name=key(node.i,node.j,node.k,node.parity),old=cache.nodes.get(name);if(!old||old.distance>node.distance)cache.nodes.set(name,node);}
    const a=graph.point(node.i,node.j,node.k);
    for(const target of targets){const c=graph.cell(target);if(Math.abs(c.i-node.i)>1||Math.abs(c.j-node.j)>1||Math.abs(c.k-node.k)>1)continue;
      const cost=traverse(a,target,node.distance);if(cost<=limit)return {reachable:true,cost:roundScentDistance(cost)};}
    for(let di=-1;di<=1;di++)for(let dj=-1;dj<=1;dj++)for(let dk=-1;dk<=1;dk++){
      const axes=[di,dj,dk],count=axes.filter(Boolean).length;if(!count)continue;
      const diagonal=count>1,step=graph.feet*(diagonal&&node.parity?2:1);
      if(node.distance+step>limit || !graph.inside(node.i+di,node.j+dj))continue;
      const b=graph.point(node.i+di,node.j+dj,node.k+dk);
      // Do not leak diagonally through sealed wall/floor edges. Every face/edge
      // of the crossed voxel must admit the connection under the same policy.
      let sealed=false;
      if(diagonal)for(let mask=1;mask<8;mask++){
        const part=axes.map((d,i)=>mask&(1<<i)?d:0);if(part.every((d,i)=>d===axes[i])||!part.some(Boolean))continue;
        const mid=graph.point(node.i+part[0],node.j+part[1],node.k+part[2]);
        if(!Number.isFinite(traverse(a,mid,0,0))||!Number.isFinite(traverse(mid,b,0,0))){sealed=true;break;}
      }
      if(!sealed)seed(node.i+di,node.j+dj,node.k+dk,diagonal?1-node.parity:node.parity,traverse(a,b,node.distance,step));
    }
  }
  if(cache)cache.complete=true;
  return {reachable:false,cost:null};
}
