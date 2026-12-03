import {MODULE_ID as ID} from './settings.mjs';

export function rippleMilliseconds(seconds) {
  return Math.max(0, Math.min(30, Number.isFinite(seconds) ? seconds : 5)) * 1000;
}

/** Private, server-authorized delivery; canvas.ping would broadcast the location. */
export async function sendHearingRipple(observer, target) {
  if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
  if (!rippleMilliseconds(game.settings.get(ID, 'hearingRippleDuration'))) return;
  const owners = game.users.filter(user => user.isGM || observer.actor.testUserPermission?.(user, 'OWNER'));
  const point = target.object?.center;
  if (!point || !owners.length) return;
  const message = await ChatMessage.create({content: '', whisper: owners.map(user => user.id),
    flags: {[ID]: {hearingRipple: {scene: observer.parent.id, x: point.x, y: point.y}}}});
  await message?.delete();
}

export function installHearingRipples() {
  Hooks.on('createChatMessage', (message, _options, creatorId) => {
    const data = message.getFlag?.(ID, 'hearingRipple');
    if (!data || !game.users.get(creatorId)?.isGM || message.author?.id !== creatorId
      || !message.whisper?.includes(game.user.id) || data.scene !== canvas.scene?.id
      || !Number.isFinite(data.x) || !Number.isFinite(data.y)) return;
    const duration = rippleMilliseconds(game.settings.get(ID, 'hearingRippleDuration'));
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
