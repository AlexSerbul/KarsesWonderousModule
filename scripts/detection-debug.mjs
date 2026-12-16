import {MODULE_ID as ID} from "./settings.mjs";
let active = false, sequence = 0;
const samples = [], caches = new Map();
let overlay = null;
function clearOverlay() {if (overlay) {overlay.parent?.removeChild(overlay); overlay.destroy(); overlay = null;}}
export function debugEnabled() {return active;}
export function setDebugMode(value) {active = !!value; if (!active) {samples.length = 0; caches.clear(); clearOverlay();}}
export function beginProfile(kind, data) {
  return active ? {id: ++sequence, kind, start: performance.now(), ...data, rays: [], points: []} : null;
}
export function finishProfile(profile, result = null) {
  if (!profile || !active) return;
  const {start, ...data} = profile; data.milliseconds = performance.now() - start; data.result = result; data.at = Date.now();
  samples.push(data); if (samples.length > 100) samples.shift();
}
export function profileRay(profile, a, b, blocked, kind = "cover") {
  if (profile && profile.rays.length < 500) profile.rays.push({from: {...a}, to: {...b}, blocked, kind});
  return blocked;
}
export function cacheSample(name, hit) {
  if (!active) return;
  const counter = caches.get(name) ?? {hits: 0, misses: 0}; counter[hit ? "hits" : "misses"]++; caches.set(name, counter);
}
export function debugSnapshot(scene = globalThis.canvas?.scene) {
  if (!globalThis.game?.user?.isGM) throw Error("Only a GM may inspect detection debugging");
  const vision=Array.from(globalThis.canvas?.effects?.visionSources?.values?.()??[]).filter(s=>s.object?.vision===s&&s._mpvSyncStats);
  return {enabled: active, scene: scene?.id, pairs: Array.from(scene?.tokens ?? []).flatMap(subject =>
    Object.entries(subject.getFlag?.(ID, "stealth")?.observers ?? {}).map(([observer, record]) => ({subject: subject.name, observer,
      calculated: record.calculated?.state ?? record.state, override: record.override, effective: record.state,
      causes: record.calculated?.causes, transition: record.transition, calculatedTransition: record.calculated?.transition, revision: record.revision, stealth: record.stealth}))),
    visionWork:{parents:vision.length,cornerSources:vision.reduce((n,s)=>n+(s._mpvChildren?.length??0),0),cornerBuilds:vision.reduce((n,s)=>n+s._mpvSyncStats.builds,0),duplicateSyncsSkipped:vision.reduce((n,s)=>n+s._mpvSyncStats.reused,0),nativeFullResets:vision.reduce((n,s)=>n+(s._mpvSyncStats.fullResets??0),0),nativeIncrementalUpdates:vision.reduce((n,s)=>n+(s._mpvSyncStats.incrementalUpdates??0),0),sourceRegistrations:vision.reduce((n,s)=>n+(s._mpvSyncStats.registrations??0),0)},
    caches: Object.fromEntries([...caches].map(([key, value]) => [key, {...value, hitRate: value.hits / (value.hits + value.misses || 1)}])),
    profiles: [...samples]};
}
const escape = value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
export function showDebugOverlay() {
  if (!active || !game.user.isGM || !canvas.ready || !canvas.controls?.addChild) return;
  const sample = [...samples].reverse().find(value => value.rays?.length || value.points?.length); if (!sample) return;
  clearOverlay(); overlay = new PIXI.Graphics(); overlay.eventMode = "none";
  for (const ray of sample.rays) {
    const color = ray.blocked ? 0xff4444 : 0x33dd88;
    if (overlay.stroke) overlay.moveTo(ray.from.x, ray.from.y).lineTo(ray.to.x, ray.to.y).stroke({width: 1, color});
    else overlay.lineStyle(1, color).moveTo(ray.from.x, ray.from.y).lineTo(ray.to.x, ray.to.y);
  }
  for (const point of sample.points) {
    if (![point.x, point.y].every(Number.isFinite)) continue;
    if (overlay.circle) overlay.circle(point.x, point.y, 3).fill(0xffdd33);
    else overlay.beginFill(0xffdd33).drawCircle(point.x, point.y, 3).endFill();
  }
  canvas.controls.addChild(overlay);
}
export async function openDebugger() {
  if (!game.user.isGM) return;
  const snapshot = debugSnapshot();
  const html = `<section class="kwm-debug"><p>${active ? "GM debugging enabled" : "Enable Detection debugging and profiling in Module Settings to collect data."}</p>
    <p>Local GM-only data. The latest 100 measurements retain at most 500 rays each. Nothing is saved to the world. This view shows up to 250 pairs and 10 profiles; export includes all captured entries.</p>
    <details open><summary>States, simultaneous causes and latest transitions (${snapshot.pairs.length})</summary><pre>${escape(JSON.stringify(snapshot.pairs.slice(0, 250), null, 2))}</pre></details>
    <details><summary>Cache hit rates</summary><pre>${escape(JSON.stringify(snapshot.caches, null, 2))}</pre></details>
    <details><summary>Sampling points, raycasts, cover and timings</summary><pre>${escape(JSON.stringify(snapshot.profiles.slice(-10), null, 2))}</pre></details></section>`;
  const dialog = new foundry.applications.api.DialogV2({window: {title: "Detection debugging & profiling"}, content: html,
    buttons: [{action: "refresh", label: "Refresh", callback: () => openDebugger()},
      {action: "overlay", label: "Show latest samples/rays", callback: showDebugOverlay},
      {action: "hide", label: "Hide overlay", callback: clearOverlay},
      {action: "export", label: "Export report", callback: () => (foundry.utils.saveDataToFile ?? globalThis.saveDataToFile)(JSON.stringify(snapshot, null, 2), "application/json", "kwm-detection-debug.json")},
      {action: "clear", label: "Clear measurements", callback: () => {samples.length = 0; caches.clear();}}, {action: "close", label: "Close"}]});
  await dialog.render({force: true}); return dialog;
}
export function installDebugger() {
  const update = () => setDebugMode(game.user.isGM && game.settings.get(ID, "detectionDebugEnabled"));
  Hooks.once("ready", update);
  Hooks.on("updateUser", user => {if (user.id === game.user.id) update();});
  Hooks.on("updateSetting", setting => {if (setting.key === ID + ".detectionDebugEnabled") update();});
  Hooks.on("canvasTearDown", () => {samples.length = 0; caches.clear(); clearOverlay();});
  Hooks.on("getSceneControlButtons", controls => {
    if (!game.user.isGM || !active) return;
    const token = Array.isArray(controls) ? controls.find(control => control.name === "token") : controls.tokens ?? controls.token;
    if (!token) return;
    const tool = {name: "kwm-debug", title: "Detection debugging & profiling", icon: "fa-solid fa-bug", button: true, onChange: openDebugger};
    if (Array.isArray(token.tools)) token.tools.push(tool); else (token.tools ??= {})[tool.name] = tool;
  });
  game.modules.get(ID).api = {...game.modules.get(ID).api, openDebugger, detectionDebug: debugSnapshot};
}
