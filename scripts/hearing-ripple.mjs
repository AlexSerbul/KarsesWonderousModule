import {MODULE_ID as ID} from './settings.mjs';

export function rippleMilliseconds(seconds) {
  return Math.max(0, Math.min(30, Number.isFinite(seconds) ? seconds : 5)) * 1000;
}
export const hearingOriginError=feet=>Math.max(0,Math.min(5,Number.isFinite(feet)?feet:1));
/** Uniform disk error, then anchor at most 15 feet from the listener. */
export function hearingConeGeometry(target,listener,pixelsPerFoot,errorFeet=1,random=Math.random){
  if(![target?.x,target?.y,listener?.x,listener?.y,pixelsPerFoot].every(Number.isFinite)||pixelsPerFoot<=0)return null;
  const radius=hearingOriginError(errorFeet)*pixelsPerFoot*Math.sqrt(random()),angle=random()*Math.PI*2;
  const origin={x:target.x+Math.cos(angle)*radius,y:target.y+Math.sin(angle)*radius};
  const dx=origin.x-listener.x,dy=origin.y-listener.y,distance=Math.hypot(dx,dy);
  if(distance<.01)return null;
  const offset=Math.min(15*pixelsPerFoot,distance);
  return {x:listener.x+dx/distance*offset,y:listener.y+dy/distance*offset,listener:{x:listener.x,y:listener.y}};
}

export function hearingRippleEligible({recheck,apply,degree,computed,state,hearing,visualLOS,override,activeSearch=false,vague=false,nonvisualLocation=false}) {
  const cue=vague?computed==='undetected'&&state==='undetected':computed==='hidden'&&state==='hidden'&&(hearing===true||nonvisualLocation);
  return !recheck && !!apply && degree>=2 && cue && !visualLOS && !override;
}

const sentByGame=new WeakMap(),installedOn=new WeakSet();
let sequence=0;
/** Private, server-authorized delivery; canvas.ping would broadcast the location. */
export async function sendHearingRipple(observer, target, {checkId,action,activeSearch=false,vague=false}={}) {
  if(action!=='seek'&&!(action==='search'&&activeSearch))return;
  if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
  if (!rippleMilliseconds(game.settings.get(ID, 'hearingRippleDuration'))) return;
  const owners = game.users.filter(user => user.isGM || observer.actor.testUserPermission?.(user, 'OWNER'));
  const point = target.object?.center;
  if (!point || !owners.length) return;
  const duration=rippleMilliseconds(game.settings.get(ID,'hearingRippleDuration'));
  const shape=vague||game.settings.get(ID,'hearingRippleShape')==='cone'?'cone':'round';
  const scale=globalThis.canvas?.dimensions?.distancePixels??(globalThis.canvas?.grid?.size/globalThis.canvas?.grid?.distance);
  const geometry=shape==='cone'?hearingConeGeometry(point,observer.object?.center,scale,game.settings.get(ID,'hearingRippleOriginError')):{x:point.x,y:point.y};
  if(!geometry)return;
  let sent=sentByGame.get(game);if(!sent)sentByGame.set(game,sent=new Set());
  const key=checkId&&observer.uuid&&target.uuid?[observer.parent.id,checkId,observer.uuid,target.uuid].join('|'):null;
  if(key&&sent.has(key))return;
  if(key){sent.add(key);if(sent.size>2000)sent.delete(sent.values().next().value);}
  let message;
  try{message = await ChatMessage.create({content: '<span hidden>Hearing location</span>', whisper: owners.map(user => user.id),
    flags: {[ID]: {hearingRipple: {action,scene: observer.parent.id,...geometry,shape,duration,key:key?`cue-${Date.now()}-${++sequence}`:undefined}}}}, {notify:false});}catch(error){if(key)sent.delete(key);throw error;}
  // Do not delete in the same delivery cycle. Slower clients still need the
  // create event to arrive before the transient transport document is removed.
  if(message)setTimeout(()=>message.delete().catch(error=>console.warn(ID+' | Ripple cleanup',error)),duration+1000);
}

const coneClasses=new WeakMap();
function conePingClass(Pulse){
  if(!coneClasses.has(Pulse))coneClasses.set(Pulse,class extends Pulse{
    constructor(point,{bearing,maxRadius,...options}){super(point,options);this.bearing=bearing;this.maxRadius=maxRadius;}
    _drawShape(g,color,alpha,size){
      const radius=Math.min(size,this.maxRadius);if(!(radius>0))return;
      const start=this.bearing-Math.PI/6,end=this.bearing+Math.PI/6;
      const width=Math.min(6*(canvas.dimensions?.uiScale??1),Math.max(1,radius*.12));
      const style={color,alpha,width,cap:globalThis.PIXI?.LINE_CAP?.ROUND??'round',join:globalThis.PIXI?.LINE_JOIN?.ROUND??'round'};
      if(typeof g.lineStyle==='function')g.lineStyle(style);
      g.moveTo(Math.cos(start)*radius,Math.sin(start)*radius);
      g.arc(0,0,radius,start,end);
      if(typeof g.lineStyle!=='function')g.stroke(style);
    }
  });
  return coneClasses.get(Pulse);
}

export async function drawHearingRipple(point,duration,author,{shape='round',listener}={}) {
  const style=globalThis.CONFIG?.Canvas?.pings?.styles?.pulse;
  const Ping=style?.class??globalThis.foundry?.canvas?.interaction?.PulsePing;
  const layer=canvas.stage??canvas.controls?.pings;
  if(typeof Ping==='function'&&typeof layer?.addChild==='function'){
    const directional=shape==='cone';
    if(directional&&![listener?.x,listener?.y].every(Number.isFinite))return;
    const distance=directional?Math.hypot(listener.x-point.x,listener.y-point.y):0;
    if(directional&&distance<.01)return;
    const Class=directional?conePingClass(Ping):Ping;
    const ping=new Class(point,{duration,size:directional?distance*2:canvas.grid?.size??100,rings:directional?6:3,color:'#78c8ff',color2:'#ffffff',
      ...(directional?{bearing:Math.atan2(listener.y-point.y,listener.x-point.x),maxRadius:distance}:{})});
    ping.zIndex=1000000;layer.addChild(ping);try{return await ping.animate();}finally{if(!ping.destroyed)ping.destroy({children:true});}
  }
  if(shape==='cone')return; // Never substitute a precise round marker for an unavailable direction renderer.
  return canvas.controls?.drawPing?.(point,{style:'pulse',duration,user:author});
}

export function installHearingRipples() {
  if(installedOn.has(Hooks))return;installedOn.add(Hooks);
  const received=new Set();
  Hooks.on('createChatMessage', (message, _options, creatorId) => {
    const data = message.getFlag?.(ID, 'hearingRipple');
    if (!data || !['seek','search'].includes(data.action) || !game.users.get(creatorId)?.isGM || message.author?.id !== creatorId
      || !message.whisper?.includes(game.user.id) || data.scene !== canvas.scene?.id
      || !Number.isFinite(data.x) || !Number.isFinite(data.y)) return;
    const receipt=data.key??message.id;
    if(receipt&&received.has(receipt))return;
    if(receipt){received.add(receipt);if(received.size>2000)received.delete(received.values().next().value);}
    const duration = data.duration===undefined ? rippleMilliseconds(game.settings.get(ID, 'hearingRippleDuration')) : rippleMilliseconds(data.duration/1000);
    if (!duration) return;
    // Local native animation only: no pan, token visibility, vision source or fog changes.
    return drawHearingRipple({x:data.x,y:data.y},duration,message.author,{shape:data.shape,listener:data.listener});
  });
  Hooks.on('renderChatMessageHTML', (message, html) => {
    if (!message.getFlag?.(ID, 'hearingRipple')) return;
    const root = html?.querySelector ? html : html?.[0];
    if (root) root.hidden = true;
  });
}
