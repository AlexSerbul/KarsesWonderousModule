# PF2e rules baseline

Before changing detection outcomes, read the current action/condition text and relevant Paizo errata. Preserve explicit user-selected table options separately. Geometry algorithms do not rewrite action degrees of success.

## Rules checked on 2026-12-01; exploration outcomes rechecked 2026-12-03

| Area | Rules baseline | Primary reference |
| --- | --- | --- |
| Seek | One secret Perception check against relevant Stealth DCs. Success improves Undetected to Hidden, or Hidden to Observed. Critical Success can improve either to Observed. Imprecise senses and effects that prevent observation still limit the outcome. Vision alone does not promote ordinary Success to Critical Success. | [Seek, Player Core p.417](https://2e.aonprd.com/Actions.aspx?ID=2301) |
| Hide | Standard/greater cover or concealment is required unless a specific exception applies. Success makes an observed creature Hidden, preserving an existing Hidden/Undetected state when applicable. Standard and greater cover supply +2/+4 circumstance Stealth bonuses. Losing the required protection can expose the creature. | [Hide, Player Core p.244](https://2e.aonprd.com/Actions.aspx?ID=2404) |
| Sneak | Starts against observers from whom the creature was Hidden/Undetected. Evaluate the endpoint and prerequisites. Success gives Undetected, failure Hidden, critical failure Observed, with the stated invisible exception. A normal successful Seek that finds a Sneaking creature Hidden requires a new Sneak to become Undetected again. | [Sneak, Player Core p.245](https://2e.aonprd.com/Actions.aspx?ID=2405) |
| Avoid Notice | Use Stealth against Perception DCs, as normal for Sneak: success Undetected, failure Hidden, critical failure Observed, subject to endpoint cover/concealment requirements and valid exceptions. An exposed endpoint becomes Observed regardless of the roll. Existing Unnoticed awareness is retained on eligible success. Native initiative is not automatically rerolled. | [Avoid Notice, Player Core p.438](https://2e.aonprd.com/Actions.aspx?ID=2622), [Sneak](https://2e.aonprd.com/Actions.aspx?ID=2405) |
| Senses | Prefer the most precise applicable sense. Precise senses can permit observation; imprecise senses can locate a creature as Hidden but cannot observe it; vague senses cannot pinpoint its space. Stealth and environmental interference matter. A sense must actually apply and be within range. | [Senses, Player Core p.432](https://2e.aonprd.com/Rules.aspx?ID=2405) |
| Special senses | Scent requires an emitted aroma and its listed range; the GM can adjust for wind/aroma. Tremorsense requires the appropriate shared surface and movement. Do not assume unknown physical applicability. | [Special Senses, Player Core p.433](https://2e.aonprd.com/Rules.aspx?ID=2409) |
| Precautions | Stealth normally addresses sight/hearing; avoiding other senses can require appropriate described precautions and GM adjudication. Foil Senses supplies those precautions for Hide, Sneak and Avoid Notice. It is not an automatic success, permanent immunity or an acuity upgrade. | [Using Stealth With Other Senses](https://2e.aonprd.com/Rules.aspx?ID=2405), [Foil Senses, Player Core p.256](https://2e.aonprd.com/Feats.aspx?ID=5151) |
| Disappearance | Current errata makes its invisibility apply to all precise senses. Indirect Seek remains possible; do not erase physical reach as if the spell made Seek impossible. Apply specific magical exceptions appropriately and leave unresolved counteract checks to GM review. | [Paizo FAQ/errata, Player Core p.324 clarification](https://paizo.com/pathfinder/faq) |

Use prepared PF2e sense data and native conditions/effects where available. The system's mandatory acuities for named senses are retained; custom conditions or environmental assumptions must not silently become confirmed facts. GM overrides remain explicit overlays; they are not dice results or proof of what a sense can detect.

## Deliberate module/table options

The five-point origins, point-to-cover mapping, relaxed margin, single-center proximity-window projection, scent/hearing path/door penalties, optional movement updates, configurable search area and saved exploration-roll reuse are user-requested automation choices. They are not universal PF2e numerical rules. The native window-proximity/attenuation settings belong to Foundry, not to the PF2e action text.

The single-window setting uses the unchanged native center (the mean of the five original origins) and restricts corner threshold-window contributions. It does not average success degrees, fill polygons across blocked walls or create a second rules-based definition of Observed. Existing explored fog is not erased.

The user requested no movement-route tracking: the GM checks Sneak route/speed/maintained-cover legality. Search automation handles creature detection and, from 1.4.0, explicitly configured door/trap discovery. Hazard-specific reactions, damage and unstructured requirements remain the GM's responsibility. When a decision depends on unavailable information, report the limitation instead of claiming complete rules automation. Review warnings remain advisory for computable results; missing essential data cannot produce an invented outcome.

## Verification scope

Regression fixtures cover the standard Seek degree matrix and sensory ceilings, Hide prerequisites, Foil Senses, range/precautions, invisibility/Disappearance, stale Stealth results and independent overrides. This is a targeted review of detection/action rules, not a claim to have audited every PF2e feat, spell, class feature or third-party module. Live Foundry/GPU/third-party acceptance remains separate from passing Node tests.

## See the Unseen and prior discoveries

[Paizo's Remaster Core Preview, See the Unseen](https://downloads.paizo.com/RemasterCorePreview.pdf) permits seeing invisible creatures as Concealed. This does not defeat a separate successful Hide/Sneak or supply sight through solid walls. Current [Disappearance errata](https://paizo.com/pathfinder/faq) extends invisibility to precise senses; it does not mandate forgetting an already located creature or prohibit Seek with imprecise senses. Do not silently restore older pre-errata universal-sense immunity.

## Scent protection regression audit — 2026-12-01

Disappearance alone suppresses precise scent for ordinary observation, but does not supply precautions against imprecise scent. A successful Sneak without such precautions can therefore remain Hidden against that observer. Foil Senses supplies precautions for Hide, Sneak and Avoid Notice; appropriate described precautions can also be assumed through the existing GM setting. Neither grants immunity to a subsequent successful Seek.

The regression matrix checks precise and imprecise scent separately against Disappearance, Foil Senses, assumed precautions and Negate Aroma. It verifies the Sneak outcome, persistence through a committed movement/cache update, native-visibility fallback suppression for Undetected, and subsequent active Seek. Negate Aroma blocks the scent path; Foil Senses and precautions protect the Stealth result without removing the observer's sense or range. All eight cases pass; no runtime change is required for the reported Disappearance-only case. This verifies module fixtures, not the user's live world or third-party automation.

## Door rules — 2026-12-02

[Pick a Lock](https://2e.aonprd.com/Actions.aspx?ID=2412) adds one/two successes on success/critical success; failure does not erase progress, and critical failure breaks the toolkit. [Force Open](https://2e.aonprd.com/Actions.aspx?ID=2375) uses native outcomes, with a dynamic configured DC fallback and the stated jam penalty. [Disable a Device](https://2e.aonprd.com/Actions.aspx?ID=2411) adds one/two successes and triggers the device on critical failure. Existing [Seek](https://2e.aonprd.com/Actions.aspx?ID=2301) supplies the discovery roll for configured secret doors and traps.

The native action objects retain PF2e modifiers and initial degrees. Toolkit repairs, subsequent reroll reconciliation and hazard prose/alternative methods remain GM-resolved. Peeking, party trap markers and pause-on-undiscovered-door-opening are table automation choices. See [door configuration](DOORS.md).

## 3D propagation table option (1.6.0)

The user requested elevation-aware scent, Seek and Search, with sight-blocking roofs/tiles also blocking scent. This physical-barrier model and the 5/10 diagonal volumetric lattice are module/table choices. Native PF2e action degrees, sensory ceilings, valid Stealth, special-sense precautions and independent overrides remain unchanged.

## Disappearance attack-state consistency — 2026-12-05

No detection-rule change: a See the Unseen observer’s calculated Concealed result is retained for targeting flat checks. Final attack snapshots take precedence over stale global condition options; genuinely Hidden observer records and blindness still use their own applicable DC. PF2e Automations 1.4.13 was audited: only its FlatAllTargets/FlatAttack targeting paths depend on context.domains, allowing the isolated duplicate-check adapter to retain unrelated provider handlers. Tests cover both audited provider versions without mutating global conditions.

## Requested flat-check presentation — 2026-12-05

By explicit user preference, targeting flat checks are public, including checks against Undetected/Unnoticed targets. Do not force the associated Strike into blind/GM mode. This changes presentation rather than detection or DC calculation. A successful flat check does not replace the attack outcome or disable damage. Native explicitly private attacks, and secret Seek/Search/Stealth actions, retain their chosen visibility.

## Fortune spell / flat-check audit — 2026-12-05

Primary implementation references: native PF2e spell/effect sources at `foundryvtt/pf2e` commit `397f125`, Sure Strike `Gb7SeieEvd0pL2Eh` / `fpGDAz2v5PG0zUSl`, True Target `AlbpWWN87yGegoAF` / `HuvucQ5nfpuVWNrw`, and TokenMark / RollTwice rule elements. Current Sure Strike text and its 10-minute temporary immunity were checked against [Paizo errata](https://paizo.com/pathfinder/faq). This adapter implements targeting waivers; it does not add cast/effect application or an immunity tracker. Native effects must be active. Native PF2e effect-removal preferences remain authoritative.

Both spells waive flat checks from Hidden/Concealed, not Undetected targeting uncertainty, and do not change detection states. True Target applies only to the designated creature. Circumstance attack penalties are not cover AC bonuses. Mirror Image is a separate spell defense and remains in the resolution sequence after a targeting waiver. Flat dice use plain independent Roll instances, not native attack fortune; no natural-1/20 degree adjustment is applied. The audited feature/item reduction cases retain their individual prerequisites and use the best applicable DC rather than adding reductions.

Non-targeting checks (including recovery, persistent damage, stupefied spell disruption, grabbed/manipulate and deafened/auditory checks) are not replaced by this adapter. Reviewed-provider isolation suppresses only duplicate targeting handling and retains the original domains for other consumers. Unknown providers remain responsible for their own behavior. Existing reroll paths explicitly require manual targeting/Mirror Image resolution; no automatic-reroll claim is made.

## Exploration sweep — 2026-12-05

Rechecked [Search, Player Core p.439](https://2e.aonprd.com/Actions.aspx?ID=2630), [Seek, p.417](https://2e.aonprd.com/Actions.aspx?ID=2301), and native PF2e Avoid Notice (Player Core) and ActorInitiative sources at audit commit 397f125. Search's one-check-per-scene cache is the user's explicit table rule, not the printed frequency rule. Degrees and sensory ceilings remain the printed Seek outcomes; reusing the same successful result never advances awareness repeatedly. Ordinary success against Undetected does not immediately produce Observed. Prior discoveries survive lower subsequent results, but a newly encountered target uses only the latest cached check.

Avoid Notice initiative uses the actual native Stealth initiative result against enemies' contextual Perception DCs, not their initiative totals. Cover modifiers are observer-relative and non-stacking; the native initiative number is not rewritten. Losing necessary protection in clear precise vision invalidates the previous Stealth check for that observer. Cached checks do not override physical exposure or revive invalidated Stealth. Native GM overrides remain separate; authoritative corrections retain their established semantics and can be superseded by genuine natural exposure/new actions.

Recognized native degree-adjustment records and contextual Statistic.withRollOptions results are reused with the cached die; manual modifiers and choices on the original check remain part of that result. Structured native senses and common native hazard proficiency annotations are enforced. Unstructured sense/terrain/precaution requirements remain GM-reviewed; this is not a prose rules interpreter. Private check messages, GM review data and private door records remain separate from opaque scene-cache pointers. Unauthorized result authors and stale source messages cannot replace a newer exploration cache.

Regression evidence includes all eight requested examples (Search replacement before encountering a DC25 door; one Avoid Notice result against multiple DCs; imprecise-to-precise sensory contact; loss of cover; persistent secret-door discovery; Seek degrees; manual Seek independence; and Stealth initiative replacement), plus source authorization, native button/effect removal including Scout, light/range gating, hazard rank, late sensory contact, duplicate starts and cache invalidation. No live-world compatibility or GPU performance claim is inferred from these fixtures.

## Requested observation persistence — 2026-12-05

By explicit user instruction, passive loss of contact or changing the controlled token must not put an already Observed creature back into Hidden/Undetected in stored detection records. A new legal Stealth action, GM adjustment or an actual detection-changing effect may change the state. This is persistent knowledge, not unconditional visual access: native LOS, illumination and physical token rendering remain enforced. Sight queries read token-document modes and scene illumination rather than treating inactive unselected observer sources as blindness. Foundry v13 visibility tests include a top-level elevation field alongside the point; v14's point/level fields are retained.

The supplied console log identified non-libWrapper wrapping on visibility functions, Check.roll, spellcastingEntry.cast and actor prepareData. Both packages now register their adapters in managed chains, with a single registration per package/method. Reference: https://github.com/ruipin/fvtt-lib-wrapper and Foundry v13 EffectsCanvasGroup documentation. No compatibility warning is hidden or whitelisted.

## Concealment repair — 2026-12-05

Native PF2e Concealed condition text retains observation and a DC 5 targeting flat check. Concealment alone is not a successful Hide. Sensory-only obsolete Hidden records may recover to Concealed with actual precise visual contact, while valid Stealth, GM corrections and independent unseen conditions remain authoritative. Blur is a presentation choice, not a detection upgrade. Native condition reference: packs/conditions/concealed.json at the audited PF2e revision.

## Exploration effect lifecycle — 2026-12-06

The user explicitly requested a new Search check after deactivation/reactivation. This refines the one-check-per-scene table option into one cached result per active scene session; automatic updates and adding another activity do not reroll. Discoveries remain stored independently. Search does not confer active Stealth: only Hide, Sneak and Avoid Notice own the Stealth tracking effect. The combined Avoid Notice marker retains native exploration rules, and native prompted secret rolls replace the cached results through the existing workflow. Tooltip UI follows native PF2e EffectsPanel tooltip activation and item UUID context, rather than duplicating its tooltip renderer.

## Peek notice and client ownership — 2026-12-06

Peeking failure being treated as a successful hearing-based Seek is an explicit user-requested table rule, not an alteration to native Hide/Sneak degrees. It locates the peeker as Hidden when hearing can reach, never supplying vision through a closed door. A precise visual path retains its own rules. Reusing Avoid Notice during an explicit peek is a new action assessment with the same cached die, not an automatic restoration of obsolete Stealth during passive movement. Native prompts run on the activating user’s client; only adjudication and private result projection run on the active GM. Both Search and Avoid Notice deactivation end their cached activation, without erasing discoveries.

## Runtime compatibility audit — 2026-12-06

The public runtime served by the reported world identifies PF2e 7.12.2 and Foundry 13. Native angle-ignoring detection recasts collisions for sources whose angle is below 360; doorway sources instead keep a 360 metadata angle with an explicitly clipped cached polygon. Levels receives the actual doorway vision source. This is an implementation correction, not a change to Stealth/Seek degrees, senses, lighting or GM overrides. Hearing pulses are authorized location indicators above scene masks, never visual access to a creature.

The 1.9.7 native-distance range gate, ordinary-hearing 30-foot default and single-center sensory propagation are module/table geometry choices. The visual-first render path preserves the Seek degree matrix and does not bypass valid Stealth, invisibility or authoritative GM decisions. Passive detection never counts as a new Stealth action.

## Complete sense audit — 2026-12-06

The native acuity catalog, applicable sense ceilings, physical prerequisites and reviewed exceptions are documented in [SENSES.md](SENSES.md). The user explicitly chose the existing directional ripple for vague senses as a table cue; it does not upgrade Undetected to Hidden or render the token. Precise scent through a valid physical path no longer requires visual LOS. Ordinary Seek success from Undetected still produces Hidden even with a precise sense; critical success or a later appropriate observation can produce Observed.

## 3D cover weighting repair — 2026-12-06

The configurable five-point cover mapping is a table geometry option. For a full-height obstacle, each top/bottom corner pair must have the same combined weight as the center sample: eight corner samples at weight one plus the center at weight two per column. This avoids interpreting two visible planar corners as 44.4% rather than 40%, silently changing the configured cover category. Cover endpoints are clamped just inside the outer footprint so wall-boundary contacts do not represent exposed body. This does not change native PF2e Hide prerequisites or increase cover merely because Hide succeeded.

As of 1.10.3, sensory ripples occur once per detected creature/listener only when a new Seek/Search check is resolved. Movement, cached checks and passive updates never replay them. The configured duration controls animation playback, not a detection window. Verified Eyes That See Eternity counteracts from Automations 1.2.0 use the existing observer-specific sensory service and do not remove global effects.

Hearing 1.10.4: Vague 30-foot hearing is an explicit requested table default, not the ordinary PF2e imprecise hearing rule. Acuity is now configurable. Native Silence (spell gIdDLrbswTV3OBJy; effect mmJNE57hC7G3SPae) mutes the target at rank 2; at rank 4 its 10-foot emanation also blocks sound passing through. Deafened prevents hearing, without suppressing unrelated senses. Native Perception modifiers remain intact. Reference: [Silence](https://roll20.net/compendium/pf2/Spells%3ASilence?expansion=27463).
