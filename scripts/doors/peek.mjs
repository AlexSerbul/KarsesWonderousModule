import {chainMethod} from '../wrappers.mjs';
import {MODULE_ID as ID} from '../settings.mjs';
import {adjacent, farOrigin,peekPointVisible} from './rules.mjs';
import {doorStamp} from './service.mjs';
export function conePoints(origin, radius, bearing, degrees = 60, steps = 24) {
  const points = [origin.x, origin.y];
  for (let i = 0; i <= steps; i++) {const angle = (bearing - degrees / 2 + degrees * i / steps) * Math.PI / 180;
    points.push(origin.x + radius * Math.cos(angle), origin.y + radius * Math.sin(angle));}
  return points;
}
/** Coalesce mouse input to 20 Hz, without accumulating a queue or idle polling. */
export function latestThrottle(callback, {interval = 50, now = () => performance.now(), schedule = setTimeout, cancel = clearTimeout} = {}) {
  let timer = null, last = -Infinity, latest;
  return {push(value) {latest = value; if (timer != null) return;
    timer = schedule(() => {timer = null; last = now(); callback(latest);}, Math.max(0, interval - (now() - last)));},
  stop() {if (timer != null) cancel(timer); timer = null;}};
}
export function installPeeking() {
  let current = null;
  const backend = CONFIG.Canvas.polygonBackends.sight;
  const original = backend.prototype._testEdgeInclusion;
  const inclusion = function(wrapped, edge, ...args) {
    const ignored = this.config?.source?._kwmPeekDoor;
    if (ignored && ignored === (edge.object?.document?.uuid ?? edge.object?.uuid)) return false;
    return wrapped(edge, ...args);
  };
  if (globalThis.libWrapper?.register) libWrapper.register(ID, 'CONFIG.Canvas.polygonBackends.sight.prototype._testEdgeInclusion', inclusion, 'MIXED');
  else backend.prototype._testEdgeInclusion = function(...args) {return inclusion.call(this, original.bind(this), ...args);};
  // A doorway source must never extend hearing, scent or other nonvisual modes.
  for (const [id, mode] of Object.entries(CONFIG.Canvas.detectionModes)) {
    if (['basicSight', 'lightPerception', 'seeInvisibility'].includes(id)) continue;
    chainMethod(mode,'testVisibility',`CONFIG.Canvas.detectionModes[${JSON.stringify(id)}].testVisibility`,test=>function(source, ...args) {return source._kwmPeekDoor ? false : test.call(this, source, ...args);});
  }
  // Some native visual modes intentionally ignore a source's angle and recast
  // 360-degree LOS. Gate every peek visual test by the current clipped polygon.
  for(const id of ['basicSight','lightPerception','seeInvisibility']){
    const mode=CONFIG.Canvas.detectionModes[id];if(!mode?.testVisibility)continue;
    chainMethod(mode,'testVisibility',`CONFIG.Canvas.detectionModes[${JSON.stringify(id)}].testVisibility`,test=>function(source,modeConfig,config){
      if(!source?._kwmPeekDoor)return test.call(this,source,modeConfig,config);
      const tests=(config?.tests ?? []).filter(t=>peekPointVisible(source,t.point));
      return tests.length>0 && test.call(this,source,modeConfig,{...config,tests});
    });
  }
  const stop = () => {
    if (!current) return;
    const old = current; current = null; old.throttle.stop();
    old.parent._kwmPeekSources = (old.parent._kwmPeekSources ?? []).filter(source => source !== old.source);
    canvas.stage.off('pointermove', old.mouse); window.removeEventListener('keydown', old.key);
    old.source.remove(); old.source.destroy();
    canvas.perception.update({refreshVision: true, refreshLighting: true, refreshOcclusionMask: true});
  };
  const start = async grant => {
    stop();
    const wall = await fromUuid(grant.wall), token = await fromUuid(grant.token);
    if (!canvas.ready || wall?.parent?.id !== canvas.scene.id || token?.parent?.id !== canvas.scene.id
      || doorStamp(wall) !== grant.stamp || !token.actor?.isOwner || !token.object?.vision?.active
      || !adjacent(wall, token, canvas.dimensions.distancePixels)) throw Error('Select and control the adjacent creature before peeking');
    const parent = token.object.vision, origin = farOrigin(wall, token.object.center, 2);
    if (parent.isBlinded) throw Error('This creature cannot peek while its visual sense is suppressed');
    class PeekSource extends CONFIG.Canvas.visionSourceClass {
      _createShapes() {
        // Build unrestricted native doorway LOS once. On rotation reuse it,
        // retaining native restricted-light shapes and all other wall geometry.
        if (!this._kwmDoorPolygon) {super._createShapes(); this._kwmDoorPolygon = this.los.clone();}
        const angle = this._kwmBearing ?? 0;
        const cone = new PIXI.Polygon(conePoints(this, canvas.dimensions.maxR, angle));
        this.los = this._kwmDoorPolygon.applyConstraint(cone);
        this.light = this._createLightPolygon(); this.shape = this._createRestrictedPolygon();
      }
    }
    const source = new PeekSource({object: token.object, sourceId: `${ID}.peek.${game.user.id}`});
    source._kwmPeekDoor = wall.uuid;
    const data = {...foundry.utils.deepClone(parent.data), ...origin, angle: 360};
    const fixed = JSON.stringify([token.x, token.y, token.elevation, token.width, token.height]);
    const valid = () => canvas.scene?.id === wall.parent.id && doorStamp(wall) === grant.stamp
      && fixed === JSON.stringify([token.x, token.y, token.elevation, token.width, token.height])
      && adjacent(wall, token, canvas.dimensions.distancePixels);
    const paint = point => {
      if (!valid()) {stop(); return;}
      source._kwmBearing = Math.atan2(point.y - origin.y, point.x - origin.x) * 180 / Math.PI;
      source.blinded = {...parent.blinded}; source.suppression = {...parent.suppression};
      // The LOS polygon already contains the 60-degree clip. Keep native angle at
      // 360 so angle-ignoring PF2e modes reuse it instead of recasting a full ray.
      source.initialize(data, {reset: true}); source.data.rotation = source._kwmBearing - 90;
      source.add();
      if (!(parent._kwmPeekSources ?? []).includes(source)) (parent._kwmPeekSources ??= []).push(source);
      canvas.perception.update({refreshVision: true, refreshLighting: true, refreshOcclusionMask: true});
    };
    const throttle = latestThrottle(paint);
    const mouse = event => throttle.push(event.getLocalPosition(canvas.stage));
    const key = event => {if (event.key === 'Escape') {event.preventDefault(); stop();}};
    current = {source, parent, token: token.uuid, actor:token.actor.uuid, wall: wall.uuid, throttle, mouse, key};
    canvas.stage.on('pointermove', mouse); window.addEventListener('keydown', key);
    paint({x: origin.x + origin.x - token.object.center.x, y: origin.y + origin.y - token.object.center.y});
    ui.notifications.info('Peeking — move the mouse to look; Escape ends peeking.');
  };
  Hooks.on('updateToken', token => {if (current?.token === token.uuid) stop();});
  Hooks.on('refreshToken', (token, flags) => {if (current?.token === token.document.uuid && (flags.refreshPosition || flags.refreshElevation)) stop();});
  for (const hook of ['updateWall', 'deleteWall', 'createWall', 'canvasTearDown', 'controlToken']) Hooks.on(hook, stop);
  Hooks.on('applyTokenStatusEffect', token => {if (current?.token === token.document.uuid) stop();});
  Hooks.on('updateActor',actor=>{if(current?.actor===actor.uuid)stop();});
  for(const hook of ['createItem','updateItem','deleteItem'])Hooks.on(hook,item=>{if(current?.actor===item.actor?.uuid)stop();});
  Hooks.on('updateScene',scene=>{if(current && scene.id===canvas.scene?.id)stop();});
  return {start, stop};
}
