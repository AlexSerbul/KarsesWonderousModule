import {MODULE_ID as ID, getCoverRules} from './settings.mjs';
import {dimensions3D, sampleCreature3D, pointKey3D, wallIntersection3D, sampleVisibility,intervalCategory} from './geometry-3d.mjs';
import {coverMargin,marginPoint} from './cover.mjs';
import {beginProfile, finishProfile, profileRay, cacheSample} from './detection-debug.mjs';
import {surfaceCollision} from './surface-collision.mjs';
const doc = t => t?.document ?? t;
export const threeDEnabled = () => globalThis.game?.settings?.get(ID, 'geometryMode') === '3d';
const key = t => doc(t)?.uuid ?? doc(t)?.id;
const finite = (v, fallback) => v === null || v === undefined || v === '' ? fallback : Number.isFinite(Number(v)) ? Number(v) : fallback;
export function wallVolume(wall) {
  const d = doc(wall), flags = d.flags?.['wall-height'] ?? d.flags?.wallHeight ?? {};
  const volume = {c: d.c, bottom: finite(flags.bottom ?? flags.wallHeightBottom, -Infinity), top: finite(flags.top ?? flags.wallHeightTop, Infinity), document: d, object: d.object ?? wall};
  const levels=[...(d.levels??[])].map(id=>d.parent?.levels?.get?.(id)?.elevation).filter(Boolean);
  if(levels.length)volume.ranges=levels.map(level=>({bottom:Math.max(volume.bottom,level.bottom??-Infinity),top:Math.min(volume.top,level.top??Infinity)})).filter(range=>range.bottom<=range.top);
  if (!Array.isArray(d.c) || d.c.length !== 4 || !d.c.every(Number.isFinite) || volume.bottom > volume.top) throw Error('Invalid wall volume');
  return volume;
}
const sameLevel = (a, b) => (doc(a).level?.id ?? doc(a).level) === (doc(b).level?.id ?? doc(b).level);
const sourceOf = token => token?.vision ?? doc(token)?.object?.vision;
const externalRadius = token => sourceOf(token)?.data?.externalRadius ?? 0;
export function inVisionAngle(origin, point, observer) {
  const data = sourceOf(observer)?.data ?? {}, angle = data.angle ?? 360;
  if (angle >= 360 || Math.hypot(point.x - origin.x, point.y - origin.y) <= externalRadius(observer)) return true;
  if (angle <= 0) return false;
  const bearing = Math.atan2(point.y - origin.y, point.x - origin.x) * 180 / Math.PI;
  return ((bearing - ((data.rotation ?? 0) + 90 - angle / 2)) % 360 + 360) % 360 <= angle;
}
// Keep the FIFO cursor across evictions instead of rescanning deleted slots.
class CollisionCache extends Map {
  #oldest;
  set(key, value) {
    if (this.size >= 20000 && !this.has(key)) {
      this.#oldest ??= this.keys();
      this.delete(this.#oldest.next().value);
    }
    return super.set(key, value);
  }
  clear() {
    this.#oldest = undefined;
    super.clear();
  }
}

export class Geometry3DSystem {
  coverResults = new Map();
  constructor({canvasOf = () => globalThis.canvas, settings = name => game.settings.get(ID, name)} = {}) {
    Object.assign(this, {canvasOf, settings}); this.epoch = 0; this.wallEpoch = 0; this.geometry = new Map(); this.rays = new CollisionCache(); this.inclusions = new CollisionCache(); this.native = new Map(); this.preferred = new Map(); this.stats = {rays: 0, hits: 0, queries: 0, batches: 0};
  }
  invalidate({walls = false} = {}) {this.epoch++; this.native.clear(); this.coverResults.clear(); if (walls) {this.wallEpoch++; this.rays.clear(); this.inclusions.clear();}}
  clear() {this.invalidate({walls: true}); this.geometry.clear(); this.preferred.clear();}
  scale() {const c = this.canvasOf(); return c.dimensions?.distancePixels ?? c.grid.size / c.grid.distance;}
  signature(token) {const d = doc(token), o = d.object ?? token, c = this.canvasOf(); return JSON.stringify([d.parent?.id, Number.isFinite(d.x) && Number.isFinite(d.y) ? [d.x, d.y] : o.center, d.elevation, d.width, d.height, d.level?.id ?? d.level, d.actor?.system?.traits?.size?.value, d.actor?.getFlag?.(ID, 'dimensions3D'), d.getFlag?.(ID, 'dimensions3D'), this.scale(), c.grid.size, c.grid.getTopLeftPoint?.({i: 0, j: 0}), c.dimensions?.sceneX, c.dimensions?.sceneY]);}
  prepareGeometry(token) {
    const sig = this.signature(token), old = this.geometry.get(key(token)); if (old?.signature === sig) return old.sample;
    const c = this.canvasOf(), square = c.grid?.isSquare !== false;
    if (!square && !c.grid.isGridless) throw Error('3D geometry currently supports square and gridless scenes');
    const gridOrigin = c.grid.getTopLeftPoint?.({i: 0, j: 0});
    const sample = sampleCreature3D(dimensions3D(token, this.scale(), c.grid.size), {size: square ? c.grid.size : this.scale() * 5, x: gridOrigin?.x ?? c.dimensions?.sceneX ?? 0, y: gridOrigin?.y ?? c.dimensions?.sceneY ?? 0});
    // Foundry PointSource._initialize rounds x/y, including for off-grid tokens.
    // Safety rays and native cache keys must use the same actual source positions.
    sample.origins = sample.origins.map(p => ({...p, x: Math.round(p.x), y: Math.round(p.y)}));
    this.geometry.set(key(token), {signature: sig, sample}); return sample;
  }
  peekGeometry(token) {return this.geometry.get(key(token))?.sample;}
  query(a, points) {
    const xs = [a.x, ...points.map(p => p.x)], ys = [a.y, ...points.map(p => p.y)];
    const r = {x: Math.min(...xs) - 1, y: Math.min(...ys) - 1, width: Math.max(...xs) - Math.min(...xs) + 2, height: Math.max(...ys) - Math.min(...ys) + 2};
    const c = this.canvasOf(); if (!c.walls?.quadtree?.getObjects) throw Error('Native wall spatial index unavailable');
    this.stats.queries++;
    const rectangle = globalThis.PIXI?.Rectangle ? new PIXI.Rectangle(r.x, r.y, r.width, r.height) : r;
    return [...c.walls.quadtree.getObjects(rectangle)].map(wallVolume);
  }
  applies(wall, a, observer, type = 'sight') {
    const d = wall.document, level = doc(observer)?.level?.id ?? doc(observer)?.level;
    if (d.levels?.size && level && !d.levels.has(level) && !wall.ranges) return false;
    if (d.isOpen || d.door && d.ds === (globalThis.CONST?.WALL_DOOR_STATES?.OPEN ?? 1)) return false;
    if ((d[type] ?? 20) === 0) return false;
    // An isolated native inclusion probe preserves one-way/proximity/window rules. Wall Height's
    // horizontal-origin filter has no token context here; height is tested at the actual 3D intersection.
    const c = this.canvasOf(), Backend = globalThis.CONFIG?.Canvas?.polygonBackends?.sight, edge = d.edge ?? wall.object?.edge;
    if (typeof Backend === 'function' && Backend.prototype?._testEdgeInclusion && edge) {
      const inclusionKey = [d.uuid ?? d.id ?? d.c.join(','), level, type, externalRadius(observer), pointKey3D(a)].join('|');
      if (this.inclusions.has(inclusionKey)) {cacheSample('3d-native-inclusion', true); return this.inclusions.get(inclusionKey);}
      cacheSample('3d-native-inclusion', false);
      const probeLevel=d.levels?.size && level && !d.levels.has(level) ? [...d.levels][0] : observer?.vision?.level ?? doc(observer)?.object?.vision?.level ?? c.level;
      const probe = new Backend(); probe.initialize(a, {type, source: null, level:probeLevel,
        useThreshold: true, boundaryShapes: [], externalRadius: externalRadius(observer)});
      // v13 stores this table on config; v14 stores it on the polygon instance.
      // Passing undefined here makes the native evaluator throw at edgeTypes.wall.
      const edgeTypes = probe._edgeTypes ?? probe.config?.edgeTypes;
      if (!edgeTypes) throw Error('Native wall edge-type configuration unavailable');
      const result = probe._testEdgeInclusion(edge, edgeTypes);
      this.inclusions.set(inclusionKey, result); return result;
    }
    if (d.dir) {const [x, y, x2, y2] = d.c, side = Math.sign((x2 - x) * (a.y - y) - (y2 - y) * (a.x - x)); if (side && side === (d.dir === 1 ? -1 : 1)) return false;}
    // Do not silently turn unknown proximity walls into ordinary walls.
    if (![0, 10, 20].includes(d[type] ?? 20)) throw Error('Native proximity/window inclusion API unavailable');
    return true;
  }
  blocked(a, b, observer, profile = null, type = 'sight', candidates = null, includeTargetContact = false) {
    const d = doc(observer), cacheKey = [d.parent?.id, d.level?.id ?? d.level, this.wallEpoch, type, externalRadius(observer), pointKey3D(a), pointKey3D(b),includeTargetContact].join('|');
    if (this.rays.has(cacheKey)) {this.stats.hits++; cacheSample('3d-rays', true); return profileRay(profile, a, b, this.rays.get(cacheKey), '3d');}
    cacheSample('3d-rays', false); this.stats.rays++;
    const c = this.canvasOf();
    let blocked = surfaceCollision(c,a,b,type);
    let firstLimited;
    for (const wall of blocked ? [] : typeof candidates === "function" ? candidates() : candidates ?? this.query(a, [b])) {
      const t = wallIntersection3D(a, b, wall,{includeTargetContact}); if (t === null || !this.applies(wall, a, observer, type)) continue;
      if (wall.document[type] === (globalThis.CONST?.WALL_SENSE_TYPES?.LIMITED ?? 10)) {
        const crossing = t.toFixed(9);
        firstLimited ??= crossing;
        if (crossing === firstLimited) continue;
      }
      blocked = true; break;
    }
    this.rays.set(cacheKey, blocked); return profileRay(profile, a, b, blocked, '3d');
  }
  safeOrigins(sample, observer) {
    const radius = externalRadius(observer);
    if (sample.safeEpoch === this.wallEpoch && sample.safeRadius === radius) return sample.safe;
    const center = sample.origins[0];
    const probes = sample.origins.flatMap(p => [{...p, x: p.x - 2, y: p.y - 2}, {...p, x: p.x + 2, y: p.y + 2}]);
    const candidates = this.query(center, probes);
    const blocked = (a, b, type = 'sight') => this.blocked(a, b, observer, null, type, candidates);
    // A small bidirectional probe prevents origins on walls and relocation across walls.
    const safe = p => [[1, 0], [0, 1], [1, 1], [1, -1]].every(([dx, dy]) => {
      const a = {...p, x: p.x - dx, y: p.y - dy}, b = {...p, x: p.x + dx, y: p.y + dy};
      return !blocked(a, b) && !blocked(b, a) && !blocked(a, b, 'move') && !blocked(b, a, 'move');
    });
    sample.safe = !safe(center) ? [] : sample.origins.filter(p => (p === center || safe(p)) && !blocked(center, p) && !blocked(p, center) && !blocked(center, p, 'move') && !blocked(p, center, 'move'));
    sample.safeEpoch = this.wallEpoch; sample.safeRadius = radius;
    return sample.safe;
  }
  cachedSafeOrigins(token) {const sample = this.peekGeometry(token); return sample?.safeEpoch === this.wallEpoch && sample.safeRadius === externalRadius(token) ? sample.safe : [];}
  alignSource(token, source) {
    const sample = this.prepareGeometry(token), center = sample.origins[0];
    if (Number.isFinite(source?.x) && Number.isFinite(source?.y) && (center.x !== source.x || center.y !== source.y)) {
      sample.origins[0] = {...center, x: source.x, y: source.y}; delete sample.safeEpoch;
    }
    this.safeOrigins(sample, token); return sample;
  }
  classifier(observer, candidates) {
    let surfaces;
    return (origin, points) => {
      const walls = candidates ? candidates() : this.query(origin, points);
      const c = this.canvasOf();
      surfaces ??= (c.tiles?.placeables?.length ?? c.scene?.tiles?.size ?? 0)>0 || typeof c.scene?.testSurfaceCollision === 'function' && (typeof c.scene?.getSurfaces !== 'function' || c.scene.getSurfaces({type: 'sight'}).length > 0);
      if (!walls.length) return surfaces ? null : true;
      if (points.length === 1) return null;
      const xs = points.map(p => p.x), ys = points.map(p => p.y), zs = points.map(p => p.elevation);
      const corners = []; for (const x of [Math.min(...xs), Math.max(...xs)]) for (const y of [Math.min(...ys), Math.max(...ys)]) for (const elevation of [Math.min(...zs), Math.max(...zs)]) corners.push({x, y, elevation});
      // A normal, two-way rectangular wall's shadow is convex beyond its plane. Prove
      // every enclosing-box corner blocked by the SAME wall; otherwise subdivide/test.
      for (const wall of walls) if ((wall.document.sight ?? 20) === 20 && !wall.document.dir && !wall.document.threshold?.sight
        && corners.every(p => wallIntersection3D(origin, p, wall) !== null) && this.applies(wall, origin, observer)) return false;
      return null;
    };
  }
  cover(attacker, target, {exhaustive = false} = {}) {
    if (!sameLevel(attacker, target)) return {status: 'unavailable', reason: '3D cover across native scene levels is not supported'};
    const profile = beginProfile('3d-attack-cover'), a = this.prepareGeometry(attacker), t = this.prepareGeometry(target);
    const before = {...this.stats}, preferredKey = key(attacker) + '|' + key(target);
    const baseOrigins = this.safeOrigins(a, attacker), metrics = {}, rules=getCoverRules({get: (_id, name) => this.settings(name)});
    const footprint=sample=>({center:{x:sample.dim.x,y:sample.dim.y},w:sample.dim.right-sample.dim.left,h:sample.dim.back-sample.dim.top});
    const af=footprint(a),tf=footprint(t),margin=coverMargin(af,tf,this.canvasOf().grid.size,this.settings('coverMarginPercent'));
    const hierarchy = !!this.settings('geometry3DHierarchy');
    // Sample identity changes with position, dimensions, level or elevation.
    // A fresh safe-origin array also invalidates a realigned native source.
    const signature = JSON.stringify([margin, rules, hierarchy, externalRadius(attacker)]);
    const cached = this.coverResults.get(preferredKey);
    if (!profile && !exhaustive && cached?.origins === baseOrigins && cached.target === t && cached.signature === signature) {
      const hit = structuredClone(cached.result);
      Object.assign(hit.metrics, {resultCacheHit:true, rays:0, collisionCacheHits:0, collisionCacheMisses:0, wallQueries:0});
      return hit;
    }
    // All translated samples stay inside the two token footprints.
    let walls;
    const candidates = () => walls ??= this.query(a.origins[0], [...a.origins, ...[a,t].flatMap(({dim}) =>
      [{x:dim.left,y:dim.top},{x:dim.right,y:dim.back}])]);
    const coverRay = (from,to) => this.blocked(from,to,attacker,profile,'sight',candidates);
    // Cube vertices on a wall are not exposed body: sample just inside the
    // outer footprint, retaining elevations, internal grid seams and weights.
    // Each XY corner has two height samples; give the center equal combined
    // weight so full-height walls preserve the configured five-point mapping.
    const targetPoints=t.points.map(point=>({...marginPoint(point,tf,0,0),weight:point.weight*(point.central?2:1)}));
    const currentKeys = new Set(targetPoints.map(pointKey3D)), preferred = new Set([...(this.preferred.get(preferredKey) ?? [])].filter(k => currentKeys.has(k)));
    const classifier=hierarchy?this.classifier(attacker,candidates):null;
    const baseline=sampleVisibility(baseOrigins,targetPoints,coverRay,{rules,exhaustive,preferred,classify:classifier,metrics,zScale:this.scale()});
    let result=baseline,origins=baseOrigins,trials=1;
    // No translated trial can improve a full view, or change a category which is
    // uniform above the proven lower bound. Keep ordinary clear attacks cheap.
    const settled=baseline.percentage===100 || !exhaustive && baseline.status==='calculated' && intervalCategory(baseline.visibilityMin,100,rules)===baseline.coverType;
    if(margin && !settled){
      origins=baseOrigins.map(point=>({...point,shift:{x:0,y:0}}));
      const physical=(from,to)=>this.blocked(from,to,attacker,profile,'move');
      for(const [sx,sy] of [[0,-1],[0,1],[-1,0],[1,0],[-1,-1],[1,-1],[-1,1],[1,1]]){
        const length=Math.hypot(sx,sy),dx=sx*margin/length,dy=sy*margin/length;
        const shifted={origins:a.origins.map(p=>marginPoint(p,af,dx,dy))};
        const safe=this.safeOrigins(shifted,attacker).filter(p=>!physical(a.origins[0],p)&&!physical(p,a.origins[0])
          &&!this.blocked(a.origins[0],p,attacker,profile)&&!this.blocked(p,a.origins[0],attacker,profile));
        origins.push(...safe.map(p=>({...p,shift:{x:dx,y:dy}})));trials++;
      }
      const targetPoint=(origin,point)=>marginPoint(point,tf,origin.shift.x,origin.shift.y);
      // Every origin owns one coherent translated target set. Weighted interval
      // bounds span ALL trials, never union partial views or compare categories.
      result=sampleVisibility(origins,targetPoints,(from,to)=>coverRay(from,from.shift.x||from.shift.y?targetPoint(from,to):to),{rules,exhaustive,preferred,
        classify:classifier?(from,points)=>classifier(from,from.shift.x||from.shift.y?points.map(p=>targetPoint(from,p)):points):null,metrics,zScale:this.scale()});
    }
    this.preferred.set(preferredKey, preferred); if (this.preferred.size > 1000) this.preferred.delete(this.preferred.keys().next().value);
    Object.assign(metrics, {rawPoints: t.rawCount, deduplicated: t.rawCount - t.points.length, columns: t.columns.length,
      marginTrials:trials,marginPixels:margin,collisionCacheHits: this.stats.hits - before.hits, collisionCacheMisses: this.stats.rays - before.rays, wallQueries: this.stats.queries - before.queries});
    if (profile) profile.points = [...origins, ...targetPoints]; finishProfile(profile, {...result, metrics});
    const output = {...result, geometryMode: '3d', calculationMode: '3d-margin',marginPixels:margin,baselineVisibilityMin:baseline.visibilityMin, metrics};
    if (!profile && output.status === 'calculated') {
      if (this.coverResults.size >= 256 && !cached) this.coverResults.delete(this.coverResults.keys().next().value);
      this.coverResults.set(preferredKey, {origins:baseOrigins, target:t, signature, result:structuredClone(output)});
    }
    return output;
  }
  visible(observer, target, {testPoint=null}={}) {
    const a = this.prepareGeometry(observer), t = this.prepareGeometry(target), profile = beginProfile('3d-vision');
    const allowed=testPoint?new Map():null,canSee=point=>{if(!testPoint)return true;const key=pointKey3D(point);if(!allowed.has(key))allowed.set(key,testPoint(point));return allowed.get(key);};
    // A cube corner touching an opaque wall is not a visible sliver of its body.
    // Keep this strict endpoint test separate from cover/origin-safety ray caches.
    const origins = this.safeOrigins(a, observer);
    // One enclosing query per pair, only after a ray misses the cache.
    let walls;
    const candidates = () => walls ??= this.query(origins[0], [...origins, ...t.points]);
    const result = sampleVisibility(origins, t.points, (a, b) => !inVisionAngle(a, b, observer) || !canSee(b) || this.blocked(a, b, observer, profile,'sight',candidates,true), {any: true, zScale: this.scale()});
    if (profile) profile.points = [...a.origins, ...t.points]; finishProfile(profile, result);
    return result.visible === true;
  }
  prepareNative(observer, targets) {
    const profile = beginProfile('3d-native-preparation');
    let prepared = 0;
    const a = this.alignSource(observer, sourceOf(observer)), origins = this.safeOrigins(a, observer);
    const originKey = origins.map(pointKey3D).join('|');
    for (const target of targets) {
      if (key(target) === key(observer) || !sameLevel(observer, target)) {this.native.delete(key(observer) + '|' + key(target)); continue;}
      const t = this.prepareGeometry(target), pair = key(observer) + '|' + key(target), previous = this.native.get(pair);
      if (previous?.epoch === this.epoch && previous.targetSample === t && previous.originKey === originKey) continue;
      const hits = new Set(), candidates = origins.length ? this.query(origins[0], [...origins, ...t.points]) : [];
      for (const origin of origins) for (const p of t.points) if (!this.blocked(origin, p, observer, profile, 'sight', candidates)) hits.add(pointKey3D(origin) + '|' + pointKey3D(p));
      this.native.set(pair, {hits, epoch: this.epoch, targetSample: t, originKey});
      prepared++;
    }
    if (profile) profile.points = a.origins; finishProfile(profile, {targets: targets.length, preparedPairs: prepared, ...this.stats});
    return prepared;
  }
  nativeLOS(source, target, point) {
    if (!sameLevel(source.object, target)) return false;
    const entry = this.native.get(key(source.object) + '|' + key(target));
    if (!entry || entry.epoch !== this.epoch) return false;
    return entry.hits.has(pointKey3D({x: source.x, y: source.y, elevation: source.elevation}) + '|' + pointKey3D(point));
  }
  prepareChanged(tokens, changed = null) {
    let prepared = 0;
    if (!changed) {
      const active = new Set(tokens.map(key));
      for (const pair of this.native.keys()) if (pair.split('|').some(id => !active.has(id))) this.native.delete(pair);
    }
    const list = changed ? tokens.filter(t => key(t) === key(changed)) : tokens;
    for (const token of list) if (sourceOf(token)?.active) {
      this.alignSource(token, sourceOf(token)); sourceOf(token).syncCorners?.();
    }
    for (const observer of tokens) if (sourceOf(observer)?.active)
      prepared += this.prepareNative(observer, changed && key(observer) !== key(changed) ? list : tokens);
    return prepared;
  }
}
export const geometry3D = new Geometry3DSystem();
export function installGeometry3D() {
  // Native five-point sources render at eye elevation. The body sampler is only
  // used by attack cover and explicit detection actions, never by animation hooks.
  const invalidate = () => geometry3D.clear();
  Hooks.on('canvasTearDown', invalidate);
  Hooks.on('canvasReady', invalidate);
  const viewed=document=>{const scene=document?.parent?.documentName==='Region'?document.parent.parent:document?.parent;return !!scene&&scene.id===globalThis.canvas?.scene?.id;};
  for (const name of ['createWall', 'updateWall', 'deleteWall', 'createTile','updateTile','deleteTile', 'createRegion', 'updateRegion', 'deleteRegion','createRegionBehavior','updateRegionBehavior','deleteRegionBehavior','createLevel','updateLevel','deleteLevel'])
    Hooks.on(name, document => {if(viewed(document))geometry3D.invalidate({walls: true});});
  for(const name of ['createAmbientLight','updateAmbientLight','deleteAmbientLight'])Hooks.on(name,document=>{if(viewed(document))geometry3D.invalidate();});
  Hooks.on('updateScene',(scene,change)=>{if(scene.id===globalThis.canvas?.scene?.id&&['grid','width','height','padding','levels','background','foreground','environment','globalLight','darkness','tokenVision'].some(k=>Object.hasOwn(change,k)))geometry3D.invalidate({walls:true});});
  Hooks.on('deleteToken', token => {geometry3D.geometry.delete(key(token));});
  const dimensionsChanged = change => !!change.flags?.[ID]?.dimensions3D
    || Object.keys(change).some(name => name.startsWith(`flags.${ID}.dimensions3D`));
  let refreshing = false;
  const refreshDimensions = () => {
    if (refreshing || !threeDEnabled() || !canvas.ready) return;
    refreshing = true;
    setTimeout(() => {refreshing = false; geometry3D.clear();
      if (canvas.ready) canvas.perception.update({initializeVision: true, refreshVision: true});}, 0);
  };
  Hooks.on('updateToken', (_token, change) => {if (dimensionsChanged(change)) refreshDimensions();});
  Hooks.on('updateActor', (_actor, change) => {if (dimensionsChanged(change) || change.system?.traits?.size || Object.hasOwn(change, 'system.traits.size.value')) refreshDimensions();});
  Hooks.on('updateSetting', setting => {if (setting.key === ID + '.geometryMode' || setting.key?.startsWith('wall-height.')) invalidate();});
  game.modules.get(ID).api = {...game.modules.get(ID).api, geometry3D: {
    update: () => {invalidate(); if (canvas.ready) canvas.perception.update({initializeVision: true, refreshVision: true});},
    stats: () => ({...geometry3D.stats})
  }};
}
