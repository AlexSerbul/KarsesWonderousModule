export const MODULE_ID = "multi-point-token-vision";
export const MODULE_TITLE = "Karses Wonderful Module";
export const COVER_TYPES = Object.freeze({
  none: Object.freeze({label: "No cover", bonus: 0}),
  lesser: Object.freeze({label: "Lesser cover", bonus: 1}),
  standard: Object.freeze({label: "Standard cover", bonus: 2}),
  greater: Object.freeze({label: "Greater cover", bonus: 4}),
  blocked: Object.freeze({label: "Blocked line of sight", bonus: 0})
});
export const DEFAULT_COVER_RULES = Object.freeze(["blocked", "greater", "standard", "lesser", "none", "none"]);

export function coverRule(visible, rules = DEFAULT_COVER_RULES) {
  const type = Object.hasOwn(COVER_TYPES, rules?.[visible]) ? rules[visible] : DEFAULT_COVER_RULES[visible];
  return {type, ...COVER_TYPES[type]};
}

export function getCoverRules(settings) {
  return DEFAULT_COVER_RULES.map((_rule, visible) => coverRule(visible,
    {[visible]: settings.get(MODULE_ID, `coverPoints${visible}`)}).type);
}

export function registerWorldSettings(settings, isGM, onVisionChange, onStealthChange = () => {}) {
  const register = (key, data) => settings.register(MODULE_ID, key,
    {scope: "world", config: !!isGM, restricted: true, ...data});
  register("visionEnabled", {
    name: "Enable five-point vision",
    hint: "GM control for the entire world. Use the token center and four wall-safe inset corners for everyone. Previously explored fog stays explored when disabled.",
    type: Boolean, default: true, onChange: onVisionChange
  });
  register("coverEnabled", {
    name: "Enable cover calculations",
    hint: "GM control for the entire world. Calculate cover only when a targeted PF2e attack is initiated, for all players.",
    type: Boolean, default: true
  });
  register("coverMode", {
    name: "Cover calculation mode",
    hint: "Strict preserves the original point calculation. Relaxed allows a small sampling margin inside token footprints for rays grazing walls. Applies to new attacks throughout the world.",
    type: String, choices: {strict: "Strict cover", relaxed: "Relaxed cover"}, default: "strict"
  });
  register("takeCoverEnabled", {
    name: "Automate Take Cover",
    hint: "Keep the native Cover selection dialog and effect. Improve calculated standard cover to greater, support prone ranged protection, and end this action's effect on movement, an attack, or unconsciousness. Manual Cover effects remain independent.",
    type: Boolean, default: true
  });
  register("mirrorImageEnabled", {
    name: "Automate Mirror Image attacks",
    hint: "Resolve targeted attack rolls against the native Mirror Image counter, roll its chance die and remove destroyed images. Requires an active GM. PF2e Automations 1.3.11 hidden/concealed flat checks resolve first: failure skips Mirror Image. Rerolls and other flat-check providers need manual resolution. Disable if another module handles Mirror Image.",
    type: Boolean, default: true
  });
  register("flatCheckEnabled", {
    name: "Apply targeting flat-check reductions",
    hint: "Apply reviewed feat, heritage, spell and item benefits to targeted native PF2e attacks, with or without Mirror Image. Use the best applicable DC. Integrates PF2e Automations 1.3.11 without duplicate rolls. Conditional benefits need confirmed prerequisites; non-targeting flat checks remain native.",
    type: Boolean, default: true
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
    hint: "Use native prepared sense acuity, range, and token distance. Out-of-range senses do not affect the check. Foil Senses supplies precautions, not automatic success. Unknown ranges or environmental requirements notify the GM; calculated outcomes still apply. Disable only to adjudicate special senses yourself.",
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
    name: "Seek mode", hint: "Strict asks the player to place a burst before rolling. Relaxed checks the scene wherever the seeker's vision or other senses can reach, without a template.",
    type: String, choices: {strict: "Strict Seek", relaxed: "Relaxed Seek"}, default: "strict"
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
    register(`coverPoints${visible}`, {
      name: `Cover at ${visible} visible target point${visible === 1 ? "" : "s"}`,
      hint: "Choose the result for this exact count from the best attacker corner. Applies to new attacks throughout the world. Blocked line of sight is a warning, not an automatic canceled roll.",
      type: String, choices, default: DEFAULT_COVER_RULES[visible]
    });
  }
}
