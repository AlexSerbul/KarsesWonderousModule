# Targeting flat-check audit — 1.0.0

Reviewed the official PF2e 8.7.1 feat, heritage, ancestry-feature, equipment, spell and spell-effect data for references to targeting flat checks and Concealed/Hidden/Undetected. Compared the implemented core benefits with PF2e 7.12.2. Reviewed the shipped PF2e Automations 1.3.11 code as well as its source. This is a source/data audit with automated fixtures, not a live cross-module certification or an exhaustive implementation of every conditional ability.

## Implemented for native targeted attack rolls

The GM world setting **Apply targeting flat-check reductions** defaults on. Applies to native PF2e attack rolls with an origin and target token, including attacks without Mirror Image. Does not activate feats, consume items, choose reaction/fortune activations, reveal a token, or change its observer-relative detection state. Qualified fixed DCs use the best applicable value, rather than adding reductions together.

| Benefit | Applied behavior |
| --- | --- |
| Blind-Fight | Concealed requires no flat roll; Hidden DC 5. Undetected stays DC 11 until a separate detection rule changes its state. Existing adjacent/level-limited Blind-Fight detection remains separate. |
| Keen Eyes | Concealed DC 3; Hidden DC 9. Does not automatically reduce Undetected. |
| Whisper Elf | Concealed DC 3; Hidden DC 9 when not deafened and the target is not known to be silent. Unconfirmed audibility is advisory GM review. |
| Liminal Fetchling | Concealed DC 3; Undetected DC 9. Hidden remains DC 11. |
| Superior Sight | No flat roll for Concealed, Hidden or Undetected; location/targeting requirements still apply. |
| Sure Strike / True Strike | An active spell effect waives Concealed/Hidden flat checks. Merely knowing the spell does not. Undetected is not silently changed to Hidden. |
| Cat's Eye Elixir | Recognized active `effect-cats-eye-elixir`/`cats-eye-elixir` effect, within a measured 30 feet: no Concealed roll; Hidden DC 5. Inventory ownership alone gives nothing. Creating/consuming the elixir's effect is outside this update. |
| Archer's Aim | Active action option on a ranged bow/crossbow Strike: no Concealed roll; Hidden DC 5. Owning the feat alone gives nothing. |
| Starlit Eyes, PF2e 7 | Ranged Strike in Arcane Cascade: Concealed DC 3 / Hidden DC 9. No stance means no reduction. |
| Starlit Eyes, PF2e 8 | Ranged Strike: Concealed DC 4 / Hidden DC 10; Arcane Cascade improves to 3 / 9. Explicit Shooting Star targeting bypasses Hidden's flat check. |
| Blood in the Air | Explicit action option and ranged weapon Strike: no Concealed roll / Hidden DC 5. Recent damage to the particular target remains advisory GM confirmation. |
| Instinctive Strike | Melee Strike, feat and confirmed scent use: no Concealed/Hidden flat roll. Owning scent alone is not confirmation of its use or range. |
| Vigilant Eye weapon effect | Basic 4/10, greater 3/9, major 2/8 against Concealed/Hidden-or-Undetected. Weapon attack domain required. An effect explicitly originating from another weapon is excluded; missing weapon provenance is flagged for GM confirmation. |
| Mist Child on the target | Concealed/Hidden base DC 6/12 before qualifying fixed DC replacement. Not automatically applied to Undetected. |

Expired effects are excluded. Missing distances never satisfy a finite range requirement. Nonvisual sense exemptions use prepared native senses, their measured ranges and applicability; they never arise merely from an old Observed override.

## Conditional abilities and boundaries

- Environmental concealment exceptions are not inferred from a generic Concealed icon. Smoke Sight, Firesight, Fire Lung, Cloud Gazer, Ash-Piercing Gaze, Wortwitch, Thickcoat Shoony and Stormtossed Tengu require confirmation of the sole concealment source. Murksight additionally requires nonmagical weather. Storm Born's exception applies to targeted spells, not ordinary weapon Strikes.
- Integrations/macros may confirm a sole cause using `kwm:concealment-only:fog` (or smoke, fire, mist, clouds, rain, snow, foliage, weather), plus `kwm:concealment-nonmagical` where needed. `kwm:target-detected-by-scent` confirms scent use. These are per-roll options, not shared actor conditions or blanket world assumptions. No new confirmation dialog is added; unresolved prerequisites remain GM work.
- Reactions and opt-in fortune abilities such as Shadow Blending, Eerie Flicker, Eye of Fortune and Compound Eyes are not activated automatically. Heightened Whirling Scarves, Deflecting Cloud, Sense Allies' willing/aware requirements, unusual custom effects and abilities without structured prerequisites remain manual. The audit does not treat owning an activated item/feat as using it.
- Scope is targeted **native attack rolls**. Persistent-damage recovery, dying, spell disruption, concealment checks for non-attack spells, non-attack actions, rerolls and custom workflows bypassing `game.pf2e.Check.roll` are retained with their existing automation. Their rule systems are not replaced by an attack-targeting rule table.

## Blinded and stealth

Blinded suppresses ordinary sight, light perception and see-invisibility tests, including location-only corner tests. Truesight/infrared do not restore vision while Blinded. Known Hidden spaces can still be supported by native hearing or another applicable sense, using its actual range/path; an unavailable nonvisual path does not manufacture awareness. Precise nonvisual senses can support Observed; imprecise senses cap detection at Hidden. Stored Undetected/Unnoticed states are not promoted by ordinary sight removal.

Blind-Fight reduces a qualifying targeting DC; it grants neither vision nor automatic identification. Blinded alone does not make an uncovered creature eligible to Hide against an available precise nonvisual sense. Removing Blinded refreshes detection without another roll. Existing native conditions and shared actor Perception statistics remain intact.

For module stealth DC comparisons and Seek/Search target results, a usable precise nonvisual sense can remove an otherwise inapplicable native Blinded Perception penalty. This uses the actual modifier breakdown and restores any independent status penalty previously suppressed by stacking. It never adds a guessed +4, rerolls the die, or rewrites a shared statistic. The original roll remains on its card; the per-target report uses the contextual total. Other visual-only Perception tasks and movement rules remain native/GM controlled.

## Compatibility and order

With PF2e Automations **1.3.11**, a reviewed hook adapter gives only that provider's visibility-check listener an isolated view that prevents a second targeting roll. Its other pre-create work still runs; the real message domains and conditions are untouched. The adapter verifies the version and a unique shipped listener signature; failure leaves the original provider in charge.

If no external flat-check provider is active, this module can handle the native targeted attack by itself. PF2e Flat Check, unreviewed Automations versions and unrecognized providers are not disabled/reconfigured. Supported ownership is deliberately narrow; do not enable a second independent targeting flat-check roller. The GM can disable this module's setting to retain the provider's original checks.

The targeting flat check resolves before Mirror Image and before native attack publication/callbacks. Failure leaves the image counter untouched. Success or a waived check proceeds to Mirror Image. Undetected/Unnoticed attack and result messages stay blind GM. First-creation-only third-party workflows and rerolls still need live testing/manual care.

On a reroll, inherited completed-state and failure flags are cleared before the provider runs. This prevents reusing a previous failed check or accidentally suppressing the provider's fresh check. Qualified reduction handling on rerolls and Mirror Image counter correction remain manual; the previous success/failure note is not presented as the new result.

## Acceptance checks

1. With Automations 1.3.11 and this setting enabled, attack Concealed and Hidden targets without Mirror Image. Blind-Fight must produce no Concealed roll and one Hidden DC 5 roll. Confirm no duplicate card appears. Repeat with an NPC and a spell attack.
2. Test Keen Eyes 3/9, Liminal Fetchling Hidden 11 versus Undetected 9, Whisper Elf with Deafened/Silence, and Starlit Eyes with/without Arcane Cascade on each supported PF2e version. Multiple benefits must not stack.
3. Add Mirror Image. A failed flat check must produce no image roll or loss; a success must continue to one image roll. Verify the small image card and the changed colored result on the attack.
4. Apply Blinded. Verify sight/corners cannot render targets using vision. Test hearing within/outside its range, Deafened, imprecise scent, precise scent, out-of-range scent, See the Unseen and Truesight. Test Hide and Seek, then remove Blinded and update. No extra stealth roll should occur.
5. With Blinded and a valid precise nonvisual sense, compare module Perception results with a native modifier breakdown containing Blinded plus another status penalty. Verify only the inapplicable portion is removed and the original actor/roll remain unchanged.

## Primary references

- [Blind-Fight](https://github.com/foundryvtt/pf2e/blob/pf2e-8.7.1/packs/pf2e/feats/class/shared-class-feats/level-8/blind-fight.json), [Keen Eyes](https://github.com/foundryvtt/pf2e/blob/pf2e-8.7.1/packs/pf2e/ancestry-features/halfling/keen-eyes.json), [Whisper Elf](https://github.com/foundryvtt/pf2e/blob/pf2e-8.7.1/packs/pf2e/heritages/elf/whisper-elf.json), [Liminal Fetchling](https://github.com/foundryvtt/pf2e/blob/pf2e-8.7.1/packs/pf2e/heritages/fetchling/liminal-fetchling.json).
- Starlit Eyes [7.12.2](https://github.com/foundryvtt/pf2e/blob/pf2e-7.12.2/packs/pf2e/feats/class/magus/level-4/starlit-eyes.json) / [8.7.1](https://github.com/foundryvtt/pf2e/blob/pf2e-8.7.1/packs/pf2e/feats/class/magus/level-4/starlit-eyes.json).
- [Blinded native rules and modifier](https://github.com/foundryvtt/pf2e/blob/pf2e-8.7.1/packs/pf2e/conditions/blinded.json), [Sure Strike effect](https://github.com/foundryvtt/pf2e/blob/pf2e-8.7.1/packs/pf2e/spell-effects/spell-effect-sure-strike.json).
- [Automations 1.3.11 flat checks](https://github.com/reyzor1991/pf2e-automations/blob/1.3.11/src/hooks/flat.ts), [other handlers in the same hook](https://github.com/reyzor1991/pf2e-automations/blob/1.3.11/src/hooks/index.ts), [Foundry v14 hook API](https://foundryvtt.com/api/v14/classes/foundry.helpers.Hooks.html).
