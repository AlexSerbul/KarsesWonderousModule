# KarsesPF2eStealth&Cover 1.8.0

Five-point token vision, configurable cover, observer-specific Stealth, Seek/Search, special senses, and spell/attack automation for Pathfinder Second Edition.

**Current release: [1.8.0](https://github.com/AlexSerbul/KarsesWonderousModule/releases/tag/v1.8.0)** · [Download ZIP](https://github.com/AlexSerbul/KarsesWonderousModule/releases/download/v1.8.0/multi-point-token-vision-1.8.0.zip) · [Changelog](CHANGELOG.md)

## Version 1.8.0 — split modules

The display name is now **KarsesPF2eStealth&Cover**. Its original module ID stays unchanged, preserving world activation, settings and detection records. Vision, stealth, senses, cover, doors, Seek/Search and exploration activities stay here.

Spell and general feat automation now live in [KarsesPF2eAutomations](https://github.com/AlexSerbul/KarsesPF2eAutomations). Install and activate that module; its homebrew spell/effects are in its native compendium (no settings import button). It provides Mirror Image, Invisibility/Disappearance spell application, Dragon Patron Form and the fear feats. Update both modules and reload every client. The new module reuses a versioned detection/flat-check API when both are enabled; this module retains flat checks when used alone. Native invisible-creature detection stays here.

The Automations module migrates the existing Dragon Patron Form import to a single scaling effect, prompts players for fear feat checks, prompts the GM for follow-up saves and reconciles native kept-result rerolls. Terrified Retreat extends native Demoralize without adding another button. See its README for installation and migration details.

470 automated tests pass. Live Foundry multiplayer and rendering acceptance remains pending.

## Previous version 1.7.0 — Dragon Patron Form and fear feats

Import **Dragon Patron Form** from **Configure Settings → Karses Wonderful Module → Custom spell content**. This separate homebrew spell has nine occult dragon choices and ranked form effects at 6, 8 and 10, with **100/120/140-foot flight**. Its effects expose the native Dragon Form marker, so existing token-changing feats using that marker continue to apply. The original spell remains unchanged. [Spell statistics and import details](https://github.com/AlexSerbul/KarsesPF2eAutomations/blob/main/content/DRAGON-PATRON-FORM.md).

**Disturbing Knowledge** and **Scare to Death** appear in PF2e HUD under Occultism and Intimidation when the PC owns their feats. Native prompted checks apply conditions, temporary immunity and Scare to Death's Fortitude follow-up. [Usage and limits](https://github.com/AlexSerbul/KarsesPF2eAutomations#fear-feats).

509 automated tests pass. Live Foundry multiplayer/HUD rendering and homebrew balance playtesting remain pending. Reload all clients after updating.

## Previous version 1.6.0 — 3D scent, Seek and Search

Scent and active Seek/Search hearing now work across elevations and native levels. Scent respects sight-blocking roofs, tiles and surfaces; hearing respects sound restrictions and existing door rules. Seek/Search areas include vertical distance, and explicit visual detection uses 3D body geometry independently of canvas rendering mode. The existing 2D canvas vision default remains available. Inactive encounter history no longer prevents Real Time from starting.

493 Node tests pass. Live Foundry multiplayer/rendering verification remains pending.

## Version 1.5.2 — hazard methods, activity effects and chat results

Door checks now show a **Roll/Cancel** prompt before executing. Hazard disabling offers the linked hazard's supported inline skill methods and keeps their DCs private. **Plummeting Doom** offers trained Athletics or expert Religion at DC 40; it no longer rolls a DC-less Thievery check. Existing assignments are read from their linked hazard at roll time, so reassigning the trap is not required. Thievery uses native Disable a Device; other methods use the matching native statistic check. Missing/ambiguous unsupported methods stop before rolling.

**Peekable** and **Soundproof** are back in Door setup, with dirty-only bulk saving. Active discovered traps remain in eligible Seek/Search reports, including failed checks; failed checks never erase a known trap marker.

HUD Search now starts/reuses its **Search effect and native exploration activity**, then makes the existing secret check. Removing the marker stops Search, preserving other activities. Internally creating it does not produce a duplicate provider roll.

Chat outcomes retain their numeric degrees even when Hide/Sneak prerequisites are unmet, explicitly showing **ineligible** without granting Stealth. Saved Stealth, Seek/Search, door and Mirror Image results can be restored after a later render removes their sections. Failed targeting flat checks show the final Miss instead of a stale original hit. Dice and detection outcomes are not recalculated during rendering.

**466 automated tests and 27 browser DOM checks pass.** Live Foundry multiplayer/GPU/third-party acceptance remains pending. Reload every client. No artificial core/system version caps were restored.

## Previous version 1.5.1 — no artificial version caps

Removed Foundry's upper version cap and all PF2e version constraints. Runtime accepts Foundry v13 and newer, using the existing v13 or v14+ API family. It checks required native vision APIs before installing and preserves native vision with a specific missing-API warning if necessary. The old exact-PF2e-version warning is removed. Foundry v13 is the minimum API generation used by this module; the verified field remains the reviewed 14.371 target, not a claim of testing future releases.

**453 automated tests pass**, including newer-build admission, missing-API checks and setup with a future PF2e version. Future compatibility depends on those APIs remaining available; live acceptance is separate.

## Previous version 1.5.0 — compact doors and exploration fixes

Door setup now has one **Door Stealth DC** input and three drop boxes: **Hazard**, **Keys** and **Lock**. Assignments appear as document links below each box. Generate Key remains available. Drops and removal apply immediately; Save applies only the edited Door Stealth DC. Bulk edits preserve unrelated values and removing one mixed assignment leaves other documents intact. Legacy unlinked traps/locks remain removable. [Door details](DOORS.md).

The interaction menu has themed icon rows and short action descriptions. Force Open always uses Lock DC, including doors with a saved legacy Force Open DC. Seek/Search reports list eligible secret doors and door hazards with colored degree, margin and success/failure, using the same roll and private GM report.

**Search** appears under **Perception** in PF2e HUD's Skills sidebar and calls the existing secret Search check. Avoid Notice now uses Sneak-style outcomes: success gives Undetected (preserving Unnoticed where applicable), failure Hidden, critical failure Observed, with sensory limits and independent GM overrides retained. Search updates reuse saved dice; changing another exploration activity does not reroll Search or Avoid Notice.

Supports **Foundry 13.351** and stable **14.359–14.371**, retaining the generation-specific native APIs. The manifest's verified field identifies the 14.371 API target; live acceptance on every build is not claimed. [14.371 release notes](https://foundryvtt.com/releases/14.371).

**452 automated tests and 12 browser DOM checks pass.** Live Foundry multiplayer/GPU testing remains pending. Reload all clients.

## Previous hotfix 1.4.3 — peeking at Hidden creatures and armed traps

The existing native Hidden-location outline now also checks the temporary peeking source. Known Hidden creatures appear inside its current visible cone and disappear when it turns away or ends; Undetected/Unnoticed creatures remain unrevealed. No extra senses or terrain vision are granted.

Opening an armed trapped door pauses and privately alerts the GM whether or not the trap was discovered. Discovery alone does not disable it. The party trap marker is smaller and overlaps the door icon's upper-right corner.

**447 regression tests pass**, including v13/v14 Hidden peek visibility, cone exit/cleanup, discovered armed trap alerts and disabled-trap suppression. These are automated fixtures; live Foundry multiplayer/GPU acceptance remains pending. Reload all clients.

## Previous hotfix 1.4.2 — door actions and trap detection

Peeking now constrains native visual detection to its current cone, including modes that normally ignore source angles. Its one Hide roll runs through the existing Stealth report/effect/per-observer system, completing before the view starts. Existing GM overrides remain in force until cleared.

Picking requires a usable native thieves' toolkit in inventory. Relocking resets progress, and a failed/critically failed pick can never unlock a lock from old completed progress. Force Open success gives a distinct broken-door icon and prevents closing or locking through either the menu or native controls until the GM repairs it.

Seek/Search tests the visible door face instead of points exactly on its blocking wall line, fixing missed door/trap discovery. Trap alerts no longer deduplicate separate openings forever on embedded walls without timestamps. Menu Open/Force Open also checks the undiscovered trap directly, pauses and sends the short linked-hazard GM alert once.

**445 regression tests pass**, including native angle-ignoring detection, Peek's full Stealth integration, toolkit requirements, relock/failure transitions, broken door controls/icons, wall-edge trap discovery, and repeated native/menu trap alerts. These are adapter/runtime fixtures; live Foundry multiplayer/GPU acceptance remains pending. Reload every client.

## Previous hotfix 1.4.1 — door controls and settings placement

Fixes the confirmed console error where libWrapper disabled the Alt-click door handler after it intentionally consumed a click. Door click handling, peeking's selected-door exclusion and cancellable PF2e checks now use the appropriate conditional-chain registration. Ordinary clicks continue to call the native handler.

The door mouse combination is now edited in **Configure Controls → Karses Wonderful Module**, alongside Real Time's existing keyboard shortcut. It retains the GM's saved world-wide value and is removed from Configure Settings. Also fixes the door-settings panel attaching to a native form's first input instead of the visible form.

**436 tests pass**, including repeated-click/failed-validation/ordinary-click chaining and peeking with libWrapper enabled. Eight browser DOM checks verify visible panels and settings persistence. Reload all clients after updating. Full live Foundry multiplayer/GPU acceptance remains pending. The log's separate Levels/routinglib and other-module deprecation warnings are not resolved by this hotfix.

## Previous 1.4.0 — doors, keys and traps

**Alt + left-click** a nearby native door control with one owned creature selected. Configure individual or selected doors for peeking, locks, keys, secret-door DCs and traps. Generate editable keys or assign existing items; inventory copies work without consuming keys. Native PF2e actions resolve picking, forcing and disabling a discovered trap.

Seek/Search already handles hearing, secret doors and trap discovery; redundant Listen and Inspect buttons were removed. Drop a hazard into wall configuration for quick trap setup. Discovered traps get a party-visible warning beside the native door icon. Opening an undiscovered trapped door pauses and sends the GM a short private alert with a clickable hazard link.

Peeking grants only the requesting client a temporary native 60-degree doorway view, with cached LOS and mouse updates capped at 20 Hz. Secret DCs/progress stay in a private journal. Ordinary door clicks remain native. An active GM must view the same scene.

**434 automated tests and ten real-browser configuration checks pass.** Live Foundry multiplayer/GPU acceptance remains pending. Hazard-specific prose requirements, damage/reactions, toolkit repairs and later reroll reconciliation remain GM-handled. [Door configuration and limits](DOORS.md).

Also fixes scent/hearing confusing native Open and Locked door values; soundproof doors affect hearing only. Feature boundaries and shared-service checks are recorded for future module extraction.

## Previous hotfix 1.3.5 — browser-safe Real Time startup

Restore the direct browser timer calls used by the supplied working time macro. The clock adapter had rebound Window.setInterval/clearInterval to a clock object, causing Illegal invocation in browsers. A failed timer installation also now resets the running state instead of leaving a phantom clock. Reload every client after updating.

407 automated tests pass, including a Window-receiver regression. A real browser check reproduced the old Illegal invocation and verified the patched clock starts, advances its callback, stops, and performs no advances after stop. The actual Foundry GM/world-time handoff still needs a live retest. Door interactions remain in development and are not included.

## Previous hotfix 1.3.4 — Real Time duplicate activation

Real Time now uses only the supported onChange control handler. Foundry v13/v14 called both that and the legacy onClick handler when both were registered, causing duplicate player requests and immediately undoing direct GM starts. Repeated control preparation also replaces the existing tool instead of adding duplicates. Reload every client. 405 tests pass, including native dual-callback dispatch and player approval/GM start/stop flow. The door feature is still in development and is not part of this hotfix.

## Previous hotfix 1.3.3 — Foundry v13 3D cover compatibility

Fixes the confirmed console error in 3D cover: Foundry v13 stores native wall edge types on polygon configuration while v14 stores them on the polygon instance. Both are now handled. Cover calculation no longer aborts on that v13 API path. The working native eye-height vision path is unchanged.

Also fixes stale/missing observer links crashing GM-review chat rendering, and registers only the supported native HTML chat hook to avoid duplicate deprecated-hook calls.

**405 tests pass**, including v13/v14 edge-table fixtures, hierarchical/exhaustive paths, solid/transparent walls, open doors and positive cover adjusting contextual AC before a roll. Reload all clients and repeat the attack; historical chat rolls keep their original AC/results. Runtime API inspected against the supplied error log; live attack acceptance remains pending.

## Previous hotfix 1.3.2 — native five-point vision at eye level

Restores the working native five-point rendering/detection pipeline. With 3D selected, the center and four wall-safe inset corner sources are simply raised to the configured eye height. No nine-point body cache gates token rendering, no scene-wide pair preparation runs during source initialization, and token movement does not run the body sampler. Native vision, lighting, condition filters, fog and animation remain in control.

Full-height nine-point-per-column geometry remains for attack cover and explicit Seek/Search checks. This is intentionally a simpler rendered view: native source/Wall Height sight is not the exhaustive full-body ray solver, and native roofs/level limitations remain. 2D remains available and unchanged.

**400 tests pass**, including 120 movement frames with all five sources retained and zero additional body-sampler work, and native detection methods left untouched. Reload every client after updating. Live Foundry/GPU verification remains pending.

## Previous hotfix 1.3.1 — superseded movement implementation

Fixed fractional/off-grid source positions and native center wall offsets failing to match the 3D cache, which could leave normally visible tokens rendered with the native Hidden outline. Five corner/center sources now remain active during movement. 3D stays in use throughout movement: native animation/source events update only affected pairs, batched wall queries replace per-ray queries, and unchanged pairs reuse their cache. No automatic switch to 2D and no cover calculation during movement. 2D remains selectable and remains the default.

**400 tests pass.** Reload every client. In 3D, compare stationary normal/invisible/Hidden targets, move observers and targets through walls/corners, and test fractional positions and low-wall elevations. Actual Hidden/Undetected states still apply; this fix does not erase valid Stealth or GM overrides. Live GPU/third-party acceptance remains pending.

## Update 1.3.0 — optional 3D vision and cover

Enable it under **Configure Settings → Module Settings → Karses Wonderful Module → Vision → Vision and cover geometry → 3D**, then reload every client. **2D remains the default.** Configure creature dimensions and eye height in Token/Prototype Token Configuration. Existing cover mappings migrate to percentage bands.

- Optional **Vision and cover geometry → 3D** under Vision settings; **2D remains default**.
- Creature-size dimensions, GM Token/Prototype Token overrides, five eye-height origins, and nine weighted samples per occupied full-height grid column. Shared column vertices are tested once with their original weights.
- Wall Height boundaries, native window/door inclusion and v14 surface collision. Native rendering/light/condition checks stay in place; rendering reads prepared 3D LOS instead of casting rays.
- Percentage cover bands in 20% increments, automatically migrated from the six old point settings. Adaptive order, exact visibility intervals, bounded collision caches and optional conservative hierarchy.
- Attack cover is separate from event-prepared ordinary sight. Seek/Search use early-out 3D sight; existing Hide/Sneak cover eligibility/bonuses retain their established 2D path.
- 3D samples, heights, weighted counts, hierarchy/interval metrics, ray/inclusion cache hits and timings are available in the existing GM debugger.

**397 automated tests pass**, including exhaustive sampling comparisons. See [3D behavior, benchmark and test instructions](GEOMETRY-3D.md) before testing. These are automated geometry/integration fixtures, not live Foundry/PF2e certification. Square and gridless scenes are supported; hex grids and cross-native-level body sight are not. Roofs retain native occlusion settings.


## Update 1.2.5 — Real Time, See the Unseen and window vision

**Real Time** is available to everyone in Token Controls, using the clockwork icon. The active GM starts it directly; a player's start request opens an approval popup for that GM. Press again to stop. World pause and encounter start stop it automatically. Assign a shortcut under **Configure Controls → Karses Wonderful Module → Real Time** (unassigned by default). Only the active GM advances world time; it does not resume automatically. Keep the old time macro stopped to avoid advancing time twice.

See the Unseen now supersedes obsolete invisibility-only sensory records when there is visual reach. Native rendering supplies its detection filter; attack options use Concealed. Valid Hide/Sneak, external Hidden/Undetected conditions, GM corrections and overrides remain authoritative.

Disappearance follows current Paizo errata: invisibility extends to all **precise** senses, while Seek remains possible. Applying it does not erase a successful earlier Seek or automatically defeat imprecise scent. A located creature can remain Hidden; use a valid Sneak to become Undetected. See [rules baseline](RULES.md).

Acceptance checks: request Real Time as a player, decline/accept as GM, then test stop by button, pause and encounter start. Confirm world time advances once per real second. With See the Unseen, test an invisible target in visual reach (native detection filter and Concealed/DC 5), then behind a solid wall and after a valid Sneak (no automatic revelation). Check GM overrides separately.

New GM world setting under **Vision → Single vision cone through proximity windows**, default on.

- The token center is the average of the five original sight origins. Keep its native proximity/reverse-proximity window view, including native attenuation, instead of adding separate offset window cones from each corner.
- Corner sources keep their native class, lighting/conditions and ordinary wall/open-door behavior. For threshold windows they use closed-wall geometry; only the center supplies the view through that window. No polygon interpolation or gap filling reveals blocked areas.
- Seek/Search retain the same policy when rebuilding sight geometry. Native roof-occlusion/fog rendering consumes the same polygons. Toggling the setting immediately rebuilds corner sources; disabling restores the old five-origin window views.

**372 automated tests pass**, including v13/v14 native-config fixtures and Seek cache invalidation. Reload clients once after installing, then compare a 10-foot proximity window with attenuation enabled. Live browser/GPU/third-party acceptance remains pending. Fog already explored stays explored. Multiple distinct windows can legitimately produce separate views.

See [PF2e rules baseline and explicit module options](RULES.md). Standard PF2e Seek is unchanged: Success changes Undetected to Hidden; Critical Success changes it to Observed. Success against an already Hidden target can reveal it as Observed. Optional 3D is available in 1.3.0.

## Previous update 1.2.4 — adjustable cover margin

GM setting: **Configure Settings → Module Settings → Karses Wonderful Module → Cover → Relaxed cover margin (%)**.

- **100%** keeps the previous automatic margin; **0%** removes the extra allowance; **200%** doubles it. Range 0–300%, with footprint safety limits.
- Changes apply immediately to new calculations. Press Stealth Management/Global Update to reassess saved checks; old attack cards are unchanged. No client reload is needed when changing this setting.
- Strict cover ignores it. Origins remain wall-safe, target samples stay inside footprints, and the five samples remain distinct even for tiny tokens.

**363 automated tests pass.** Reload clients once after installing 1.2.4 to load the new setting. The separate 3D solver does not use this 2D relaxed margin.

## Previous hotfix 1.2.3 — imprecise senses and override clarity

- A successful Hide behind valid cover remains Hidden against confirmed in-range imprecise scent; the sense cannot force Observed. No precautions-only review is needed for this known imprecise case.
- Without Foil Senses or the GM setting that assumes appropriate precautions, a confirmed applicable imprecise special sense keeps the creature's location known: Hidden instead of Undetected/Unnoticed. Out-of-range, blocked, vague and uncertain senses do not impose that automatic limit. Normal sight/hearing are not treated as unfoiled special senses.
- GM chat cards explicitly label active GM overrides and show the separate calculated state. An Observed override still wins until the GM clears it; successful rolls do not silently remove it.

**362 automated tests pass.** If a popup says **Calculated: hidden · Override: observed**, open the hiding creature's Stealth Management eye button and **Clear override** on that observer's row. This immediately applies Hidden without rerolling. Reload clients after updating; older chat cards are historical snapshots. Optional 3D is available in 1.3.0.

## Previous hotfix 1.2.2 — immediate Invisible appearance

- Repair missed native Invisible filter notifications after applying/removing a condition or spell effect, including in-memory grants from Invisibility/Disappearance.
- Refresh the existing native status-effect handler on every client after actor preparation. Linked tokens, expiry and mesh replacement are covered; duplicate notifications are coalesced.
- No custom filter, opacity edit, document write, new detection state or extra roll. Native PF2e rules-based-vision/status settings remain authoritative.

**358 automated tests pass.** Reload clients once to load this update, then test applying/removing Invisible without another reload. The token should immediately gain/lose its native translucent appearance when visible to that client. Live browser/GPU acceptance is still pending. 3D remains local and is not included.

## Previous hotfix 1.2.1 — special senses and invisibility

- Disappearance no longer removes precise scent's cached physical path. Seek can use indirect signs to find the creature as Hidden; the spell still prevents automatic precise-sense observation.
- Precise scent without geometric line of sight stays Hidden against an invisible target. Blinded observers retain their usable precise scent; visual blindness does not block air or the geometric path.
- Seek and state updates share range-aware See the Unseen detection, including native seeInvisibility modes. Explicit zero range is no longer treated as unlimited.
- Effect creation, expiry and removal reject stale scent entries immediately, without rebuilding an unchanged observer area. Scent remains active when the general special-sense review switch is off.
- Truesight recognizes Disappearance's effect even before its Invisible grant is prepared; counteract still needs GM resolution. Foil Senses supplies precautions and successful Stealth remains respected.

**354 automated tests pass.** Reload all clients after updating; use Seek/Update to refresh saved scene results. Live Foundry/third-party rendering still needs acceptance. Optional 3D was added in 1.3.0. See [scent rules and regression checks](SCENT.md).

## Update 1.2.0

- **Discovery stays discovered:** becoming Observed invalidates the old Stealth result against that observer. Regaining cover cannot bring it back; a new valid Stealth action is required. Other observers retain their own results.
- **Separate GM overrides:** automatic calculations continue beneath overrides. Clear override immediately uses the current calculation. Review corrections change the underlying record instead of creating a permanent override.
- **Compact GM reviews:** the bold **GM review required** label opens details, individual/bulk corrections and dismissal controls. Computable results apply immediately. Revision checks prevent an old review changing newer results; completed reviews are marked resolved.
- **Global Update fix:** calculate final states before writing/projecting native conditions, without restoring obsolete Hidden/Undetected afterward. Optional **Update scene stealth after creature movement** waits for completed movement/animations, combines overlapping moves and reuses saved checks. Loot/hazards/previews are excluded; default off.
- **Detection debugging and profiling:** optional GM-only local report with simultaneous causes, effective/calculated transitions, cover rays, sample points, cache hit rates and timings. Default off. Enable under Stealth & Detection, reload, then use the bug tool in Token Controls.

Update and reload all clients. See [detection behavior, testing and limitations](DETECTION.md). **343 automated tests pass**; live Foundry rendering and popup behavior still need in-world acceptance.

### Previous update 1.1.7

- **Actual v14 Seek/Search fix:** preserve the native polygon's Level object. The previous version overwrote it with a token level ID, causing native polygon construction to fail silently and leaving only 30-foot hearing. The polygon initializer on the user's server was inspected to confirm this API requirement. Geometry errors now log a diagnostic instead of being silently swallowed. New integration fixtures require the native Level object and verify that a 45-foot Hidden target becomes Observed on a successful visually capable check.
- **Vision first, senses only when useful:** if vision permits Observed, return immediately without auditing senses or preparing scent/hearing target areas for that creature. If vision is Concealed or cannot observe it, try other senses; a valid precise sense can improve visual concealment. This is a sensory capability decision; the one Seek roll still determines whether awareness improves.
- **One Avoid Notice effect:** reuse the adopted exploration marker as the tracking effect, preserving its speed rules and GM-only result display. Existing parallel markers are consolidated during the startup refresh without rolling. Removing an Avoid Notice effect deactivates that activity, removes its paired marker if present, and reveals the character. Search-effect deletion stops Search. Other selected activities stay unchanged. Encounter conversion retains the combat detection marker and removes the exploration speed rule.
- **Merged roof cutouts:** on builds exposing the native PolygonTree API, union the center and accepted corner polygons before drawing the roof mask. Use native hole-aware drawing, preserving blocked regions and the mask's color/elevation. Cached unions rebuild when sources update. The native center source, terrain rendering, window settings, and fog pipeline remain unchanged. Where the union API is unavailable, retain the previous native polygon drawing fallback. Actual window geometry can still produce legitimate angular boundaries; this does not fill arbitrary gaps or smooth through walls.

Update and reload all clients. Retest Seek and Search beyond 30 feet, Hidden → Observed on success with sight, and visually Concealed targets with precise scent. Test deleting the Avoid Notice effect while Scout/Search remain selected. For roofs, keep the tile in Vision occlusion and compare against blocked walls/windows. Native source inspection plus automated tests do not replace live browser/GPU acceptance.

### Previous update 1.1.6

- **Seek/Search visual candidates beyond hearing range:** build scene-wide native wall/window polygons once per action, instead of reusing a potentially distance-capped token polygon. A visible target at 45 feet is included independently of 30-foot hearing. Search Update builds current geometry without new dice. Strict Seek areas and the configured Search radius still apply. The extra calculation polygons are never installed as vision sources and do not reveal terrain or fog.
- **Roof Vision occlusion:** native roof masks also draw the accepted corner polygons in the same native style/elevation as their center source. This affects only native vision cutouts. A roof set to **Occlusion Mode: None stays opaque**. To see through a window beneath a roof, change that roof tile to **Vision** occlusion; leave its elevation above the building. Radial/Fade remain their configured modes. The adapter targets native v13/v14 polygon mask drawing; live GPU/third-party behavior still needs acceptance testing.
- **Exploration compatibility:** PF2e Automations **1.4.13** (also reviewed: 1.3.11) activity markers for Avoid Notice/Search are adopted by this module. New markers run the correctly tagged blind check once; duplicate markers do not reroll other activities. Existing markers are adopted on reload without rolling. Their names, speed rules and durations are preserved, and their original compendium reference is stored in this module's flags so the provider cannot delete/recreate them on every activity-list change. Only adopted markers for deselected activities are removed. Duplicate Scout effects from the same origin are rejected; different origins and unrelated effects remain native. Generic Stealth rolls remain generic; no blanket skill interception was added.
- **Clear GM overrides:** per-creature Clear override buttons and a Clear all GM overrides button in Stealth Management restore automatic states using the saved roll and current scene, without new dice. Clearing one preserves the other observers' states. Without a saved roll, clearing returns to ordinary native detection.

Live checks: reload all clients, Seek a visible target at 45 feet, repeat with Search using a sufficient configured Search radius, then try Search Update. Set the roof to Vision and compare center/corner window cutouts with the module enabled/disabled. Toggle Avoid Notice, then Search, then Scout in the character's Exploration tab: only the newly added activity should roll; Avoid Notice and Search should use Blind GM. Clear a single GM override and verify other overrides stay marked. Existing duplicate external effects are not mass-deleted by this update.

### Previous update 1.1.5

- Seek visual reach no longer calls native token detection or requests a native-reach review. It samples the target footprint against the center/corner sight polygons, retaining native window restrictions. A missing source can use a native sight polygon; Blinded and native scene levels remain respected. This geometric Seek policy removes the native illumination/range detector gate; ordinary token rendering and fog still use Foundry/PF2e's native visibility rules.
- Seek hearing uses a **30-foot shortest physical path**, including around walls. It shares scent's closed-door mode, per-door penalty, adjacent penalty exemption and wall override. Open doors pass. The shared settings remain in the Scent category. Hearing is imprecise and cannot improve detection beyond Hidden. This fixed distance and door policy are table automation rules, not a universal PF2e hearing range.
- Corner origins now also require a clear physical movement-wall connection to the token center. They cannot migrate across a window that permits sight but blocks movement. The center source and native window sight configuration remain unchanged.
- Removed the Five-point cover paragraph from new attack cards. Cover calculation, stored snapshots, native AC adjustments and tooltips remain.
- Verified stealth attack timing with regression tests. Hide preserves Off-Guard through a **Strike**. Casting a spell normally ends ordinary Hide before the action; invisibility that still keeps the caster Hidden can grant the benefit to a spell attack. Defensive abilities and See the Unseen remain respected. See [Hide](https://2e.aonprd.com/Actions.aspx?ID=2404) and [Hidden](https://2e.aonprd.com/Conditions.aspx?ID=79).

Reload all clients after updating. Make new rolls to test calculations; existing chat cards retain their results, but their legacy Five-point cover paragraphs are hidden. Live acceptance: test ordinary/proximity windows from both sides, tokens straddling a window, open/closed doors with all shared policies, 30-foot hearing boundaries, a Strike from Hide, a spell attack from ordinary Hide, and invisible spell attacks against normal/See the Unseen/Blind-Fight observers. Automated tests do not certify live rendering or every third-party module.

### Previous hotfix 1.1.4

Explicit Seek can reveal a previously GM-set detection state; passive scent still preserves overrides. Confirmed sight no longer requests review for general Perception notes, empty adjustment entries or disabled target modifiers. Genuine advisory cases display the reason and apply a calculable result when automatic application is enabled. Separate Seek rolls progress Undetected → Hidden → Observed on successes, or Undetected → Observed on a critical success with precise reach. Search Update still reuses its initial state to avoid repeated promotion.

### Previous hotfix 1.1.3

Seek now supplies native point.elevation in its visibility samples. Confirmed sight resolves visible targets without requiring uncertain secondary scent data; unlimited ranges still use native collision and visibility checks.

### Previous hotfix 1.1.2

Seek hearing and echolocation now use v14 edge-direction collision options without accessing deprecated wall-direction APIs. Foundry v13 retains its native wall-direction options.

### Previous hotfix 1.1.1

Fixed deprecated CanvasVisibilityTest elevation access during footprint visibility refresh, including the global Stealth Update path. Uses point.elevation and avoids invoking legacy accessors when copying tests. Existing native height/level samples and per-point caches are preserved.

## Features introduced in 1.1.0

- **Wall-aware scent:** cached paths around walls, closed-door blocking or configurable penalties, adjacent-door penalty exemptions, and per-wall overrides. Seek always checks supported scent; optional movement detection defaults off. Foil Senses precautions, successful Stealth and GM overrides remain respected. Scent never reveals terrain or explores fog.
- **Compact Stealth Management:** scrollable creature list, current special senses, and amber labels for GM overrides. The GM-only token control uses the eye icon with the tooltip **Stealth Managment**.
- **Organized world settings:** Vision, Cover, Stealth & Detection, Seek & Search, Scent, and Spells & Flat Checks.
- **Relaxed Cover and Relaxed Seek default for unset settings.** Previously saved world choices are preserved.

See [Scent setup, testing and limitations](SCENT.md). Distances round down to 5 feet without snapping tokens. Scent uses a square-grid path approximation, including an internal lattice on gridless scenes; hex grids and vertical airflow are unsupported.

**Validation:** 320 automated tests pass. A synthetic wall-aware benchmark reduced 400 repeated searches to 4 (about 485 ms to 8 ms); this is not a live Foundry performance guarantee. Targets remain **Foundry VTT 13.351 / PF2e 7.12.2** and **Foundry VTT 14.370 / PF2e 8.7.1**. Independent live acceptance for this update remains outstanding; the manifest's verified field identifies the API target.

The module ID and installation manifest remain unchanged, so existing worlds update normally. Source history and development instructions: [VERSION-CONTROL.md](VERSION-CONTROL.md).

## Install

1. In Foundry Setup, select **Add-on Modules → Install Module**.
2. Paste this **Manifest URL** and click Install:

   ```text
   https://raw.githubusercontent.com/AlexSerbul/KarsesWonderousModule/main/module.json
   ```

3. Open your world and enable **Karses Wonderful Module** in Manage Modules.
4. The GM opens **Game Settings → Configure Settings → Module Settings → Karses Wonderful Module** and configures the grouped world settings. Vision and cover default on; automatic scent checks after movement default off. No player-specific configuration is needed.

**Updating:** return to Setup → Add-on Modules → Check for Updates, install 1.1.7, then reload all connected clients. If GitHub temporarily serves an older manifest, wait a few minutes and retry.

Foundry can check for subsequent releases using the manifest URL. Only advance the main-branch manifest after its referenced release assets have been uploaded. This module is not yet listed in Foundry's searchable package directory. As an alternative, download the release ZIP and extract it under `Data/modules`, preserving `multi-point-token-vision/module.json`, then restart Foundry.

**Upgrading from 0.1.1 on Foundry v13:** return to Setup → Add-on Modules and update Karses Wonderful Module to **0.1.2 or newer**. If the update is not offered, use Install Module with the same manifest URL again. Then relaunch your world and find **Karses Wonderful Module** in Manage Modules. Versions 0.1.0–0.1.1 were restricted to v14 and PF2e 8.7.1, so they cannot be enabled in a v13/PF2e 7 world.

## GM world settings

All controls are **world settings**, editable and displayed only to GMs. Every player uses the same values; there are no per-player/browser overrides.

- **Enable five-point vision:** toggles the center/corner vision extension for everyone. Default on. Turning it off removes corner sources and refreshes native vision on connected clients; previously explored fog remains explored.
- **Enable cover calculations:** toggles attack-only cover calculations for everyone. Default on. Disabling it stops new cover calculations, AC adjustments and notes; existing chat snapshots remain unchanged.
- **Cover calculation mode:** choose **Strict cover** (preserves the previous calculation) or **Relaxed cover** (default; adds a small footprint sampling margin for wall-edge grazing). Applies world-wide to new attacks, with no reload required for a mode change.
- **Apply calculated cover to attack AC:** default on. Disable for world-wide report-only cover while keeping the point-count report enabled.
- **Cover at 5, 4, 3, 2, 1 and 0 visible target points:** six independent dropdowns. Each offers No cover (+0), Lesser cover (+1), Standard cover (+2), Greater cover (+4) or Blocked line of sight. Defaults are 5/4 none, 3 lesser, 2 standard, 1 greater, 0 blocked. The count is the maximum seen from a single safe attacker corner; custom rules do not combine different origins.

The Stealth settings control enabling the feature, automatically applying computed results with advisory warnings, observer-specific cover bonuses, the Stealth cover category for completely blocked sight, special-sense review, off-guard, native-condition integration, and the effect/GM result display. They default on, with completely blocked sight treated as greater cover. Stealth geometry uses the existing strict/relaxed mode and point table even if attack-cover automation is disabled. The earlier general flat-check roller remains removed. The separate targeting-reduction setting described below now handles supported native attacks.

## Take Cover and Mirror Image

**Apply targeting flat-check reductions** is a new GM-only world setting, default on. It covers native targeted attacks throughout the world, including attacks without Mirror Image. Blind-Fight waives Concealed checks and reduces Hidden to DC 5 without granting vision. Other reviewed benefits include Keen Eyes, Whisper Elf, Liminal Fetchling, Sure Strike, Starlit Eyes, Superior Sight and confirmed active item/action effects. Benefits do not stack; ranges, active effects and prerequisites matter. The adapter supports your PF2e Automations 1.3.11 without duplicate visibility rolls, and leaves its unrelated pre-create work intact. Unknown providers/versions retain their existing checks.

**Blinded** now blocks sight and see-invisibility corner tests, with hearing and other senses checked for range/path and precision. It does not create concealment against an available precise nonvisual sense. Contextual stealth/Seek Perception results remove an inapplicable native Blinded penalty only from an actual modifier breakdown, retaining other status penalties and the original die. Removing Blinded refreshes awareness without another roll.

See [the flat-check audit and acceptance tests](FLAT-CHECK-AUDIT.md) for the exact rule table, the PF2e 7/8 Starlit Eyes difference, GM-confirmed environmental/scent requirements, and boundaries. Persistent-damage recovery, other non-targeting checks, non-attack spells, reactions and opt-in fortune activations are not replaced by an attack rule table.

**Automate Take Cover** (GM world setting, default on) preserves PF2e's existing Cover selection dialog and native effect. Use the Take Cover action; a manually dragged Cover effect is not automatically marked as Take Cover. The selected effect remains the fallback for native Reflex saves against area effects and other checks the module does not calculate.

For calculated attacks and Hide/Sneak, existing standard cover improves to greater (+4); greater stays greater. Prone Take Cover supplies greater cover against ranged attacks. Selecting standard/greater in the native dialog confirms a nearby feature when geometry alone supplies no/lesser cover; this grants standard cover in that case. Lesser cover alone does not satisfy Take Cover. The GM adjudicates nearby features, applicability and special abilities. The selected fallback is replaced in contextual attack AC, without stacking it with calculated cover or independent circumstance bonuses. Remove the effect to end it freely; movement out of the space, an attack, or unconsciousness also ends module-marked Take Cover. Movement only ends the effect; it never recalculates geometry. Untagged manual Cover effects remain unchanged.

**Automate Mirror Image attacks** (GM world setting, default on) uses the existing native Mirror Image counter effect. It does not cast the spell or add another copy. A targeted PF2e attack rolls the native spell's chance die: three images = 1d4 (1 hits the creature), two = 1d6 (1–2), one = 1d6 (1–3). An image intercepts a normal hit; an intercepted critical becomes a normal hit. An ordinary failure destroys an image with no further effect; critical failure destroys none. The final image's destruction removes the effect. The attack card states what happened and a separate native dice card shows the chance roll with the attack's whisper/blind recipients. Changed results show the colored original crossed out, followed by the colored replacement and original numeric margin (green Critical Hit → blue Hit; blue Hit → red Miss). The dice card uses Automations-style compact output: a heading, creature-hit range, roll number and green IMAGE HIT or red CREATURE HIT result. Formula controls, duplicate attack transitions, target footer and long banners are omitted. Older 0.10.1 chance cards also display compactly. Counter changes are serialized through the active GM so simultaneous attacks do not consume the same image count. No image chance is rolled on misses.

**Mirror Image limits:** requires an active GM and origin/target scene tokens. Blinded/no-vision attackers ignore the visual images. Other nonvisual targeting, illusion immunity and counteracting/disbelieving illusions need GM adjudication. With the targeting-reduction setting enabled, supported attacks resolve their reduced targeting flat check before Mirror Image. The Automations 1.3.11 adapter prevents a second visibility check. With the setting disabled, the existing Automations **1.3.11** attack/all flat check resolves first. A failed native flat check changes the attack to a miss and skips Mirror Image without consuming an image. Success (or an exemption supplied by that module) proceeds to Mirror Image. Both paths use the same attack context, without guessing from nearby chat messages, adding duplicate flat rolls, or changing other modules' world settings. Unknown providers/versions still receive a manual-resolution warning. Rerolls are manual: correct the image counter/outcome if the kept attack changes; the module never consumes another image automatically. Redirected attacks suppress native damage buttons. While the native flat check/Mirror Image sequence is pending, the attack has no published success degree or damage cue; the original Check callback waits for the final result. Other modules must respect the `mirrorPending` and `mirrorImage.blocked` flags. Modules that act only on first message creation may need a manual damage/action follow-up after resolution; these integrations have not been live tested. Disable this automation if another module handles Mirror Image.

**Exploration activity isolation:** selecting or adding an activity never causes this module to reroll previously active activities or apply Scout. Search checks run only from an explicit roll; Updates reuse saved results. Removing Search marks its saved session inactive. Other modules' activity-toggle hooks remain outside this module's control.

### Test the new automation

1. With this module enabled, use Take Cover behind standard cover. Keep the native dialog and choose a level; attack the character and roll Hide. Confirm calculated cover is greater, without stacking; native Reflex fallback remains available. Move or attack with that character and confirm only its Take Cover effect ends. Compare prone ranged/melee attacks and an untagged manually applied Cover effect.
2. Apply PF2e's native Mirror Image effect to a target and attack with that target selected. Check the chance card, remaining counter and attack outcome for real hits/image hits, criticals, failures and critical failures. Verify deletion at zero images. Test a player attacking a GM-owned NPC with an active GM, and two simultaneous attacks. Test a blind attack's recipient privacy. With PF2e Automations 1.3.11 enabled in attack/all mode, test Hidden and Concealed attacks with both flat-check failure and success: failure must produce no Mirror Image roll/counter loss, and success must continue to Mirror Image. Check that the final attack shows the crossed-out original, colored result and unchanged by +n margin, while the chance card has only its compact result. Other flat-check providers/versions must show the manual-resolution warning and preserve the counter.
3. Activate Search, then a second exploration activity such as Scout. Confirm no new roll or duplicate Scout bonus appears from this module. Explicitly roll Search, then use Update: it must reuse its die. Remove Search and confirm its saved session stops updating.

253 automated tests pass, including ordered native hidden/concealed flat-check success/failure, colored result markup, activity isolation, native Take Cover flow/lifecycle, non-stacking contextual AC, Mirror Image probabilities, counter changes, concurrent requests and pre-publication degree changes. These are automated fixtures; live Foundry v13/v14 scenes and cross-module damage automation still need table testing.

References: native PF2e [Take Cover](https://github.com/foundryvtt/pf2e/blob/pf2e-8.7.1/packs/pf2e/actions/basic/take-cover.json), [Cover effect](https://github.com/foundryvtt/pf2e/blob/pf2e-8.7.1/packs/pf2e/other-effects/effect-cover.json), [Mirror Image](https://github.com/foundryvtt/pf2e/blob/pf2e-8.7.1/packs/pf2e/spells/spells/rank-2/mirror-image.json), [native Mirror Image counter](https://github.com/foundryvtt/pf2e/blob/pf2e-8.7.1/packs/pf2e/spell-effects/spell-effect-mirror-image.json), and Foundry's [module/socket manifest documentation](https://foundryvtt.com/article/module-development/). Corresponding 7.12.2 effect/spell sources and CheckRoll implementations were also reviewed.

Flat-check integration source: [PF2e Automations 1.3.11 native Flat hooks](https://github.com/reyzor1991/pf2e-automations/blob/1.3.11/src/hooks/flat.ts). This version writes `flags.pf2e.flatCheck.result = "fail"` synchronously in its pre-create attack handler; a success/exemption leaves that flag unset. Workbench 6.28.0 and Toolbelt 3.27.0 sources were also inspected; they are not the producer of the pictured card.

## Hide, Sneak, and Avoid Notice

Use the PF2e **Hide**, **Sneak**, or **Avoid Notice** action with the character's scene token selected. A generic Stealth skill roll is not interpreted as one of these actions. All three default to Blind GM in the native roll dialog and keep their created rolls and reports blind. **Move first, then roll Sneak. No movement is tracked:** the endpoint is checked, and legal movement, the starting detection state remaining applicable, and maintained cover are assumed. The GM adjudicates the path, Speed, terrain, and movement feats.

**Avoid Notice** uses Sneak-style per-observer degrees with **no cover calculation, cover requirement, or automatic cover-bonus adjustment** during the exploration assessment. Success gives Undetected (preserving existing Unnoticed), failure gives Hidden and critical failure gives Observed, including applicable invisible exceptions. Confirmed special senses can still limit the outcome unless precautions or Foil Senses apply. It uses the native roll total against each Perception DC and preserves independent GM overrides. Appropriate travel precautions and endpoint exposure remain subject to the existing scene updates and GM adjudication.

When the token is added to an active encounter, or an encounter containing it becomes active/starts, its Avoid Notice tracking effect changes **in place** to combat Stealth. The **GM-only display** identifies Hidden, Undetected, Unnoticed, Observed, or mixed detection, while the stored/player-facing name stays simply **Stealth**. It reuses the last saved results and GM overrides, preserving the report/result reference. **No new dice, cover checks, or DC comparisons occur on encounter entry.** Updating in place prevents an unintended Reveal. Native condition projection and per-attack condition data retain the existing per-observer rules. Removing the replacement effect still ends stealth. New/untracked observers need GM adjudication. This does not select the native exploration activity for you or roll/change initiative; use the explicit Avoid Notice check. Rolling it while already in an active encounter immediately uses the combat effect.

An active GM must have the scene open. One secret roll is compared with the contextual Perception DC of **every other creature token on that scene**, including allies and creatures the player cannot see. **Hide, Sneak, and Avoid Notice use one blind card each:** the module replaces the original roll's single-target flavor with its compact per-creature summary, preserving the native action heading, trait/modifier tags, outcome/feature notes, original evaluated dice, formula, result, speaker, and PF2e flags. The installed action description is available in an expandable **Action description** section when it can be loaded. The native dice display remains at the bottom; no second report message or extra roll is created.

Each creature has **Target: creature (Perception DC)** and **Result: degree by margin — detection state**, like the native Sneak summary. Hover the name to highlight its token. Results use the saved degree (including natural-die adjustments); ineligible actions are identified, and advisory rows retain their numeric outcome and application status. Chat has no override dropdowns, Reveal button, cover breakdown, or management instructions. Older separate reports are reformatted when displayed, but historical duplicate cards are not deleted or merged. The eye-icon popup keeps the detailed management form.

The roll result is displayed **on the applied Stealth effect**, in the native effects panel, actor effect list, and effect sheet, only for GMs. There is no text above the token. This is a display-only addition: no secret number is saved into the publicly readable effect fields or detection flags. Its source GM report must still be available in chat. **Removing the Stealth effect ends the session and reveals the character**, clearing module-owned native conditions. An invisible character retains the independent benefits of invisibility, and the removed Stealth marker does not reappear. An automatic marker update/removal due to a display setting does not end the session.

**Every new Hide, Sneak, or Avoid Notice check creates/keeps the tracking marker, including when every creature observes the PC or the result needs GM review.** Its presence and neutral player-facing name do not announce failure. An all-observed marker grants no unseen state, native Hidden condition, or stealth off-guard. Setting the last observer to observed does not remove the marker; explicit Reveal, effect removal, or the character's attack ends the tracking session consistently for success and failure. Native conditions still have their normal Foundry visibility and apply only under the consensus rules below.

The module tracks detection **per token and per observer**. Observed means visible; hidden means the observer knows the square but cannot see the character clearly; undetected means the location is unknown; unnoticed additionally means the observer is unaware of the character. A successful Hide makes an observed character hidden, preserving an existing more concealed state. Sneak requires a hidden/undetected start: success makes the character undetected, failure hidden, and critical failure observed, with the invisible-character exception. Success never invents unnoticed awareness.

Standard/greater cover is both an eligibility requirement and a +2/+4 **circumstance bonus** to Stealth. Lesser cover alone does not qualify. Concealed or invisible characters and characters with Legendary Sneak or Very, Very Sneaky can qualify without geometric cover. Cover bonuses replace, rather than stack with, applicable circumstance benefits. Hide retains a native greater Cover/Take Cover benefit when geometric cover qualifies; Sneak drops the Take Cover increase and uses endpoint geometric cover. Native Cover without geometric support is flagged for GM review, since the module cannot infer whom that manual effect applies against.

Only explicit Concealed/Invisible conditions are recognized automatically: lighting, foliage, and directional concealment are not inferred. Camouflage without cover flags terrain for GM attention. Foil Senses supplies precautions rather than an automatic success; in-range scent can use the check with those precautions. Other special senses, including uncertain tremorsense applicability and Truesight/True Perception counteraction, notify the GM. Vague senses do not pinpoint location; their awareness implications remain a GM decision. Target-dependent Stealth modifiers, degree adjustments, and incapacitated observers also request review. Computable outcomes now apply automatically with a GM-attention notice. They retain the previous state only in report-only mode or when essential inputs prevent calculation.

Right-click a token as GM and click the **eye icon** (hover: **Stealth Managment**) to open a **standalone GM popup**, without posting or finding a chat message. The per-creature override dropdowns, review details, and Reveal control now live exclusively here. It reads **current live states**, even when an old report shows a different saved result. The last check's total/DC are included where available; opening the popup does not roll or calculate cover. Changes apply immediately, and an open popup refreshes on state-flag updates. Use it to establish starting awareness (including unnoticed), resolve a review, or adjudicate Seek and other events. **Reveal character** has the same effect as removing the Stealth marker. Manually applied conditions remain independent and are never removed by module cleanup.

**Update** in that popup takes the character's latest available explicit Hide/Sneak/Avoid Notice roll and rechecks it against every creature on the **currently viewed scene**, without rolling dice. Hide/Sneak re-evaluate current cover; Avoid Notice still skips cover. Update replaces overrides when automatic application is enabled; unresolved/report-only results preserve current states for GM review. For known observers, it uses the original pre-check awareness rather than treating the earlier successful result as a new starting state. New observers default to observed unless independent conditions establish otherwise.

For a **linked PC** moving between scenes, open its current token's eye-icon popup and press Update. The module reuses the latest actor roll, transfers one tracking marker, ends the previous token's tracked session, and stores the current-scene assessment for the popup. If a popup from the old scene remains open, Update can retarget it to the unique matching linked token (or the single controlled matching token) on the current scene. Ambiguous/unlinked copies are not guessed. Original chat results remain a historical snapshot; current-scene updates live in the popup and create no additional chat message. A saved roll must still be available in chat. No number is stored in the actor's cross-scene reference flag.

Native dice rerolls retain their evaluated dice and tags. Their previous per-creature summary is removed to avoid showing stale results; use **Update** to resolve the latest kept reroll and refresh detection. Rerolls are not automatically applied to observer states before that GM action.

On a targeted **Strike**, a target that has not detected the attacker receives a local, non-stacking -2 circumstance AC penalty. The native `target:condition:off-guard` option is added for that Strike; damage automation must carry the attack's options forward. Blind-Fight prevents hidden-based off-guard, and Deny Advantage protects against equal/lower-level attackers. Off-guard immunity suppresses the module penalty; the GM adjudicates conditional immunity exceptions. After the attack, the module reveals the attacker to its tracked observers. Non-Strike attack rolls receive no module stealth off-guard. Other actions, speech, loss of cover, Seek, and condition expiry are **GM-controlled**, using the report controls; the module does not watch movement or infer unrolled actions.

**This module does not roll flat checks.** With **Supply native stealth conditions to other automation** enabled, it adds actual native Hidden or Undetected condition items when every observer agrees on that state. Unnoticed agreement adds native Unnoticed and Undetected, since unnoticed also means undetected. If observers disagree, the module removes only its own actor-wide projection and supplies the particular attack's native `target:condition:hidden`, `undetected`, or `unnoticed` options instead. A creature that noticed the PC therefore does not inherit another creature's Hidden result. Linked copies of the same actor must also agree across their scenes; an untracked copy prevents a global projection. This avoids applying one token's global condition to another token with different detection.

**PF2e Flat Check 3.2.0 on v13 and 4.0.0 on v14** read those per-attack options as well as native condition items and can produce their normal **Target is Hidden** cards. Their actual public condition readers were tested against observed/hidden/undetected/unnoticed options. Earlier versions and modules that read only global condition items cannot resolve mixed observer states; update those integrations or adjudicate those cases manually. Blind-Fight's effective adjacency state is supplied. When this external provider is active, it retains ownership of DC adjustments, dice, messages, secrecy, rerolls, and damage behavior; the new targeting-reduction adapter specifically targets Automations 1.3.11 instead. Toolbelt and Workbench may cooperate with that separate module; their presence alone is not a standalone flat-check integration. Save-only spells/custom workflows bypassing native attack rolls receive no module per-attack options.

These states are exposed through the module API (`detectionState`, GM-only `setDetection`, `manageDetection`, `reveal`) for integrations. No compatibility with arbitrary relative-condition consumers is implied.

### Hidden outlines and advisory updates (0.9.2)

The visibility extension explicitly runs enabled native special-sense evaluators against the target footprint from the active center and checked corner origins, then uses the native evaluator's filter. It also renders the **known location of a Hidden creature** using PF2e's native outline when the observer's native sight reaches an exposed footprint point. This location-outline path does not require a visible center or hearing, does not make the creature Observed, and does not add a vision/fog source. Native visual walls, range, lighting, active-source selection, and GM-hidden token protection still apply. Undetected/Unnoticed creatures are excluded from this known-Hidden path; ordinary full sight from another active observer has priority.

**GM review is now advisory.** With **Apply calculated detection results automatically** enabled, a computable outcome applies immediately even if sense precautions, situational modifiers, or physical prerequisites need GM attention. The card and management popup say **Applied; GM attention suggested**, keeping total/DC/degree and the reasons. This removes the confirmation step; an active GM client is still needed to write scene-wide states under Foundry's document permissions. Report-only mode remains available. A missing essential input, such as a DC, cannot yield a computed outcome and retains current awareness.

**Invisibility transition:** if a character becomes Undetected by Sneaking while Invisible, then loses that spell effect and stands in clear view with no qualifying cover, concealment, or feat, **Update** must return the character to Observed for those observers. Both the individual Update and GM scene update are tested, with and without advisory sense warnings; no new die is rolled and stale module-owned native conditions are removed. Independent Invisible sources or other legitimate stealth prerequisites still apply.

**Retest after updating and reloading every client:** move the Hidden target until its center is behind the wall but one inset point is in sight, and check the native outline. Confirm that closing the opening blocks the outline and that Undetected/Unnoticed stay excluded until detection improves. Then test Invisible → Sneak → remove the Invisibility spell effect → Update in open view, and confirm Observed. Repeat with an advisory special sense and verify the computed outcome applies while the warning remains. The automated checks exercise both supported generations' API fixtures; live scene rendering remains unverified.

### Corner detection fix (0.9.1)

Seek now tests a Medium target's center and actual inset corners for sensory reach; burst membership still uses its separate native grid-distance samples. A target previously marked Observed/Concealed also gets a report row when reachable, instead of being silently skipped.

The native fallback visibility checks now receive the same target footprint as the sight-first path. This allows a Hidden creature's native imprecise outline at an exposed corner without treating it as Observed. Native sense availability, walls, range, illumination, height/level context, and filters still decide visibility. An entirely blocked target is not revealed; Undetected and Unnoticed remain undisplayed until awareness improves. No unchecked observer origins are added.

**Retest the reported scene:** update the module and reload every client. Place the PC and Draugr at the same wall corner, ensure the PC's native detection modes/senses are enabled, and set Draugr to Hidden relative to the PC. Check the native outline at the exposed corner. Then set it Undetected, place/roll Seek as appropriate for your mode, and confirm the Draugr has a result row and success improves it to Hidden (critical success can improve it further where senses allow). Close the wall gap and confirm the physical wall/sense checks still reject visibility. Confirm the magnifying-glass token-menu button is gone while GM Stealth Managment and Token Controls → Update Stealth System remain.

The automated tests cover these paths using native API fixtures for both target generations; this release does not claim live Foundry rendering verification.

### Special senses, Seek, and Search (0.9.0)

**Special senses:** use native prepared Perception senses (including Sense-rule effects), preserving their precision and listed range. Native token-to-token distance includes creature footprint and elevation. A finite range includes its boundary; an out-of-range sense does not block an otherwise valid check. Missing range/distance is flagged rather than treated as unlimited reach. Chat shows distance/range evidence, and a pending review still shows the check total, DC, margin, and provisional degree. Computed outcomes apply automatically even when warnings are present; missing essential inputs and report-only mode retain current awareness.

Foil Senses supplies appropriate precautions for explicit Hide/Sneak/Avoid Notice checks; it is not automatic success or immunity to detection. Legendary Sneak and Very, Very Sneaky waive cover/concealment requirements; they do not also grant Foil Senses or waive Sneak's starting-awareness requirement. Legendary Sneak does not add background rolls or movement tracking. Camouflage and Terrain Stalker still need GM terrain/movement adjudication. Native modifiers are retained; a Blinded observer with another precise sense is flagged when the native Perception penalty may be inappropriate.

The GM world settings **Precautions against special senses** and **Special-sense environmental requirements** default to advisory GM notices. The first can assume declared precautions without Foil Senses. The second can assume physical prerequisites (such as shared surfaces/movement for tremorsense or shared water for wavesense). Neither setting resolves unknown range/acuity, custom senses, or Truesight counteracts. Ordinary scent can be countered by an active Negate Aroma effect; merely owning the spell does not count. Echolocation respects Deafened and native sound occlusion. Lifesense uses the native living/undead/construct classification. Wind/aroma changes, unusual surfaces, alternate attributes, silence interactions, unstructured NPC sense descriptions, and other situational exceptions remain GM decisions.

**Disappearance:** casting with exactly one target automatically creates a 10-minute effect tied to native Invisible. It persists through attacks and suppresses observation by all precise senses, rather than making all detection impossible. Seek can detect indirect signs and make the creature Hidden; See the Unseen remains the visual exception to Invisible, and Truesight requires a GM counteract ruling. The GM can set an observer's state in Stealth Managment after resolving a counteract; that deliberate visibility ruling expires when the relevant invisibility/sense context changes. Removing the spell effect removes its own native grant, preserving independent sources.

**Seek:** roll the native Seek action with the seeker token on the open scene and an active GM. One blind Perception roll is compared against each eligible creature's **native Stealth DC**, not its last Stealth roll. Success improves Undetected/Unnoticed to Hidden, or Hidden to Observed; critical success can improve directly to Observed. Invisibility, Disappearance, concealment, and the precision of available senses cap the result. Vague senses can at most locate a presence as Undetected. Queries test locations independently of a target's Hidden state, without forcing native token visibility or bypassing walls. Seek uses the geometric visual and 30-foot path hearing policy described above; unavailable native detector reach no longer creates a blanket review. Genuine unsupported special senses can still request advisory review.

**Strict Seek** asks the player to place a burst before the roll. Right-click/Escape cancels without rolling. Foundry v13 uses the native PF2e template preview and removes the temporary template after confirmation; v14 uses a temporary native Region. **Seek burst radius** defaults to **30 feet** (60 feet across), per this module's requested table rule. The native action normally leaves the area to the GM and usually uses an area no more than 30 feet across, so adjust the radius for your table. Native grid distance and footprint samples determine area membership. **Relaxed Seek** (default for unset settings) skips placement and considers creatures throughout the scene wherever vision/hearing or other senses can reach. The GM determines far-distance penalties and action costs.

**Search exploration:** use **Roll Search** on its posted owned Search activity card. The magnifying-glass token-HUD button was removed in 0.9.1. It rolls native Perception blind to the GM, without a Seek placement prompt, within **Search exploration radius** (default 30 feet) around the character. **Update Search** on the GM card reuses the latest saved/kept check at the current position/scene. Updates retain the original awareness baseline so repeating Update cannot turn one success into two successes; a recheck never makes known creatures harder to detect. Changing the native exploration activities to stop Searching disables its automatic inclusion in scene updates. Speed, Expeditious Search, thoroughness, hazards, secret doors, and objects are handled by the GM. There are no movement/time-triggered Search rolls.

**GM scene update:** Token Controls → **Update Stealth System** rechecks active tracked stealth using saved checks, refreshes sensing/native-condition consensus, and updates active saved Search checks on the current scene. It never creates a die roll. GM overrides and later Seek discoveries are preserved so an old Hide cannot undo them. Use the individual Stealth Managment Update if you intend to replace overrides. Revealed/ended stealth is not restarted. Ambiguous linked copies are skipped with a notice; update those individually. The Stealth Managment eye button, scene update tool, native-state edits, and Search Update controls are GM-only. Players can roll Search for tokens they own.

After a native Seek/Search reroll, use the GM card's Update control to apply the kept result; stale per-creature summaries are stripped from its flavor. Original native dice remain unchanged. Tracked awareness, all unknown sensory prerequisites, and native lighting/third-party elevation behavior should be verified in your campaign before enabling automatic application.

**Test this release:**

1. In both supported Foundry/PF2e combinations, check scent at 29/30/31 feet, with each acuity, with and without Foil Senses, and with active Negate Aroma. Confirm out-of-range senses never demand precautions. Test tremorsense with default review and the GM physical-prerequisite setting; keep Truesight pending until adjudicated.
2. Roll a check needing review. Confirm its blind GM row still shows total/DC, margin, numeric degree, current state, and distance/range evidence. Confirm players cannot open Stealth Managment or use the scene update tool/API.
3. Cast Disappearance at ranks 8 and 10 on another targeted token. Confirm its tied Invisible condition, 10-minute duration, persistence through attacks, suppression of precise scent/echolocation, indirect Seek limited to Hidden, and See the Unseen's visual exception. Remove/expire the effect and verify independent invisibility remains.
4. Test Strict Seek placement, configured radius, cancellation, walls, large tokens partly in the area, hearing occlusion, other scene levels, and native lighting. Test Relaxed Seek with finite special-sense ranges. Confirm one blind native card and the correct success/critical-success state only for the seeker.
5. Roll Search, move, then Update. Confirm the original die is reused, current area/DCs are checked, and repeated updates do not improve Hidden to Observed again. Repeat across scenes with a linked character, with a kept native reroll, and after stopping the exploration activity. The GM handles doors/hazards manually.
6. Use the GM scene update with multiple characters, an all-failed stealth marker, a later successful Seek, a GM override, and an explicitly Revealed character. Confirm no new dice, no undone discoveries, no restart of ended stealth, and current native conditions. Test ambiguous linked copies individually.

These are automated fixture-tested paths; native UI placement/rendering and third-party integrations still require live tests. Existing external PF2e Flat Check limitations below remain in effect.

References: native PF2e [senses/precision definitions](https://github.com/foundryvtt/pf2e/blob/pf2e-8.7.1/src/module/actor/creature/values.ts), [Foil Senses](https://github.com/foundryvtt/pf2e/blob/pf2e-8.7.1/packs/pf2e/feats/skill/level-7/foil-senses.json), [Legendary Sneak](https://github.com/foundryvtt/pf2e/blob/pf2e-8.7.1/packs/pf2e/feats/skill/level-15/legendary-sneak.json), [Seek](https://github.com/foundryvtt/pf2e/blob/pf2e-8.7.1/packs/pf2e/actions/basic/seek.json), [Search](https://github.com/foundryvtt/pf2e/blob/pf2e-8.7.1/packs/pf2e/actions/exploration/search.json), and [Disappearance](https://github.com/foundryvtt/pf2e/blob/pf2e-8.7.1/packs/pf2e/spells/spells/rank-8/disappearance.json). Corresponding 7.12.2 sources were also reviewed. Placement APIs: [v13 PF2e template layer](https://github.com/foundryvtt/pf2e/blob/pf2e-7.12.2/src/module/canvas/layer/template.ts) and [v14 RegionLayer](https://foundryvtt.com/api/v14/classes/foundry.canvas.layers.RegionLayer.html).

### Invisibility automation

Target exactly **one creature before casting Invisibility**. The native PF2e spell card automatically creates **Spell Effect: Invisibility** on that target through the active GM; there is no Apply button. The casting client's targets are captured before creation, so different GM targets do not redirect the spell. Missing/ambiguous targets produce a GM warning and no effect. Posting a new native spell card is treated as casting; merely viewing an existing card does not reapply it. Automation follows the world Stealth enable setting and requires an active GM.

The effect grants the **native Invisible condition** using PF2e's in-memory GrantItem rule. Its condition automatically ceases when its effect is removed or expires, without deleting independent Invisible conditions or other spell effects. Ranks **2–3: 10 minutes**, ending after an attack roll; ranks **4–10: 1 minute**, persisting through attacks. The GM removes the lower-rank effect after hostile actions that produce no attack roll. Duration follows native world time/effect-expiration settings.

Current observer states update on condition/status/sense changes without rerolling Stealth or recalculating cover. Invisible imposes a **Hidden minimum** against ordinary observers, or **Concealed** against prepared See the Unseen / native seeInvisibility observers. Successful legitimate stealth can still make the creature Hidden or Undetected against those observers. Reveal clears stealth but does not cancel independent invisibility. Original chat cards remain historical snapshots; open the management popup for current state. Unknown special senses and counteract-dependent Truesight still need GM adjudication.

**External flat-check limitation:** this module sends Concealed attack options for See the Unseen, but PF2e Flat Check 3.2.0/4.0.0 also independently reads native Invisible items/conditions and can choose DC 11 instead of DC 5. A native Invisible condition grant therefore does not guarantee that module's See the Unseen exception. The targeting-reduction feature does not take over this external provider; it leaves its checks in place and never temporarily removes shared actor conditions.

**Test in both supported Foundry/PF2e pairs:** cast at ranks 2, 3, 4, and 7 onto another creature from a player client while the GM targets someone else. Confirm only the intended target gains the effect and tied native Invisible condition, with the correct duration. Remove/expire it and check the granted condition disappears while an independent Invisible source remains. Set an observer to Observed, apply Invisible, and check it becomes Hidden immediately in management; add See the Unseen to one observer and check Concealed for that observer. Remove the sense/status and confirm current states update without new dice or cover traces. Test Hide/Sneak success and critical failure, then low/high-rank attacks, effect expiry, multiple sources, and the external flat-check limitation above.

### Stealth testing in a test world

1. Connect a GM and a separate player; keep the scene open on the active GM client. Use two observers with different Perception DCs, including one invisible to the player. Roll Hide with qualifying cover: confirm both appear only in the GM report, with different outcomes where appropriate.
2. Verify standard +2, greater +4, lesser/no-cover ineligibility, Concealed/Invisible exemptions, and Legendary Sneak/Very, Very Sneaky. Add native +2/+4 Cover and another circumstance bonus; verify overlap and Take Cover's Hide/Sneak distinction.
3. Set initial hidden/undetected using the GM token's Stealth card. Move, then roll Sneak. Verify success/failure/critical failure and no-cover endpoint outcomes. Check that dragging tokens alone neither rolls nor recalculates cover.
4. Confirm the player sees only the generic effect while the GM sees the result on that effect in the panel/list/sheet, with no number above the token. Hover each report name and verify the correct token highlights. Remove the effect: tracked states become observed, module-owned native conditions disappear, and the marker stays removed. Repeat while Invisible and confirm the independent Invisible condition is retained.
5. Strike an observer that failed to detect the PC, then one that noticed. Verify native AC presentation, existing off-guard not stacking, and reveal after the Strike. Check Rogue Sneak Attack damage separately with your workflow.
6. Test Blind-Fight, level-dependent Deny Advantage, scent with/without Foil Senses, tremorsense review, and Camouflage review. Correct a row with its GM dropdown and confirm the next attack uses it.
7. Enable PF2e Flat Check 3.2.0/4.0.0. First set every observer to hidden and verify a native Hidden item appears. Change one observer to observed and verify the module's global Hidden item disappears. Make single-target Strikes from each observer: only the observer who failed to notice should trigger the external module's normal Hidden flat-check message. Repeat with undetected/unnoticed and verify the external module's secrecy and damage behavior. Confirm this module produces no extra flat-check message.
8. Disable Stealth and effect settings; confirm native visibility resumes and markers are removed when the GM opens the scene. Test report-only mode, multiple GM clients, missing GM, linked/unlinked tokens, and both supported Foundry/PF2e pairs before using this in a campaign.
9. Open Avoid Notice's modifier dialog and confirm Blind GM is selected despite a Public Roll core default. Roll with no cover and confirm every creature receives a result without cover eligibility/review or an automatic cover bonus. Check that the effect is named Avoid Notice and the GM result remains on that effect only.
10. Set different observer states (including unnoticed), then add the PC to an active encounter. Confirm the Avoid Notice name is replaced by the appropriate combat state or mixed detection, with the same result, report reference, and observer states and no additional roll/message. Repeat with an inactive encounter that is subsequently activated, with an already-started encounter, and by removing the replacement effect to Reveal.
11. Make a new check that fails against every observer. Confirm a neutral tracking marker still appears, every observer remains observed, and no Hidden/off-guard benefit is granted. Enter combat and verify only the GM sees the Observed label. Remove the marker, then repeat and attack: both actions should end tracking without the marker reappearing.
12. Use the token's Stealth button after changing a state in chat. Confirm the popup shows that current state, posts no new message, and lets you change an observer or Reveal immediately while the popup stays open. Close and reopen it; test a second GM's changes while it is open.
13. Make new Hide/Sneak/Avoid Notice checks: verify one blind card per action, preserved tags, expandable action rules, per-creature results, and the original formula/total at the bottom. Check that no separate module report is created.
14. Change cover or add a new observer, then press Update. Verify it uses the same die result with current DCs/cover and replaces applicable overrides. Move a linked PC to another scene, Update there, and confirm the previous marker is transferred rather than duplicated. Avoid Notice must not trace cover. Verify report-only/review cases retain current detection, and test a native reroll followed by Update.

Automated tests use integration fixtures, not a licensed live Foundry instance. The generated four-row markup, token-hover routing, GM-only display, effect-deletion lifecycle, native-condition ownership, and mixed-observer attack options are tested. The browser tool blocked a local-file layout preview; no visual or live Foundry rendering verification is claimed. Third-party damage workflows and unusual senses/feats still need the tests above.

Rules and API references reviewed: PF2e [Hide](https://github.com/foundryvtt/pf2e/blob/pf2e-7.12.2/packs/pf2e/actions/skill/hide.json), [Sneak](https://github.com/foundryvtt/pf2e/blob/pf2e-7.12.2/packs/pf2e/actions/skill/sneak.json), [Cover](https://github.com/foundryvtt/pf2e/blob/pf2e-7.12.2/packs/pf2e/other-effects/effect-cover.json), both system versions' native Check implementation, and Foundry [v14 ChatMessage](https://foundryvtt.com/api/v14/classes/foundry.documents.ChatMessage.html) and [TokenHUD](https://foundryvtt.com/api/v14/classes/foundry.applications.hud.TokenHUD.html). Rules text is referenced, not bundled.

Vision changes request a native perception refresh on every connected client. Cover enable/mapping/AC changes apply to newly initiated attacks; no timers or movement-triggered cover calculations are added. Blocked line of sight remains a warning and does not automatically cancel attacks.

**Upgrade to 0.4.0:** the displayed title changes from Multi-Point Token Vision to Karses Wonderful Module. The module ID, folder and install manifest remain the same, so update the existing installation rather than creating a second module. Reload all browsers once after the upgrade. Previous per-player vision/cover preferences are no longer read. The new world vision/cover switches default on; the existing world Apply calculated cover to attack AC choice is retained. The GM should review the settings after upgrading.

## Cover reports on attack rolls

**Enable cover calculations** is a GM-only world checkbox, enabled by default and independent of Enable five-point vision. Select the actual target before rolling a PF2e Strike or spell attack. The module uses the attacker and target recorded in that roll's PF2e context, not whatever tokens happen to be selected later. The following table shows the defaults; the GM's six dropdowns override these results and their corresponding AC bonuses throughout the world.

The attacker uses four slightly inset footprint corners. Corners separated from the attacker's center by a sight-blocking wall are omitted. Each accepted attacker corner traces to the target center and four inset footprint corners. The single attacker corner with the highest visible-point count is used; visibility from different corners is never combined.

| Visible target points from the best corner | Report |
| --- | --- |
| 5 or 4 | No cover |
| 3 | Lesser cover (+1 AC) |
| 2 | Standard cover (+2 AC) |
| 1 | Greater cover (+4 AC) |
| 0 | Blocked line of sight |

This is the user's custom geometric table. As of 0.3.0, **Apply calculated cover to attack AC** is a GM/world checkbox, enabled by default. Before PF2e evaluates the attack, the module raises that roll's contextual AC by only the increase above its strongest existing active circumstance bonus. Thus lesser, standard and greater cover replace rather than stack, and other circumstance bonuses are respected too. The actor's permanent AC and conditions are never changed. PF2e handles hit/critical results against the adjusted DC. Disable the GM checkbox for report-only mode. Even blocked line of sight does not cancel a roll or invent an AC bonus.

**Native AC display (0.3.1):** When module cover increases the attack AC, a per-attack native statistic view includes a native circumstance modifier labelled **Cover**. PF2e generates its usual crossed-out base AC, adjusted AC and **Cover: +1/+2/+4** tooltip, subject to its normal DC visibility rules. For example, AC 15 with standard cover displays the native 15 → 17 adjustment and Cover: +2. If geometric cover upgrades an existing +2 benefit to +4, the tooltip shows the full Cover: +4 rather than stacking both or showing only the +2 increase. Equal/stronger existing circumstance benefits retain their original entries without duplicates. The shared target statistic and actor modifiers are not mutated; report-only mode adds no modifier. The detailed Five-point cover note remains available below the attack header.

To verify presentation after updating, make a **new attack** at an otherwise uncovered AC 15 target with standard geometric cover: the native AC display should show 15 crossed out, adjusted 17, and a Cover: +2 tooltip. Repeat with an existing +2/+4 cover effect to confirm replacement and no duplicate entries. Verify native hidden-DC settings still hide the AC as usual. Old chat cards are saved snapshots and are not rewritten. Native in-world presentation remains to be verified; source-reviewed renderer logic and automated fixtures cover the data supplied to it.

The check runs once when a targeted PF2e `Check.roll` attack is initiated, before dice evaluation and degree of success. If the user then cancels the native roll dialog, no message or persistent actor change is made. The result travels in the roll context; `preCreateChatMessage` only appends the saved Five-point cover note and module flags, without measuring again. It adds no separate chat message and inherits the roll's whisper/blind visibility. Opening chat, redrawing a card, moving tokens, and elapsed time trigger no cover calculation. Stored messages and rerolls keep their original snapshot/adjusted DC; they are not incremented repeatedly. Non-attack checks, damage rolls, attacks without a recorded target, and tokens not present in the viewed scene are skipped. It does not guess the target from current selection or measure inactive scenes. Custom workflows that bypass Check.roll receive report-only fallback at message creation.

Cover rays stop one canvas pixel before each target sample, representing its near surface: merely touching a wall at the exact target endpoint is not treated as an intervening wall. All earlier intersections still block. This finite tolerance can affect barriers within the last pixel of a ray; attacker-origin safety tests retain their original strict endpoints. A center exactly on a wall edge can therefore be the third visible point alongside the two exposed corners.

### Strict and relaxed cover

**Strict cover** uses exactly the pre-0.5.0 geometry: four inset attacker corners, five target points, conservative source-safety checks and the existing one-pixel target-end tolerance. It is the upgrade default so existing rolls do not silently change.

**Relaxed cover** first computes the strict result, then tries up to eight small translations of the samples to account for grazing a shared wall edge. Each trial translates the attacker-corner samples and all five target samples consistently; points are clamped at least one pixel inside each footprint (proportionally less for very tiny tokens). Every candidate attacker origin still needs a clear path from the real attacker center. The margin is 10% of a grid square, capped at 10% of the smaller footprint dimension and 20 canvas pixels. For a 100-pixel grid with medium/large tokens, this is a 10-pixel margin. Heights and actual token positions do not change.

The best count comes from one attacker corner in one trial. Results are never combined across corners or translations, and relaxed mode retains at least the strict visible-point count. The five target samples stay distinct even on tiny footprints. True intervening walls and Levels floor collisions are still tested on every trial. A bounded margin is intentionally more permissive near edges, small openings or slight wall/footprint overlaps; it is not identical to strict geometric visibility.

With four safe origins in every trial, Strict uses at most 92 collision calls; Relaxed at most 828, often fewer due to early success. These calls still happen only when an attack is initiated, never on movement or a timer. The selected mode/margin and strict baseline count are saved with the roll snapshot; relaxed results identify their mode in the Five-point cover note. The GM's point-count table and native non-stacking AC display work in either mode. Five-point vision itself is unchanged.

**Shared-wall live test:** Update, reload all browsers, select **Cover calculation mode → Relaxed cover**, and make new attacks in both directions between a medium and larger token flush to the same wall. Compare with Strict. Then place a solid wall fully between them and test an opaque Levels floor between different heights: the relaxed calculation must not ignore those barriers. Old chat cards remain unchanged. Automated tests cover small alignment-overlap cases in both directions; the exact live scene in the user's screenshot remains to be verified.

Each strict trial uses at most 20 cover rays plus up to 72 conservative origin-safety checks; relaxed mode can perform additional bounded trials as described above. Geometry comes from rectangular token footprints, independent of artwork. V13 with Levels uses its collision API and token heights; vanilla v13/v14 use the configured sight backend. Sight-blocking walls (and Levels floors/tiles) are tested, not other creatures or ordinary tile artwork. Transparent/window barriers that do not block sight are not treated as cover. V14 attacks between different core levels report unavailable. Missing geometry/API or no safe attacker corner reports unavailable rather than guessing no cover. The cover feature does not grant sight or reveal otherwise unseen tokens.

**Live cover tests:** Target a creature and roll an attack in an open scene: expect 5/5 and No cover. Place opaque walls so the best single corner sees 4, 3, 2, 1 and 0 target points and verify the table. Test a center exactly on the wall edge (near-side contact allowed) and a wall clearly between the observer and center (blocked). Confirm points visible from different attacker corners are not merged. With automatic AC enabled, verify +1/+2/+4 on the attack card and native hit/critical resolution; compare with an existing standard/greater cover effect and shield circumstance bonuses to ensure only the increase is added. The actor sheet AC must remain unchanged after rolling or canceling. Check Large/Tiny tokens, melee/spell attacks, normal/whisper/blind rolls, missing targets and Levels floors. Move a token after rolling: the old snapshot stays unchanged; a new attack uses fresh geometry. Disable automatic AC for a report-only comparison. These live tests remain outstanding; automated tests cover geometry, stacking and roll/message orchestration.

Automatic AC requires a native AC defense with its contextual modifier breakdown. If that data is unavailable, the module reports cover but does not guess an adjustment. It does not implement every ability that ignores/reduces cover, and does not apply Reflex/Stealth bonuses or create a Take Cover effect. Use report-only mode for unsupported special rules. Existing stronger circumstance benefits are retained, not downgraded by a weaker geometric result.

## Behavior

The center source is retained unchanged. For each token that Foundry/PF2e already selects as an active vision source, the module adds up to four native sources using the configured vision-source class. It copies prepared source data and uses the same token object, preserving native vision modes, detection-mode dispatch, light perception, level, elevation, rotation and range configuration. Foundry combines these sources through its native rendering and fog pipeline; there is no separate reveal overlay.

For token visibility, a small wrapper tries the configured native **basicSight** and **lightPerception** modes from the observer's center and accepted active corners before the usual visibility method can return a special-sense silhouette. The target is sampled at its center and four inset footprint corners, in addition to native samples. This lets a medium observer see an exposed part of a giant whose center is behind a wall. Native height and core-level samples are retained, with independent LOS/hearing caches for each added point. A successful native visual test provides normal visibility and clears the detection filter. If no native visual test succeeds, the original method runs unchanged, preserving its hearing/tremorsense filters or invisibility. Only enabled modes already configured on the observer are tried; the wrapper does not invent a sense or bypass PF2e's hidden, undetected, unnoticed, invisible, blind, illumination, range, angle or wall checks. It uses core's internal `_createVisibilityTestConfig` helper with the respective v13/v14 signatures.

**Levels compatibility (0.1.4):** On v13 with **Levels 6.0.21**, its contextual polygon tests normally derive the 3D ray origin from `sourceToken.vision`, which points at the center even when testing a corner polygon. A libWrapper adapter supplies a synchronous token view whose `vision` points at that accepted corner. Levels still runs its own angle, height, wall, floor/tile, and collision logic. The actual token and its center vision source are never replaced or modified. This applies only to live, tracked corner sources; center and unrelated sources use the original call. Levels already requires libWrapper; no dependency is added for worlds without Levels.

The four candidate corners use the token's rectangular canvas footprint, not rotated/scaled artwork. Inset is 4% of the smaller dimension, at least 2 pixels and no more than one quarter of that dimension. Tokens smaller than 8 pixels use center-only vision. Drag preview sources use center-only vision; corner sources update with the actual token's source initialization during movement and after a drop.

Origins must pass Foundry's sight polygon backend: center-to-corner rays, reverse rays, a one-pixel endpoint margin, and short cross-center rays to reject centers lying on walls. Elevation is retained in both versions; v14 also passes the parent's core level and explicit segment bounds. V13 uses its native scene collision configuration without v14-only level/segment options. Threshold allowance is disabled for origin relocation. A blocked corner is omitted, never moved through a wall. Reverse checks intentionally make one-way walls conservative. If the backend (or the core level in v14) is unavailable, no corners are admitted. Each accepted origin still gets a normal native wall-constrained vision polygon.

The source subclass preserves the configured parent class. A small wrapper around `CONFIG.Token.objectClass.prototype.initializeVisionSource` synchronizes corners after core registration; the native method runs first. Source lifecycle methods and the `initializeVisionSources` hook handle updates and cleanup. No dependencies, sockets, token flags, document writes, or emitted light sources are added.

## Live acceptance tests

Run these tests independently in both target combinations: Foundry 13.351 / PF2e 7.12.2 and Foundry 14.370 / PF2e 8.7.1. Use a disposable test world/scene, token vision enabled, and only this module active. Test as a real non-GM player with an assigned/owned token; unrestricted GM vision is not a useful comparison. Core-level tests apply only to v14; third-party levels/elevation modules on v13 require separate verification.

1. **GM/world controls:** Log in as GM and as players A and B in separate profiles. Only the GM should see the module controls. Disable five-point vision as GM: both players should return to native center vision. Enable it and confirm both regain corner sources. Disable cover and verify neither player's new attacks calculate/apply cover. Change the 3-point dropdown to Greater cover and confirm both players' next 3/5 attacks report greater cover and use its +4 benefit without stacking. Restore the default table afterward. No per-token or per-player setting should appear.
2. **Five sources:** In an open scene, select one sight-enabled square token. With corner vision enabled, the console expression below should report the native source and four corner sources. Disable/reload and confirm only the native source remains.
3. **Useful corner view:** Place an L-shaped opaque wall so a token corner can see around its end while the center cannot. A target and the illuminated floor around it should become visible together from an accepted corner. Compare with the checkbox off.
4. **No origin across a wall:** Put a closed opaque wall through the outer part of a Large token's footprint, between its center and two corners. Those two corners must be omitted, and a room fully enclosed behind that wall must stay hidden. Repeat with a wall through the center, wall endpoints, a diagonal wall, and a token flush against a wall. Near-wall cases may intentionally become center-only.
5. **Doors and wall changes:** Open/close a door, move a wall, create/delete a wall, and change one-way direction. Vision and source count must update immediately without moving the token. A closed opaque enclosure must never reveal its contents. Also test limited/terrain, proximity, and elevation-specific walls used by your scenes.
6. **PF2e senses:** Compare off/on for normal vision, low-light vision, darkvision, blinded, invisible, hidden/undetected targets, hearing and tremorsense. Keep PF2e rules-based vision on. No target should bypass its native detection requirements merely because the floor is visible. Special detection can reveal an outline without illuminating the floor, as in native Foundry.
7. **Lighting/range/angle:** Test an unlit scene, a torch outside vision range, dim light, limited-angle vision and token rotation. Radius/cone settings apply independently at each origin. Inspect torch illumination: the module must not create extra torches.
8. **Lifecycle:** Move with animation, teleport, resize from Tiny through Gargantuan, change elevation/level, control/release multiple tokens, change ownership, hide/delete a token, change scenes and return. There must be no stale corner sources, leaked vision, or growing source counts. During a drag preview, center-only vision is expected.
9. **Fog:** With fresh fog, explore around a corner, move away, reload, and confirm Foundry retains explored terrain while currently unseen tokens disappear. Turn the setting off: previously explored terrain remains explored. Test the scene's actual shared-fog/party-vision configuration with two players.
10. **Performance/conflicts:** Test several controlled tokens in a wall-heavy scene. Then enable other vision/levels/lighting modules one at a time and repeat wall, senses and lifecycle tests.

**Corner silhouette regression (0.1.3):** Enable hearing on the observer and place an ordinary visible creature beyond a wall end so only an accepted corner has visual LOS. With sufficient light or darkvision and visual range, the creature should render normally, not as an outline/black silhouette. Move it behind complete visual cover: native special-sense behavior should return. Repeat with no illumination, out of visual range, blinded observer, hidden/invisible/undetected target, and disabled corner vision. The update must not grant normal sight when PF2e's native visual modes reject it.

**Levels regression (0.1.4):** Repeat that test with Levels 6.0.21 and its required libWrapper active, including wall-height restrictions and opaque floors/tiles between different elevations. A creature in actual corner sight should render normally; a ray blocked by a floor or height-aware wall must remain blocked. Verify that source token height and center position do not change. Repeat with Levels disabled as a baseline. Full in-world rendering verification remains outstanding.

**Large-target regression (0.2.1):** Put a medium token flush beside a wall end and a Large/Huge token beyond it, so the larger token's center is blocked but an inset corner is exposed. Test sight from both tokens: each should be visible when at least one observer point has native visual sight to one target sample. Extend the wall to block every target sample: the creature must not gain normal sight. Repeat with Levels, different target heights, an invisible/hidden target, and corner vision disabled. Cover continues to calculate only on attacks; these vision samples participate in normal vision refreshes and do not run the cover calculation.

Browser console diagnostic (read-only):

```js
Array.from(canvas.effects.visionSources.values()).map(s => ({
  id: s.sourceId, token: s.object?.name, x: s.x, y: s.y,
  active: s.active, level: s.level?.id
}))
```

If a test fails, uncheck the setting and reload that client. Report the Foundry/system versions, module list, scene wall types, source list and console error. After an unintended fog reveal, disabling the module does not erase exploration; use a test scene or restore/reset fog through Foundry as appropriate.

## Limitations

- API checks and stub tests do not prove visual correctness or wall safety in a live engine. Complete the acceptance tests before campaign use.
- Up to five native sources and many origin collision checks per active token cost more CPU/GPU than center-only vision.
- Copying the native radius to each corner extends the combined reach beyond the center's original circle by up to the corner offset. Cones also originate separately at each corner. This is a geometry change, not a PF2e rules interpretation or a cover/flanking/targeting-rule change.
- Special detection modes run from the additional native sources too. Native modules/system code that assumes `token.vision` is the sole source may behave differently. In particular, custom shaders, single-source vision-mode selection, sounds or other per-source side effects need live verification.
- The visual-priority wrapper relies on the internal visibility-test configuration helper and configured basicSight/lightPerception modes. Other visibility wrappers may conflict. Its automated fixtures confirm control flow and native rejection handling, not the engine's actual detection decisions; reproduce the corner silhouette test in a live world.
- The v13 Levels adapter targets **6.0.21** specifically; other Levels versions warn and need separate review. Its isolated check uses that release's actual handler with a simulated final collision engine, so it does not certify a live Levels scene or other elevation modules.
- Fog is handled by core, not maintained privately by this module. Explored fog can persist after opting out. Scene shared fog and PF2e party vision may share exploration/vision according to their own rules; this checkbox does not override those policies or undo what another user explored.
- Nonrectangular/hex footprints use their bounding rectangle corners, which may lie outside the occupied shape. Intended use is ordinary rectangular PF2e tokens on square grids. No promise of correct multi-level, unusual terrain-wall or third-party wall behavior without testing.
- Conservative reverse checks and center/endpoint margins can reject corners at one-way walls or narrow openings even when ordinary sight might allow them. The module honors the native sight collision model, not movement restrictions: transparent/window walls may correctly allow vision.
- Reload required after changing the checkbox. Runtime admits Foundry v13 and newer without build caps and has no PF2e version restriction. Required native APIs are checked; unavailable attack integration retains its existing feature-specific fallback. Other modules replacing the configured source class or token method after setup may conflict.
- Public GitHub release assets provide installation and updates; no libWrapper dependency is required.

## API/source review

Reviewed on 2026-11-28. The Foundry v14 documentation footer identifies **14.370 Stable**. V13 documentation identifies **13.350 Stable**, the published v13 reference used for the requested **13.351** target; live build-specific verification remains outstanding.

- [V13 BaseEffectSource](https://foundryvtt.com/api/v13/classes/foundry.canvas.sources.BaseEffectSource.html), [PointVisionSource](https://foundryvtt.com/api/v13/classes/foundry.canvas.sources.PointVisionSource.html), [PointSourcePolygon](https://foundryvtt.com/api/v13/classes/foundry.canvas.geometry.PointSourcePolygon.html), [Token](https://foundryvtt.com/api/v13/classes/foundry.canvas.placeables.Token.html), and [CanvasVisibility](https://foundryvtt.com/api/v13/classes/foundry.canvas.groups.CanvasVisibility.html): shared native source lifecycle and collision interfaces, without the v14 source-level requirement.
- [PF2e 7.12.2 Token implementation](https://github.com/foundryvtt/pf2e/blob/pf2e-7.12.2/src/module/canvas/token/object.ts): inherited core vision initialization and PF2e party-vision selection remain intact.
- [Levels 6.0.21 release](https://github.com/theripper93/Levels/releases/tag/6.0.21): reviewed its `scripts/wrappers.js` and `scripts/handlers/sightHandler.js` for contextual polygon tests and token-centered 3D rays. Third-party code is not bundled in this module.

- [CONFIG.Canvas](https://foundryvtt.com/api/v14/variables/CONFIG.Canvas.html): configured source class and polygon backends.
- [PointVisionSource](https://foundryvtt.com/api/v14/classes/foundry.canvas.sources.PointVisionSource.html): native source data, state, initialize/add/remove/destroy lifecycle.
- [Source constructor options](https://foundryvtt.com/api/v14/interfaces/foundry.canvas.sources.types.BaseEffectSourceOptions.html): object and unique sourceId.
- [Token](https://foundryvtt.com/api/v14/classes/foundry.canvas.placeables.Token.html): initializeVisionSource and token source references.
- [CanvasVisibility](https://foundryvtt.com/api/v14/classes/foundry.canvas.groups.CanvasVisibility.html): native sources, visibility and fog integration.
- [PointSourcePolygon](https://foundryvtt.com/api/v14/classes/foundry.canvas.geometry.PointSourcePolygon.html) and [configuration](https://foundryvtt.com/api/v14/interfaces/foundry.canvas.geometry.types.PointSourcePolygonConfig.html): collision mode, sight restriction, level/elevation and threshold options.
- [ClientSettings](https://foundryvtt.com/api/v14/classes/foundry.helpers.ClientSettings.html): client versus user/world storage and configurable Boolean settings.
- [PF2e 8.7.1 Token implementation](https://github.com/foundryvtt/pf2e/blob/pf2e-8.7.1/src/module/canvas/token/object.ts): core inheritance, party vision, level restrictions, native status handling. No replacement of PF2e source-selection/detection logic is made.

## Automated validation

Run `npm test` from this module folder with Node 22+. These tests use source/collection stubs, collision fixtures and attack-message fixtures; they verify orchestration, not Foundry rendering, fog persistence or PF2e rules behavior. No Foundry proprietary source is bundled.
## Avoid Notice exposure

Avoid Notice checks available scene cover and concealment at the endpoint, including when using Update Stealth. An exposed creature becomes Observed unless a valid exception applies; returning to cover requires a new eligible Stealth action.

## Hearing location ripples

Under **Seek & Search**, the GM can set **Hearing detection ripple duration (seconds)**. The default is five seconds; choose 0–30 seconds, with 0 disabling the ripple. Successful hearing-only discoveries send a native location pulse privately to the detecting token's owners and GMs. The pulse does not reveal the creature or explore terrain.

Roof occlusion builds merged vision geometry only when the native mask draws that group, and reuses it for repeated draws in the same refresh. `game.modules.get("multi-point-token-vision").api.roofOcclusionStats()` includes `unionRequests` for profiling. Automated coverage preserves native holes, elevation/style and peeking; live performance on large overhead-tile scenes still needs verification.

Targeting flat checks use the final per-observer attack snapshot. See the Unseen against Disappearance can therefore use Concealed (normally DC 5) without changing the target’s global Invisible condition or another observer’s Hidden state. The duplicate-check adapter supports the audited PF2e Automations 1.3.11 and 1.4.13 providers; unrelated pre-create behavior remains active.

Targeting flat checks are public: both success and failure cards show the die, DC and result openly. The module no longer forces a Strike into a GM-only whisper merely because its target is Undetected or Unnoticed. A passed flat check leaves the Strike outcome and damage controls intact; a failed check causes the miss. An explicitly private attack stays private, while its separate targeting flat-check card is still public. Seek/Search and Stealth secrecy are unchanged.

True Target and Sure Strike: active native spell effects waive Hidden/Concealed targeting checks. True Target is restricted to the native designated token; renamed effects retain their benefit through their compendium source. Native PF2e owns fortune/misfortune, circumstance attack-penalty suppression, effect consumption settings and reroll eligibility. Cover AC and Mirror Image are separate defenses. Neither spell discovers Undetected creatures. Expired/consumed effects and spell items without an active effect do not qualify.

### Exploration integration (1.9)

Keep using the native sheet's exploration activity controls and PF2e Automations' activity buttons. Search and Avoid Notice each reuse one Blind GM native check per character per scene. Adding Scout or another activity does not reroll an existing check. The HUD Search entry uses the same cache. To replace a result, use a deliberate native reroll or a new explicit Search/Avoid Notice check; Update only evaluates the cached check. Removing Search, Avoid Notice or your own Scout effect also deactivates that activity on the sheet. A Scout effect granted by another character does not change your own selection.

A cached check is evaluated only when a target is within the applicable area and current senses can reach it. Vision uses native light/range rules and scene geometry; imprecise senses locate at Hidden at best. Successful Search uses Seek's normal degrees: Undetected becomes Hidden on success, Hidden becomes Observed, and critical success can make either Observed. Neither an unchanged update nor a low reroll erases discoveries or counts as another success. Cover exposure can invalidate Stealth for one observer without invalidating it for others. Stealth initiative replaces the Avoid Notice result against encounter participants' Perception DCs, preserving native initiative handling.

The scene-wide check cache is an explicit table rule requested for this module: standard Search calls for secret Seek checks as discoveries are encountered. Geometry still needs the active GM's viewed canvas; off-scene roll results are cached but never used to reveal targets remotely. Direct native activity integration works without PF2e Automations. Its version-specific effect producer is adapted for reviewed 1.3.11 and 1.4.13; unknown producers retain their own automatic rolls instead of receiving a second automatic roll from this module. Third-party and native speed/feat rules are retained. Movement updates remain automatic for active Search/Avoid Notice; the global movement setting additionally covers other Stealth records.

Hotfix 1.9.1 registers shared method changes through libWrapper instead of replacing its managed methods. Multiple features within a package share one registration. Update Stealth retains established Observed knowledge across selection/passive sensory changes; a new valid stealth action or a genuine visibility/status effect can still change it. Rendering still obeys walls, roofs, light and native vision. Reload all clients after updating both modules.

Hotfix 1.9.2: Repair obsolete sensory-only Hidden records when precise vision establishes Concealed; retain valid Hide/Sneak and GM corrections. Concealed visual detection uses a lightweight cached blur filter instead of the hearing silhouette. Concealed targeting retains its normal DC 5 flat check. Numeric wrapper paths now use libWrapper-compatible quoted keys. Update both companion modules and reload all clients.

Hotfix 1.9.3: Search has one activity effect and never marks detected targets as actively stealthing. Explicit deactivation/reactivation starts a new prompted blind-GM Search check; repeated updates within an activation reuse the current result. Avoid Notice shares its activity marker with the Stealth result. Hover Search or Stealth in the native effects panel for the owner/GM reroll dice icon. Update and reload clients to clean up old tracking/duplicate markers.

Hotfix 1.9.4: exploration prompts belong to the activating player and remain blind to GMs. Search/Avoid Notice use one marker, with reroll controls over the hovered effect icon; Search also shows its current result only to GMs. Removing Avoid Notice tracking stops the native activity. Doorway vision now participates in token rendering, hearing locations use private local native pulse animations, and peeking reuses active Avoid Notice with an assessment message.

Hotfix 1.9.5: each exploration activity identifies native and previously adopted marker copies as one effect. A stopped result is hidden while a new roll is pending. Peek LOS now uses the doorway origin in Levels, and hearing pulses render independently above world masks.

Version 1.9.6: Hearing-only Seek respects its sensory ceiling. Hearing markers repeat only for a new Seek/Search roll or movement of a previously located target; listener movement, doors and passive updates do not repeat them. Peek visibility explicitly enforces its cone. Adopted exploration effects survive provider reroll cleanup and cross-client duplicates are reconciled. Local wall changes rebuild only affected scent observers, and automatic scene refresh avoids a redundant effect synchronization pass. Automated regression checks cover these paths; live Foundry rendering and latency still require in-world verification.

Version 1.9.7 separates passive detection from active Stealth effects. Valid native visual detections render before background sensory updates. Special senses first use native PF2e token distance, then test a single center-to-center path; ordinary hearing defaults to 30 feet, with longer range requiring an explicit hearing sense.

Version 1.9.8 adds directional hearing arcs (or selectable round ripples), a numeric 0–5 ft origin-error field, and a collapsed Advanced door editor. The editor groups door/lock overrides and separate Broken, Door discovered and Trap discovered controls; hazard DCs remain unchanged.

Hotfix 1.9.9 fixes hearing-only Seek falsely seeing target cube corners touching a closed door. Directional hearing cones now emit six waves within the same duration.

Version 1.10.0 audits the native sense catalog. See [SENSES.md](SENSES.md) for supported acuities, physical prerequisites, GM review limits and regression coverage. Vague cues leave creatures Undetected, imprecise contacts cap at Hidden, and precise contacts can permit Observed. Precise scent no longer depends on visual LOS after a valid physical path.

Hide eligibility and observer-relative Stealth bonuses use the same selected cover calculation as attack AC (including 3D geometry and cover margin). A past successful Hide does not itself increase cover.

Hotfix 1.10.2 corrects 3D cover weighting around full-height wall corners and samples inside the body boundary. Vertical corner pairs and the central sample now retain equal combined weight, matching the five-point cover mapping for full-height obstacles. Debug controls open one window per click.

As of 1.10.3, sensory ripples occur once per detected creature/listener only when a new Seek/Search check is resolved. Movement, cached checks and passive updates never replay them. The configured duration controls animation playback, not a detection window. Verified Eyes That See Eternity counteracts from Automations 1.2.0 use the existing observer-specific sensory service and do not remove global effects.

Hearing is configurable beside the native senses in an NPC’s Senses menu. PCs have a Hearing control in the Perception sidebar. Default: enabled, Vague, 30 feet. Deafened and Silence remain authoritative. The Vague default is a requested table choice; choose Imprecise for ordinary PF2e hearing. Settings are stored as actor flags without changing native schema validation.

Door-check dialogs now open on the activating user’s client. The GM privately evaluates the completed native check against the door DC; public door rolls expose no DC/margin.

PC Hearing appears as a blue badge in the Perception sense list, matching native senses. Click it (or use Enter/Space) to configure hearing; acuity/range and detection behavior are unchanged.

Managed exploration markers use one hover reroll control, suppressing inherited formula-badge dice. Native See the Unseen contacts retain their native blue detection filter after successful visibility tests; hearing-only/Hidden contacts retain their outline.

The December 12 optimization sweep reviewed visibility/roof adapters, 3D sensory path caches, exploration sessions, door/peek scheduling, native filters and companion boundaries. Wrapper chains reuse native continuations; mode lists are normalized once per observer/query. Sensory preparation survives cancelled animation promises and aborts across scene reloads. Inactive exploration checks cannot be reused, while discoveries remain intact. No cross-frame detection cache or new native-vision replacement was added. Tests measure operation counts and behavior, not live-world frame times.

Five-point movement work is shared within a native source-update cycle: initialize/add/final synchronization no longer reconstruct the same corners repeatedly. Relevant source/geometry changes invalidate reuse, and explicit synchronization forces fresh safety checks. Center safety is tested once per sight/movement backend, with all corner margins and bidirectional wall tests retained. Native target samples and distinct height/level contexts remain intact. The roof adapter uses the existing managed wrapper cache; boolean roof unions still retain their native hole topology.

The GM detection debug export now includes visionWork reconstruction/reuse totals and bounded five-point-sync timings when debug profiling is enabled. Run npm run benchmark:five-point -- <local-scene-export> for a local operation-count replay; the scene is not included in the package and the output contains counts only. A 634-wall scene replay reduced repeated safety tests by 77.8% and corner initializations by 66.7%, preserving accepted corner positions. These are fixture work counts, not live FPS measurements. The replay verifies eliminated module work; the reported FPS regression still needs a live client comparison after updating.

Ordinary XY movement now uses native differential source initialization rather than resetting each corner to defaults. Attached corner sources are registered once, not on every frame. Full resets still occur when configuration, elevation, backend or geometry environment changes, and on a stationary forced refresh. Stationary observers can reuse their corner geometry across native initialize calls only when the native shape updateId, parent polygon identities, data and environment all remain unchanged. In the 40-step scene replay, full resets and collection registrations each fell from 480 to 4, with the remaining 156 source updates incremental. The work-count fixture does not simulate shader execution or browser FPS.

The implementation follows Foundry's documented [v13 source lifecycle](https://foundryvtt.com/api/v13/classes/foundry.canvas.sources.BaseEffectSource.html) and [v14 vision source API](https://foundryvtt.com/api/classes/foundry.canvas.sources.PointVisionSource.html). Debug exports now include nativeFullResets, nativeIncrementalUpdates and sourceRegistrations so a live world can show whether unexpected full reinitialization persists.
