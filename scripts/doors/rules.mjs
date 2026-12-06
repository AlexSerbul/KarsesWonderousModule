/** Pure door rules. This feature depends on the host through adapters only. */
export const DOOR = Object.freeze({REGULAR: 1, SECRET: 2, CLOSED: 0, OPEN: 1, LOCKED: 2});
export const DEFAULTS = Object.freeze({peekable: false, soundproof: false, lockDC: 20, complexity: 3,
  forceDC: null, secretDC: null, trapDC: null, disableDC: null, disableComplexity: 1, disableProgress: 0,
  trapDisabled: false, hazardUuid: '', lockUuid: '', keys: [], progress: 0, jammed: false, broken: false});
export const LOCKS = Object.freeze({poor: {lockDC: 15, complexity: 2}, simple: {lockDC: 20, complexity: 3},
  average: {lockDC: 25, complexity: 4}, good: {lockDC: 30, complexity: 5}, superior: {lockDC: 40, complexity: 6}});
export const LOCK_IDS = Object.freeze({PBlxTrEyr3qXFBqq: 'poor', JZXCTwoIWoGKjMX6: 'simple', q2TYVAMaK6UfenbV: 'average', byKAxLyN7AXySmw7: 'good', '8xWA0demi2yQsl3C': 'superior'});
const FIELDS = new Set(Object.keys(DEFAULTS));
export function configPatch(input) {
  const result = {};
  for (const [key, value] of Object.entries(input ?? {})) {
    if (!FIELDS.has(key)) throw Error(`Unknown door setting: ${key}`);
    if (key === 'hazardUuid' || key === 'lockUuid') {
      if (typeof value !== 'string' || value.length > 300 || value && !(key==='hazardUuid'? /^(Actor\.|Compendium\.)/ : /^(Item\.|Actor\.|Compendium\.)/).test(value)) throw Error('Invalid door document reference');
      result[key] = value;
    } else if (['peekable', 'soundproof', 'jammed', 'broken', 'trapDisabled'].includes(key)) {
      if (typeof value !== 'boolean') throw Error(`Invalid ${key}`); result[key] = value;
    } else if (key === 'keys') {
      if (!Array.isArray(value) || value.length > 100 || value.some(k => typeof k !== 'string' || k.length > 300)) throw Error('Invalid key identifiers');
      result.keys = [...new Set(value)];
    } else {
      if (['forceDC', 'secretDC', 'trapDC', 'disableDC', 'disableComplexity'].includes(key) && (value === '' || value == null)) {result[key] = null; continue;}
      const n = Number(value);
      if (!Number.isInteger(n) || n < (['complexity','disableComplexity'].includes(key) ? 1 : 0) || n > (['complexity','progress','disableComplexity','disableProgress'].includes(key) ? 1000 : 100)) throw Error(`Invalid ${key}`);
      result[key] = n;
    }
  }
  return result;
}
export const doorConfig = input => ({...DEFAULTS, ...configPatch(input)});
export function mergeDoorConfig(current, patch, {appendKeys = false, removeKeys = false} = {}) {
  const clean = configPatch(patch), previous = doorConfig(current);
  if (appendKeys && clean.keys) clean.keys = [...new Set([...previous.keys, ...clean.keys])];
  if (removeKeys && clean.keys) clean.keys = previous.keys.filter(key => !clean.keys.includes(key));
  return {...previous, ...clean};
}
export function doorPoint(wall, point) {
  const [x, y, x2, y2] = wall.c, dx = x2 - x, dy = y2 - y, n = dx * dx + dy * dy;
  if (!n) throw Error('Door has zero length');
  const t = Math.max(0, Math.min(1, ((point.x - x) * dx + (point.y - y) * dy) / n));
  return {x: x + t * dx, y: y + t * dy};
}
export function adjacent(wall, token, scale, max = 5) {
  if (!(scale > 0) || !wall?.c || !token) return false;
  const object = token.object ?? token, center = object.center;
  if (!center) return false;
  const w = object.w ?? 0, h = object.h ?? 0, [ax,ay,bx,by]=wall.c;
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>({x:center.x+x*w/2,y:center.y+y*h/2}));
  let lo=0,hi=1;
  for(const [a,b,c,half] of [[ax,bx,center.x,w/2],[ay,by,center.y,h/2]]){
    if(a===b){if(a<c-half || a>c+half){lo=1;hi=0;break;}}
    else {const values=[(c-half-a)/(b-a),(c+half-a)/(b-a)];lo=Math.max(lo,Math.min(...values));hi=Math.min(hi,Math.max(...values));}
  }
  const distances=corners.map(p=>{const q=doorPoint(wall,p);return Math.hypot(p.x-q.x,p.y-q.y);});
  for(const [x,y] of [[ax,ay],[bx,by]])distances.push(Math.hypot(Math.max(0,Math.abs(x-center.x)-w/2),Math.max(0,Math.abs(y-center.y)-h/2)));
  const distance = lo<=hi ? 0 : Math.min(...distances)/scale;
  const z = Number(token.elevation ?? object.document?.elevation ?? 0), heights = wall.flags?.['wall-height'] ?? {};
  return distance <= max + 1e-7 && z >= (heights.bottom ?? -Infinity) && z <= (heights.top ?? Infinity);
}
export function sideOf(wall, p) {const [x, y, x2, y2] = wall.c; return Math.sign((x2 - x) * (p.y - y) - (y2 - y) * (p.x - x));}
export function farOrigin(wall, center, inset = 2) {
  const p = doorPoint(wall, center), [x, y, x2, y2] = wall.c, length = Math.hypot(x2 - x, y2 - y), side = sideOf(wall, center);
  if (!side) throw Error('Choose a token clearly on one side of the doorway');
  return {x: p.x + (y2 - y) / length * side * inset, y: p.y - (x2 - x) / length * side * inset};
}
export function itemIdentities(item) {
  return new Set([item.getFlag?.('multi-point-token-vision', 'doorKey') ?? item.flags?.['multi-point-token-vision']?.doorKey,
    item.uuid, item.sourceId, item._stats?.compendiumSource, item._stats?.duplicateSource, item.flags?.core?.sourceId]
    .filter(v => typeof v === 'string' && v.length > 0));
}
export function possessesKey(actor, keys) {
  const ids = new Set(keys);
  return Array.from(actor?.items ?? []).some(item => (item.system?.quantity ?? 1) > 0 && [...itemIdentities(item)].some(id => ids.has(id)));
}
export function thievesToolkit(actor) {
  const slugs=new Set(['thieves-toolkit','thieves-toolkit-infiltrator','thieves-tools','infiltrator-thieves-tools','thieves-tools-concealable']);
  const ids=new Set(['zvLyCVD8g2PdHJAc','6nrCxNQFycUVFOV2','Ejmv9IHGp9Ad9dgu']);
  return Array.from(actor?.items ?? []).find(item=>(item.system?.quantity ?? 1)>0 && !item.isBroken && !item.isDestroyed
    && (slugs.has(item.slug ?? item.system?.slug) || [...itemIdentities(item)].some(id=>id.startsWith('Compendium.pf2e.equipment-srd.') && ids.has(id.split('.').at(-1)))));
}
export function actionsFor(wall, config, {isGM = false, inReach = false, hasKey = false, hasTools = false, trapFound = false} = {}) {
  if (!wall?.door || wall.door === DOOR.SECRET && !isGM || !inReach) return [];
  const actions = trapFound && config.trapDC != null && !config.trapDisabled ? ['disable'] : [];
  if(config.broken) return actions;
  if (wall.ds === DOOR.OPEN) return ['close', ...actions];
  if (config.peekable) actions.push('peek');
  if (wall.ds === DOOR.LOCKED) {if(hasTools)actions.push('pick');actions.push('force');} else actions.unshift('open');
  if (hasKey && !config.broken) actions.push(wall.ds === DOOR.LOCKED ? 'unlock' : 'lock');
  return actions;
}
export function lockOutcome(config, degree) {
  if (![0, 1, 2, 3].includes(degree)) throw Error('Missing native degree of success');
  const progress = Math.min(config.complexity, config.progress + (degree === 3 ? 2 : degree === 2 ? 1 : 0));
  return {progress, unlocked: degree >= 2 && progress >= config.complexity, toolkitBroken: degree === 0};
}
export function disableOutcome(config, degree) {
  if (![0,1,2,3].includes(degree)) throw Error('Missing native degree of success');
  const progress = config.disableProgress + (degree === 3 ? 2 : degree === 2 ? 1 : 0);
  return {progress:config.disableComplexity == null ? progress : Math.min(config.disableComplexity,progress),
    disabled:config.disableComplexity != null && progress >= config.disableComplexity, triggered:degree === 0};
}
export function forceOutcome(config, degree) {
  if (![0, 1, 2, 3].includes(degree)) throw Error('Missing native degree of success');
  return {opened: degree >= 2, broken: degree === 2 || config.broken, jammed: degree === 0 || config.jammed};
}
export function lockPreset(item) {
  const dc = item?.system?.lock?.dc, complexity = item?.system?.lock?.complexity;
  if (Number.isInteger(dc) && Number.isInteger(complexity)) return {lockDC: dc, complexity};
  const slug = item?.slug ?? item?.system?.slug ?? '';
  const quality = slug.match(/^lock-(poor|simple|average|good|superior)$/)?.[1]
    ?? (item.pack === 'pf2e.equipment-srd' || item.sourceId?.startsWith('Compendium.pf2e.equipment-srd.') ? LOCK_IDS[item.id] : null);
  if (!quality) throw Error('This item has no validated lock preset; enter DC and complexity manually');
  return {...LOCKS[quality]};
}
export function matchesDoorClick(event, combination) {
  const parts = String(combination).split('+'), e = event.nativeEvent ?? event.data?.originalEvent ?? event;
  const button = parts.pop();
  return e.button === (button === 'right' ? 2 : 0) && ['alt', 'ctrl', 'shift', 'meta'].every(key => !!e[`${key}Key`] === parts.includes(key));
}
export function nativeLevelDC(level, adjustment, api) {
  if (!Number.isInteger(Number(level)) || Number(level) < -1 || Number(level) > 25) throw Error('Level must be -1 to 25');
  if (!['incredibly-easy', 'very-easy', 'easy', 'normal', 'hard', 'very-hard', 'incredibly-hard'].includes(adjustment)) throw Error('Invalid difficulty');
  if (typeof api?.calculateDC === 'function' && typeof api?.adjustDC === 'function') return api.adjustDC(api.calculateDC(Number(level)), adjustment);
  // The supported PF2e builds do not export dc.ts on game.pf2e. Mirror its
  // published native table, including the active Proficiency Without Level variant.
  const table = [13, 14, 15, 16, 18, 19, 20, 22, 23, 24, 26, 27, 28, 30, 31, 32, 34, 35, 36, 38, 39, 40, 42, 44, 46, 48, 50];
  const offsets = {'incredibly-easy': -10, 'very-easy': -5, easy: -2, normal: 0, hard: 2, 'very-hard': 5, 'incredibly-hard': 10};
  return table[Number(level) + 1] - (api?.pwol ? Math.max(0, Number(level)) : 0) + offsets[adjustment];
}

/** The explicit cone is authoritative even if native LOS caches are broader. */
export function peekPointVisible(source,point){
 if(!source.los?.contains(point.x,point.y))return false;
 if(!Number.isFinite(source._kwmBearing))return true;
 const dx=point.x-source.x,dy=point.y-source.y,r=Math.hypot(dx,dy);
 if(r<.01)return true;
 const angle=source._kwmBearing*Math.PI/180;
 return (dx*Math.cos(angle)+dy*Math.sin(angle))/r >= Math.cos(Math.PI/6)-1e-8;
}
