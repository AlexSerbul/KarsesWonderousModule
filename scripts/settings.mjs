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
    name: "Apply resolved stealth results automatically",
    hint: "Update per-observer detection for clear results. Uncertain special senses or modifiers always require GM review in the report. Disable to review all results before applying them.",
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
    name: "Require review of special senses",
    hint: "Flag relevant non-visual special senses and their precautions for GM review. Foil Senses supplies precautions; it never grants automatic success. Disable only if you adjudicate special senses yourself.",
    type: Boolean, default: true
  });
  register("stealthOffGuard", {
    name: "Apply observer-specific off-guard to Strikes",
    hint: "Apply the -2 circumstance AC penalty only when the attacker is hidden, undetected, or unnoticed by this target. Does not stack with existing off-guard. The Strike then reveals the attacker.",
    type: Boolean, default: true
  });
  register("stealthNativeConditions", {
    name: "Supply native stealth conditions to other automation",
    hint: "Apply native Hidden/Undetected/Unnoticed conditions when every observer agrees. Otherwise supply this attack's relative target-condition options. PF2e Flat Check 3.2.0/4.0.0 can read these; this module never rolls flat checks itself. Linked copies must also agree before applying an actor-wide condition.",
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
