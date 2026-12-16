# 1.10.11

- Cache up to 256 completed 3D cover pairs with geometry, environment, radius and settings invalidation. Reuse a single spatial query for blocked 3D sight samples, group detection modes once per observer and reuse roof source lists. Skip scent batch waits for observers without scent and avoid repeated token scans during actor updates.

# 1.10.10

- Reuse unchanged revisioned corner sources during final vision synchronization. Preserve forced refreshes for unversioned sources.
- Reduce allocation during target sampling and limited-wall checks. Keep native height samples and independent LOS caches.
- Advance bounded 3D collision caches with a persistent FIFO cursor, reset on invalidation. Added long-session eviction and sample metadata tests.

# 1.10.9

- Remove redundant four-corner source reconstruction across native initialize/add/final-sync callbacks. Changed source state, footprint, parent polygon, source registration or geometry environment still invalidates reuse. Stationary observers reuse geometry across native initialize calls only when the native updateId and all tracked state are unchanged. Explicit syncCorners remains a forced recheck.
- Use native differential initialization for ordinary XY movement and retain already-attached source registrations. Full resets remain mandatory for configuration/elevation/environment changes and stationary forced refreshes.
- Batch the identical center-wall safety tests once per backend per reconstruction; retain every corner margin test, both ray directions and separate sight/movement gates. No movement throttling or approximate LOS.
- Avoid appending an identical native target sample a second time. Preserve native samples, height/level separation and independent LOS caches; reuse the existing managed wrapper cache for roof masks.
- Add bounded five-point timing profiles and source reconstruction/reuse counters to GM debug exports. Disabled profiling never reads the clock.
- Private-scene operation-count replay: 634 walls, 42 lights (40 animated), 2 tiles. For 40 movement steps with three source callbacks, identical accepted corner positions used 3,840 versus 17,280 safety tests (77.8% fewer) and 160 versus 480 corner initializations (66.7% fewer). Full source resets and collection registrations each fell from 480 to 4; the other 156 updates were native incremental XY changes. This fixture stubs native rendering and does not measure browser FPS. Scene/actor data and artwork are not bundled.
- Validation: 635 tests, including native v13/v14 lifecycle, incremental/full-reset invalidation, stationary-observer reuse, wall safety, roof topology and sensory regressions; syntax checks, package build and a local scene-layout replay. Native center, native fog/lighting and detection rules remain in place; live client/GPU performance still requires verification.

## 1.10.8 — 2026-12-12

- Cache managed wrapper chains weakly per native continuation rather than rebuilding adapters on every call. New adapters invalidate the compiled chain.
- Normalize v13/v14 detection modes once per observer/visibility query, sharing that snapshot between visual/special/Hidden passes without introducing cross-query cache staleness. Preserve native See the Unseen and other detection filters.
- Deduplicate sensory targets and pending movement promises. Cancelled/undone movement no longer abandons all scent/hearing preparation; scene replacement aborts stale work.
- Ignore inactive cached exploration messages without erasing prior discoveries. Attach wall propagation controls to the Basic tab body rather than navigation.
- Validation: 626 automated tests, syntax checks and package build; operation-count regressions cover wrapper reuse and mode normalization. No live-world frame-time claim.

## 1.10.7 — 2026-12-12

- Prevent inherited formula-badge hover dice from duplicating the managed Search/Stealth reroll button. Clear inherited formula badges when adopting activity markers and scope the hover fix to managed effects.
- Prioritize native See Invisibility visual tests over weaker special-sense outlines across observers. Retain See the Unseen’s native blue detection filter, retaining native range, lighting, walls, conditions and genuine Hidden results.
- Validation: 620 automated tests, syntax checks and package build. No live-world rendering claim.

## 1.10.6 — 2026-12-12

- Render the PC Hearing control as a native blue sense badge beside Darkvision/Scent, retaining configured acuity/range, keyboard access and the existing Hearing configuration dialog. Reuse the senses list and prevent duplicate badges.
- Seek/hearing range and detection logic are unchanged; the reported omission was confirmed to be an out-of-range target.
- Validation: 616 automated tests, syntax checks and package build; no live Foundry UI claim.

## 1.10.5 — 2026-12-10

- Correct door-check ownership: non-authority users now open native PF2e roll dialogs on the client that activated the action. The GM receives the completed check and resolves it privately, without rolling again.
- Use expiring, one-use tickets and revalidate actor ownership, adjacency, door/config revision, proficiency, selected hazard method, message author and roll visibility before applying results. Cancelled rolls apply no door progress.
- Keep actual DCs on the GM. Public Pick/Force/Disable rolls contain no door DC or margin; Peek remains blind. Preserve native modifiers, semantic target options and native degree-adjustment predicates despite the player's DC-free roll.
- Validation: 615 automated tests, syntax checks and package build. No live-world multiplayer acceptance claim.

## 1.10.4 — 2026-12-10

- Add a Hearing row to the native NPC Senses selector and a character-sheet Hearing control. Configure enabled state, acuity and range per actor; defaults are Vague, 30 feet as requested. Store module settings separately from PF2e's validated native sense types.
- Seek/Search and native hearing reach honor configured acuity: vague presence, imprecise Hidden ceiling, precise observation when otherwise permitted. Existing separate Stealth and Disappearance restrictions remain.
- Deafened disables Hearing without erasing its configuration. Native sound-emission restrictions and Silence suppress the source. Correct rank-2 Silence so it does not deafen its target; rank-4 Silence adds a 10-foot 3D sound barrier to the existing propagation graph and sound paths. Aura movement/removal invalidates cached paths.
- Preserve check-only sensory cue timing. No new dice or movement-triggered animations.
- Validation: 607 automated tests, syntax checks and package build. No live Foundry UI acceptance claim.

## 1.10.3 — 2026-12-10

- Sensory cues now play only at a newly rolled Seek/Search check, once per listener/target pair. Remove the persistent movement replay ledger; cached Search, movement and passive updates never replay the animation. Duration controls playback only.
- Guard duplicate private delivery and duplicate receipt listeners. Cue packets use opaque identifiers without hidden target UUIDs.
- Add the optional verified Truesight contact adapter for Automations 1.2.0. Native range, lighting, walls and observer-specific Stealth remain applicable; render reads validated snapshots without new rays.
- Validation: 599 tests and syntax checks; no live Foundry claim.

## 1.10.2 — 2026-12-06

- Reproduce the supplied wall-corner debug coordinates: 3D cover was counting two exposed vertical corner pairs as 4/9 (44.4%), promoting the configured Standard category to Lesser. Give the central sample the same combined weight as a top/bottom corner pair, preserving the five-point mapping for full-height walls (4/10, 40%). Thresholds and margin settings are unchanged.
- Clamp cover endpoints just inside the outer body footprint so points lying exactly on an opaque wall cannot count as exposed body. Internal grid seams and vertical samples remain intact; rendered vision is unchanged.
- Fix the debug window opening twice per click by registering only the native onChange button callback.
- Validation: 595 tests and syntax checks pass. The reported coordinates/margin produce Standard cover and +2 attack AC with hierarchy enabled/disabled and exhaustive/optimized evaluation. Closed-wall contact and both scene-control layouts have regressions. Live Foundry acceptance remains separate.

## 1.10.1 — 2026-12-06

- Fixed inconsistent cover between Hide/Stealth and attacks: both now use the selected 3D or planar service, including the same margin and mapping. Lesser cover cannot qualify for Hide through a conflicting planar result; concealment and feat exceptions remain applicable.
- Validation: automated cover, Stealth and full regression checks; live scene acceptance remains separate.

## 1.10.0 — 2026-12-06

- Audit the complete native sense catalog against prepared PF2e acuities and the current detection rules; see SENSES.md for each sense and remaining GM-adjudicated prerequisites.
- Vague-only successful Seek/Search can emit the approved directional cue while keeping the creature Undetected and its token unrevealed. Vague cues never substitute a precise round location marker. Imprecise contacts remain capped at Hidden; precise contacts can permit Observed, subject to normal Seek outcomes, Stealth, barriers and specific effects.
- Precise scent no longer requires visual LOS after a valid scent path. Ordinary invisibility does not defeat nonvisual precise senses; Disappearance still suppresses precise sensory observation and indirect Seek remains capped at Hidden.
- Add shared cached center paths for echolocation and physical special-sense barriers. Native range/target applicability gate queries; repeated reads and multiple compatible senses reuse the same channel. Strict closed-wall endpoint handling is retained. Rendered precise contact markers reuse valid saved contacts and never create terrain vision or new path queries.
- Check thinking/spiritual target exclusions, native flying/hovering restrictions for tremorsense, Silence/deafness for echolocation, Eclipsed Vitality and native essence-registration feats. Blood presence is reviewed rather than guessed from Bleed immunity.
- Unknown physical requirements now appear in GM-only Seek review rows without applying speculative states or cues. Truesight counteract and unmodeled surface/liquid/energy requirements stay explicit. GM overrides and valid Stealth remain independent.
- Validation: 591 automated tests and syntax checks passed, including acuity matrices, range-before-path checks, closed-door regression, zero extra queries on warm reads, vague-cue integration and read-only contact rendering. Live Foundry/Levels/GPU acceptance is still separate.

## 1.9.9 — 2026-12-06

- Fix false visual detection when a target cube touches the far side of a closed door/wall. Visibility rays now count opaque target-endpoint wall contacts, so hearing-only Seek remains Hidden and emits its ripple instead of becoming Observed.
- Strict visual endpoint tests use separate collision cache keys. Existing cover endpoint conventions and origin-safety checks remain unchanged; open doors and transparent/nonblocking walls retain their behavior.
- Double the directional hearing cone from three to six animated waves without changing its duration, origin error, private delivery or trigger rules. Round mode retains its original three rings.
- Validation: 570 automated tests and syntax checks passed, including a closed-door success/critical-success Seek integration test with cone delivery, followed by open-door visual observation. Live rendering remains to be verified in-world.

## 1.9.8 — 2026-12-06

- Hearing markers now offer a directional cone (default) or the original round ripple. The cone reuses native pulse animation to draw three open 60-degree arcs expanding toward the listener, without a center dot or radial edges.
- A new numeric origin-error field defaults to 1 foot and is bounded to 0–5 feet. Each trigger samples a fresh uniform random origin. The visual anchor is at most 15 feet from the listener toward that origin; cone packets carry the approximate anchor instead of the target's exact coordinates. Existing duration, private recipients and Seek/Search trigger rules are retained.
- Door setup has a collapsed Advanced section grouped into lock checks, lock state, door behavior and discovery. It supports manual lock/Force Open DCs, required successes, progress, jammed state, peeking and soundproofing. A blank Force Open DC follows the current Lock DC.
- Separate Broken, Door discovered and Trap discovered checkboxes let the GM break/repair doors, reveal/hide secret doors and control the party trap marker. Manual configuration changes do not trigger traps or change hazard DCs. Breaking leaves a door open; repairing allows native closing/locking again.
- Bulk configuration saves only edited fields and preserves unrelated keys, hazard data and individual values. Assigning a lock loads its preset; manual advanced edits override it.
- Validation: 567 automated tests plus syntax checks passed. Live Foundry animation and UI rendering require in-world verification.

## 1.9.7 — 2026-12-06

- Passive Seek/hearing detection updates observer records without enabling or resurrecting a Stealth tracker. Active Hide, Sneak and Avoid Notice keep their tracking effects.
- Native visual point tests can render ordinary exposed creatures before GM record saves. Lighting, walls, range, elevation, hidden tokens, invisibility, successful Stealth and GM decisions still gate visibility. Local visual results expire on geometry, pose or record changes.
- Scene updates resolve clear visual pairs first and skip their sensory graphs. Background calculations yield to rendering in bounded batches; ordinary Seek success is not treated as another success on refresh.
- Hearing defaults to a 30-foot native token-distance range. Only an explicit ranged hearing sense extends it. Scent/hearing reject out-of-range targets before path queries and use one mid-height center origin and endpoint, retaining walls, roofs and door policies. Native size-aware range is retained for large creatures; gridless paths use Euclidean lengths.
- Validation: 563 automated tests and syntax checks passed. Live Foundry/GPU door latency remains to be verified in-world.

## 1.9.6 — 2026-12-06

Hearing-only Seek respects its sensory ceiling. Hearing markers repeat only for a new Seek/Search roll or movement of a previously located target; listener movement, doors and passive updates do not repeat them. Peek visibility explicitly enforces its cone. Adopted exploration effects survive provider reroll cleanup and cross-client duplicates are reconciled. Local wall changes rebuild only affected scent observers, and automatic scene refresh avoids a redundant effect synchronization pass.

# 1.9.5 — 2026-12-06

- Unify Search/Avoid Notice marker identification across native, adopted and cached copies. Reject duplicates before creation even when a copied effect already carries this module's slug/flags; reconcile both activity types immediately rather than waiting for another activity change.
- Hide stopped Search and Avoid Notice results during a fresh pending roll, detach obsolete Stealth-report links, update existing DOM badges in place, and clear superseded provider roll badges on takeover. Preserve discovery records and unrelated effects.
- Adapt Levels LOS to the active doorway source as well as corner sources. Keep native vision angle metadata at 360 because the cached LOS polygon already carries the 60-degree peek clip, avoiding redundant full raycasts by angle-ignoring native visual modes.
- Place authorized local hearing pulses directly above canvas layers/masks, pass only supported ping options, and avoid destroying a native self-cleaning ping twice. This changes location-marker rendering only, never token or fog visibility.
- Compared the public Foundry/PF2e runtime served by the reported world and the pre-split implementation. 549 regression checks pass; no live logged-in world/GPU acceptance is claimed.

# 1.9.4 — 2026-12-06

- Run exploration activation checks on the activating owner's client, with native roll prompts and blind-GM results. Scene entry chooses one connected owner rather than sending PC prompts to the GM. Explicitly stopping either Search or Avoid Notice ends its activation cache.
- Produce one canonical activity marker and prevent reviewed PF2e Automations Search/Avoid Notice emissions before creation. Keep legacy duplicate cleanup for existing worlds. Removing combined Avoid Notice tracking deactivates its sheet selection even after combat conversion.
- Move reroll controls from tooltips to the hovered native effect icons. Show Search's current scene result as a GM-only display badge, without storing totals on public effect documents.
- Include temporary doorway sources in ordinary token rendering. Local peek observation uses clipped native LOS/light/range and preserves genuine Stealth, GM-hidden tokens and per-observer corrections; ending/rotating peeking revokes only the temporary visual access.
- Use native local pulse animations directly for authorized hearing markers, avoiding ordinary ping delivery's visual eligibility path. No token or map visibility is granted.
- Failed peeking can disclose the peeker as Hidden through a valid hearing path, with a private location ripple; soundproof barriers and unavailable senses still prevent detection. This is the requested table rule. Active Avoid Notice reuses its stored result (including rerolls) and emits a private assessment summary instead of rolling new dice.
- Regression fixtures and syntax/package checks pass; live Foundry/third-party UI/GPU testing remains pending.

# 1.9.3 — 2026-12-06

- Keep Stealth tracking effects exclusive to active Hide, Sneak and Avoid Notice sessions. Search and passive observer-state updates no longer give targets a Stealth effect; refresh removes obsolete tracking markers without erasing detection records.
- Consolidate duplicate Search markers and combine Avoid Notice's native activity marker with its Stealth result, including older untagged activity markers. Preserve exploration rules and avoid deactivating activities during duplicate cleanup.
- Explicitly stopping Search ends its cached activation. Reactivating prompts one fresh blind-GM check; repeated activation during the same session keeps its cached result. Prior discoveries remain intact.
- Add an owner/GM reroll dice icon to native Search and Stealth effect tooltips. Reuse native prompted checks, preserve secret-roll defaults, and replace the stored result through the existing check consumers. No polling or document-wide DOM listener is used.
- Regression fixtures cover restart/deduplication, native marker merging, target tracking, permissions and tooltip controls. Live Foundry/third-party UI testing remains pending.

# 1.9.2 — 2026-12-05

- Fix libWrapper array paths using quoted property keys, resolving the startup errors reported in both modules.
- Repair obsolete sensory-only Hidden records when precise vision establishes Concealed; retain valid Hide/Sneak and GM corrections. Concealed visual detection uses a lightweight cached blur filter instead of the hearing silhouette. Concealed targeting retains its normal DC 5 flat check.
- Added regression fixtures; live Foundry/GPU testing remains pending.

# 1.9.1 — 2026-12-05

- Replace direct method reassignment with libWrapper-managed chains for visibility/configuration, token vision initialization, detection modes and attack message publication. Consolidate this module's multiple adapters on each method into one registration; keep explicit no-libWrapper fallbacks. This addresses the non-libWrapper overlap warnings with Levels in the supplied log rather than suppressing warnings.
- Keep established Observed records across passive updates and token-selection changes. New legal Stealth actions, independent GM changes and genuine visibility/status effects can still change detection. Physical LOS and native rendering remain separate from remembered observation.
- Use prepared token-document modes instead of selection-filtered object modes for mechanical visual eligibility. Include the v13 top-level elevation test field and retain scene illumination independently of inactive/unprepared observer sources, without granting sight through geometric obstruction or explicit darkness.
- Preserve native arguments, receiver, return values, cancellation and asynchronous lifetimes across wrappers. Verification covers both managed and fallback chains, multiple features sharing one method, selection switching, actual invisibility changes and a new Hide after observation.
- Validation: 522 Stealth & Cover tests and 94 companion tests pass; syntax and package checks pass. Live Levels/Toolbelt/Dailies/Eidolon Helper stack acceptance remains pending. Other modules' unrelated deprecation warnings are not altered.

# 1.9.0 — 2026-12-05

- Integrate native character-sheet exploration selections with one scene-scoped Search or Avoid Notice check per actor. Retain PF2e Automations' sheet buttons and reviewed 1.3.11/1.4.13 activity-effect producers; let the active GM coordinate automatic activation. Deduplicate repeated effect notifications and concurrent/repeated activation. Native and HUD checks default to Blind GM.
- Store opaque per-scene check pointers; leave secret totals and target details in private native chat. Cache off-scene checks without evaluating targets until the scene is available. Explicit native rerolls replace the scene cache automatically; manual Seek remains independent. Reject older and unauthorized result messages.
- Gate cached evaluation by current 3D sensory reach, native visual light/range tests, walls, roofs, conditions and search area. Recognize scene hazard tokens and configured door hazards, retaining native minimum Perception proficiency and contextual Trap Finder modifiers. Never reveal remote targets from a high cached roll.
- Initialize unknown observer-target pairs as Unnoticed, then resolve actual sensory contact. Preserve discovered doors and creature knowledge across lower rerolls. Apply ordinary Seek/Search success as Undetected → Hidden or Hidden → Observed, critical success as Observed, limited by the available sense. Repeated evaluation of the same result is not another Seek success.
- Replace Avoid Notice's exploration check with native Stealth initiative against participating opponents' Perception DCs. Keep the native initiative roll and tracker; never compare opponents' initiative results. Respect cover exposure and invalidated Stealth separately per observer; newly replaced caches are evaluated when an observer later gains sensory contact.
- Removing Search, Avoid Notice or an own-source Scout effect deactivates the matching native sheet activity. Another character's Scout buff does not deactivate the recipient's Scout selection. Re-activation reuses the scene cache; only an explicit new check/reroll replaces it.
- Reuse sight geometry and unchanged observer assessments, coalesce environmental updates, and reassess only changed Stealth pairs. Remove unchanged tracking-effect writes and whole-scene stealth refreshes on every world-time tick. Keep collision rays across light-only updates; ignore geometry updates in other scenes. Preserve linked-token records without moving/revealing another token's tracker.
- Re-evaluate contextual native modifiers using the cached die and selected options; apply recognized native degree-adjustment records. Preserve GM overrides, review revision checks and existing manual-correction exposure semantics. Unstructured special requirements still receive GM review.
- Validation: 518 Stealth & Cover tests and 90 companion Automations tests pass, including the requested exploration scenarios, sensory/proficiency limits, source privacy/ownership, sheet/effect lifecycle, native rerolls, initiative replacement and cache work counts. Syntax/package checks pass. Tests use native-source-based fixtures; live Foundry scenes and the complete installed module combinations still need acceptance testing.

# 1.8.4 — 2026-12-05

- Apply True Target’s Hidden/Concealed flat-check waiver only against its designated native TokenMark target. A stale mark option cannot waive checks against another token.
- Recognize Sure Strike and True Target by native compendium source as well as effect slug, preserving renamed copies. Ignore expired effects and effects whose native rules have already been consumed. Merely owning the spell grants no benefit.
- Preserve native fortune/misfortune, attack modifiers, effect lifecycle and reroll restrictions. These benefits do not remove cover AC, reveal creatures, waive Undetected targeting uncertainty or bypass Mirror Image.
- Audit the shared targeting-flat path and reviewed provider isolation: successful public flat checks preserve attacks, failed checks prevent damage, waivers roll no die, and unrelated spell/action flat checks remain with their existing provider. Rerolled attacks retain the existing explicit manual-resolution warning; this release does not claim automatic reroll reconciliation.
- Validation: syntax checks, all 490 Stealth & Cover tests, all 87 companion Automations tests, and the package build pass. Live Foundry verification remains pending.

# 1.8.3 — 2026-12-05

- Make targeting flat-check cards public for success and failure, explicitly overriding inherited whisper/blind roll settings for that separate card.
- Stop forcing the associated attack into a GM-only whisper for Undetected/Unnoticed targets. A passed flat check preserves the Strike’s original outcome and damage availability; only a failed check changes it to a miss. Explicitly chosen attack privacy remains unchanged.
- This is the requested table presentation preference; secret Seek/Search and Stealth rolls remain unchanged. Waived checks remain a no-roll message on the attack.
- Validation: syntax checks and 482 module tests pass, including public success/failure cards in four detection states, blinded-source-card privacy isolation and untouched critical-hit/damage state on success. Companion Automations’ 87 tests also pass. Live acceptance remains pending.

# 1.8.2 — 2026-12-05

- Fix Disappearance / See the Unseen attacks being treated as Hidden after the observer-specific detection result was Concealed. Read the final roll-message options and detection snapshot instead of an outer wrapper’s stale context; explicit Concealed/Hidden/Undetected/Unnoticed snapshots take precedence over stale global targeting options. Preserve blindness and genuine observer-specific Stealth states.
- Extend the audited flat-check provider adapter to PF2e Automations 1.4.13 alongside 1.3.11. Skip only duplicate targeting flat checks after this module has resolved one, preserving unrelated provider work and the original message domains. Never remove global Invisible/Hidden conditions to make one observer’s attack work.
- Validation: syntax checks and all 474 Node tests pass. New regressions cover Concealed DC5 with global Invisible/Hidden, final versus outer attack contexts, both reviewed providers, single-roll behavior and retained global conditions. Companion Automations’ 87 checks also pass. Live acceptance remains pending.

# 1.8.1 — 2026-12-05

- Build roof occlusion unions lazily for the polygon actually drawn by Foundry, rather than eagerly merging LOS, shape and FOV on each mask refresh. Reuse the resolved union throughout the same mask update.
- Skip graphics-method wrapping entirely when there are no additional safe corner/peek polygons. Preserve native mask colors, elevation rules, blocked holes and private peeking.
- Expose unionRequests alongside existing roof occlusion counters. Regression: 200 repeated mask draws use one union request; unused groups perform no unions. This is CPU-work verification, not a live GPU/FPS benchmark.
- Validation: syntax checks and all 471 Node tests pass.

# 1.8.0 — 2026-12-05

- Rename the display title to KarsesPF2eStealth&Cover, retaining multi-point-token-vision as the stable ID and preserving settings and detection history.
- Move custom spell content, fear feats, Invisibility/Disappearance spell application and Mirror Image to the separate KarsesPF2eAutomations repository/module. Keep detection of these conditions, stealth, geometry, cover, doors and exploration here.
- Expose a small optional versioned sensory/flat-check API. Retain a standalone attack flat-check adapter when Automations is inactive; defer to its ordered attack pipeline when both are enabled.
- Keep the previous Mirror Image setting hidden for migration; remove old automation installers and content from the package. Move their tests to the new module, retaining a historical cross-feature fixture outside the installed runtime.
- Validation: 470 Node tests pass; live Foundry multiplayer/rendering acceptance remains pending.

# 1.7.0 — 2026-12-04

- Add GM-importable Dragon Patron Form, three ranked native BattleForm effects and linked breath action. Restrict the picker/table to nine occult forms; add benchmarked homebrew rank-10 values and 100/120/140-foot flight scaling. Preserve native Dragon Form and existing imported-item edits.
- Enable self:effect:dragon-form on all ranked effects, preserving compatibility with existing TokenImage feats without editing actors or copying personal token artwork.
- Add feat-gated PF2e HUD Disturbing Knowledge and Scare to Death actions, with native prompted public checks, hidden DCs, range/ownership/proficiency validation, conditions, temporary immunity and incapacitation context. Support legendary common-roll targeting and GM correction for target-specific modifiers.
- Prompt native Fortitude saves after Scare critical successes; preserve cancelled pending saves for resumption, use the original Intimidation DC and apply death only on critical failure. Native timed effects expire through normal PF2e settings; frightened values do not stack upward.
- Extract existing authenticated door request transport for reuse by feat actions, preserving door packet formats and permission validation.
- Validation: 509 Node tests and syntax checks pass. Live Foundry multiplayer/HUD acceptance and homebrew balance playtesting are not claimed.

# 1.6.0 — 2026-12-04

- Replace same-elevation scent and active Seek/Search hearing restrictions with bounded 3D reach. Respect Wall Height, native wall level intervals, creature height, vertical range and existing door policies.
- Make sight-blocking floor/roof tiles and native sight surfaces block scent; hearing uses sound restrictions. Reuse shared alpha-tested/rotated surface geometry for explicit visual detection and 3D cover. Preserve native canvas rendering and fog.
- Use direct clear-path checks and cached 3D connections/components. Reuse completed observer regions across blocked targets, invalidate on tile/surface/level changes, retain unknown outcomes at safety bounds and expose 3D sense profiling.
- Give Seek/Search areas an elevation and vertical body-distance test. Explicit visual Seek/Search uses five eye-height origins and existing body geometry regardless of canvas vision mode; ordinary 2D rendering remains unchanged.
- Fix Real Time being blocked by inactive encounter history. Require an active started encounter, and distinguish pause from encounter warnings.
- Validation: 493 Node tests pass. Synthetic 20-target benchmark: open about 1 ms; sealed partition about 130 ms cold, under 1 ms warm, no new warm collision queries. These are fixture timings, not live Foundry/GPU certification.

# 1.5.7 — 2026-12-04

- Let successful hearing Seek produce a Hidden-location ripple when another locating sense is also available. Snapshot its configured duration, retain private delivery briefly for slower clients and deduplicate create events.
- Peek Inside reuses an active saved Avoid Notice session without a new check or rewriting observer records, including invalidated/discovered states. Otherwise one native Hide check applies the existing shared Stealth marker and per-observer outcomes.
- Batch movement/undo bursts, ignore stale token document instances and avoid holding the detection queue while animations finish. Stop retrying a failed movement pass indefinitely; later movement can schedule a fresh pass.
- Validation: 480 Node tests pass. Live Foundry multiplayer and rendering acceptance remains pending.

# 1.5.6 — 2026-12-03

- Always open the native PF2e check dialog for rolling door actions; remove forced quick rolls and prevent legacy modifier-click events from overriding the explicit dialog choice. Cancellation does not apply door results.
- Make Pick a Lock, Force Open and Disable a Device public rolls with native hidden DCs. Public module summaries/flags omit DCs, success margins and private hazard references. Peek Inside remains blind.
- Validation: 474 Node tests pass. Live Foundry multiplayer dialog acceptance remains pending.

# 1.5.5 — 2026-12-03

- Include the private, clipped Peek Inside cone in the native vision roof mask. Reuse the existing polygon union and elevation channel; update the mask on rotation and remove it on stop. Keep corner-vision settings independent and retain tile occlusion settings.
- Refresh discovered trap markers through the current native door control even when the wall placeable reference is missing. Recreate destroyed sprites, reattach detached markers and keep the badge above the door icon.
- Validation: 472 Node tests pass; live Foundry rendering and multiplayer acceptance remain pending.

# 1.5.4 — 2026-12-03

- Apply Sneak's endpoint protection requirement to Avoid Notice whenever scene geometry is available. Clear sight without cover, concealment or a valid exception makes the creature Observed even after a successful roll. Update Stealth checks the same requirement and invalidates exposed per-observer results so they cannot return when cover returns.

- Validation: 470 Node tests pass. Live Foundry multiplayer verification remains pending.

# 1.5.3 — 2026-12-03

- Add a GM world setting for hearing-only Seek/Search location ripple duration: five seconds by default, 0–30 seconds, with 0 disabling it. Use a private native pulse for the detecting token's owners and GMs, without revealing tokens or terrain. Saved-roll reassessments do not replay the pulse.
- Replace Strict/Relaxed cover controls with the existing adjustable margin, applied to both 2D and 3D attack cover. Preserve Strict/Relaxed Seek independently.
- Validation: 468 Node tests pass; live Foundry multiplayer verification remains pending.

# 1.5.2 — 2026-12-03

- Prompt Roll/Cancel before Peek, Pick a Lock, Force Open and hazard disabling. Select hazard skill alternatives on the requesting client; keep DCs on the GM and validate the method/proficiency again before rolling.
- Parse native inline hazard skill checks rather than assuming Thievery. Plummeting Doom resolves Athletics/Religion DC 40 with its stated trained/expert ranks. Use native Disable a Device for Thievery, native contextual statistics for alternatives, and retain the native degree/target/modifiers. Resolve older linked traps whose stored disabling DC is empty without requiring reassignment. Never produce a DC-less roll for unsupported methods.
- Restore Peekable and Soundproof selectors with dirty-only mixed/bulk saving.
- Include already discovered active traps in later eligible Seek/Search reports, including failures, without erasing markers or rewriting unchanged door state.
- Start/reuse the Search tracking effect and native Search exploration activity from the HUD. Preserve other activities, prevent duplicate provider rolls and clear the saved active session when Search is removed.
- Preserve computable Hide/Sneak degrees when prerequisites are unmet, marking the action ineligible while leaving its detection result Observed.
- Rehydrate saved Stealth, Seek/Search, door checks and Mirror Image results after chat redraws replace their sections. Remove the root-level once-only render shortcut. Keep reports private and leave dice/world state untouched during rendering.
- Make failed targeting flat checks display their final Miss rather than a stale original Hit/Critical Hit. Share attack outcome formatting with Mirror Image and preserve kept-reroll handling.
- 466 Node tests and 27 browser DOM checks pass. Live Foundry multiplayer/GPU acceptance remains pending.

# 1.5.1 — 2026-12-03

- Remove the Foundry maximum and PF2e minimum/maximum version constraints from the manifest. Keep only Foundry v13 as the minimum API generation.
- Remove exact-build admission and exact-PF2e-version warnings. Select the existing v13 or v14+ API adapter without an upper generation cap.
- Check required native vision APIs before installation and report missing capabilities while preserving native vision. Retain existing feature-specific checks for native PF2e integrations.
- 453 automated tests pass, including future Foundry/PF2e admission and missing-API fallback. This does not claim live verification of future APIs or releases.

# 1.5.0 — 2026-12-03

- Replace the parameter-heavy door panel with Door Stealth DC plus typed Hazard, Keys and Lock drop boxes and clickable document links. Keep Generate Key, dirty-only DC saving, private bulk assignments, legacy unlinked removal and a GM Mark repaired button for broken doors.
- Validate dropped locks/hazards on the active GM. Populate native/validated lock DC and complexity; preserve individual progress/settings on unrelated doors and remove only the chosen mixed assignment. Existing hidden parameters remain stored rather than being overwritten by opening the editor.
- Refresh the interaction menu with themed icons, action descriptions and a live open/closed/locked label. Force Open always uses Lock DC, ignoring obsolete Force Open overrides.
- Show all eligible door/hazard Seek/Search outcomes with colored degrees and margins, including failures and a linked hazard name, in the existing blind report.
- Add Search to PF2e HUD Perception through a thin render adapter. Reuse native Perception, Search processing, saved-roll updates and existing per-observer detection; no parallel activity or roll engine.
- Correct Avoid Notice using Hide outcomes. Apply Sneak-style success Undetected, failure Hidden and critical failure Observed, respecting senses, Foil Senses, invisible exceptions, independent overrides and existing Unnoticed awareness.
- Admit stable Foundry 14.359–14.371 alongside 13.351 instead of rejecting all but two exact builds. Keep generation-specific adapters and PF2e API target warnings; unreviewed generations remain unsupported.
- 452 Node checks and 12 browser DOM checks pass. Live Foundry/GPU/multiplayer acceptance and testing every admitted core build remain pending.

# 1.4.3 — 2026-12-02

- Include temporary peek sources in the existing native Hidden-location rendering path. Preserve observer-specific Hidden mechanics, cone clipping, GM-hidden exclusion and Undetected/Unnoticed suppression. Ending peeking removes its contribution.
- Trigger armed door traps on opening even after discovery. Only disabling the trap or clearing its configured DC suppresses the alert. Preserve active-GM authority, private hazard links and duplicate-event protection.
- Place a smaller trap marker over the native door icon's upper-right corner, scaling with the control.
- 447 regression tests pass. Live Foundry multiplayer/GPU verification remains pending.

# 1.4.2 — 2026-12-02

- Restrict every native visual mode from a temporary peeking source to its current clipped LOS. Modes that ignore source angle cannot retain creatures outside the cone.
- Route Peek's single native Hide through the existing Stealth report/effect/per-observer pipeline and await assessment before granting the view. Remove the duplicate door-specific detector. Preserve GM overrides and use the requesting token even if another token is selected on the GM client.
- Require a usable canonical thieves' toolkit or native source copy in inventory for Pick a Lock, excluding standalone replacement picks and broken/empty tools. Revalidate after rolling.
- Reset partial picking progress on native relock; normalize obsolete completed progress in locked doors. Failure and critical failure never unlock a door merely because an old progress total met its threshold.
- Publish broken state on Force Open success, display a dedicated broken-door icon, and reject native/menu close or lock actions until repaired. Restore the native icon on GM repair and synchronize older saved broken states when the scene loads.
- Sample the near-side door face rather than its exact opaque wall edge for Seek/Search door/trap discovery. Reuse the existing roll and visual geometry.
- Fix trap-alert deduplication on embedded walls without _stats: identical state values from separate openings are not duplicate events. Check undiscovered traps directly during menu Open/Force Open and suppress the corresponding trusted GM native-hook duplicate. Keep the private alert short with the clickable hazard.
- 445 Node tests pass; full live Foundry/GPU/multiplayer acceptance remains pending. New fixtures cover the reported failure paths and the native event/message contracts.

# 1.4.1 — 2026-12-02

- Fix the supplied libWrapper error: modifier door clicks intentionally skip the next native handler, so register them as MIXED rather than WRAPPER. Retain native chaining for ordinary clicks and keep the handler installed after failed selection validation.
- Correct the same conditional-chain contract in peeking's selected-door exclusion and cancellable PF2e check integration. Always-chaining handlers remain WRAPPER.
- Move the editable GM/world door mouse combination to Configure Controls alongside the existing native Real Time keybinding. Hide its old Configure Settings row without changing the saved identifier or value.
- Normalize native form elements before interpreting jQuery-style render arguments. Door configuration must attach to the visible form, not HTMLFormElement[0].
- Add strict libWrapper-contract regression cases for repeated left/right modifier clicks, native clicks, disabled controls, failed validation and peeking. 436 tests pass; eight real-browser DOM checks verify visible settings panels, permissions and persistence. Full live Foundry acceptance remains pending.
- Leave unrelated Levels/routinglib/other-module deprecation warnings and the separate WebGL context-loss report outside this focused hotfix.

# 1.4.0 — 2026-12-02

- Add configurable modifier-click native door interactions, default Alt + LMB, with adjacency, ownership, state and pending-result validation.
- Add GM-only bulk door configuration: peeking, soundproofing, lock DC/progress/complexity, optional Force Open DC and secret-door/trap Stealth DCs. Preserve unchanged individual values.
- Reuse native PF2e Pick a Lock, Force Open, Hide and Disable a Device. Generate/edit keys or assign existing items; persistent identities support inventory copies and many-door/many-key relationships without consumption.
- Add client-local native 60-degree peeking, one cached doorway LOS polygon, 20 Hz latest-event throttling, and cleanup on movement/control/geometry/sense changes.
- Use existing Seek/Search for hearing and secret-door/trap discovery; remove redundant Listen/Inspect actions and a duplicate hearing implementation. Successful secret-door discovery preserves lock state, keys and other settings.
- Add hazard Actor drag-and-drop, editable trap/disable settings, party-visible discovered trap markers and native Disable a Device progress. Opening an undiscovered trap or critically failing to disable pauses and sends one concise GM-only alert with a clickable hazard link. Hazard-specific effects remain GM-resolved.
- Store private DCs/progress/references in a permission-checked journal, authenticate player requests through server-created message authors, and serialize initial vault creation and writes.
- Correct native Open=1/Locked=2 in scent/hearing paths. Soundproof closed doors block hearing independently of scent; common physical connection caches remain shared. Hearing respects deafness and Silence effects.
- Add architecture guidance to prefer native/shared services over parallel implementations and keep feature adapters separable for later module extraction.
- 434 Node tests pass. Ten real-browser DOM configuration checks pass with test document adapters. Native v13/v14 APIs inspected; full Foundry multiplayer/GPU/third-party acceptance remains pending. See DOORS.md for scope and GM-handled cases.

# 1.3.5 — 2026-12-02

- Fix browser timer receiver binding: call setInterval and clearInterval directly on globalThis, preserving the supplied macro's working calling semantics. Rebinding native Window timers to the clock instance could throw Illegal invocation before startup broadcast.
- Reset running state if timer installation fails. Keep elapsed-time accounting and native game.time.advance.
- 407 automated tests pass. A real browser check reproduced the old timer failure and verified patched start/advance/stop/no-post-stop-advance behavior. Actual Foundry world-time integration still needs live retesting.
- Door interactions remain separate and are not included.

# 1.3.4 — 2026-12-02

- Fix Real Time registering both modern onChange and deprecated onClick. Native v13/v14 dispatch invokes both, duplicating player requests or starting and immediately stopping a GM clock.
- Replace an existing Real Time tool on repeated array-based control preparation instead of duplicating it.
- Extend regression coverage to mirror native dual-handler dispatch, single request emission, GM start remaining active, approval and pause/encounter stops. 405 tests pass. Reload every client.
- Door interactions remain in development and are not included in this hotfix.

# 1.3.3 — 2026-12-02

- Fix confirmed v13 3D cover crash: pass the native edge-type table from polygon.config.edgeTypes on v13 or polygon._edgeTypes on v14 into the native wall-inclusion evaluator. Preserve native window/direction behavior and independent finite-height ray checks.
- Add v13/v14 regression cases with hierarchy on/off, solid/transparent walls, open doors and positive cover adjusting contextual AC before native attack evaluation.
- Fix GM-review render links with missing observer/resolution data comparing two undefined revisions and then dereferencing resolved.stale.
- Remove deprecated renderChatMessage registrations; use renderChatMessageHTML on supported Foundry v13/v14 to avoid duplicate processing and compatibility warnings.
- 405 automated tests pass. Native five-point eye-height vision and movement code remain unchanged. Live browser attack acceptance remains pending.

# 1.3.2 — 2026-12-02

- Restore the native five-point rendering pipeline in both modes. 3D mode only raises the five native origins to configured eye height; keep the existing corner safety, native lighting/status filters, fog and animation behavior.
- Remove the body-cache override of native detection LOS and nine-point body replacement of native visibility tests. Stop automatic full-body observer-target preparation on source initialization and movement; this supersedes the laggy 1.3.1 implementation.
- Keep full-height weighted body sampling for attack cover and explicitly requested Seek/Search. Routine detection-state reads use native eye-height sight rather than invoking the body solver.
- Refresh native eye-height sources when dimension overrides change; ordinary token movement does not schedule body work.
- 400 tests pass. Native rendering regression covers 120 movement frames with zero additional body-sampler rays/queries/pair preparation and all four corners retained. Browser/GPU acceptance remains pending.

# 1.3.1 — 2026-12-01

- Match 3D ray origins to Foundry's integer-rounded source positions and actual native wall-offset center; prevent normal visual detection falling back to Hidden outlines because cache keys differ.
- Keep corner sources during movement and prepare current animated 3D LOS from native source/position events. No movement-time horizontal LOS fallback; rendering reads cached 3D results.
- Refresh only pairs involving changed tokens; reuse unchanged pairs. Gather wall candidates once per origin-safety region or observer-target body instead of once per ray, preserving exact wall intersection results.
- Add fractional-position, native-center-offset, animated wall-crossing, affected-pair caching and strict 3D rendering regressions. 400 automated tests pass.
- Add reproducible 3D motion benchmark with full visibility-set comparisons against a full-scene/per-ray-query reference; see GEOMETRY-3D.md. Native browser/GPU acceptance remains pending.

# 1.3.0 — 2026-12-01

- Added opt-in 3D token sight and attack cover. 2D remains the default, including the established Hide/Sneak cover eligibility and bonus path.
- Added creature dimensions/GM Token and Prototype Token overrides, 90% eye-height five-point origins, and nine full-height samples per occupied grid column. Deduplicated shared vertices retain weights.
- Integrated Wall Height bottom/top and token elevation, native window/proximity inclusion probes, one-way/limited walls, doors, and v14 native surface collision. Cross-native-level results fail closed; no custom terrain/fog renderer.
- Migrated five-point cover choices to positive visibility bands in 20% increments plus exact zero. Preserved all five outcomes and custom mappings.
- Added adaptive weighted sampling, provable hierarchical region classification (optional/off), visibility intervals/early category decisions, ordinary-sight early termination, bounded geometry/ray/inclusion caches, and animation-aware batched updates. Native render-time queries read prepared results only.
- Extended debugging with 3D points/elevations, ray/cache statistics and optimization metrics. Added reproducible 2D/3D synthetic benchmark and exhaustive-oracle regression tests.
- 397 automated tests pass, including exhaustive sampling comparisons.
- Released with 2D still the default and hierarchical optimization off by default. Includes all 1.2.5 fixes and the scent-protection regression audit. Native browser/third-party integration and acceptance checks remain pending; see GEOMETRY-3D.md.

# 1.2.5 — 2026-12-01

- Added shared Real Time control with clockwork icon and configurable unrestricted hotkey. Player starts require active-GM approval; stop on another press, pause or encounter start. Only the active GM advances world time, with serialized elapsed-second accounting.
- Fixed obsolete invisibility-only detection records suppressing native See the Unseen rendering and Concealed attack options. Preserve valid Stealth, external conditions, GM corrections and overrides.
- Verified Disappearance against current Paizo errata and scent fixtures: precise senses cannot observe it, Seek remains possible, and prior location knowledge is not automatically erased.

- Added GM world setting Vision → Single vision cone through proximity windows, enabled by default. The native center (mean of the original five origins) supplies proximity-window vision/attenuation; corner polygons treat threshold windows as closed while retaining ordinary wall/open-door sight.
- Used a subclass of the configured native corner-source class; center source and its window configuration remain unchanged. No unsafe polygon averaging/filling, wall edits or custom fog renderer.
- Seek/Search preserve the corner threshold policy instead of forcing thresholds back on. Policy changes invalidate cached visual geometry, and toggles rebuild corner sources immediately.
- Read the current Seek/Hide/Sneak/senses/Foil Senses text and Paizo errata; added RULES.md and a full Seek degree/acuity matrix. Kept standard Seek outcomes unchanged.
- 372 automated tests pass; native rendering/third-party acceptance still needs live testing. No 3D functionality included.

# 1.2.4 — 2026-12-01

- Added GM world setting Cover → Relaxed cover margin (%): 100 retains the previous automatic margin, 0 removes the allowance and 200 doubles it; range 0–300.
- Read the setting for each new calculation, including saved-check updates, without a reload. Strict cover and historical attack results remain unchanged.
- Retained checked origins and footprint clipping, with an additional distinct-point safety bound at maximum margin on tiny tokens.
- 363 automated tests pass. No 3D functionality included; the held 3D solver is independent of this 2D setting.

# 1.2.3 — 2026-12-01

- Clarified successful Hide against confirmed imprecise special senses: Hidden applies with valid eligibility; the sense cannot force Observed. Removed unnecessary precautions-only review for this known case.
- Without Foil Senses/assumed precautions, confirmed applicable imprecise special senses limit Undetected/Unnoticed outcomes to Hidden. Preserve out-of-range, blocked/vague/uncertain cases and independent GM decisions.
- Added explicit GM-only override labels to new Hide/Sneak/Avoid Notice/Seek/Search chat summaries, showing the calculated state separately. Existing GM overrides are preserved and can be cleared in Stealth Management.
- Reproduced the reported Calculated Hidden / Override Observed case in a regression and verified Clear override immediately applies Hidden.
- 362 automated tests pass. No 3D functionality included. Native live acceptance remains pending.

# 1.2.2 — 2026-12-01

- Added an all-client repair for missed native Invisible token-filter updates after direct conditions and in-memory spell grants. Applies/removes the native appearance without requiring a page reload.
- Coalesces actor/item/effect notifications after preparation and skips unchanged statuses. Handles linked tokens, expiry, mesh replacement and synthetic actors; cancels old-scene work and ignores previews/destroyed meshes.
- Respects native token status and PF2e rules-based-vision settings. No custom shader/filter, alpha/document changes or detection/roll logic changes.
- 358 automated tests pass, including player-client, lifecycle and batching fixtures. Native callback verified against Foundry v14 source; live GPU/third-party acceptance remains pending.
- Based on the published 1.2 branch; no 3D functionality is included.

# 1.2.1 — 2026-12-01

- Fixed cached precise scent losing all Seek reach against Disappearance. Retained physical path/range while suppressing precise observation; indirect Seek remains capped at Hidden.
- Fixed precise scent promoting invisible creatures around corners to Observed, and visual blindness incorrectly disabling the geometric path used by precise scent.
- Unified range-aware See the Unseen checks between Seek and state updates, including native detection modes and explicit zero range.
- Reject stale scent records after relevant observer/target effect changes, including expiry/removal. Unchanged observer areas remain reusable.
- Kept cached scent independent of the general special-sense review switch. Recognize Disappearance in Truesight auditing even before the native Invisible grant is prepared; no automatic counteract.
- Added spell/acuity, blindness, range, masking, Foil Senses, cache lifecycle and Truesight regressions. 354 automated tests pass; live rendering verification remains pending.
- Built from the published 1.2 branch. No 3D code, settings or percentage migration are included; 3D remains local and unpublished.

# 1.2.0 — 2026-12-01

- Fixed Global Stealth Update restoring obsolete Hidden/Undetected states. Natural observation permanently invalidates that saved Stealth result for that observer; returning to cover requires a new action. Seek discovery remains per observer.
- Separated calculated states from persistent GM overrides. Updates and relevant visibility/sense changes continue beneath overrides; clearing uses the current calculation immediately.
- Replaced bulky chat reviews with a GM-only clickable label and detailed popup. Added individual/bulk correction and dismissal, resolved markers and revision guards. Corrections update underlying detection/Stealth records and are not overrides. Computable results remain automatic.
- Added simultaneous detection causes and latest effective/calculated transitions with timestamps. Retained report-only behavior and migrated legacy records without deleting world data.
- Added opt-in global updates after completed creature movement: active GM/current scene, animation-aware coalescing, no new rolls, excludes loot/hazards/previews and cancels on scene changes.
- Added opt-in GM-only local debugging/profiling with bounded samples, cover rays/points, cache statistics, timings, overlay and export. Default off; inactive collection performs no timing/buffer work.
- 343 automated tests pass. Synthetic cached scent benchmark retained identical wall-correct results with four area builds versus 400 repeated builds; no live-browser performance certification. See DETECTION.md for test procedure and limitations.

# 1.1.7 — 2026-11-30

- Fixed v14 visual Seek/Search polygon creation by retaining native Level objects rather than token level IDs. Verified the initializer requirement against the user's served Foundry code; added diagnostic logging and a matching regression fixture.
- Vision capable of Observed now short-circuits sense auditing and target-area preparation. Concealed/nonvisual cases still evaluate other senses.
- Consolidated Avoid Notice exploration/tracking effects, preserving speed rules and secret result display. Effect removal stops the matching exploration activity and reveals Avoid Notice without deselecting other activities. Startup consolidation does not roll.
- Added cached native PolygonTree unions for roof cutouts, including center and safe corners, with native hole handling. Native drawing fallback remains where unavailable.
- 320 automated tests pass. Live scene/GPU validation remains required.

# 1.1.6 — 2026-11-30

- Seek/Search now build scene-wide native wall/window geometry once per action, independently of the token's cached radius and 30-foot hearing. Added 45-foot target and Search Update pipeline tests.
- Added native roof Vision-occlusion support for accepted corner polygons. None/Radial/Fade settings are not changed; a roof configured None must be changed to Vision for sight cutouts.
- Added PF2e Automations 1.4.13/1.3.11 exploration-marker adoption, blind tagged Avoid Notice/Search checks and duplicate activity/Scout prevention. Existing markers migrate without rolling; speed rules/durations and the original source reference are retained.
- Added per-observer and all-observer Clear GM override controls, restoring calculated saved-roll states without rerolling or changing unrelated overrides.
- 313 automated tests pass. Native/GPU roof appearance and actual external-module integration still require live acceptance.

# 1.1.5 — 2026-11-30

- Replaced Seek's native visual detector gate with footprint tests against native window-aware sight polygons. Removed blanket unavailable-native-reach review. Actual token rendering/fog remain native.
- Added 30-foot cached Seek/Search hearing paths using scent wall/door rules and shared spatial connections; hearing is capped at Hidden. No hearing search during rendering or scent movement updates.
- Corner origins must also stay connected through movement walls, preventing origins from crossing sight-permitting windows.
- Removed verbose Five-point cover paragraphs while preserving calculated AC and stored cover snapshots.
- Checked PF2e Hide/Hidden rules: ordinary Hide retains Off-Guard through Strikes, not ordinary spellcasting; invisible spell attacks can benefit while the caster remains Hidden. Added spell/defense regression coverage.
- 301 automated tests pass. Live window/door and third-party rendering acceptance remains required.

# 1.1.4 — 2026-11-30

- Explicit Seek now contests GM-set initial states even when scent is available; passive scent still preserves manual overrides.
- Ordinary confirmed sight no longer requests review for general Perception notes, empty adjustment entries, or disabled target-dependent modifiers. Genuine review reasons are visible in chat and calculated advisory results still apply automatically.
- Added end-to-end tests for natural-20 critical Seek and two separate successful Seeks progressing Undetected to Hidden to Observed.

# 1.1.3 — 2026-11-30

- Fixed Seek visibility sample point.elevation, preventing modern native sight checks from losing their elevation context.
- Added an unlimited vision/hearing regression: confirmed visual reach resolves Observed without review despite uncertain secondary scent. Actual live review reasons still require verification.

# 1.1.2 — 2026-11-30

- Fixed v14 deprecated wall-direction constant/configuration in Seek hearing and special-sense echolocation. Uses CONST.EDGE_DIRECTION_MODES and edgeDirectionMode on v14, retaining v13 options.
- Added regression tests for both native API generations.

# 1.1.1 — 2026-11-30

- Fixed deprecated CanvasVisibilityTest elevation getter access in global refresh footprint sampling and native test copies. Retains point elevation, Levels heights and independent caches.
- Added v13/v14 regression fixtures with a throwing deprecated getter. Local token updates were reported working by the user; live global refresh verification remains required.

# 1.1.0 — 2026-11-30

- Added cached wall-aware scent paths on Seek, optional movement detection, configurable closed-door penalties, adjacency handling and per-wall overrides.
- Preserved observer-specific Stealth, GM overrides, Foil Senses precautions and native token rendering without terrain/fog revelation. Distances round down to 5 feet and off-grid tokens stay in place.
- Added compact scrollable Stealth Management with current special senses and marked GM overrides. Grouped GM settings; Relaxed Cover and Relaxed Seek now default for unset worlds.
- Added scent regression coverage and reproducible synthetic performance benchmark. Live Foundry acceptance remains required; see SCENT.md.

# Changelog

## Unreleased

Record subsequent changes here before the next release.

## 1.0.0 — 2026-11-29

- Publish the first regular 1.0 release, retaining the existing module ID, installation manifest, world settings and compatibility targets.
- Clear inherited targeting-flat-check failures and completed-state flags on rerolls. Do not suppress the external provider using an old resolved flag; remove stale card notes and retain secret GM handling. Mirror Image rerolls still require manual counter/outcome review.
- Validate Mirror Image chance dice before changing a counter. Invalid/out-of-range results cannot silently become a real hit. Return immediately with a manual-resolution note when no GM is active, and share duplicate in-flight requests instead of leaving one waiting for timeout.
- Remove the unused verbose image-banner code/styles. Preserve the compact dice cards and attack outcome transitions.
- Package the full static runtime import graph automatically; reject missing/escaping dependencies and include the linked version-control guide. No research downloads, generated archives, credentials or world data are included.
- Update release documentation and GM-only compatibility notices. Known manual cases and the outstanding independent live acceptance matrix remain explicit.
- 253 automated tests pass; syntax, packaging and archive contents are checked. No claim of independent live certification is made.

## 0.11.0 — 2026-11-29

- Simplify Mirror Image chance messages to Automations-style compact output: heading, creature-hit range, colored number and IMAGE HIT / CREATURE HIT. Keep crossed-out colored outcome changes and the original margin on the attack card. Compact older chance cards on display as well.
- Add the GM world setting Apply targeting flat-check reductions for native targeted attacks, independent of Mirror Image. Apply qualifying Blind-Fight, Keen Eyes, Whisper Elf, Liminal Fetchling, Sure Strike, Cat's Eye, Archer's Aim, Starlit Eyes, Superior Sight, weapon-effect and confirmed conditional benefits. Use the best applicable fixed DC; honor effect expiry, range, weapon/action/stance requirements and the PF2e 7/8 Starlit Eyes difference.
- Prevent duplicate visibility checks from the shipped Automations 1.3.11 pre-create listener using an isolated per-call view. Preserve its other work, real message domains, native conditions and secret Undetected/Unnoticed handling. Resolve a supported targeting check before Mirror Image and native publication; failure preserves the image counter.
- Integrate Blinded with observer-relative stealth, native hearing range/path, precise versus imprecise nonvisual senses, and location-only corner checks. Visual truesight/infrared cannot restore sight while Blinded. Blinded alone does not authorize Hide against an available precise nonvisual sense.
- Correct contextual module Perception results when a usable precise nonvisual sense makes the native Blinded penalty inapplicable. Preserve independent status penalties and actual native breakdowns, original dice and shared actor data.
- Add FLAT-CHECK-AUDIT.md with reviewed rules, primary references, conditional/manual boundaries and acceptance checks. No blanket activation of reactions, fortune items, environmental exceptions or non-attack flat-check systems.
- 250 automated tests pass. Live Foundry/card rendering and third-party workflows still need table testing.

## 0.10.1 — 2026-11-29

- Show changed Mirror Image outcomes as a colored crossed-out original → colored replacement, retaining the original attack-versus-AC margin. Critical Hit is green, Hit blue, and Miss red. Repeat the result on the chance-roll card and display a clear image-hit/real-creature-hit banner under the die.
- Integrate the installed PF2e Automations 1.3.11 attack/all flat-check modes: wait for its synchronous pre-create check on the same attack. Failure skips Mirror Image and preserves every image; success/exemptions proceed to Mirror Image. Do not roll an extra flat check or infer outcomes from adjacent chat messages.
- Publish no success degree/damage cue while this sequence is pending, and keep the native Check callback waiting for the final result. Preserve native cover notes, tags, total, AC, blind/whisper recipients, and the original numeric margin. Other providers/versions and rerolls retain manual-resolution warnings.
- 220 automated tests pass. Native rendering and third-party first-creation-only damage/action automation still require live table testing.

## 0.10.0 — 2026-11-29

- Add GM world toggles for Take Cover and Mirror Image automation.
- Preserve Take Cover's native Cover ChoiceSet dialog/effect and Reflex fallback. Apply native standard-to-greater/prone rules to directional attack cover and Hide/Sneak, replace the tagged AC fallback without stacking, and end only module-marked Take Cover on movement, attacks or unconsciousness.
- Automate native Mirror Image image chance/counter resolution before publishing supported targeted attacks. Intercept hits, downgrade intercepted criticals, consume an image on ordinary misses, preserve critical misses, and remove the exhausted effect. Serialize requests through the active GM and preserve blind/whisper recipients for chance dice.
- Flag outstanding concealment/hidden flat checks for manual Mirror Image resolution without consuming an image. Rerolls, unusual nonvisual targeting/counteracting and third-party auto-damage/failure effects require GM care; see README limits.
- Protect exploration-activity isolation with a regression test: adding Scout/another activity never rolls Search/Avoid Notice or creates duplicate effects; removing Search only deactivates its saved session.
- 214 automated tests pass. No live Foundry rendering or third-party damage certification is claimed.

## 0.9.2 — 2026-11-29

- Explicitly test enabled native special detection modes at the active center and checked corner origins, with full target-footprint samples. Preserve native evaluators and native detection filters instead of relying on the center-based fallback to select candidates. Normalize mode IDs from v13 arrays and v14 keyed records.
- Add a known-Hidden location-outline path: when native sight reaches an inset point of a space known to this observer as Hidden, display the native PF2e outline without changing the detection state. This does not depend solely on hearing or a visible token center. Preserve native visual range/lighting/walls, checked origins, GM-hidden token protection, and Undetected/Unnoticed exclusion. Ordinary sight from any active observer retains priority.
- Make GM-review flags advisory. Automatically apply computable Hide/Sneak/Avoid Notice/Seek/Search outcomes even when situational warnings are present; display Applied; GM attention suggested. Preserve report-only mode. Essential missing inputs (such as an unavailable DC) still cannot produce an outcome.
- Test the reported sequence: Invisible → Sneak to Undetected → remove the granting spell effect → Update in clear view with no cover/concealment. Both individual and scene updates become Observed, including checks with advisory special-sense warnings. Reuse the original die and remove stale module-owned native Undetected/Hidden conditions.
- 200 automated tests pass, including explicit native special-mode evaluation, Hidden location-outline handling, sensory/range/wall restrictions, ordinary-sight priority, advisory application, missing-DC retention, and both invisibility-update workflows. No live Foundry scene rendering verification is claimed.

## 0.9.1 — 2026-11-29

- Fix Seek's sensory target samples: Medium tokens now use their true inset footprint corners rather than five copies of the center. Keep grid-cell sampling separately for burst membership.
- Extend the native visibility-config factory's target footprint for fallback detection as well as sight-first checks. Hidden creatures can use their native imprecise outline when a corner is detectable; retain native wall/range/sense checks and filters. Undetected/Unnoticed gating remains intact. Expand each native config once and preserve height/level samples, Levels metadata, and independent LOS/hearing caches.
- Include reachable Observed/Concealed creatures in Seek reports so an existing stored state cannot silently omit a physically reachable target. Seek still never downgrades existing awareness.
- Remove the Search/Seek magnifying-glass token-HUD button. Roll Search remains available from a posted owned Search activity card; GM management and scene-update controls remain.
- All 188 automated checks pass, including v13/v14 Hidden native-fallback outlines, solid-wall rejection, Undetected/Unnoticed gating, Medium corner-only Seek reach, retained native caches/filters, and token-menu removal. Live scene rendering remains to be verified.

## 0.9.0 — 2026-11-29

- Audit native prepared senses in PF2e 7.12.2 and 8.7.1. Preserve explicit precision/range fields, use native token distance including footprint/elevation, and exclude out-of-range or inapplicable senses. Recognize scent, echolocation, lifesense, sensory conditions, active Negate Aroma, and all other native sense categories with explicit review for unknown physical prerequisites.
- Foil Senses satisfies precautions without guaranteeing success. Legendary Sneak and Very, Very Sneaky waive cover requirements without supplying Foil Senses. Keep conditional terrain feats, unstructured sense details, Truesight counteracts, unknown ranges, and inappropriate native Blinded modifiers under GM review. Add world choices for precautions and physical-prerequisite assumptions.
- Preserve the numeric check total, DC, margin, and provisional degree in GM-review chat rows. Include each special sense's precision, range, distance, and relevance. Preserve native dice and action descriptions.
- Automatically apply Disappearance's 10-minute effect to the casting client's single target, granting a tied native Invisible condition. Mask all precise senses, preserve Seek's ability to detect indirect signs, retain See the Unseen's visual exception, and leave Truesight counteracts to the GM. Attacks do not end Disappearance.
- Add blind Seek against each creature's native Stealth DC. Strict Seek uses a player-placed burst; Relaxed Seek scans current sensory reach. World-configurable burst radius defaults to 30 feet, as requested (60-foot diameter). Use PF2e v13 template placement and v14 temporary Region placement; canceling prevents the roll. Keep native vision/hearing tests, wall-safe vision corners, special-sense range and precision, and per-observer outcomes.
- Add Roll Search to the token HUD/owned Search activity card and Update Search to the blind GM card. Search checks creature detection within a configurable radius only when rolled or explicitly updated; reuse the kept roll, current scene/position, and original awareness baseline. No movement/time-triggered rolling. Hazards, secret doors, and objects are GM-handled.
- Add GM-only Update Stealth System under Token Controls. Refresh scene stealth/senses/conditions and saved Search checks without new dice. Preserve GM overrides and later Seek discoveries; skip ambiguous linked token copies with a notice. Per-token Stealth Managment remains GM-only. Current manual visibility rulings can resolve counteract cases and expire when the relevant condition/sense context changes.
- Pass 182 automated checks covering native placement confirmation/cancellation for both generations, precision/range boundaries, numeric review rows, targeted Disappearance, secret native cards, per-observer Seek, saved Search updates, GM controls, and preservation of later discoveries. No live Foundry UI certification is claimed.

## 0.8.1 — 2026-11-28

- Recognize both native Invisible conditions and core statuses. Stored Observed states no longer override invisibility: apply a Hidden floor, or Concealed for each observer with active See the Unseen. Preserve stronger legitimate stealth results and review uncertain special senses.
- Refresh current management, native condition consensus, and perception after condition/status/sense changes without rerolling or tracing cover. Reveal clears the stealth baseline without removing independent invisibility.
- Automatically apply a timed Invisibility spell effect to the single target captured on the casting client, using the active GM to create it. No button, guessed self-target, or extra roll. Use the native GrantItem in-memory Invisible condition so its lifetime is tied to the effect, preserving independent sources.
- Respect the actual heightened rank: ranks 2–3 last 10 minutes and end after an attack; rank 4+ lasts 1 minute and persists through attacks. GM adjudicates hostile actions without attack rolls. Casts require the native spell card and an active GM.
- Add Concealed to GM overrides, consensus projection, and attack roll options; do not grant off-guard for Concealed. Native Invisible condition items still take precedence in external PF2e Flat Check 3.2.0/4.0.0's own reader, so those versions may incorrectly use DC 11 against See the Unseen; the module does not replace their flat-check roller.
- All 138 automated fixture checks pass. Reviewed both supported PF2e versions' native condition grant and spell-card metadata; live Foundry testing remains outstanding.

## 0.8.0 — 2026-11-28

- Use the original blind Hide, Sneak, and Avoid Notice roll as the single module card. Preserve native evaluated rolls/content/flags and action/modifier tags; replace only the single-target result flavor. Keep native dice at the bottom and load expandable action descriptions from the installed PF2e action compendium.
- Add Update to the GM popup: reuse the latest saved explicit Stealth action roll against the current scene, rechecking cover for Hide/Sneak and skipping it for Avoid Notice. Re-evaluate with original pre-check awareness, preserve live states in report-only/review cases, and replace applicable GM overrides only when results are applied.
- Carry a linked PC's roll reference and one marker between scenes; retarget an old popup only when the current linked token is unambiguous. Keep original chat results as historical snapshots and store separate current-scene assessments for the popup, without another message or die roll.
- Strip stale per-creature results from native reroll cards and require the GM's Update action to resolve the kept reroll. Preserve native tags/dice and the original awareness baseline.
- All 126 automated checks pass, including single-card/dice identity, native description loading, tag/rule-text preservation, current-cover updates, cross-scene marker transfer, no extra rolls/messages, native kept-reroll reuse, and report-only state preservation. Live Foundry rendering remains to be tested.

## 0.7.3 — 2026-11-28 (development snapshot, included in 0.8.0)

- Simplify blind Stealth chat reports to native-style Target/Result lines for each creature, with Perception DC, saved degree, signed margin, and resulting detection state. Preserve token hover highlighting.
- Remove chat dropdowns, Reveal buttons, cover breakdowns, and management instructions. Keep the detailed current-state form exclusively in the eye-icon GM popup. Reformat saved reports on display without changing their stored results.
- Mark pending GM review and ineligible actions without inventing a successful degree from the numeric margin. Use the recorded degree so natural 1/20 adjustments are preserved.
- All 118 automated checks pass, including compact read-only markup, signed margins, saved natural-die outcomes, review/ineligibility handling, escaping, and the existing popup controls. Live Foundry UI verification remains outstanding.

## 0.7.2 — 2026-11-28

- Replace the token HUD Stealth text with Foundry's `icons/svg/eye.svg` image. Set hover text and the accessible label to **Stealth Managment**, as requested. Keep the existing GM management popup behavior.

## 0.7.1 — 2026-11-28

- Always create/retain a tracking marker for new Hide, Sneak, and Avoid Notice checks, including all-observed failures and pending GM review. Do not grant unseen benefits in those cases. Keep the marker when a GM overrides everyone to observed.
- Keep player-facing combat marker names neutral; show the detailed saved combat state only in GM effect displays. Explicit removal/Reveal and the character's attack end successful and failed tracking sessions consistently.
- Change the token HUD Stealth button to open a standalone GM popup with current per-creature overrides and Reveal. Reuse the last result/DC where available, refresh open popups on state updates, and post no management chat message or new roll/cover calculation.
- Await popup rendering instead of dismissal so an open dialog cannot block queued GM overrides. Limit each token to one open management popup; keep player access blocked.
- All 116 automated checks pass, including failed-marker retention/removal, no false unseen bonuses, private combat labels, attack cleanup, live-state rather than stale-chat popup data, immediate override/Reveal while open, popup reopening, and GM-only access. Live Foundry UI verification remains outstanding.

## 0.7.0 — 2026-11-28

- Add explicit PF2e Avoid Notice action handling with Blind GM defaults in both supported native roll-dialog APIs and blind source/report messages.
- Reuse Hide-style per-creature results, GM review, effect display/removal, native-condition integration, and report controls, while skipping cover rays, cover eligibility, automatic cover bonuses, and cover-specific review. Keep the native rolled total unchanged.
- Show an Avoid Notice tracking effect during exploration. On entry into an active encounter, change it in place to the saved Hidden/Undetected/Unnoticed combat state or mixed detection, retaining GM overrides, the roll/report reference, and removal-to-Reveal behavior.
- Reuse the last results without another roll or DC/cover recheck. Handle new combatants, encounter creation/activation/start, canvas reconciliation, and Avoid Notice rolls made in an existing encounter. Do not roll or change initiative or track movement.
- Verify the Avoid Notice action identifiers against PF2e 7.12.2 and 8.7.1 source and the Combatant token API against both Foundry generations. All 112 automated checks pass, including no-cover execution without canvas geometry, blind defaults, in-place encounter conversion, saved awareness, mixed results, new/untracked observers, scene reconciliation, inactive/existing encounters, and effect cleanup. Live Foundry UI verification remains outstanding.

## 0.6.1 — 2026-11-28

- Move the GM-only Stealth result from the canvas token label onto the native applied effect's panel/list/sheet display. Keep the number out of public effect fields and detection flags.
- Removing the Stealth effect ends the session, reveals tracked detection, and removes module-owned native conditions. Do not recreate a removed marker for invisible characters; preserve their independent Invisible condition. Distinguish manual removal from internal marker maintenance.
- Replace the cramped report table with stacked per-creature rows: name, result vs DC/cover, state override, and GM review only when required. Hovering a name highlights that specific token. Reformat existing reports on display.
- Remove the custom flat-check roller and its setting. Project actual native Hidden/Undetected/Unnoticed items only when observers and linked token copies agree; otherwise supply per-attack native condition options for mixed detection.
- Verify those options against the actual public PF2e Flat Check 3.2.0 and 4.0.0 condition readers; leave their dice/messages/DC adjustments/damage behavior to that module. Preserve independently applied conditions and warn about older flat-check versions.
- All 103 automated checks pass, including effect removal, internal-update safety, invisible/independent-condition preservation, linked-copy consensus, observer-specific native attack options, escaping, four-row markup, hover routing, and GM-only effect display. Live visual verification remains outstanding; local-file browser preview was blocked.

## 0.6.0 — 2026-11-28

- Add observer-specific Hide/Sneak resolution against every scene creature, with native secret rolls, separate blind GM reports, contextual Perception DCs, a generic effect, and GM-only roll badges.
- Check Sneak at its current endpoint and assume legal movement/maintained cover. Do not track movement. Preserve unnoticed awareness instead of granting it on a success.
- Apply qualifying cover's +2/+4 circumstance bonus per observer, without stacking. Retain native greater Cover for Hide; exclude Take Cover's increase for Sneak. Recognize Concealed/Invisible, Legendary Sneak, and Very, Very Sneaky exceptions.
- Add GM report dropdowns, a token-HUD Stealth management button, and eight world settings for automation, cover bonuses, blocked-sight cover, special-sense review, off-guard, flat checks, and effect display.
- Scope Strike off-guard to the relevant target, preserve the native AC presentation, supply the native target-condition roll option, respect Blind-Fight/Deny Advantage and known off-guard immunity, and reveal tracked stealth after the attack.
- Add hidden/undetected/unnoticed/Concealed attack flat checks, with Blind-Fight adjustments and GM-only unknown-location results. Flat-check failures are reported; damage buttons are not blocked. Attack rerolls retain the original flat check.
- Require GM review for uncertain special senses, Camouflage terrain, conditional modifiers/degrees, and incapacitated observers. Recognize Foil Senses precautions, scent, and True Perception; do not invent special-sense successes or counteract outcomes.
- Preserve native global conditions independently. Unrolled actions, Seek, speech, lighting-only concealment, movement and conditional exceptions remain GM-adjudicated; no arbitrary third-party relative-condition compatibility is claimed.
- Verify syntax and 91 automated rule/integration checks, including existing vision/cover regressions. No live Foundry rendering or third-party damage-workflow certification is claimed. Package both new scripts in the installable ZIP.

## 0.5.0 — 2026-11-28

- Add a GM/world Cover calculation mode dropdown: Strict cover preserves previous geometry; Relaxed cover adds a small bounded footprint sampling margin.
- Relaxed mode tries consistent sample translations within the token footprints, validates each attacker origin and takes the best single-origin/single-trial count without merging rays.
- Retain strict mode as the default. Mode changes affect new attacks; vision, existing chat snapshots, custom point-count mappings and native non-stacking AC presentation are unchanged.
- Preserve token heights and collision tests, cap the margin for tiny footprints and keep five target samples distinct. Mark relaxed results on the roll and save their baseline count/margin.
- All 73 automated checks pass, including reciprocal medium/giant wall-edge fixtures for v13/v14, intervening-wall and Levels-floor rejection, strict compatibility, and margin bounds. Live scene verification remains outstanding.

## 0.4.0 — 2026-11-28

- Rename the displayed module to **Karses Wonderful Module**, retaining its existing ID, install manifest and message/settings namespace for upgrades.
- Replace per-player vision and cover controls with GM-only world switches, default on, applied to every player.
- Add six GM/world dropdowns defining the cover result independently for 0–5 visible target points. Each supports none, lesser +1, standard +2, greater +4, or blocked line of sight.
- Use the selected rule for both the chat label and non-stacking native AC modifier. Preserve the GM/world Apply calculated cover to attack AC switch.
- Refresh native vision on all connected clients when the global vision switch changes; cover settings affect only new attacks and retain old snapshots.
- Ignore old per-player local preferences. Keep the default table unchanged and preserve the existing world automatic-AC choice.
- All 64 automated checks pass, including GM/player setting visibility, world scope, live rule lookup, configurable AC bonuses and global vision refresh. Live multi-client settings behavior remains to be verified.

## 0.3.1 — 2026-11-28

- Supply a native Cover circumstance modifier through a per-attack statistic view, so PF2e renders its own base/adjusted AC display and Cover tooltip.
- Preserve the native statistic class identity and DC visibility rules without changing the actor's shared AC/modifier data.
- Display the full replacement cover benefit when upgrading, disable only superseded positive circumstance entries in the local view, and avoid duplicate entries for equal/stronger existing bonuses.
- Preserve cover geometry, final attack AC, native hit/critical resolution and non-stacking behavior.
- All 59 automated tests pass, including native-renderer data fixtures for AC 15 → 17 / Cover +2 and +2 → +4 cover upgrades. Live native chat presentation remains to be verified.

## 0.3.0 — 2026-11-28

- Apply cover to the attack's contextual AC before native PF2e hit/critical resolution; never change actor sheet AC or persistent effects.
- Correct the user-confirmed mapping: 3 visible points lesser +1, 2 standard +2, 1 greater +4. Keep 4–5 no cover and 0 blocked line of sight.
- Add only the increase above existing active AC circumstance bonuses, so cover tiers and other circumstance benefits do not stack.
- Add a GM/world Apply calculated cover to attack AC checkbox, default on; retain report-only fallback when the native contextual AC breakdown is missing.
- Stop cover rays one pixel before target endpoints, so exact wall contact does not hide an otherwise exposed center point. Retain all earlier wall collisions and strict origin-safety tests.
- Measure once at attack initiation and reuse the saved result on the chat card. Preserve reroll snapshots without repeated AC increments.
- All 55 automated checks pass, including wall-edge geometry, cover stacking and pre-roll critical-threshold integration. Live PF2e verification remains outstanding.

## 0.2.1 — 2026-11-28

- Sample the target center and four inset corners for native visual detection, retaining native samples and checking from the observer center and accepted corners.
- Address medium observers beside a wall end failing to see an exposed part of a larger creature when its center is blocked.
- Preserve native target height/level samples and use independent LOS/hearing caches at each added target point.
- Keep native hidden/invisible checks and wall rejection intact. Attack-roll cover behavior is unchanged.
- All 45 automated tests pass, including blocked-center/exposed-corner regressions for v13 and v14. Live scene verification remains outstanding.

## 0.2.0 — 2026-11-28

- Add five-point cover reports to targeted PF2e attack-roll messages, calculated once at message creation with no timers, movement or render calculations.
- Use the attacker corner with the highest target-point visibility count, without merging different corners. Check attacker origins against walls.
- Apply the user-defined table: 4–5 no cover, 3 lesser cover, 2 cover, 1 lesser cover, 0 blocked line of sight.
- Store a message snapshot and append a report on the original roll; do not modify AC, attack totals or outcomes.
- Add a separate per-player Calculate cover on attack rolls checkbox, enabled by default.
- Support native wall backends and Levels collision rays with explicit origin/target heights; report unavailable for unsupported cross-level cases or missing collision data.
- All 42 automated checks pass. Cover message integration and geometry still need live-world verification.

## 0.1.4 — 2026-11-28

- Add a targeted v13 / Levels 6.0.21 compatibility adapter: its contextual sight checks now use the accepted corner origin instead of recasting from the observer's center.
- Preserve Levels' own height, wall and floor/tile collision tests through a non-mutating token view registered with libWrapper.
- Leave native center and unrelated source calls unchanged; warn for unreviewed Levels versions.
- Preserve and restore Levels' temporary target context during native sight checks so floor/tile restrictions remain active regardless of wrapper order.
- All 26 automated tests pass. An isolated check using the actual released Levels handler reproduces the original mismatch and verifies the adapter, with the final collision engine simulated. Live-world verification remains outstanding.

## 0.1.3 — 2026-11-28

- Give native visual detection at accepted corner origins priority over hearing/tremorsense fallback silhouettes.
- Clear the target detection filter only after an enabled native basicSight or lightPerception test succeeds; preserve native rejection and special-sense behavior otherwise.
- Support v13 array and v14 record detection-mode configurations and their visibility-test helper signatures.
- Add 10 detection-priority regression checks, for 23 passing automated tests. The user's reported scene still needs live verification after updating.

## 0.1.2 — 2026-11-28

- Add the Foundry 13.351 / PF2e 7.12.2 target while retaining Foundry 14.370 / PF2e 8.7.1.
- Use generation-specific collision configuration: v13 does not require v14's core level or segment-bound options.
- Widen manifest compatibility so the module is available in PF2e 7.12.2 worlds.
- Add v13 source, wall-check and setup tests; all 13 automated checks pass. Live rendering and fog verification remain outstanding.

## 0.1.1 — 2026-11-28

- Prepare the first public experimental release with a Foundry installation manifest and versioned ZIP download.
- Add a repeatable packaging command and public installation instructions.
- Module runtime is unchanged from 0.1.0; live Foundry/PF2e testing remains outstanding.

## 0.1.0 — 2026-11-28

- Initial experimental module for Foundry VTT 14.370 and PF2e 8.7.1.
- Combine center vision with four inset, wall-checked corner origins.
- Add an independent client checkbox for each player account.
- Include automated checks and a live acceptance-test guide.
