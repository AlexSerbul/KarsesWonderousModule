import {silenceVolumes,silenceCollision} from './hearing.mjs';
import {geometry3D,inVisionAngle} from './vision-3d.mjs';
import {dimensions3D} from './geometry-3d.mjs';
import {surfaceCollision} from './surface-collision.mjs';
import {explorationEnvironment} from './exploration-session.mjs';
import {cacheSample,beginProfile,finishProfile,profileRay} from './detection-debug.mjs';
const paths=new WeakMap(),doc=t=>t?.document??t;
export const sensoryPose=token=>[token.x,token.y,token.elevation,token.width,token.height,token.rotation,token.level?.id??token.level].join(':');
export const sensoryContactKey=(subject,observer)=>[explorationEnvironment(),sensoryPose(doc(subject)),sensoryPose(doc(observer))].join('/');
function point(token){
  const c=globalThis.canvas,size=c?.grid?.size,scale=c?.dimensions?.distancePixels??size/c?.grid?.distance;
  try{const d=dimensions3D(token,scale,size);return{x:d.x,y:d.y,elevation:d.bottom+d.height/2};}catch{
    const center=token.object?.center;return center&&[center.x,center.y].every(Number.isFinite)?{...center,elevation:token.elevation??0}:null;
  }
}
/** One center path per physical channel, cached independently of detection states.
 * Call only after native range and target applicability have been established. */
export function sensoryPath(observer,subject,type,{direction={},visual=false}={}){
  observer=doc(observer);subject=doc(subject);
  const a=point(observer),b=point(subject);if(!a||!b)return null;
  if(visual&&!inVisionAngle(a,b,observer))return false;
  const source=observer.object?.vision,backend=globalThis.CONFIG?.Canvas?.polygonBackends?.[type];
  const key=JSON.stringify([explorationEnvironment(),geometry3D.wallEpoch,a,b,observer.level?.id??observer.level,subject.level?.id??subject.level,direction]);
  let targets=paths.get(observer);if(!targets)paths.set(observer,targets=new WeakMap());
  let entries=targets.get(subject);if(!entries)targets.set(subject,entries=new Map());
  const old=entries.get(type),hit=old?.key===key&&old.backend===backend&&old.los===source?.los;
  cacheSample('special-sense-center-path',!!hit);if(hit)return old.result;
  const profile=beginProfile('special-sense-path',{observer:observer.id,target:subject.id,channel:type});
  let result=null;
  try{
    if(type==='sight'&&globalThis.canvas?.walls?.quadtree?.getObjects)result=!geometry3D.blocked(a,b,observer,null,'sight',null,true);
    else if(typeof backend?.testCollision==='function'){
      const blocked=backend.testCollision(a,b,{type,mode:'any',source,useThreshold:true,...direction});
      if(typeof blocked==='boolean')result=!blocked&&!surfaceCollision(canvas,a,b,type)&&!(type==='sound'&&silenceCollision(silenceVolumes(canvas),a,b));
    }
  }catch{/* Unsupported native contracts never grant confirmed sensory contact. */}
  if(profile){profile.points=[a,b];profileRay(profile,a,b,result===false,type);finishProfile(profile,{clear:result});}
  entries.set(type,{key,backend,los:source?.los,result});return result;
}
