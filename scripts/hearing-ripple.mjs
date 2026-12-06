import {MODULE_ID as ID} from './settings.mjs';

export function hearingLocationChanged(previous, target) {
  return !!previous && previous !== JSON.stringify([target.x,target.y,target.elevation,target.level?.id??target.level]);
}
export const hearingLocation = target => JSON.stringify([target.x,target.y,target.elevation,target.level?.id??target.level]);

export function rippleMilliseconds(seconds) {
  return Math.max(0, Math.min(30, Number.isFinite(seconds) ? seconds : 5)) * 1000;
}

export function hearingRippleEligible({recheck,apply,degree,computed,state,hearing,visualLOS,override,activeSearch=false,targetMoved=false}) {
  return (!recheck||targetMoved) && !!apply && degree>=2 && computed==='hidden' && state==='hidden' && hearing===true && !visualLOS && !override;
}

/** Private, server-authorized delivery; canvas.ping would broadcast the location. */
export async function sendHearingRipple(observer, target, {action,activeSearch=false}={}) {
  if(action!=='seek'&&!(action==='search'&&activeSearch))return;
  if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
  if (!rippleMilliseconds(game.settings.get(ID, 'hearingRippleDuration'))) return;
  const owners = game.users.filter(user => user.isGM || observer.actor.testUserPermission?.(user, 'OWNER'));
  const point = target.object?.center;
  if (!point || !owners.length) return;
  const duration=rippleMilliseconds(game.settings.get(ID,'hearingRippleDuration'));
  const message = await ChatMessage.create({content: '<span hidden>Hearing location</span>', whisper: owners.map(user => user.id),
    flags: {[ID]: {hearingRipple: {action,scene: observer.parent.id, x: point.x, y: point.y,duration}}}}, {notify:false});
  // Do not delete in the same delivery cycle. Slower clients still need the
  // create event to arrive before the transient transport document is removed.
  if(message)setTimeout(()=>message.delete().catch(error=>console.warn(ID+' | Ripple cleanup',error)),duration+1000);
}

export async function drawHearingRipple(point,duration,author) {
  const style=globalThis.CONFIG?.Canvas?.pings?.styles?.pulse;
  const Ping=style?.class??globalThis.foundry?.canvas?.interaction?.PulsePing;
  const layer=canvas.stage??canvas.controls?.pings;
  if(typeof Ping==='function'&&typeof layer?.addChild==='function'){
    const ping=new Ping(point,{duration,size:canvas.grid?.size??100,rings:3,color:'#78c8ff',color2:'#ffffff'});
    ping.zIndex=1000000;layer.addChild(ping);try{return await ping.animate();}finally{if(!ping.destroyed)ping.destroy({children:true});}
  }
  return canvas.controls?.drawPing?.(point,{style:'pulse',duration,user:author});
}

export function installHearingRipples() {
  const received=new Set();
  Hooks.on('createChatMessage', (message, _options, creatorId) => {
    const data = message.getFlag?.(ID, 'hearingRipple');
    if (!data || !['seek','search'].includes(data.action) || !game.users.get(creatorId)?.isGM || message.author?.id !== creatorId
      || !message.whisper?.includes(game.user.id) || data.scene !== canvas.scene?.id
      || !Number.isFinite(data.x) || !Number.isFinite(data.y)) return;
    if(message.id && received.has(message.id))return;
    if(message.id){received.add(message.id);if(received.size>500)received.delete(received.values().next().value);}
    const duration = data.duration===undefined ? rippleMilliseconds(game.settings.get(ID, 'hearingRippleDuration')) : rippleMilliseconds(data.duration/1000);
    if (!duration) return;
    // Local native animation only: no pan, token visibility, vision source or fog changes.
    return drawHearingRipple({x:data.x,y:data.y},duration,message.author);
  });
  Hooks.on('renderChatMessageHTML', (message, html) => {
    if (!message.getFlag?.(ID, 'hearingRipple')) return;
    const root = html?.querySelector ? html : html?.[0];
    if (root) root.hidden = true;
  });
}
