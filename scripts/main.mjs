import {installHearingConfiguration} from './hearing.mjs';
import {beginProfile,finishProfile} from './detection-debug.mjs';
import {rememberTruesightVisual} from './truesight-contact.mjs';
import {chainMethod} from './wrappers.mjs';
import {installRealTime} from "./real-time.mjs";
import {installDoors} from "./doors/index.mjs";
import {installSearchHUD} from "./search-hud.mjs";
import {wrapDoorRoll} from "./doors/platform.mjs";
import {installInvisibleAppearance} from "./invisible-appearance.mjs";
import {installDebugger} from "./detection-debug.mjs";
import {geometry3D, threeDEnabled, installGeometry3D} from "./vision-3d.mjs";
import {dimensions3D} from "./geometry-3d.mjs";
import {installGeometryControls} from "./geometry-controls.mjs";
import {installReviewTools} from "./review-tools.mjs";
import {installExplorationCompatibility} from "./exploration-compatibility.mjs";
import {installCornerOcclusion} from "./roof-occlusion.mjs";
import {installTakeCover} from "./take-cover.mjs";
import {installScent, scentTokenVisibility} from "./scent.mjs";
import {seekReach,visualSeekReach} from "./seek.mjs";
import {installFlatChecks} from "./flat-checks.mjs";
import {installAttackFlat,wrapFlatRoll} from './attack-flat.mjs';
import {prepareTargetingFlat,postTargetingFlat,flatChecksEnabled} from './flat-checks.mjs';
import {prepareScentObserver,lookupHearing} from './scent.mjs';
import {prepareVisualSeek} from './seek.mjs';
import {attackCoverHook, measureCover, preRollCover} from "./cover.mjs";
import {installStealth, wrapStealthRoll, refreshStealth} from "./stealth.mjs";
import {MODULE_ID as ID, registerWorldSettings, getCoverRules, installSettingsCategories, migrateCoverPercentages} from "./settings.mjs";

const cornerParents = new WeakMap();

export function refreshWorldVision(enabled) {
  const sceneCanvas = globalThis.canvas;
  if (!sceneCanvas?.ready) return;
  if (!enabled) {
    for (const source of Array.from(sceneCanvas.effects.visionSources.values())) {
      if (Array.isArray(source._mpvChildren) && typeof source.clearCorners === "function") source.clearCorners();
    }
  }
  sceneCanvas.perception.update({initializeVision: true, refreshVision: true, refreshLighting: true});
}

/** Match Levels' normal visibility scope even if our wrapper runs outside its wrapper. */
export function inLevelsContext(levels, target, test) {
  if (!levels) return test();
  const previous = levels.visibilityTestObject;
  levels.visibilityTestObject = target;
  try { return test(); }
  finally { levels.visibilityTestObject = previous; }
}

/** Levels 6.0.21 reads sourceToken.vision, rather than the polygon's actual source. */
export function levelsCornerLOS(original, isCorner) {
  return function (sourceToken, target, polygon, ...args) {
    const corner = polygon?.config?.source;
    if (!(isCorner(corner)||corner?._kwmPeekDoor&&corner.object?.vision?._kwmPeekSources?.includes(corner)) || !corner.active || corner.object !== sourceToken) {
      return original.call(this, sourceToken, target, polygon, ...args);
    }
    // Synchronous view only: never replace token.vision or mutate a document.
    // Keep instanceof, height, document, and native method receivers intact.
    const view = new Proxy(sourceToken, {get(token, property) {
      if (property === "vision") return corner;
      const value = Reflect.get(token, property, token);
      return typeof value === "function" ? value.bind(token) : value;
    }});
    return original.call(this, view, target, polygon, ...args);
  };
}

export function supportFor(release) {
  const generation = Number(release?.generation);
  return {
    // Select the existing API family, not an exact core/system release.
    generation: generation >= 14 ? 14 : generation,
    supported: Number.isInteger(generation) && generation >= 13
  };
}

export function missingVisionAPIs(config) {
  return [
    ['vision source', typeof config?.Canvas?.visionSourceClass === 'function'],
    ['token vision initialization', typeof config?.Token?.objectClass?.prototype?.initializeVisionSource === 'function'],
    ['sight collision', typeof config?.Canvas?.polygonBackends?.sight?.testCollision === 'function'],
    ['canvas visibility', typeof config?.Canvas?.groups?.visibility?.groupClass?.prototype?.testVisibility === 'function']
  ].filter(([,available]) => !available).map(([name]) => name);
}

/** Token-only cached sensory fallback: native filters, never a terrain/fog visibility source. */
export function scentVisibility({original, isToken, observers, detect, filter}) {
  return function(points, options = {}) {
    const visible = original.call(this, points, options);
    if (visible || !isToken(options.object) || options.object.document?.hidden || options.object.isPreview) return visible;
    const result = detect(options.object, observers());
    if (!result) return visible;
    if(result.unfiltered){options.object.detectionFilter=null;return true;}
    const nativeFilter = filter(); if (!nativeFilter) return visible;
    options.object.detectionFilter = nativeFilter;
    return true;
  };
}

/** Bounding footprint, independent of artwork rotation and texture scaling. */
export function corners(source, token) {
  const w = token.w, h = token.h;
  if (![w, h, source.x, source.y].every(Number.isFinite) || Math.min(w, h) < 8) return [];
  const inset = Math.min(Math.min(w, h) / 4, Math.max(2, Math.min(w, h) * 0.04));
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => ({
    x: source.x + sx * (w / 2 - inset),
    y: source.y + sy * (h / 2 - inset), elevation: source.elevation
  }));
}

/** Fail closed; no fallback to an unchecked origin. Two directions are conservative for one-way walls. */
function originSafety(source, backend, generation, type) {
  if (![13, 14].includes(generation) || typeof backend?.testCollision !== "function") return false;
  // Core levels and segment bounds were added in v14; v13 has no source.level.
  if (generation === 14 && !source.level) return false;
  const origin = {x: source.x, y: source.y, elevation: source.elevation};
  const config = {type, mode: "any", source, useThreshold: false};
  if (generation === 14) Object.assign(config, {level: source.level, tMin: 0, tMax: 1});
  return {origin,config};
}
export function safeCenter(source, backend, generation = 14, type = "sight") {
  const safety=originSafety(source,backend,generation,type);if(!safety)return false;
  const {origin,config}=safety;
  // A source exactly on a wall can otherwise bypass collision tests at t=0.
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const a = {...origin, x: origin.x - dx, y: origin.y - dy};
    const b = {...origin, x: origin.x + dx, y: origin.y + dy};
    if (backend.testCollision(a, b, config) !== false
      || backend.testCollision(b, a, config) !== false) return false;
  }
  return true;
}
export function safeOrigin(source, point, backend, generation = 14, type = "sight", centerChecked = false) {
  const safety=originSafety(source,backend,generation,type);if(!safety||!centerChecked&&!safeCenter(source,backend,generation,type))return false;
  const {origin,config}=safety;
  // Check a small safety margin around the origin too: avoid placing it directly on a wall.
  for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const end = {...point, x: point.x + dx, y: point.y + dy};
    if (backend.testCollision(origin, end, config) !== false
      || backend.testCollision(end, origin, config) !== false) return false;
  }
  return true;
}

export function install({Base, enabled, backend, clone, report, generation = 14, singleWindowCone = () => false}) {
  // Keep the center's native proximity view. Corner sources still see around normal
  // walls/open doors, but treat threshold windows as closed instead of adding four cones.
  class CornerVisionSource extends Base {
    get _mpvSingleWindowCone() {return !!singleWindowCone();}
    _getPolygonConfiguration() {
      const config = super._getPolygonConfiguration?.() ?? {};
      return this._mpvSingleWindowCone ? {...config, useThreshold: false} : config;
    }
  }
  return class MultiPointVisionSource extends Base {
    // No field initializers: core constructors may call virtual methods.
    initialize(data = {}, options = {}) {
      // Native updateId tracks polygon changes. Retain a completed cycle only
      // when core can prove its shape is unchanged; legacy/custom sources
      // without that revision and explicit resets always rebuild.
      if(options.reset||!Number.isFinite(this._mpvSyncState?.updateId))this._mpvSyncState=null;
      if (threeDEnabled() && this.object?.document && !this.object.isPreview) {
        const dim = dimensions3D(this.object, canvas.dimensions?.distancePixels ?? canvas.grid.size / canvas.grid.distance, canvas.grid.size);
        data = {...data, elevation: dim.bottom + dim.height * dim.eyePercent / 100};
      }
      const result = super.initialize(data, options);
      this.syncCorners({reuse:true});
      return result;
    }
    add() {
      const result = super.add();
      this.syncCorners({reuse:true});
      return result;
    }
    remove() {
      this.clearCorners();
      return super.remove();
    }
    destroy() {
      this.clearCorners();
      return super.destroy();
    }
    clearCorners() {
      this._mpvSyncState=null;
      const children = this._mpvChildren;
      this._mpvChildren = [];
      for (const child of children ?? []) {
        child.remove();
        child.destroy();
      }
    }
    syncCorners({reuse=false}={}) {
      if (this._mpvSyncing) return;
      const profile=beginProfile('five-point-sync');if(profile)profile.reuse=reuse;
      this._mpvSyncing = true;
      try {
        const token = this.object;
        // Only expand the token's actual center source, never shared-fog or synthetic sources.
        if (!enabled() || !this.active || !token || token.vision !== this || token.isPreview) {
          this.clearCorners();
          return;
        }
        this._mpvChildren ??= [];
        const windowPolicy = !!singleWindowCone();
        if (this._mpvWindowPolicy !== windowPolicy) {this.clearCorners(); this._mpvWindowPolicy = windowPolicy;}
        const physical = globalThis.CONFIG?.Canvas?.polygonBackends?.move;
        const sight=backend(),signature=JSON.stringify([this.data,this.blinded,this.suppression,token.w,token.h,windowPolicy]);
        const previous=this._mpvSyncState;
        this._mpvSyncStats??={builds:0,reused:0,fullResets:0,incrementalUpdates:0,registrations:0};
        if(reuse&&previous?.signature===signature&&previous.sight===sight&&previous.physical===physical&&previous.level===this.level
          && previous.los===this.los&&previous.shape===this.shape&&previous.fov===this.fov&&previous.updateId===this.updateId&&previous.epoch===geometry3D.epoch&&previous.wallEpoch===geometry3D.wallEpoch
          && this._mpvChildren.every(child=>child.active&&child.object===token)){this._mpvSyncStats.reused++;return;}
        const centerClear=safeCenter(this,sight,generation)&&(!physical?.testCollision||safeCenter(this,physical,generation,'move'));
        const points = centerClear?corners(this, token).filter(p => safeOrigin(this, p, sight, generation,'sight',true)
            && (!physical?.testCollision || safeOrigin(this, p, physical, generation, "move",true))):[];
        while (this._mpvChildren.length > points.length) {
          const child = this._mpvChildren.pop();
          child.remove();
          child.destroy();
        }
        const configuration=JSON.stringify([{...this.data,x:undefined,y:undefined},this.blinded,this.suppression,windowPolicy,token.w,token.h]);
        for (const [index, point] of points.entries()) {
          const child = this._mpvChildren[index] ??= new CornerVisionSource({object: token,
            sourceId: `${this.sourceId}.${ID}.${index}`});
          cornerParents.set(child, this);
          // Use the current configured class, not a generic vision replacement.
          // Full data retains PF2e's prepared senses, radius, angle, mode, level, and elevation.
          child.blinded = this.blinded;
          child.suppression = this.suppression;
          // Let core diff an ordinary XY move. Resetting to defaults on every
          // frame unnecessarily reconfigures unchanged source/rendering data.
          // Same-position refreshes and any configuration/environment change
          // still reset, forcing native polygon invalidation when required.
          const incremental=child._mpvConfiguration===configuration&&child._mpvEpoch===geometry3D.epoch&&child._mpvWallEpoch===geometry3D.wallEpoch
            &&child._mpvSight===sight&&child._mpvPhysical===physical&&(child.x!==point.x||child.y!==point.y);
          child.initialize({...clone(this.data), ...point}, {reset: !incremental});
          this._mpvSyncStats[incremental?'incrementalUpdates':'fullResets']++;
          child._mpvConfiguration=configuration;child._mpvEpoch=geometry3D.epoch;child._mpvWallEpoch=geometry3D.wallEpoch;child._mpvSight=sight;child._mpvPhysical=physical;
          child.blinded = this.blinded;
          child.suppression = this.suppression;
          if(child.attached!==true){child.add();this._mpvSyncStats.registrations++;}
        }
        this._mpvSyncStats.builds++;
        this._mpvSyncState={signature,sight,physical,level:this.level,los:this.los,shape:this.shape,fov:this.fov,updateId:this.updateId,epoch:geometry3D.epoch,wallEpoch:geometry3D.wallEpoch};
      } catch (error) {
        this.clearCorners();
        report(error);
      } finally {
        this._mpvSyncing = false;
        if(profile)finishProfile(profile,{...this._mpvSyncStats,corners:this._mpvChildren?.length??0});
      }
    }
  };
}

const expandedVisibilityConfigs = new WeakSet();

// Native v13+ tests expose a deprecated elevation getter. Copy data without invoking it.
function visibilityTestData(template) {
  const data = {};
  for (const [name, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(template))) {
    if (name === "elevation" && !Object.hasOwn(descriptor, "value")) continue;
    if (descriptor.enumerable) data[name] = Object.hasOwn(descriptor, "value") ? descriptor.value : template[name];
  }
  return data;
}

/** Preserve native height/level samples and add the target's full inset footprint. */
export function targetVisionTests(config, target) {
  if (!config.tests?.length || expandedVisibilityConfigs.has(config)) return config;
  const center = target.center;
  const footprint = [center, ...corners({x: center.x, y: center.y}, target)];
  const tests = [...config.tests];
  if ("_levels" in config.tests) tests._levels = config.tests._levels;
  const heights = config.tests.length > 1 ? new Set() : null;
  let anonymousLevels;
  const levelKey=level=>{if(!level||typeof level!=='object')return level;if(level.id!=null)return level.id;anonymousLevels ??= new Map();if(!anonymousLevels.has(level))anonymousLevels.set(level,anonymousLevels.size);return ['anonymous-level',anonymousLevels.get(level)];};
  const height=(point,data)=>[point.z,point.elevation,data.elevation,levelKey(data.level)];
  for (const template of config.tests) {
    // Preserve all native tests. Only copy metadata for the first at each height.
    if (heights) {
      const elevation = Object.getOwnPropertyDescriptor(template, "elevation");
      const level = Object.prototype.propertyIsEnumerable.call(template, "level") ? template.level : undefined;
      const key = JSON.stringify(height(template.point, {level, elevation: elevation?.enumerable ? elevation.value : undefined}));
      if (heights.has(key)) continue;
      heights.add(key);
    }
    const data = visibilityTestData(template);
    const extraCaches = Object.keys(data).filter(name => name !== "los" && data[name] instanceof Map);
    for (const point of footprint) {
      // Reuse the identical native template itself, including all its metadata.
      // Do not merge distinct native samples or their separate LOS caches.
      if(point.x===template.point.x&&point.y===template.point.y)continue;
      const sample={...template.point,x:point.x,y:point.y};
      const test = {...data, point: sample, los: new Map()};
      // Never share cached LOS/hearing decisions between different target points.
      for (const name of extraCaches) test[name] = new Map();
      tests.push(test);
    }
  }
  const expanded = {...config, tests};
  expandedVisibilityConfigs.add(expanded);
  return expanded;
}

/** Apply the same target footprint to the native fallback (hearing/outline/etc.), retaining its own evaluator/filter. */
export function footprintVisibilityConfig({original, enabled, isToken, report}) {
  return function (...args) {
    const config = original.apply(this, args), target = args[1]?.object;
    if (!enabled() || !isToken(target)) return config;
    try {return targetVisionTests(config, target);}
    catch (error) {report(error); return config;}
  };
}

let concealmentFilter;
export function concealedFilter() {
  const Blur=globalThis.PIXI?.filters?.BlurFilter;
  if(!Blur)return null;
  return concealmentFilter ??= new Blur(2, 2);
}

/** Give native visual detection priority, then evaluate native special senses across both footprints. */
export function sightFirst({original, enabled, parents, modes, isToken, report, generation,
  withContext = (_target, test) => test(), knownHidden = () => false, hiddenFilter = () => null, concealed = () => false, blurFilter = concealedFilter}) {
  return function (points, options = {}) {
    const target = options.object;
    if (enabled() && this.tokenVision && isToken(target)) {
      try {
        let config;
        const activeParents = [];
        for (const source of parents()) {
          if (source.active && source.object && !source.object.isPreview
            && (source.object.vision === source || source._kwmPeekDoor)) activeParents.push(source);
        }
        const configuredModes=new Map();
        const modesFor = parent => {
          if (configuredModes.has(parent)) return configuredModes.get(parent);
          const groups = {visual: [], unseen: [], special: []};
          for (const [key, mode] of Object.entries(parent.object.detectionModes ?? {})) {
            if (!mode.enabled) continue;
            const id = mode.id ?? key;
            const bucket = id === "basicSight" || id === "lightPerception" ? groups.visual
              : id === "seeInvisibility" ? groups.unseen : groups.special;
            bucket.push([id, mode]);
          }
          configuredModes.set(parent, groups);
          return groups;
        };
        for (const parent of activeParents) {
          if (!parent.active || parent.object?.vision !== parent && !parent._kwmPeekDoor || parent.object.isPreview) continue;
          // v13 arrays and v14 records are normalized once per observer/test.
          const visualModes = modesFor(parent).visual;
          if (!visualModes.length) continue;
          for (const corner of [parent, ...(parent._mpvChildren ?? [])]) {
            if (!corner.active || corner.object !== parent.object) continue;
            config ??= targetVisionTests(this._createVisibilityTestConfig(
              generation === 14 && !Array.isArray(points) ? [points] : points, options), target);
            for (const [id, mode] of visualModes) {
              // PF2e's native evaluator retains conditions, light, LOS, range, and angle checks.
              if (withContext(target, () => modes()[id]?.testVisibility(corner, mode, config))) {
                target.detectionFilter = concealed(target,parent.object) ? blurFilter() : null;
                return true;
              }
            }
          }
        }
        // Do not rely on the center-based native fallback to select special-sense candidates.
        // Retain its evaluators, filters and only already checked observer sources.
        for (const visualOnly of [true,false]) for (const parent of activeParents) {
          const configured = modesFor(parent)[visualOnly ? "unseen" : "special"];
          for (const [id, mode] of configured) {
            const detector = modes()[id];
            if (typeof detector?.testVisibility !== "function" || typeof detector.constructor?.getDetectionFilter !== "function") continue;
            for (const source of [parent, ...(parent._mpvChildren ?? [])]) {
              if (!source.active || source.object !== parent.object) continue;
              config ??= targetVisionTests(this._createVisibilityTestConfig(
                generation === 14 && !Array.isArray(points) ? [points] : points, options), target);
              if (!withContext(target, () => detector.testVisibility(source, mode, config))) continue;
              const filter = detector.constructor.getDetectionFilter();
              // Never render a special-sense detection as an ordinary visible sprite without a native filter.
              if (!filter) continue;
              target.detectionFilter = filter;
              return true;
            }
          }
        }
        // Hidden means the observer knows this occupied space. Query its physical locations,
        // independently of the target-condition veto, and retain Hidden's native outline.
        // This is a location marker, never precise observation or a new fog/vision source.
        if (!target.document?.hidden) for (const parent of activeParents) {
          if (!knownHidden(target, parent.object)) continue;
          const filter = hiddenFilter();
          if (!filter) continue;
          config ??= targetVisionTests(this._createVisibilityTestConfig(
            generation === 14 && !Array.isArray(points) ? [points] : points, options), target);
          const tests = config.tests.map(template => {
            const data=visibilityTestData(template),test = {...data, point: {...template.point}};
            for (const [key, value] of Object.entries(data)) if (value instanceof Map) test[key] = new Map();
            return test;
          });
          if ("_levels" in config.tests) tests._levels = config.tests._levels;
          const location = {...config, object: null, tests};
          const visual = modesFor(parent).visual;
          for (const source of [parent, ...(parent._mpvChildren ?? [])]) {
            if (!source.active || source.object !== parent.object) continue;
            for (const [id, mode] of visual) {
              if (!withContext(target, () => modes()[id]?.testVisibility(source, mode, location))) continue;
              target.detectionFilter = filter;
              return true;
            }
          }
        }
      } catch (error) {
        report(error);
      }
    }
    return original.call(this, points, options);
  };
}

if (typeof Hooks !== "undefined") Hooks.once("init", installRealTime);
if (typeof Hooks !== "undefined") Hooks.once("setup", () => {
  registerWorldSettings(game.settings, game.user.isGM, refreshWorldVision, refreshStealth);
  installSettingsCategories();
  const key = "visionEnabled", coverKey = "coverEnabled";
  const support = supportFor(game.release);
  const missing = missingVisionAPIs(globalThis.CONFIG);
  if (!support.supported || game.system.id !== "pf2e" || missing.length) {
    Hooks.once("ready", () => ui.notifications.warn(`${ID}: requires PF2e, Foundry v13 or newer, and native vision APIs${missing.length ? '; missing: '+missing.join(', ') : ''}. Native vision remains unchanged.`));
    return;
  }
  let reported = false;
  const report = error => {
    console.error(`${ID} | Extension failed; native vision remains available.`, error);
    if (!reported) ui.notifications.warn("KarsesPF2eStealth&Cover: an extension failed. See the browser console; native vision remains available.");
    reported = true;
  };
  const planarCover = (attacker, target) => measureCover(attacker, target, {
    generation: support.generation, backend: CONFIG.Canvas.polygonBackends.sight,
    levels: support.generation === 13 && game.modules?.get("levels")?.active ? (CONFIG.Levels?.API ?? {}) : null,
    level: attacker.vision?.level ?? canvas.level, rules: getCoverRules(game.settings),
    gridSize: canvas.dimensions?.size,
    marginPercent: game.settings.get(ID, "coverMarginPercent")
  });
  // Hide eligibility, Stealth bonuses and attack AC must use the same observer-to-subject geometry.
  const calculateCover = (attacker, target) => threeDEnabled() ? geometry3D.cover(attacker, target) : planarCover(attacker, target);
  const validPair = (attacker, target) => attacker && target && attacker !== target && canvas.ready
    && attacker.document.parent?.id === canvas.scene?.id && target.document.parent?.id === canvas.scene?.id
    ? {attacker, target} : null;
  const rollOptions = {
    enabled: () => game.settings.get(ID, coverKey),
    automatic: () => game.settings.get(ID, "applyCoverAC"),
    createModifier: typeof game.pf2e?.Modifier === "function" ? data => new game.pf2e.Modifier(data) : undefined,
    report: error => console.warn(`${ID} | Cover calculation unavailable.`, error),
    resolveTokens: context => validPair(context.origin?.token?.object ?? context.token?.object, context.target?.token?.object),
    calculate: calculateCover
  };
  if (typeof game.pf2e?.Check?.roll === "function") {
    if (globalThis.libWrapper?.register) {
      globalThis.libWrapper.register(ID, "game.pf2e.Check.roll", function (wrapped, ...args) {
        return wrapDoorRoll(wrapStealthRoll(preRollCover({...rollOptions, original: wrapFlatRoll(wrapped)}))).apply(this, args);
      }, "MIXED");
    } else {
      game.pf2e.Check.roll = wrapDoorRoll(wrapStealthRoll(preRollCover({...rollOptions, original: wrapFlatRoll(game.pf2e.Check.roll)})));
    }
  } else {
    Hooks.once("ready", () => ui.notifications.warn("KarsesPF2eStealth&Cover: PF2e attack-roll integration unavailable; cover remains report-only."));
  }
  installStealth({calculateCover});
  installInvisibleAppearance();
  installHearingConfiguration();
  installScent({
    visualLOS: (observer, target) => {
      return geometry3D.visible(observer.object, target.object);
    },
    nativeSight: (observer, target) => seekReach(observer, target,{body3D:true}).nativeVisualState
  });
  installDebugger();
  installGeometry3D();
  installGeometryControls();
  Hooks.once("ready", async () => {if (game.user.isGM && game.users.activeGM?.id === game.user.id) await migrateCoverPercentages(game.settings);});
  installReviewTools();
  installDoors();
  installSearchHUD();
  installExplorationCompatibility();
  installTakeCover();
  game.modules.get(ID).api={...game.modules.get(ID).api,automationBridge:{version:1,truesightReach:(a,b)=>{prepareVisualSeek(a);const visible=visualSeekReach(a,b,{body3D:true});rememberTruesightVisual(a,b,visible);return visible;},sensoryResultsChanged:()=>game.modules.get(ID).api.updateScene?.(),flatChecksEnabled,prepareTargetingFlat,postTargetingFlat,mutualPerception:async(a,b)=>{prepareVisualSeek(a);prepareVisualSeek(b);await prepareScentObserver(a,[b],{includeHearing:true});await prepareScentObserver(b,[a],{includeHearing:true});const state=game.modules.get(ID).api.detectionState;return seekReach(a,b,{body3D:true}).reachable&&seekReach(b,a,{body3D:true}).reachable&&!['undetected','unnoticed'].includes(state(a,b))&&!['undetected','unnoticed'].includes(state(b,a));},hearing:async(a,b)=>{await prepareScentObserver(a,[b],{includeHearing:true});return lookupHearing(a,b);}}};
  installAttackFlat();
  installFlatChecks();
  Hooks.on("preCreateChatMessage", attackCoverHook({
    enabled: () => game.settings.get(ID, coverKey),
    report: error => console.warn(`${ID} | Cover calculation unavailable.`, error),
    resolveTokens: (message, context) => {
      const origin = context.origin?.token ? fromUuidSync(context.origin.token) : null;
      const attacker = origin?.object ?? canvas.scene?.tokens.get(message.speaker?.token)?.object;
      const target = context.target?.token ? fromUuidSync(context.target.token)?.object : null;
      return validPair(attacker, target);
    },
    calculate: calculateCover
  }));
  const Base = CONFIG.Canvas.visionSourceClass;
  const MultiPoint = install({Base,
    generation: support.generation,
    enabled: () => game.settings.get(ID, key),
    singleWindowCone: () => game.settings.get(ID, "singleWindowCone"),
    backend: () => CONFIG.Canvas.polygonBackends.sight,
    clone: value => foundry.utils.deepClone(value), report});
  CONFIG.Canvas.visionSourceClass = MultiPoint;
  // Core may attach directly to its collection after initialize(), rather than calling add().
  const proto = CONFIG.Token.objectClass.prototype;
  chainMethod(proto,'initializeVisionSource','CONFIG.Token.objectClass.prototype.initializeVisionSource',original=>function (...args) {
    const result = original.apply(this, args);
    if (this.vision instanceof MultiPoint) this.vision.syncCorners({reuse:true});
    return result;
  },'WRAPPER');
  installCornerOcclusion({enabled: () => game.settings.get(ID, key),
    parents: () => Array.from(canvas.effects.visionSources.values()).filter(source => source instanceof MultiPoint), report});
  const visibility = CONFIG.Canvas.groups.visibility.groupClass.prototype;
  if (typeof visibility._createVisibilityTestConfig === "function") chainMethod(visibility,'_createVisibilityTestConfig','CONFIG.Canvas.groups.visibility.groupClass.prototype._createVisibilityTestConfig',original=>footprintVisibilityConfig({
    original, enabled: () => game.settings.get(ID, key) || threeDEnabled(),
    isToken: target => target instanceof CONFIG.Token.objectClass, report}),'WRAPPER');
  chainMethod(visibility,'testVisibility','CONFIG.Canvas.groups.visibility.groupClass.prototype.testVisibility',original=>sightFirst({original,
    enabled: () => game.settings.get(ID, key) || threeDEnabled(),
    parents: () => Array.from(canvas.effects.visionSources.values()).filter(source => source instanceof MultiPoint || source._kwmPeekDoor),
    modes: () => CONFIG.Canvas.detectionModes,
    isToken: target => target instanceof CONFIG.Token.objectClass,
    withContext: (target, test) => inLevelsContext(
      support.generation === 13 && game.modules?.get("levels")?.active ? CONFIG.Levels : null, target, test),
    concealed: (target, observer) => game.settings.get(ID, 'stealthEnabled')
      && game.modules.get(ID)?.api?.detectionState?.(target,observer) === 'concealed',
    knownHidden: (target, observer) => game.settings.get(ID, "stealthEnabled")
      && game.modules.get(ID)?.api?.detectionState?.(target, observer) === "hidden",
    hiddenFilter: () => CONFIG.Canvas.detectionModes.hearing?.constructor?.getDetectionFilter?.(),
    generation: support.generation, report}));
  chainMethod(visibility,'testVisibility','CONFIG.Canvas.groups.visibility.groupClass.prototype.testVisibility',original=>scentVisibility({original,
    isToken: target => target instanceof CONFIG.Token.objectClass,
    observers: () => Array.from(canvas.effects.visionSources.values()).filter(source => source.active
      && source.object?.vision === source && !source.object.isPreview).map(source => source.object),
    detect: (target, observers) => scentTokenVisibility(target, observers,
      (subject, observer) => game.modules.get(ID).api.detectionState(subject, observer)),
    filter: () => CONFIG.Canvas.detectionModes.hearing?.constructor?.getDetectionFilter?.()}));
  if (support.generation === 13 && game.modules?.get("levels")?.active) {
    const levels = game.modules.get("levels");
    if (levels.version === "6.0.21" && globalThis.libWrapper?.register
      && typeof CONFIG.Levels?.handlers?.SightHandler?.performLOSTest === "function") {
      globalThis.libWrapper.register(ID, "CONFIG.Levels.handlers.SightHandler.performLOSTest",
        function (wrapped, ...args) {
          const adapted = levelsCornerLOS(wrapped, corner => {
            const parent = cornerParents.get(corner);
            if(corner?._kwmPeekDoor)return !!corner.active && corner.object?.vision?._kwmPeekSources?.includes(corner);
            return !!parent?.active && parent.object?.vision === parent
              && parent._mpvChildren?.includes(corner);
          });
          return adapted.apply(this, args);
        }, "WRAPPER");
    } else {
      Hooks.once("ready", () => ui.notifications.warn("KarsesPF2eStealth&Cover: Levels compatibility targets 6.0.21 and requires libWrapper. This Levels version has not been adapted."));
    }
  }
  Hooks.on("initializeVisionSources", () => {
    for (const source of Array.from(canvas.effects.visionSources.values())) {
      if (source instanceof MultiPoint) source.syncCorners({reuse: Number.isFinite(source.updateId)});
    }
  });
});
