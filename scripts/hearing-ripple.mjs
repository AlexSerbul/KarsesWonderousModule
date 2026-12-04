import {MODULE_ID as ID} from './settings.mjs';

export function rippleMilliseconds(seconds) {
  return Math.max(0, Math.min(30, Number.isFinite(seconds) ? seconds : 5)) * 1000;
}

export function hearingRippleEligible({recheck,apply,degree,computed,state,hearing,visualLOS,override}) {
  return !recheck && !!apply && degree>=2 && computed==='hidden' && state==='hidden' && hearing===true && !visualLOS && !override;
}

/** Private, server-authorized delivery; canvas.ping would broadcast the location. */
export async function sendHearingRipple(observer, target) {
  if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
  if (!rippleMilliseconds(game.settings.get(ID, 'hearingRippleDuration'))) return;
  const owners = game.users.filter(user => user.isGM || observer.actor.testUserPermission?.(user, 'OWNER'));
  const point = target.object?.center;
  if (!point || !owners.length) return;
  const duration=rippleMilliseconds(game.settings.get(ID,'hearingRippleDuration'));
  const message = await ChatMessage.create({content: '<span hidden>Hearing location</span>', whisper: owners.map(user => user.id),
    flags: {[ID]: {hearingRipple: {scene: observer.parent.id, x: point.x, y: point.y,duration}}}}, {notify:false});
  // Do not delete in the same delivery cycle. Slower clients still need the
  // create event to arrive before the transient transport document is removed.
  if(message)setTimeout(()=>message.delete().catch(error=>console.warn(ID+' | Ripple cleanup',error)),duration+1000);
}

export function installHearingRipples() {
  const received=new Set();
  Hooks.on('createChatMessage', (message, _options, creatorId) => {
    const data = message.getFlag?.(ID, 'hearingRipple');
    if (!data || !game.users.get(creatorId)?.isGM || message.author?.id !== creatorId
      || !message.whisper?.includes(game.user.id) || data.scene !== canvas.scene?.id
      || !Number.isFinite(data.x) || !Number.isFinite(data.y)) return;
    if(message.id && received.has(message.id))return;
    if(message.id){received.add(message.id);if(received.size>500)received.delete(received.values().next().value);}
    const duration = data.duration===undefined ? rippleMilliseconds(game.settings.get(ID, 'hearingRippleDuration')) : rippleMilliseconds(data.duration/1000);
    if (!duration) return;
    // Local native animation only: no pan, token visibility, vision source or fog changes.
    return canvas.controls?.drawPing?.({x: data.x, y: data.y}, {style: 'pulse', duration, user: message.author});
  });
  Hooks.on('renderChatMessageHTML', (message, html) => {
    if (!message.getFlag?.(ID, 'hearingRipple')) return;
    const root = html?.querySelector ? html : html?.[0];
    if (root) root.hidden = true;
  });
}
