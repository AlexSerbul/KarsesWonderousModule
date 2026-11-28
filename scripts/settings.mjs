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

export function registerWorldSettings(settings, isGM, onVisionChange) {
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
