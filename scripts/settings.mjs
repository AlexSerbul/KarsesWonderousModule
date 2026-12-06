export const MODULE_ID = "multi-point-token-vision";
export const MODULE_TITLE = "KarsesPF2eStealth&Cover";
export const DOOR_CLICK_CHOICES = Object.freeze({'alt+left':'Alt + left click', 'ctrl+left':'Ctrl + left click', 'shift+left':'Shift + left click',
  'alt+shift+left':'Alt + Shift + left click', 'ctrl+shift+left':'Ctrl + Shift + left click', 'alt+right':'Alt + right click', 'ctrl+right':'Ctrl + right click'});
export const COVER_TYPES = Object.freeze({
  none: Object.freeze({label: "No cover", bonus: 0}),
  lesser: Object.freeze({label: "Lesser cover", bonus: 1}),
  standard: Object.freeze({label: "Standard cover", bonus: 2}),
  greater: Object.freeze({label: "Greater cover", bonus: 4}),
  blocked: Object.freeze({label: "Blocked line of sight", bonus: 0})
});
export const DEFAULT_COVER_RULES = Object.freeze(["blocked", "greater", "standard", "lesser", "none", "none"]);
export const SETTINGS_CATEGORIES = Object.freeze([
  {label: "Vision", keys: ["visionEnabled", "singleWindowCone", "geometryMode", "geometry3DHierarchy"]},
  {label: "Cover", keys: ["coverEnabled", "coverMarginPercent", "applyCoverAC", "takeCoverEnabled", ...[100, 80, 60, 40, 20, 0].map(n => `coverPercent${n}`), ...[5, 4, 3, 2, 1, 0].map(n => `coverPoints${n}`), "coverPercentageMigration"]},
  {label: "Stealth & Detection", keys: ["stealthEnabled", "stealthUpdateOnMovement", "detectionDebugEnabled", "stealthApplyResults", "stealthCoverBonuses", "stealthBlockedCover", "stealthSenseReview", "stealthSensePrecautions", "stealthSenseEnvironment", "stealthOffGuard", "stealthNativeConditions", "stealthEffect"]},
  {label: "Seek & Search", keys: ["seekEnabled", "seekMode", "seekBurstRadius", "searchEnabled", "searchRadius", "hearingRippleShape", "hearingRippleOriginError", "hearingRippleDuration"]},
  {label: "Scent", keys: ["scentOnMovement", "scentDoorMode", "scentDoorPenalty", "scentIgnoreAdjacentDoors"]},
  {label: "Door interactions", keys: ["doorsEnabled", "doorClick"]},
  {label: "Targeting Flat Checks", keys: ["mirrorImageEnabled", "flatCheckEnabled"]}
]);
/** Rearrange only this module's native form rows; values, field names and save handlers stay native. */
export function groupSettingsRows(root) {
  if (!root || root.querySelector(".kwm-settings-category")) return;
  const groups = SETTINGS_CATEGORIES.map(category => ({...category, rows: category.keys.map(key =>
    (root.querySelector(`[name="${MODULE_ID}.${key}"]`) ?? root.querySelector(`[name="settings.${MODULE_ID}.${key}"]`)
      ?? root.querySelector(`[data-setting-id="${MODULE_ID}.${key}"]`))?.closest(".form-group")).filter(Boolean)})).filter(group => group.rows.length);
  const parent = groups[0]?.rows[0]?.parentElement;
  if (!parent || groups.some(group => group.rows.some(row => row.parentElement !== parent))) return;
  for (const group of groups) {
    const section = document.createElement("fieldset"); section.className = "kwm-settings-category";
    const legend = document.createElement("legend"); legend.textContent = group.label; section.append(legend);
    for (const row of new Set(group.rows)) section.append(row);
    parent.append(section);
  }
}
export function installSettingsCategories() {
  Hooks.on("renderSettingsConfig", (_app, html) => {
    if (!game.user.isGM) return;
    const root=html instanceof HTMLElement ? html : html?.[0];
    groupSettingsRows(root);
    const error=root?.querySelector(`[name="${MODULE_ID}.hearingRippleOriginError"], [name="settings.${MODULE_ID}.hearingRippleOriginError"]`);
    if(error){error.min='0';error.max='5';error.step='0.1';}
  });
  Hooks.on('renderControlsConfig',(_app,html)=>renderDoorControls(html?.nodeType===1?html:html?.[0],game.settings,game.user.isGM));
}

/** Mouse bindings are read-only in core's key editor; put our editable mouse
 * combination in the native module category, retaining its saved world value. */
export function renderDoorControls(root,settings,isGM) {
  const category=root?.querySelector?.(`[data-category="${MODULE_ID}"]`);
  if(!isGM || !category || category.querySelector('.kwm-door-control')) return;
  const row=document.createElement('div');row.className='form-group kwm-door-control';
  const label=document.createElement('label');label.textContent='Door interaction click';
  const select=document.createElement('select');select.setAttribute('aria-label','Door interaction click');
  for(const [value,text] of Object.entries(DOOR_CLICK_CHOICES)){
    const option=document.createElement('option');option.value=value;option.textContent=text;select.append(option);
  }
  select.value=settings.get(MODULE_ID,'doorClick') ?? 'alt+left';
  const save=document.createElement('button');save.type='button';save.textContent='Save';
  const hint=document.createElement('p');hint.className='hint';hint.textContent='GM: mouse combination for the whole world. Keyboard shortcuts are edited in the rows above.';
  save.addEventListener('click',async event=>{
    event.preventDefault();event.stopPropagation();save.disabled=true;
    try {if(!Object.hasOwn(DOOR_CLICK_CHOICES,select.value))throw Error('Choose a supported mouse combination');
      await settings.set(MODULE_ID,'doorClick',select.value);hint.textContent='Saved for the whole world.';
    } catch(error){hint.textContent=error.message;} finally {save.disabled=false;}
  });
  row.append(label,select,save,hint);category.append(row);return row;
}

export function coverRule(visible, rules = DEFAULT_COVER_RULES) {
  const type = Object.hasOwn(COVER_TYPES, rules?.[visible]) ? rules[visible] : DEFAULT_COVER_RULES[visible];
  return {type, ...COVER_TYPES[type]};
}

export function getCoverRules(settings) {
  if (settings.get(MODULE_ID, "coverPercentageMigration") >= 1) return DEFAULT_COVER_RULES.map((fallback, index) => {
    const value = settings.get(MODULE_ID, `coverPercent${index * 20}`); return Object.hasOwn(COVER_TYPES, value) ? value : fallback;
  });
  return DEFAULT_COVER_RULES.map((_rule, visible) => coverRule(visible,
    {[visible]: settings.get(MODULE_ID, `coverPoints${visible}`)}).type);
}

export async function migrateCoverPercentages(settings) {
  if (settings.get(MODULE_ID, "coverPercentageMigration") >= 1) return;
  for (let index = 0; index <= 5; index++) {
    const name = `coverPercent${index * 20}`;
    if (!settings.storage?.get?.("world")?.has?.(`${MODULE_ID}.${name}`))
      await settings.set(MODULE_ID, name, coverRule(index, {[index]: settings.get(MODULE_ID, `coverPoints${index}`)}).type);
  }
  await settings.set(MODULE_ID, "coverPercentageMigration", 1);
}

export function registerWorldSettings(settings, isGM, onVisionChange, onStealthChange = () => {}) {
  const register = (key, data) => settings.register(MODULE_ID, key,
    {scope: "world", config: !!isGM, restricted: true, ...data});
  register('hearingRippleShape',{name:'Sensory detection ripple style',hint:'Cone: six expanding 60-degree arcs travel toward the listener from at most 15 feet away. Round: the original circular location ripple. Vague contacts always use a directional cone, without revealing their token.',type:String,choices:{cone:'Directional cone',round:'Round ripple'},default:'cone'});
  register('hearingRippleOriginError',{name:'Sensory cone origin error (feet)',hint:'Maximum random origin offset, from 0 to 5 feet. A fresh point is chosen for each triggered cone; only the approximate directional indicator is sent to the listener.',type:Number,default:1});
  register("hearingRippleDuration", {name: "Sensory detection ripple duration (seconds)",
    hint: "How long a nonvisual Seek/Search ripple stays visible. Does not reveal the creature or terrain. Changes apply to the next ripple. Set to 0 to disable ripples.",
    type: Number, default: 5, range: {min: 0, max: 30, step: 1}});
  register("doorsEnabled", {name: "Extended door interactions", hint: "Modifier-click a nearby door to peek, pick, force, use a key, or disable a discovered trap. Seek/Search handles hearing and discoveries. An active GM on this scene resolves private checks.", type: Boolean, default: true});
  register("doorClick", {name: "Door interaction click", hint: "Edit in Configure Controls → KarsesPF2eStealth&Cover.", type: String,
    choices: DOOR_CLICK_CHOICES, default: 'alt+left',config:false});
  register("geometryMode", {name: "Vision and cover geometry", hint: "2D is the default. Optional 3D uses creature dimensions, token elevation and Wall Height boundaries. Reload clients after switching.",
    type: String, choices: {"2d": "2D (existing)", "3d": "3D"}, default: "2d", onChange: onVisionChange});
  register("geometry3DHierarchy", {name: "3D hierarchical occlusion", hint: "Classify provably clear or blocked sample regions together; subdivide ambiguous regions. Results match exhaustive weighted sampling. No effect in 2D.", type: Boolean, default: false});
  register("coverPercentageMigration", {type: Number, default: 0, config: false});
  register("visionEnabled", {
    name: "Enable five-point vision",
    hint: "GM control for the entire world. Use the token center and four wall-safe inset corners for everyone. Previously explored fog stays explored when disabled.",
    type: Boolean, default: true, onChange: onVisionChange
  });
  register("singleWindowCone", {
    name: "Single vision cone through proximity windows",
    hint: "Use the token center (the average of its five original sight points) for proximity/reverse-proximity windows. Keep corner vision around ordinary walls and open doors. Prevents overlapping window cones without filling blocked areas. Disable to restore separate corner window views. Refreshes vision immediately; explored fog stays explored.",
    type: Boolean, default: true, onChange: onVisionChange
  });
  register("coverEnabled", {
    name: "Enable cover calculations",
    hint: "GM control for the entire world. Calculate cover only when a targeted PF2e attack is initiated, for all players.",
    type: Boolean, default: true
  });
  register("coverMarginPercent", {
    name: "Cover margin (%)",
    hint: "Controls horizontal wall-edge tolerance in both 2D and 3D cover. 0% adds no allowance; 100% uses the automatic margin; 200% doubles it. Changes apply to the next calculation without a reload; use Update to reassess Stealth. Samples remain inside creature footprints, preserve elevation and cannot relocate an attacker through walls. The allowance is capped at one quarter of the smaller footprint.",
    type: Number, default: 100, range: {min: 0, max: 300, step: 10}
  });
  register("takeCoverEnabled", {
    name: "Automate Take Cover",
    hint: "Keep the native Cover selection dialog and effect. Improve calculated standard cover to greater, support prone ranged protection, and end this action's effect on movement, an attack, or unconsciousness. Manual Cover effects remain independent.",
    type: Boolean, default: true
  });
  register("mirrorImageEnabled", {
    config: false,
    name: "Automate Mirror Image attacks",
    hint: "Resolve targeted attack rolls against the native Mirror Image counter, roll its chance die and remove destroyed images. Requires an active GM. PF2e Automations 1.3.11 hidden/concealed flat checks resolve first: failure skips Mirror Image. Rerolls and other flat-check providers need manual resolution. Disable if another module handles Mirror Image.",
    type: Boolean, default: true
  });
  register("flatCheckEnabled", {
    name: "Apply targeting flat-check reductions",
    hint: "Apply reviewed feat, heritage, spell and item benefits to targeted native PF2e attacks, with or without Mirror Image. Use the best applicable DC. Integrates PF2e Automations 1.3.11 without duplicate rolls. Conditional benefits need confirmed prerequisites; non-targeting flat checks remain native.",
    type: Boolean, default: true
  });
  register("scentOnMovement", {
    name: "Update scent after token movement",
    hint: "Scent always participates in enabled Seek/Search checks. Optionally update after committed movement has finished animating. Never calculate during dragging or rendering. Existing Stealth and manual detection overrides remain authoritative.",
    type: Boolean, default: false
  });
  register("scentDoorMode", {
    name: "Closed doors: scent and Seek hearing",
    hint: "Shared by scent and 30-foot Seek hearing. Solid movement-blocking walls stop propagation. Open doors allow it. Closed doors either block, subtract a fixed distance, or halve remaining range. Per-wall scent overrides take priority.",
    type: String, choices: {block: "Block completely", penalty: "Fixed distance penalty per door", half: "Halve remaining range per door"}, default: "block"
  });
  register("scentDoorPenalty", {
    name: "Scent / Seek hearing penalty per closed door (feet)",
    hint: "Used by Fixed distance penalty mode. Each crossed closed door subtracts this distance. Scent distances round down to 5-foot increments; tokens are never snapped to the grid.",
    type: Number, default: 10, range: {min: 0, max: 500, step: 5}
  });
  register("scentIgnoreAdjacentDoors", {
    name: "Ignore scent / Seek hearing door penalties when adjacent",
    hint: "Waive penalties for a door within 5 feet of the observer's footprint, using rounded distance. This never bypasses Block completely or an Always block scent wall override.",
    type: Boolean, default: false
  });
  register("applyCoverAC", {
    name: "Apply calculated cover to attack AC",
    hint: "GM control for the entire world. Apply the configured cover bonus without stacking existing circumstance bonuses. Disable for report-only mode.",
    type: Boolean, default: true
  });
  register("stealthEnabled", {
    name: "Enable Hide, Sneak, and Avoid Notice",
    hint: "Resolve these actions against every scene creature with blind GM rolls/reports. Hide/Sneak check cover; Avoid Notice never checks cover. Roll Sneak after moving. Avoid Notice becomes a combat Stealth effect on encounter entry, reusing its results without another roll.",
    type: Boolean, default: true, onChange: onStealthChange
  });
  register("stealthUpdateOnMovement", {
    name: "Update scene stealth after creature movement",
    hint: "Run the global stealth update after any creature finishes moving on the GM's current scene. Includes characters, NPCs and familiars; excludes loot, hazards and previews. Waits for animations, combines overlapping movements, reuses saved rolls and never rolls new dice. Default off.",
    type: Boolean, default: false
  });
  register("detectionDebugEnabled", {
    name: "Detection debugging and profiling",
    hint: "GM-only local states/causes/transitions, sample points, cover rays, cache hit rates and timings. Use the bug tool in Token Controls or the module debugger API. Export a report for troubleshooting. Default off; no debug data is collected while disabled.",
    type: Boolean, default: false
  });
  register("stealthApplyResults", {
    name: "Apply calculated detection results automatically",
    hint: "Apply calculated Hide/Sneak/Avoid Notice/Seek/Search outcomes, including results flagged for GM attention. Warnings are advisory and never wait for approval. Disable for report-only mode. Missing essential inputs cannot produce an outcome.",
    type: Boolean, default: true
  });
  register("stealthCoverBonuses", {
    name: "Apply observer-specific cover bonuses to Stealth",
    hint: "Standard cover grants +2 and greater cover +4, overlapping other circumstance bonuses. For Sneak, assume cover was maintained throughout legal movement. Endpoint cover/concealment eligibility is still checked when disabled.",
    type: Boolean, default: true
  });
  register("stealthBlockedCover", {
    name: "Stealth cover when line of sight is completely blocked",
    hint: "The attack cover table labels zero visible points as blocked. Choose the cover category used for Stealth eligibility and its circumstance bonus in that case.",
    type: String, choices: {standard: "Standard cover (+2 Stealth)", greater: "Greater cover (+4 Stealth)"}, default: "greater"
  });
  register("stealthSenseReview", {
    name: "Enable special-sense checks",
    hint: "Use native prepared sense acuity, range, and token distance. Out-of-range senses do not affect the check. Foil Senses supplies precautions, not automatic success. Unknown ranges or environmental requirements notify the GM; calculated outcomes still apply. Disable only to adjudicate other special senses yourself; cached scent checks remain active independently.",
    type: Boolean, default: true
  });
  register("stealthSensePrecautions", {
    name: "Precautions against special senses",
    hint: "Foil Senses always supplies precautions. Otherwise notify the GM that precautions need checking, or assume the character described appropriate precautions for every roll. This never grants automatic success or waives visual cover requirements.",
    type: String, choices: {review: "Notify GM without Foil Senses", assume: "Assume appropriate precautions"}, default: "review", onChange: onStealthChange
  });
  register("stealthSenseEnvironment", {
    name: "Special-sense environmental requirements",
    hint: "Review shared surfaces/movement for tremorsense, shared water for wavesense, and other unknown physical prerequisites. Assume only when the GM confirms these prerequisites apply. Truesight counteract checks and missing range/distance remain advisory GM notices; outcomes apply when computable.",
    type: String, choices: {review: "Notify GM about physical prerequisites", assume: "Assume physical prerequisites apply"}, default: "review", onChange: onStealthChange
  });
  register("seekEnabled", {
    name: "Automate Seek", hint: "Use one blind Perception check against native Stealth DCs for creatures in the search area. Respect native visual/hearing reach, special-sense range, precision, and invisibility. GM review covers unknown requirements.",
    type: Boolean, default: true
  });
  register("seekMode", {
    name: "Seek mode", hint: "Relaxed (default) checks wherever the seeker's vision or other senses can reach, without a template. Strict asks the player to place a burst before rolling.",
    type: String, choices: {strict: "Strict Seek", relaxed: "Relaxed Seek"}, default: "relaxed"
  });
  register("seekBurstRadius", {
    name: "Seek burst radius (feet)", hint: "Strict Seek's placed burst radius. The default 30-foot radius spans 60 feet across. This is a configurable table rule; the GM normally determines Seek's search area.",
    type: Number, default: 30, range: {min: 5, max: 300, step: 5}
  });
  register("searchEnabled", {
    name: "Automate Search exploration checks", hint: "Run when Search is rolled or Update is pressed. Updates reuse the saved die result at the current position. No movement hooks, timers, or automatic rolls. The GM handles Search speed and thoroughness.",
    type: Boolean, default: true
  });
  register("searchRadius", {
    name: "Search exploration radius (feet)", hint: "Area around the searching character checked by a Search roll or saved-roll Update. Native sensory reach still limits detection. Automates creature detection only. Hazards, secret doors, objects, Search speed, and thoroughness are handled by the GM.",
    type: Number, default: 30, range: {min: 5, max: 300, step: 5}
  });
  register("stealthOffGuard", {
    name: "Apply observer-specific off-guard to Strikes",
    hint: "Apply the -2 circumstance AC penalty only when the attacker is hidden, undetected, or unnoticed by this target. Does not stack with existing off-guard. The Strike then reveals the attacker.",
    type: Boolean, default: true
  });
  register("stealthNativeConditions", {
    name: "Supply native stealth conditions to other automation",
    hint: "Apply native Hidden/Undetected/Unnoticed conditions when every observer agrees. Otherwise supply observer-relative attack options. The targeting flat-check setting can apply reductions on native attacks; external PF2e Flat Check 3.2.0/4.0.0 can also read these options. Linked copies must agree before an actor-wide condition is applied.",
    type: Boolean, default: true, onChange: onStealthChange
  });
  register("stealthEffect", {
    name: "Show Stealth effect with GM-only result",
    hint: "Show the result on the applied effect only to GMs, never above the token. Removing this effect ends Stealth and reveals the character. Its stored fields do not contain the secret result.",
    type: Boolean, default: true, onChange: onStealthChange
  });
  const choices = Object.fromEntries(Object.entries(COVER_TYPES).map(([key, value]) => [key,
    key === "blocked" ? value.label : `${value.label} (+${value.bonus} AC)`]));
  for (let visible = 5; visible >= 0; visible--) {
    const percent = visible * 20;
    register(`coverPercent${percent}`, {
      name: percent ? `Cover at ${percent === 20 ? "more than 0" : percent - 20}–${percent}% visibility` : "Cover at 0% visibility",
      hint: "Exact 0% is separate; positive bands include their upper endpoint. Uses the best single origin, never a union. Existing five-point choices are migrated proportionally. Applies to attack cover in both geometry modes.",
      type: String, choices, default: DEFAULT_COVER_RULES[visible]
    });
    register(`coverPoints${visible}`, {
      config: false,
      name: `Cover at ${visible} visible target point${visible === 1 ? "" : "s"}`,
      hint: "Choose the result for this exact count from the best attacker corner. Applies to new attacks throughout the world. Blocked line of sight is a warning, not an automatic canceled roll.",
      type: String, choices, default: DEFAULT_COVER_RULES[visible]
    });
  }
}
