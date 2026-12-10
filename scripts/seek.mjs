import {soundless,silenceVolumes,silenceCollision} from './hearing.mjs';
import {rememberTruesightVisual,truesightConfirmed} from './truesight-contact.mjs';
import {peekPointVisible} from './doors/rules.mjs';
import {beginProfile, finishProfile, cacheSample} from "./detection-debug.mjs";
import {geometry3D} from "./vision-3d.mjs";
import {MODULE_ID as ID} from "./settings.mjs";
import {reversedSoundDirection, auditSenses, senseDistance, hasDisappearance, seesInvisibleSense,hearingSense} from "./stealth-senses.mjs";
import {degreeOfSuccess} from "./stealth-rules.mjs";
import {lookupHearing, prepareScentObserver,elevatedScentPoints} from "./scent.mjs";
import {dimensions3D} from './geometry-3d.mjs';
import {distance3D} from './scent-3d.mjs';
import {explorationBase,explorationEnvironment} from './exploration-session.mjs';
const get = key => game.settings.get(ID, key);
const doc = token => token?.document ?? token;
const has = (actor, slug) => actor?.hasCondition?.(slug) || actor?.statuses?.has?.(slug);
export function seekAction(context) {
  if (context?.isReroll || !["perception-check", "skill-check", "check"].includes(context?.type)) return null;
  const options = new Set(context.options ?? []);
  return context.kwmSearch || options.has("action:search") ? "search" : options.has("action:seek") || context.action === "seek" ? "seek" : null;
}
function areaPoints(target) {
  const object = target?.object ?? target, bounds = object?.mechanicalBounds;
  const center = object?.center;
  if (!center || !Number.isFinite(center.x) || !Number.isFinite(center.y)) return [];
  const points = [center];
  if (bounds && [bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isFinite)) {
    const inset = Math.min(canvas.grid?.size ?? 100, bounds.width, bounds.height) / 2;
    for (const x of [bounds.x + inset, bounds.x + bounds.width - inset]) for (const y of [bounds.y + inset, bounds.y + bounds.height - inset]) points.push({x, y});
  }
  return points;
}
/** Sensory reach uses actual inset footprint corners, including for one-square tokens. */
export function targetPoints(target) {
  const object = target?.object ?? target, center = object?.center;
  if (!center || ![center.x, center.y].every(Number.isFinite)) return [];
  const w = object.w ?? object.mechanicalBounds?.width, h = object.h ?? object.mechanicalBounds?.height;
  if (![w, h].every(Number.isFinite) || Math.min(w, h) < 8) return [center];
  const inset = Math.min(Math.min(w, h) / 4, Math.max(2, Math.min(w, h) * 0.04));
  return [center, ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => ({
    x: center.x + sx * (w / 2 - inset), y: center.y + sy * (h / 2 - inset)}))];
}
export function inSeekArea(target, area) {
  if (!area) return true;
  if (area.scene !== doc(target)?.parent?.id) return false;
  const level = typeof doc(target)?.level === "string" ? doc(target).level : doc(target)?.level?.id;
  if (!Number.isFinite(area.elevation) && area.level && level && level !== area.level) return false;
  const points = areaPoints(target);
  if (!points.length || !Number.isFinite(area.x) || !Number.isFinite(area.y) || !(area.radius > 0)) return null;
  for (const point of points) {
    let distance;
    if(Number.isFinite(area.elevation)){
      const scale=canvas.dimensions?.distancePixels??canvas.grid.size/canvas.grid.distance;
      const d=dimensions3D(target,scale,canvas.grid.size),elevation=Math.max(d.bottom,Math.min(d.bottom+d.height,area.elevation));
      distance=distance3D({...area,elevation:area.elevation},{...point,elevation},canvas.grid.size,canvas.grid.distance??5,{gridless:canvas.grid.isGridless});
    } else distance = canvas.grid?.measurePath?.([{x: area.x, y: area.y}, point])?.distance;
    if (!Number.isFinite(distance)) return null;
    if (distance <= area.radius) return true;
  }
  return false;
}
async function placeSeekArea(radius) {
  const scene = canvas.scene;
  if (!canvas.ready || !scene) return null;
  ui.notifications.info("Place your Seek burst. Right-click or Escape cancels without rolling.");
  if (game.release?.generation >= 14) {
    const region = await canvas.regions.placeRegion({name: "Seek", shapes: [{type: "circle", x: 0, y: 0,
      radius: radius * canvas.dimensions.distancePixels, gridBased: true}], color: String(game.user.color),
      levels: canvas.level ? [canvas.level.id] : [], highlightMode: "coverage", displayMeasurements: true,
      restriction: {enabled: true}}, {create: false});
    const shape = region?.shapes?.[0];
    return shape ? {scene: scene.id, x: shape.x, y: shape.y, radius, level: canvas.level?.id ?? null} : null;
  }
  // PF2e v13 createPreview returns immediately; the create hook confirms placement.
  const nonce = foundry.utils.randomID();
  return new Promise(resolve => {
    let done = false;
    const initial = canvas.activeLayer;
    const finish = area => {
      if (done) return; done = true;
      Hooks.off("createMeasuredTemplate", placed); Hooks.off("canvasTearDown", cancel);
      canvas.stage.off("rightdown", cancel); document.removeEventListener("keydown", key);
      if (!area) canvas.templates.clearPreviewContainer();
      initial?.activate?.(); resolve(area);
    };
    const cancel = () => finish(null), key = event => {if (event.key === "Escape") cancel();};
    const placed = template => {
      if (template.getFlag(ID, "seekNonce") !== nonce) return;
      finish({scene: scene.id, x: template.x, y: template.y, radius: template.distance, level: null});
      template.delete().catch(error => console.warn(ID + " | Remove temporary Seek template manually", error));
    };
    Hooks.on("createMeasuredTemplate", placed); Hooks.on("canvasTearDown", cancel);
    canvas.templates.createPreview({t: "circle", user: game.user.id, distance: radius, fillColor: String(game.user.color),
      flags: {[ID]: {seekNonce: nonce}, pf2e: {areaShape: "burst"}}}).then(() => {
      if (done) return;
      canvas.stage.on("rightdown", cancel); document.addEventListener("keydown", key);
    }).catch(error => {console.error(error); cancel();});
  });
}
export function nativeHearingReach(seeker, target, distance) {
  const modes = Object.entries(doc(seeker)?.detectionModes ?? []);
  const mode = modes.find(([key, value]) => (value.id ?? key) === "hearing" && value.enabled)?.[1];
  const hearing=hearingSense(seeker.actor);
  if (!hearing || soundless(target.actor) || !mode) return false;
  if(distance===null||distance>hearing.range)return false;
  if (Number.isFinite(mode.range) && distance !== null && distance > mode.range) return false;
  if (distance === null && Number.isFinite(mode.range)) return null;
  const source = seeker.object?.vision, backend = globalThis.CONFIG?.Canvas?.polygonBackends?.sound;
  if (!source || !backend?.testCollision) return null;
  try {const origin=elevatedScentPoints(seeker)[0],point=elevatedScentPoints(target)[0];
    if(!origin||!point)return null;
    if(silenceCollision(silenceVolumes(canvas),origin,point))return false;
    return backend.testCollision(origin, point,
    {type: "sound", mode: "any", source, useThreshold: true,
      ...reversedSoundDirection()}) === false;
  } catch {return null;}
}
function soundReach(seeker, target) {
  if (!hearingSense(seeker.actor) || soundless(target.actor)) return false;
  // Only a prepared event-time cache is read here. No sound-source/detection-mode gate.
  return lookupHearing(seeker, target)?.reachable ?? false;
}

const seekVisualAreas = new WeakMap();
const visualSignature = seeker => [explorationEnvironment(),seeker.parent?.id,seeker.object?.center?.x,seeker.object?.center?.y,seeker.x,seeker.y,seeker.elevation,seeker.rotation,seeker.level?.id??seeker.level, ...[seeker.object?.vision, ...(seeker.object?.vision?._mpvChildren ?? [])].flatMap(source =>
  [source?.updateId, source?.x, source?.y, source?.elevation, source?._mpvSingleWindowCone])].join(":");
/** Event-time scene-wide polygons remove token detection/range gates, retaining native wall/window geometry. */
export function prepareVisualSeek(seeker) {
  seeker = doc(seeker);
  const saved=seekVisualAreas.get(seeker),signature=visualSignature(seeker);
  if(saved?.signature===signature){cacheSample('visual-preparation',true);return saved.polygons;}
  cacheSample('visual-preparation',false);
  const profile = beginProfile("seek-visual-geometry", {observer: seeker.id});
  const source = seeker.object?.vision, sources = [source, ...(source?._mpvChildren ?? [])].filter(Boolean);
  const backend = globalThis.CONFIG?.Canvas?.polygonBackends?.sight;
  const bounds = globalThis.canvas?.dimensions?.sceneRect;
  const radius = globalThis.canvas?.dimensions?.maxR ?? (bounds ? Math.hypot(bounds.width, bounds.height) * 2 : null);
  const polygons = [];
  for (const vision of sources.length ? sources : [null]) {
    const origin = vision && Number.isFinite(vision.x) && Number.isFinite(vision.y)
      ? {x: vision.x, y: vision.y, elevation: vision.elevation ?? seeker.elevation ?? 0}
      : {...seeker.object?.center, elevation: seeker.elevation ?? 0};
    if (typeof backend?.create === "function" && Number.isFinite(radius) && radius > 0 && [origin.x, origin.y].every(Number.isFinite)) {
      try {
        const native = vision?._getPolygonConfiguration?.() ?? {};
        // Retain native/custom constraints; remove only a circular boundary matching the replaced source radius.
        const {boundingBox, radius: _radius, ...config} = native;
        if (config.boundaryShapes) config.boundaryShapes = config.boundaryShapes.filter(shape => shape.radius !== _radius || !Number.isFinite(_radius));
        const polygon = backend.create(origin, {...config, type: "sight", source: vision ?? source,
          radius, useThreshold: vision?._mpvSingleWindowCone ? false : true, ...(native.level || vision?.level ? {level: native.level ?? vision.level} : {}), angle: vision?.data?.angle ?? config.angle ?? 360,
          rotation: vision?.data?.rotation ?? config.rotation ?? 0});
        if (typeof polygon?.contains === "function") polygons.push(polygon);
      } catch (error) { console.warn(ID + " | Seek visual polygon unavailable", error.message); }
    } else if (typeof vision?.los?.contains === "function") polygons.push(vision.los);
  }
  if (profile) profile.points = sources.map(source => ({x: source.x, y: source.y, elevation: source.elevation}));
  finishProfile(profile, {polygons: polygons.length});
  seekVisualAreas.set(seeker, {signature, polygons});
  return polygons;
}
/** Visual Seek reads the event-time geometry; never consult native target detectors or hearing distance. */
export function visualSeekReach(seeker, target, {body3D = false} = {}) {
  if (has(seeker.actor, "blinded") || (seeker.actor?.perception?.hasVision ?? seeker.actor?.system?.perception?.vision) === false) return false;
  const level = token => token.level?.id ?? token.level ?? null;
  const volumetric=body3D;
  const allows=visualSenseTest(seeker,target);
  if (volumetric && canvas.walls?.quadtree?.getObjects) return geometry3D.visible(seeker, target,{testPoint:allows});
  if (level(seeker) !== level(target)) return false;
  const cached = seekVisualAreas.get(seeker);
  const cachedHit = cached?.signature === visualSignature(seeker); cacheSample("visual-polygons", cachedHit);
  const polygons = cachedHit ? cached.polygons : prepareVisualSeek(seeker);
  return polygons.some(shape => targetPoints(target).some(point => shape.contains(point.x, point.y)&&allows(point)));
}
/** Native point tests retain light/range/vision-mode rules without a Hidden target's detection veto. */
function visualSenseTest(seeker,target){
  const source=seeker.object?.vision;
  const illuminated=point=>{
    const effects=globalThis.canvas?.effects;if(typeof effects?.testInsideLight!=='function')return false;
    const position={...point,elevation:point.elevation??target.elevation??seeker.elevation??0};
    try{return effects.testInsideDarkness?.(position)!==true&&effects.testInsideLight(position)===true;}catch{return false;}
  };
  if(!source)return illuminated;
  const modes=globalThis.CONFIG?.Canvas?.detectionModes??{};
  const configured=Object.entries(seeker.detectionModes??seeker.object?.detectionModes??{}).map(([id,mode])=>({...mode,id:mode.id??id}));
  const visual=configured.filter(mode=>mode.enabled&&['basicSight','lightPerception'].includes(mode.id));
  if(!configured.some(mode=>mode.id==='lightPerception')&&modes.lightPerception)visual.push({id:'lightPerception',enabled:true,range:null});
  const usable=visual.filter(mode=>typeof modes[mode.id]?._testPoint==='function');
  // Older native backends supply the existing LOS pipeline instead of point tests.
  if(!usable.length)return ()=>true;
  return point=>{for(const mode of usable)try{
    const elevation=point.elevation??target.elevation??seeker.elevation??0;
    const test={point:{...point,elevation},elevation,los:new Map([[source,true]]),level:target.level??canvas.level};
    if(modes[mode.id]._testPoint(source,mode,null,test))return true;
  }catch{/* Unknown native point-test contracts fail closed. */}
  // An unselected token's source can be inactive/unprepared on the GM canvas.
  // Physical illumination is scene-wide, not owned by the currently selected source.
  return illuminated(point);};
}
export const visualSenseAllows=(seeker,target,point)=>visualSenseTest(seeker,target)(point);
export function visionObserves(seeker, target) {
  seeker = doc(seeker); target = doc(target);
  return visualSeekReach(seeker, target,{body3D:true}) && !has(target.actor, "invisible") && !hasDisappearance(target.actor)
    && !has(target.actor, "concealed") && !has(seeker.actor, "dazzled");
}
/** Seek geometry is independent of native target-condition/detection-mode vetoes. */
export function seekReach(seeker, target, {nativeHearing = false, body3D = false} = {}) {
  seeker = doc(seeker); target = doc(target);
  const sight = visualSeekReach(seeker, target, {body3D});
  if(truesightConfirmed(seeker,target))rememberTruesightVisual(seeker,target,sight);
  const invisible = has(target.actor, "invisible") || hasDisappearance(target.actor);
  const concealed = has(target.actor, "concealed") || has(seeker.actor, "dazzled");
  const seesInvisible = invisible && seesInvisibleSense(seeker, target);
  // Observed through vision ends evaluation. Concealment still permits a precise-sense improvement.
  if (sight && !invisible && !concealed) return {reachable: true, ceiling: "observed", nativeVisualState: "observed", visualLOS: true,
    senses: [], reasons: [], scentOnly: false, review: false};
  const reasons = [], senses = auditSenses(seeker, target, {assumeEnvironment: get("stealthSenseEnvironment") === "assume",visualContact:sight})
    .filter(sense => sense.type === "scent" || get("stealthSenseReview") !== false);
  const available = senses.filter(s => s.inRange === true && s.applicable === true && !s.uncertain);
  const uncertain = senses.filter(s => s.inRange !== false && (s.applicable !== false || s.suppressedBy) && s.uncertain);
  const hearing = nativeHearing ? nativeHearingReach(seeker, target, senseDistance(seeker.object, target.object)) : soundReach(seeker, target);
  const hearingAcuity=hearing===true?hearingSense(seeker.actor)?.acuity:null;
  const precise = available.some(s => s.acuity === "precise")||hearingAcuity==='precise'&&!hasDisappearance(target.actor);
  const preciseObserved=available.some(s=>s.acuity==='precise'&&!s.conceals)||hearingAcuity==='precise'&&!hasDisappearance(target.actor);
  const imprecise = available.some(s => s.acuity === "imprecise") || senses.some(s => s.seekPossible) || hearingAcuity==='imprecise'||hearingAcuity==='precise';
  const vague = available.some(s => s.acuity === "vague")||hearingAcuity==='vague';
  for (const sense of uncertain) reasons.push(...sense.reasons.map(reason => sense.label + ": " + reason));
  const canObserve = precise || sight && !invisible;
  const ceiling = canObserve ? precise ? preciseObserved?'observed':'concealed' : concealed?'concealed':'observed' : sight && invisible && seesInvisible ? "concealed"
    : sight || imprecise ? "hidden" : vague ? "undetected" : null;
  // A confirmed sense is sufficient to attempt Seek; unknown stronger senses matter only for the resulting ceiling.
  const scentOnly = available.some(s => s.type === "scent") && !sight && hearing !== true && !available.some(s => s.type !== "scent" && s.acuity !== "vague");
  return {reachable: ceiling !== null ? true : reasons.length ? null : false, ceiling, senses, reasons, scentOnly, visualLOS: sight, hearing,
    vagueOnly:vague&&!precise&&!imprecise&&!sight,
    nonvisualLocation:!sight&&(precise||imprecise),
    nativeVisualState: sight && !invisible ? concealed ? "concealed" : "observed" : sight && seesInvisible ? truesightConfirmed(seeker,target)?"observed":"concealed" : null,
    review: !canObserve && uncertain.some(s => !s.acuity || s.acuity === "precise") || ceiling === null && reasons.length > 0};
}
export function resolveSeek({previous, current = previous, total, dc, natural, ceiling, issues = [],degreeAdjustments=null}) {
  const degree = Number.isFinite(total) && Number.isFinite(dc) ? degreeOfSuccess(total, dc, natural,degreeAdjustments) : undefined;
  if (issues.length || degree === undefined || !ceiling) {
    const proposed = degree !== undefined && ceiling ? resolveSeek({previous, current, total, dc, natural, ceiling, issues: [],degreeAdjustments}) : null;
    return {state: current, proposedState: proposed?.state, degree, status: "review", reasons: issues};
  }
  if (degree < 2) return {state: current, degree, status: "resolved"};
  let state = degree === 3 || ["hidden", "concealed"].includes(previous) ? "observed" : "hidden";
  const ranks = {observed: 0, concealed: 1, hidden: 2, undetected: 3, unnoticed: 4};
  if (ranks[state] < ranks[ceiling]) state = ceiling;
  // A weaker sense can never make an already better-known target harder to perceive.
  if (ranks[state] > ranks[current]) state = current;
  // Awareness is remembered separately; a precise observation still requires a precise sense now.
  if (ranks[state] < ranks[ceiling]) state = ceiling;
  return {state, degree, status: "resolved"};
}
export async function prepareSeekRoll(context) {
  const action = seekAction(context);
  if (!action || get("seekEnabled") === false) return context;
  const seeker = doc(context.origin?.token ?? context.token);
  if (!seeker?.actor || seeker.parent?.id !== canvas.scene?.id) {ui.notifications.warn("Select the seeker's token on this scene before rolling."); return null;}
  let area = null;
  if (action === "seek" && get("seekMode") !== "relaxed") {
    area = await placeSeekArea(Number(get("seekBurstRadius")) || 30);
    if (!area) return null;
  } else if (action === "search") {
    const center = seeker.object?.center;
    if (!center) return null;
    area = {scene: seeker.parent.id, ...center,elevation:seeker.elevation??0, radius: Number(get("searchRadius")) || 30};
  }
  if(area)area.elevation=seeker.elevation??0;
  const reach = {};
  prepareVisualSeek(seeker);
  const sensoryTargets = Array.from(seeker.parent.tokens).filter(target => target.id !== seeker.id && target.actor
    && inSeekArea(target, area) !== false && !visionObserves(seeker, target));
  if (sensoryTargets.length) await prepareScentObserver(seeker, sensoryTargets, {includeHearing: true});
  for (const target of seeker.parent.tokens) if (target.id !== seeker.id && target.actor && inSeekArea(target, area) !== false) reach[target.id] = seekReach(seeker, target, {body3D: true});
  return {...context, kwmSeekArea: area, kwmSeekReach: reach, kwmSeekSubject: seeker.uuid, kwmDetectionAction: action,
    kwmExplorationBase:explorationBase(seeker.actor,'perception',context),
    rollMode: "blindroll", messageMode: "blind"};
}

/** Local doorway sight: clipped native source, native light/range, no document mutation. */
export function peekObserves(observer,target) {
 const sources=observer.object?.vision?._kwmPeekSources??[];
 if(!sources.length || has(observer.actor,'blinded'))return false;
 const modes=Object.entries(observer.detectionModes??observer.object?.detectionModes??{}).map(([id,mode])=>({...mode,id:mode.id??id})).filter(m=>m.enabled&&['basicSight','lightPerception'].includes(m.id));
 return sources.some(source=>source.active&&targetPoints(target).some(point=>{
  if(!peekPointVisible(source,point))return false;
  return modes.some(mode=>{try{const elevation=point.elevation??target.elevation??0;
    return CONFIG.Canvas.detectionModes[mode.id]?._testPoint(source,mode,null,{point:{...point,elevation},elevation,los:new Map([[source,true]]),level:target.level??canvas.level});
  }catch{return false;}});
 }));
}
