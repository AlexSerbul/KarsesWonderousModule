import {invalidateExplorationEnvironment} from './exploration-session.mjs';
import {soundless,silenceAura,silenceVolumes,silenceCollision,hearingConfiguration} from './hearing.mjs';
import {truesightConfirmed,truesightVisual} from './truesight-contact.mjs';
import {cacheSample,beginProfile,finishProfile} from "./detection-debug.mjs";
import {afterVisionFrame} from './detection-scheduling.mjs';
import {hearingSense,senseDistance} from './stealth-senses.mjs';
import {sensoryContactKey} from './sensory-path.mjs';
import {MODULE_ID as ID} from "./settings.mjs";
import {roundScentDistance} from "./scent-path.mjs";
import {ScentGraph3D,scentReach3D,distance3D} from './scent-3d.mjs';
import {surfaceCollision} from './surface-collision.mjs';
import {dimensions3D} from './geometry-3d.mjs';
const doc = token => token?.document ?? token;
const get = key => globalThis.game?.settings?.get(ID, key);
const levelOf = token => token?.level?.id ?? token?.level ?? null;
const position = token => [token.x, token.y, token.width, token.height, token.elevation ?? 0, levelOf(token),JSON.stringify(token.getFlag?.(ID,'dimensions3D'))].join(":");

/** Soundproof overrides hearing only; keep scent and native wall data untouched. */
export function hearingWall(wall) {
  const d = doc(wall);
  if (!d.door || d.ds === 1 || !d.flags?.[ID]?.doorPublic?.soundproof) return wall;
  return {document:{id:d.id,parent:d.parent,c:d.c,door:d.door,ds:d.ds,move:d.move,levels:d.levels,
    flags:{...d.flags,[ID]:{...d.flags[ID],scentBlock:'block'}}}};
}
function scentOf(actor) {
  const senses = Array.from(actor?.perception?.senses?.values?.() ?? actor?.system?.perception?.senses ?? []).filter(sense => sense.type === "scent");
  return senses.length === 1 ? senses[0] : null;
}
export function scentPoints(token) {
  const d = doc(token), object = d?.object ?? token, size = globalThis.canvas?.grid?.size ?? d?.parent?.grid?.size;
  const committed = [d?.x, d?.y, d?.width, d?.height, size].every(Number.isFinite);
  const w = committed ? d.width * size : object?.w, h = committed ? d.height * size : object?.h;
  const center = committed ? {x: d.x + w / 2, y: d.y + h / 2} : object?.center;
  if (!center || ![center.x, center.y].every(Number.isFinite)) return [];
  if (![w, h].every(Number.isFinite) || Math.min(w, h) < 8) return [center];
  return [center];
}
export function scentRules(actor) {
  const effects = (actor?.itemTypes?.effect ?? []).filter(item => !item.isExpired && !item.system?.expired)
    .map(item => [item.slug ?? item.system?.slug, item.level??item.system?.level?.value, !!item.getFlag?.(ID, "disappearanceSpell")]);
  return JSON.stringify([Array.from(actor?.perception?.senses?.values?.() ?? actor?.system?.perception?.senses ?? []).map(s => [s.type, s.acuity, s.range]),
    hearingConfiguration(actor),actor?.emitsSound,actor?.system?.traits?.size?.value,actor?.getFlag?.(ID,'dimensions3D'), actor?.perception?.hasHearing, soundless(actor), actor?.hasCondition?.("deafened"), actor?.hasCondition?.("blinded"), actor?.hasCondition?.("invisible"), actor?.hasCondition?.("concealed"), actor?.perception?.hasVision,
    actor?.traits?.has?.("incorporeal") ?? actor?.system?.traits?.value?.includes("incorporeal"), effects.filter(([s, _level, d]) => d || /negate-aroma|disappearance|see-the-unseen|silence/.test(s ?? ""))]);
}
export function elevatedScentPoints(token,canvas=globalThis.canvas) {
  const d=dimensions3D(token,canvas.dimensions.distancePixels??canvas.grid.size/canvas.grid.distance,canvas.grid.size);
  return scentPoints(token).map(point=>({...point,elevation:d.bottom+d.height/2}));
}
function disappearance(actor) {
  return (actor?.itemTypes?.effect ?? []).some(item => !item.isExpired && !item.system?.expired &&
    (item.getFlag?.(ID, "disappearanceSpell") || ["kwm-disappearance", "spell-effect-disappearance", "disappearance"].includes(item.slug ?? item.system?.slug)));
}
const targetSignature = (target, rules = scentRules(target.actor)) => position(target) + "|" + rules;
function scentMask(actor) {
  if (actor?.traits?.has?.("incorporeal") || actor?.system?.traits?.value?.includes("incorporeal")) return true;
  return (actor?.itemTypes?.effect ?? []).some(item => !item.isExpired && !item.system?.expired &&
    /^(spell-effect-|effect-)?negate-aroma$/.test(item.slug ?? item.system?.slug ?? ""));
}
function nearest(point, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return {x: a.x + t * dx, y: a.y + t * dy};
}
export class ScentSystem {
  constructor({canvasOf = () => globalThis.canvas, settings = get, visualLOS = () => false, nativeSight = () => false, senseOf = scentOf, ignoreMask = false} = {}) {
    Object.assign(this, {canvasOf, settings, visualLOS, nativeSight, senseOf, ignoreMask});
    this.graphs = new Map(); this.observers = new Map(); this.actorRules = new Map(); this.epoch = 0;
    this.stats = {builds: 0, targets: 0, reads: 0, invalidations: 0};
  }
  invalidate(rect = null) {
    const affected = new Set(), preserve = [];
    for (const [id, record] of this.observers) {
      const r = record.influence, sense = this.senseOf(record.observer.actor);
      const outside = rect && r && (rect.x > r.x + r.width || rect.x + rect.width < r.x || rect.y > r.y + r.height || rect.y + rect.height < r.y);
      if (outside && sense && record.signature === this.signature(record.observer, sense)) preserve.push(record);
      else affected.add(id);
    }
    this.silenceVolumes=this.ignoreMask?silenceVolumes(this.canvasOf()):[];
    this.graphs.clear(); this.observers.clear(); this.epoch++; this.stats.invalidations++;
    // Unaffected bounded areas remain valid. Moved observers will use a fresh graph later.
    for (const record of preserve) {record.signature = this.signature(record.observer, this.senseOf(record.observer.actor)); this.observers.set(record.observer.id, record);}
    return affected;
  }
  forget(token) {this.observers.delete(doc(token)?.id); for (const record of this.observers.values()) record.targets.delete(doc(token)?.id);}
  settingsKey() {return [this.settings("scentDoorMode") ?? "block", Number(this.settings("scentDoorPenalty") ?? 10), !!this.settings("scentIgnoreAdjacentDoors")].join(":");}
  signature(observer, sense) {return [position(observer),JSON.stringify([observer.actor?.system?.traits?.size?.value,observer.actor?.getFlag?.(ID,'dimensions3D')]), sense?.range, sense?.acuity, this.settingsKey(), this.epoch].join("|");}
  graph(observer) {
    const canvas = this.canvasOf(), grid = canvas?.grid, rect = canvas?.dimensions?.sceneRect;
    if (!canvas?.ready || !(grid?.isSquare || grid?.isGridless) || !rect || !canvas.walls?.quadtree?.getObjects) throw Error("Scent requires a square/gridless scene and native wall index");
    const size = grid.isSquare ? grid.size : canvas.dimensions.distancePixels * 5, feet = grid.isSquare ? grid.distance : 5;
    if (!(size > 0 && feet > 0)) throw Error("Scent grid scale unavailable");
    const z=elevatedScentPoints(observer,canvas)[0]?.elevation;
    if(this.ignoreMask&&!this.silenceVolumes)this.silenceVolumes=silenceVolumes(canvas);
    const id = [this.ignoreMask ? '3d-hearing' : '3d-scent', canvas.scene.id, size, feet,z,this.epoch].join(":");
    if (!this.graphs.has(id)) this.graphs.set(id, new ScentGraph3D({size, feet,z,bounds: rect,gridless:grid.isGridless,
      surface:(a,b)=>surfaceCollision(canvas,a,b,this.ignoreMask?'sound':'sight')||(this.ignoreMask&&silenceCollision(this.silenceVolumes??[],a,b)),
      ...(grid.isSquare ? {cellOf: point => grid.getOffset(point), centerOf: (i, j) => grid.getCenterPoint({i, j})} : {}),
      queryWalls: r => {
        const walls = canvas.walls.quadtree.getObjects(new PIXI.Rectangle(r.x, r.y, r.width, r.height));
        return this.ignoreMask ? Array.from(walls, hearingWall) : walls;
      }}));
    return this.graphs.get(id);
  }
  prepare(observer, targets = []) {
    observer = doc(observer); const sense = this.senseOf(observer?.actor), canvas = this.canvasOf();
    if (!sense || observer.parent?.id !== canvas?.scene?.id) {this.observers.delete(observer?.id); return null;}
    const signature = this.signature(observer, sense); let record = this.observers.get(observer.id);
    if (record?.signature !== signature) {
      const graph = this.graph(observer), unlimited = sense.range === Infinity || sense.range === null;
      const range = unlimited ? Math.ceil(graph.bounds.width / graph.size) * Math.ceil(graph.bounds.height / graph.size) * graph.feet * 2 : sense.range;
      if (!(Number.isFinite(range) && range >= 0) || !["precise", "imprecise", "vague"].includes(sense.acuity)) throw Error("Scent range/acuity unavailable");
      const points = elevatedScentPoints(observer,canvas); if (!points.length) throw Error("Scent observer position unavailable");
      const adjacent = new Map(), object = observer.object;
      const mode = this.settings("scentDoorMode"), penalty = Number(this.settings("scentDoorPenalty") ?? 10);
      const policy = {mode: ["block", "penalty", "half"].includes(mode) ? mode : "block", penalty: Number.isFinite(penalty) ? Math.max(0, penalty) : 10,
        ignoreAdjacent: !!this.settings("scentIgnoreAdjacentDoors"), adjacent: door => {
          if (!adjacent.has(door.id)) {
            const center = points[0], w = object.w ?? 0, h = object.h ?? 0;
            const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => ({x: center.x + x * w / 2, y: center.y + y * h / 2}));
            const pairs = corners.map(p => [p, nearest(p, door.a, door.b)]);
            for (const p of [door.a, door.b]) pairs.push([p, {x: Math.max(center.x - w / 2, Math.min(center.x + w / 2, p.x)), y: Math.max(center.y - h / 2, Math.min(center.y + h / 2, p.y))}]);
            adjacent.set(door.id, roundScentDistance(Math.min(...pairs.map(pair => canvas.grid.measurePath(pair).distance))) <= 5);
          }
          return adjacent.get(door.id);
        }};
      // Infinity remains infinite after a finite penalty/halving. Bound only the scene traversal.
      if (unlimited && policy.mode !== "block") {policy.mode = "penalty"; policy.penalty = 0;}
      const origins = [{...points[0],freeSeed:true,cost:0}];
      const area = {graph,origins,range,policy};
      const radius = (range + 5) / graph.feet * graph.size + graph.size * 2;
      const xs = points.map(p => p.x), ys = points.map(p => p.y);
      const influence = {x: Math.min(...xs) - radius, y: Math.min(...ys) - radius,
        width: Math.max(...xs) - Math.min(...xs) + radius * 2, height: Math.max(...ys) - Math.min(...ys) + radius * 2};
      record = {observer, signature, sense: {type: sense.type, range: sense.range, acuity: sense.acuity}, area, influence, targets: new Map()};
      this.observers.set(observer.id, record); this.stats.builds++;
    }
    const rules = scentRules(observer.actor); this.actorRules.set(observer.actor.uuid ?? observer.actor.id, rules);
    if (record.rules !== rules) {record.targets.clear(); record.rules = rules;}
    for (const target of targets) this.prepareTarget(record, doc(target));
    return record;
  }
  prepareTarget(record, target) {
    if (!target?.actor || target.id === record.observer.id) return;
    const rules = scentRules(target.actor);
    const sig = targetSignature(target, rules), old = record.targets.get(target.id);
    if (old?.signature === sig) return;
    this.actorRules.set(target.actor.uuid ?? target.actor.id, rules);
    const distance=senseDistance(record.observer,target),unlimited=record.sense.range===Infinity||record.sense.range===null;
    // Native PF2e distance includes occupied size/elevation. Reject before any
    // target path/raycast work; missing native distance cannot grant detection.
    if(distance===null||!unlimited&&distance>record.sense.range){
      record.targets.set(target.id,{signature:sig,reachable:false,cost:null,distance,visualLOS:false,nativeSight:false});
      this.stats.targets++;return;
    }
    const points=elevatedScentPoints(target,this.canvasOf()),profile=beginProfile(this.ignoreMask?'3d-hearing':'3d-scent',{observer:record.observer.id,target:target.id});
    const graph=record.area.graph,centerDistance=distance3D(record.area.origins[0],points[0],graph.size,graph.feet,{gridless:this.canvasOf().grid.isGridless});
    // Center paths must not silently replace native size-aware range with a
    // stricter center-distance gate. Only detours/door penalties add distance.
    const allowance=Math.max(0,centerDistance-distance);
    const range=unlimited ? record.area.range+Math.abs(points[0].elevation-record.area.origins[0].elevation) : record.area.range+allowance;
    const radius=(range+5)/graph.feet*graph.size+graph.size*2,origin=record.area.origins[0],r=record.influence;
    const left=Math.min(r.x,origin.x-radius),top=Math.min(r.y,origin.y-radius);
    record.influence={x:left,y:top,width:Math.max(r.x+r.width,origin.x+radius)-left,height:Math.max(r.y+r.height,origin.y+radius)-top};
    const result = (!this.ignoreMask || !soundless(target.actor)) && (this.ignoreMask || !scentMask(target.actor))
      ? scentReach3D(record.area.graph,record.area.origins,points,range,record.area.policy,{profile,cache:record.area.reachCache??= {}}) : {reachable: false, cost: null};
    if(profile)profile.points=[...record.area.origins,...points];finishProfile(profile,result);
    let visualLOS = false, nativeSight = false;
    if (result.reachable) {
      try {visualLOS = this.visualLOS(record.observer, target);} catch { /* Missing native visual context cannot grant Observed. */ }
      try {nativeSight = this.nativeSight(record.observer, target);} catch { /* Retain conservative scent-only detection. */ }
    }
    record.targets.set(target.id, {...result,cost:Number.isFinite(result.cost)?Math.max(0,result.cost-allowance):result.cost,distance, signature: sig, visualLOS, nativeSight,
      ceiling: record.sense.acuity === "vague" ? "undetected" : record.sense.acuity === "precise" && !disappearance(target.actor) ? "observed" : "hidden"});
    this.stats.targets++;
  }
  lookup(observer, target, sense = null) {
    this.stats.reads++; observer = doc(observer); target = doc(target);
    const record = this.observers.get(observer?.id);
    if (!record || !record.targets.has(target?.id)) {cacheSample("sense-area", false); return null;}
    const current = this.senseOf(observer?.actor);
    if (!current || record.signature !== this.signature(observer, current)) {cacheSample("sense-area", false); return null;}
    if (sense && (sense.range !== current.range || sense.acuity !== current.acuity)) return null;
    const result = record.targets.get(target?.id);
    const hit = record.rules === scentRules(observer.actor) && result?.signature === targetSignature(target); cacheSample("sense-target", hit);
    return hit ? result : null;
  }
}
let system = null, hearingSystem = null;
export function lookupHearing(observer, target) {return hearingSystem?.lookup(observer, target); }
export function lookupScent(observer, target, sense) {return system ? system.lookup(observer, target, sense) : undefined;}
export async function prepareScentObserver(observer, targets = [], {includeHearing = false} = {}) {
  if (!system) return null;
  try {
    const scene=globalThis.canvas?.scene;
    const source = doc(observer);
    if (source?.parent === scene && !source.object?.isPreview && !source.object?.isDragged && !includeHearing && !system.senseOf(source.actor)) {
      system.observers.delete(source?.id);
      return null;
    }
    targets=[...new Set(targets.map(doc))];
    const animations=new Set([observer,...targets].map(t=>doc(t)?.object?.movementAnimationPromise).filter(Boolean));
    // Undo/cancelled native movement rejects its animation promise; committed
    // document positions remain usable. Do not abandon every sense update.
    await Promise.allSettled([...animations]);
    if(globalThis.canvas?.scene!==scene||doc(observer)?.object?.isPreview||doc(observer)?.object?.isDragged)return null;
    let result;
    for(let offset=0;offset<Math.max(1,targets.length);offset+=8){
      if(offset)await afterVisionFrame();
      if (globalThis.canvas?.scene !== scene) return null;
      const batch=targets.slice(offset,offset+8);
      if(includeHearing)hearingSystem?.prepare(observer,batch);
      result=system.prepare(observer,batch);
    }
    return result;
  }
  catch (error) {console.warn(`${ID} | Scent unavailable`, error.message); return null;}
}
export function scentDetection(subject, observer, state, entry, tracked) {
  if(state==='observed'&&(entry?.calculated?.state??entry?.state)==='observed')return state;
  if (!system || !get("scentOnMovement") || tracked || ["hidden", "undetected", "unnoticed"].includes(state)
    || entry?.manual || entry?.source && entry.source !== "scent") return state;
  const result = system.lookup(observer, subject);
  if (!result?.reachable || result.ceiling === "undetected") return state;
  if (result.nativeSight && (result.nativeSight === "observed" || result.ceiling === "hidden")) return state;
  return result.ceiling;
}
export function scentTokenVisibility(subject, observers, stateOf) {
  subject = doc(subject); if (!system || subject?.hidden) return null;
  for (const observer of observers) {
    if(truesightConfirmed(observer,subject)&&truesightVisual(observer,subject)&&stateOf(subject,observer)==='observed')return {state:'observed',unfiltered:true};
    const data = subject.getFlag?.(ID, "stealth") ?? {}, entry = data.observers?.[doc(observer)?.id];
    // Reuse an event-time precise contact for other senses too. Never raycast
    // here, and never reuse the contact after movement or environment changes.
    if(entry?.source==='seek'&&entry.visualDiscoveryKey===sensoryContactKey(subject,observer)
      &&entry.calculated?.causes?.some(c=>c.type==='special-sense'&&c.acuity==='precise')){
      const state=stateOf(subject,observer);if(['observed','concealed'].includes(state))return{state};
    }
    const result = system.lookup(observer, subject);
    if (!result?.reachable || result.ceiling === "undetected") continue;
    if (!get("scentOnMovement") && !entry && !subject.actor?.hasCondition?.("hidden")) continue;
    const state = stateOf(subject, observer);
    if (["observed", "concealed", "hidden"].includes(state)) return {state};
  }
  return null;
}
export function installScent(options) {
  system = new ScentSystem(options);
  hearingSystem = new ScentSystem({...options, ignoreMask: true, senseOf: hearingSense});
  hearingSystem.graphs = system.graphs; // One pool; channel keys preserve distinct sight/sound surface and soundproof-door rules.
  let queue = Promise.resolve();
  const schedule = task => {queue = queue.then(task).catch(error => console.error(ID + " | Scent update", error));};
  const refresh = () => {if (canvas.ready) canvas.perception.update({refreshVision: true});};
  const tokens = () => canvas.ready ? Array.from(canvas.scene.tokens).filter(token => token.actor && !token.object?.isPreview) : [];
  let rebuilding = false;
  const rebuildTargets = new Set(), previousWalls = new Map();
  let rebuildAll=false;
  const rebuild = (rect = null) => {
    if(!rect)rebuildAll=true;
    hearingSystem?.invalidate(rect);
    for (const id of system.invalidate(rect)) rebuildTargets.add(id);
    if (rebuilding) return;
    rebuilding = true;
    schedule(async () => {
      try {
        await afterVisionFrame();
        let epoch;
        do {
          epoch = system.epoch; const list = tokens();
          for (const observer of list) if (rebuildTargets.has(observer.id) || rebuildAll && get("scentOnMovement")) await prepareScentObserver(observer, list);
        } while (epoch !== system.epoch);
        refresh();
      } finally {rebuilding = false; rebuildTargets.clear(); rebuildAll=false;}
    });
  };
  Hooks.on("canvasReady", () => schedule(async () => {system.invalidate(); hearingSystem?.invalidate(); if (get("scentOnMovement")) {const list=tokens(); for (const observer of list) await prepareScentObserver(observer, list);} refresh();}));
  Hooks.on("canvasTearDown", () => {system.invalidate(); hearingSystem?.invalidate(); previousWalls.clear();});
  Hooks.on("updateScene", (scene, change) => {
    if (scene.id === canvas.scene?.id && Object.keys(change).some(key => ["grid", "width", "height", "padding", "background", "levels"].includes(key))) rebuild();
  });
  Hooks.on("updateToken", (token, change) => {
    if (token.parent?.id !== canvas.scene?.id || !["x", "y", "elevation", "width", "height", "level", "actorId", "delta"].some(key => Object.hasOwn(change, key))) return;
    if(silenceAura(token.actor)||(hearingSystem?.silenceVolumes??[]).some(v=>v.token===(token.uuid??token.id))){hearingSystem?.invalidate();invalidateExplorationEnvironment();}
    const wasPrepared = system.observers.has(token.id); system.forget(token); hearingSystem?.forget(token);
    if (!get("scentOnMovement") && !wasPrepared) return;
    schedule(async () => {
      const list = tokens();
      // Committed document coordinates, not animated/drag-preview mesh positions.
      if (get("scentOnMovement") || wasPrepared) await prepareScentObserver(token, list);
      if (get("scentOnMovement")) for (const observer of list) if (observer.id !== token.id) await prepareScentObserver(observer, [token]);
      refresh();
    });
  });
  Hooks.on("deleteToken", token => {if(silenceAura(token.actor)||(hearingSystem?.silenceVolumes??[]).some(v=>v.token===(token.uuid??token.id))){hearingSystem?.invalidate();invalidateExplorationEnvironment();}system.forget(token); hearingSystem?.forget(token);});
  Hooks.on("createToken", token => {if(silenceAura(token.actor)||(hearingSystem?.silenceVolumes??[]).some(v=>v.token===(token.uuid??token.id))){hearingSystem?.invalidate();invalidateExplorationEnvironment();}if (get("scentOnMovement") && token.parent?.id === canvas.scene?.id) schedule(async () => {
    const list = tokens(); for (const observer of list) await prepareScentObserver(observer, observer.id === token.id ? list : [token]); refresh();
  });});
  Hooks.on("preUpdateWall", wall => {if (wall.parent?.id === canvas.scene?.id) previousWalls.set(wall.id, [...wall.c]);});
  for (const hook of ["createWall", "updateWall", "deleteWall"]) Hooks.on(hook, (wall, change = {}) => {
    const old = previousWalls.get(wall.id); previousWalls.delete(wall.id);
    if (hook === "updateWall" && !Object.keys(change).some(key => ["c", "move", "door", "ds", "levels"].includes(key)
      || key.startsWith(`flags.${ID}`) || key.startsWith("flags.wall-height") || key === "flags" && (change.flags?.[ID] || change.flags?.["wall-height"]))) return;
    if (wall.parent?.id !== canvas.scene?.id) return;
    const c = old ? [...old, ...wall.c] : wall.c;
    const xs = c.filter((_v, i) => i % 2 === 0), ys = c.filter((_v, i) => i % 2 === 1);
    rebuild({x: Math.min(...xs) - 1, y: Math.min(...ys) - 1, width: Math.max(...xs) - Math.min(...xs) + 2, height: Math.max(...ys) - Math.min(...ys) + 2});
  });
  for(const hook of ['createTile','updateTile','deleteTile','createRegion','updateRegion','deleteRegion','createRegionBehavior','updateRegionBehavior','deleteRegionBehavior','createLevel','updateLevel','deleteLevel'])
    Hooks.on(hook,value=>{const scene=value.parent?.documentName==='Region'?value.parent.parent:value.parent;if(scene?.id===canvas.scene?.id)rebuild();});
  for (const hook of ["updateActor", "createItem", "updateItem", "deleteItem"]) Hooks.on(hook, value => {
    const actor = value.actor ?? value.parent?.actor ?? (value.documentName === "Actor" ? value : null);
    if (!actor) return;
    const id = actor.uuid ?? actor.id, rules = scentRules(actor);
    if(silenceAura(actor)||(hearingSystem.silenceVolumes??[]).some(v=>v.actor===id)){hearingSystem.invalidate();invalidateExplorationEnvironment();}
    if (system.actorRules.get(id) === rules) return;
    system.actorRules.set(id, rules);
    const affected = tokens().filter(target => target.actor.uuid === actor.uuid);
    for (const record of [...system.observers.values(), ...hearingSystem.observers.values()]) {
      if (record.observer.actor.uuid === actor.uuid) record.targets.clear();
      else for (const target of affected) record.targets.delete(target.id);
    }
    schedule(async () => {
      const list = tokens(), targets = list.filter(target => target.actor.uuid === actor.uuid);
      if (!targets.length) return;
      for (const observer of list) if (get("scentOnMovement") || system.observers.has(observer.id)) await prepareScentObserver(observer,
        observer.actor.uuid === actor.uuid ? list : targets);
      // Target-specific scent masking is evaluated by the existing sense audit, not by rebuilding areas.
      refresh();
    });
  });
  Hooks.on("updateSetting", setting => {if (String(setting.key ?? setting.id).startsWith(ID + ".scent")) rebuild();});
  const renderWall = (app, html) => {
    if (!game.user.isGM) return;
    const root = html instanceof HTMLElement ? html : html?.[0];
    if (!root || root.querySelector(".kwm-scent-wall")) return;
    const group = document.createElement("div"); group.className = "form-group kwm-scent-wall";
    const label = document.createElement("label"); label.textContent = "Scent / Seek hearing propagation";
    const select = document.createElement("select"); select.name = `flags.${ID}.scentBlock`;
    for (const [value, text] of [["default", "Use physical wall / door rules"], ["block", "Always block scent"], ["allow", "Always allow scent"]]) {
      const option = document.createElement("option"); option.value = value; option.textContent = text; select.append(option);
    }
    select.value = app.document?.getFlag(ID, "scentBlock") ?? "default";
    group.append(label, select); (root.querySelector('.tab[data-tab="basic"]') ?? root.querySelector('section[data-tab="basic"]') ?? root.querySelector(".standard-form") ?? root.querySelector("form") ?? root).append(group);
  };
  Hooks.on("renderWallConfig", renderWall);
  const module = game.modules.get(ID); module.api = {...module.api, prepareScent: prepareScentObserver, scentStats: () => ({...system.stats,
    observers: system.observers.size, hearing: {...hearingSystem.stats, observers: hearingSystem.observers.size},
    graphs: [...new Set([...system.graphs.values(), ...[...system.observers.values(), ...hearingSystem.observers.values()].map(record => record.area.graph)])]
      .map(graph => ({...graph.stats, cachedLinks: graph.links.size}))})};
  return {system, idle: () => queue};
}
