# Karses Wonderful Module 0.6.0

Source history and future development: see [VERSION-CONTROL.md](VERSION-CONTROL.md).

Targets: **Foundry VTT 13.351 / PF2e 7.12.2** and **Foundry VTT 14.370 / PF2e 8.7.1**. Experimental: both generations' API documentation and PF2e source reviewed, automated integration stubs tested; no live Foundry/browser rendering test has been performed. The manifest's `verified` field identifies the API target, not a claim of completed live certification.

## Install

1. In Foundry Setup, select **Add-on Modules → Install Module**.
2. Paste this **Manifest URL** and click Install:

   ```text
   https://raw.githubusercontent.com/AlexSerbul/KarsesWonderousModule/main/module.json
   ```

3. Open your world and enable **Karses Wonderful Module** in Manage Modules.
4. The GM opens **Game Settings → Configure Settings → Module Settings → Karses Wonderful Module** to enable/disable five-point vision and cover and configure the point-count table. Vision and cover default on for the entire world. No player or token configuration is needed.

Foundry can check for subsequent releases using the manifest URL. Only advance the main-branch manifest after its referenced release assets have been uploaded. This module is not yet listed in Foundry's searchable package directory. As an alternative, download the release ZIP and extract it under `Data/modules`, preserving `multi-point-token-vision/module.json`, then restart Foundry.

**Upgrading from 0.1.1 on Foundry v13:** return to Setup → Add-on Modules and update Karses Wonderful Module to **0.1.2 or newer**. If the update is not offered, use Install Module with the same manifest URL again. Then relaunch your world and find **Karses Wonderful Module** in Manage Modules. Versions 0.1.0–0.1.1 were restricted to v14 and PF2e 8.7.1, so they cannot be enabled in a v13/PF2e 7 world.

## GM world settings

All eighteen controls are **world settings**, editable and displayed only to GMs. Every player uses the same values; there are no per-player/browser overrides.

- **Enable five-point vision:** toggles the center/corner vision extension for everyone. Default on. Turning it off removes corner sources and refreshes native vision on connected clients; previously explored fog remains explored.
- **Enable cover calculations:** toggles attack-only cover calculations for everyone. Default on. Disabling it stops new cover calculations, AC adjustments and notes; existing chat snapshots remain unchanged.
- **Cover calculation mode:** choose **Strict cover** (default, preserves the previous calculation) or **Relaxed cover** (adds a small footprint sampling margin for wall-edge grazing). Applies world-wide to new attacks, with no reload required for a mode change.
- **Apply calculated cover to attack AC:** default on. Disable for world-wide report-only cover while keeping the point-count report enabled.
- **Cover at 5, 4, 3, 2, 1 and 0 visible target points:** six independent dropdowns. Each offers No cover (+0), Lesser cover (+1), Standard cover (+2), Greater cover (+4) or Blocked line of sight. Defaults are 5/4 none, 3 lesser, 2 standard, 1 greater, 0 blocked. The count is the maximum seen from a single safe attacker corner; custom rules do not combine different origins.

The eight Stealth settings control enabling the feature, automatically applying clear results, observer-specific cover bonuses, the Stealth cover category for completely blocked sight, special-sense review, off-guard, flat checks, and the effect/GM badge. They default on, with completely blocked sight treated as greater cover. Stealth geometry uses the existing strict/relaxed mode and point table even if attack-cover automation is disabled.

## Hide and Sneak

Use the PF2e **Hide** or **Sneak** action with the character's scene token selected. A generic Stealth skill roll is not interpreted as either action. **Move first, then roll Sneak. No movement is tracked:** the endpoint is checked, and legal movement, the starting detection state remaining applicable, and maintained cover are assumed. The GM adjudicates the path, Speed, terrain, and movement feats.

An active GM must have the scene open. One secret roll is compared with the contextual Perception DC of **every other creature token on that scene**, including allies and creatures the player cannot see. The GM receives a separate blind report with each observer's check total, DC, cover, and resulting detection. Secret roll numbers are absent from the character's marker and detection flags; a token roll-total badge is created only on GM clients. The badge needs its source report still available in chat.

The module tracks detection **per token and per observer**. Observed means visible; hidden means the observer knows the square but cannot see the character clearly; undetected means the location is unknown; unnoticed additionally means the observer is unaware of the character. A successful Hide makes an observed character hidden, preserving an existing more concealed state. Sneak requires a hidden/undetected start: success makes the character undetected, failure hidden, and critical failure observed, with the invisible-character exception. Success never invents unnoticed awareness.

Standard/greater cover is both an eligibility requirement and a +2/+4 **circumstance bonus** to Stealth. Lesser cover alone does not qualify. Concealed or invisible characters and characters with Legendary Sneak or Very, Very Sneaky can qualify without geometric cover. Cover bonuses replace, rather than stack with, applicable circumstance benefits. Hide retains a native greater Cover/Take Cover benefit when geometric cover qualifies; Sneak drops the Take Cover increase and uses endpoint geometric cover. Native Cover without geometric support is flagged for GM review, since the module cannot infer whom that manual effect applies against.

Only explicit Concealed/Invisible conditions are recognized automatically: lighting, foliage, and directional concealment are not inferred. Camouflage without cover requires terrain review. Foil Senses supplies precautions rather than an automatic success; in-range scent can use the check with those precautions. Other special senses, including uncertain tremorsense applicability and Truesight/True Perception counteraction, require review. Vague senses do not pinpoint location; their awareness implications remain a GM decision. Target-dependent Stealth modifiers, degree adjustments, and incapacitated observers also request review. Such rows keep their previous state until the GM chooses an outcome.

Right-click a token as GM and click **Stealth** to open a blind detection-management card. Use its observer dropdowns to establish starting awareness (including unnoticed), resolve a review, or adjudicate Seek and other events. The same dropdowns appear on roll reports. **Reveal character** ends the tracked stealth, retaining hidden for invisible characters. Markers are generic PF2e effects; they do not apply a global Hidden condition that would incorrectly affect every observer. Manually applied native conditions remain in force independently; remove a global Hidden/Undetected/Unnoticed condition when transitioning to exclusively observer-specific management.

On a targeted **Strike**, a target that has not detected the attacker receives a local, non-stacking -2 circumstance AC penalty. The native `target:condition:off-guard` option is added for that Strike; damage automation must carry the attack's options forward. Blind-Fight prevents hidden-based off-guard, and Deny Advantage protects against equal/lower-level attackers. Off-guard immunity suppresses the module penalty; the GM adjudicates conditional immunity exceptions. After the attack, the module reveals the attacker to its tracked observers. Non-Strike attack rolls receive no module stealth off-guard. Other actions, speech, loss of cover, Seek, and condition expiry are **GM-controlled**, using the report controls; the module does not watch movement or infer unrolled actions.

Because Toolbelt 3.27.0 and Workbench 6.28.0 do not supply standalone hidden-target flat checks, this module rolls them itself: DC 11 against hidden/undetected/unnoticed targets, or DC 5 against Concealed. Blind-Fight reduces hidden checks to DC 5, removes Concealed checks, and makes adjacent equal/lower-level undetected creatures effectively hidden. Undetected/unnoticed checks and results are GM-only; the GM verifies the guessed square. A failed check means the attack has no effect. **Damage buttons and Workbench damage rolling are not blocked:** inspect the flat-check result before applying damage. Rerolling the attack does not reroll the original flat check. Save-only spells and custom workflows bypassing native attack checks are not automated. Disable the flat-check setting if installing a separate flat-check module; do not run two automations.

These states are exposed through the module API (`detectionState`, GM-only `setDetection`, `manageDetection`, `reveal`) for integrations. No compatibility with an arbitrary module expecting global condition items is implied.

### Stealth testing in a test world

1. Connect a GM and a separate player; keep the scene open on the active GM client. Use two observers with different Perception DCs, including one invisible to the player. Roll Hide with qualifying cover: confirm both appear only in the GM report, with different outcomes where appropriate.
2. Verify standard +2, greater +4, lesser/no-cover ineligibility, Concealed/Invisible exemptions, and Legendary Sneak/Very, Very Sneaky. Add native +2/+4 Cover and another circumstance bonus; verify overlap and Take Cover's Hide/Sneak distinction.
3. Set initial hidden/undetected using the GM token's Stealth card. Move, then roll Sneak. Verify success/failure/critical failure and no-cover endpoint outcomes. Check that dragging tokens alone neither rolls nor recalculates cover.
4. Confirm the PC sees only the generic effect while the GM sees the roll badge. Test per-observer visibility with separately owned observer tokens; a tracked hidden subject should retain native imprecise detection, while undetected should disappear from that observer's detection.
5. Strike an observer that failed to detect the PC, then one that noticed. Verify native AC presentation, existing off-guard not stacking, and reveal after the Strike. Check Rogue Sneak Attack damage separately with your workflow.
6. Test Blind-Fight, level-dependent Deny Advantage, scent with/without Foil Senses, tremorsense review, and Camouflage review. Correct a row with its GM dropdown and confirm the next attack uses it.
7. Attack hidden, undetected, and Concealed targets. Check DCs, failure notices, GM-only undetected results, and original flat-check reuse on an attack reroll. Do not apply damage after a failed check.
8. Disable Stealth and effect settings; confirm native visibility resumes and markers are removed when the GM opens the scene. Test report-only mode, multiple GM clients, missing GM, linked/unlinked tokens, and both supported Foundry/PF2e pairs before using this in a campaign.

Automated tests use integration fixtures, not a licensed live Foundry instance. Live rendering, third-party damage workflows, and unusual senses/feats still need the tests above.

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
- Reload required after changing the checkbox. Runtime supports core builds 13.351 and 14.370; other builds are intentionally skipped even though the manifest must express their encompassing range. PF2e versions other than 7.12.2 on v13 or 8.7.1 on v14 produce a warning. Other modules replacing the configured source class or token method after setup may conflict.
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
