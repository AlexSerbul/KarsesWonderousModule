# Door interactions

Control one owned creature adjacent to a door, then **Alt + left-click** its native door control. Change the combination in **Configure Controls → Karses Wonderful Module → Door interaction click**. Ordinary door clicks retain Foundry's behavior. Extended interactions require an active GM viewing the same scene.

Every check offers a Roll/Cancel prompt first and opens the native PF2e modifier dialog on the active GM before rolling; cancelling either makes no roll or door change. Open/Close and key use remain native interactions without invented checks. The menu offers only currently applicable actions: Open/Close, Peek Inside, Pick a Lock, Force Open, Lock/Unlock with an assigned key, and Disable a Device for a discovered active trap. It refreshes when the door or inventory changes and validates ownership, adjacency and the door again before applying a rolled result. Movement closes the menu.

There are no separate Listen or Inspect buttons. Existing Seek/Search handles hearing and configured door/trap discovery. No extra discovery die is rolled. The blind Seek/Search report lists eligible secret doors and traps like creatures: target name, Stealth DC, colored degree and margin, including failures even after a trap is discovered. Existing markers survive a later failed check. Linked hazards open from their report names.

## Configure one or several doors

Select door walls and open wall configuration. **Door setup** contains:

- **Advanced** (collapsed by default): grouped lock checks, lock state, door behavior and discovery. Peekable and Soundproof are here; Soundproof does not affect scent. Mixed selections remain unchanged unless edited.
- **Door Stealth DC**: used for secret-door discovery. Blank ignores the secret door. Edit it and press Save, or submit the native wall form. Mixed values stay unchanged until edited.
- **Hazard drop box**: drop a PF2e hazard Actor. Its Stealth DC and supported disabling details configure the trap. Removing the assignment removes that trap setup.
- **Keys drop box**: drop existing Items or use Generate Key. Multiple keys are supported.
- **Lock drop box**: drop a PF2e lock Item. Structured native lock DC/complexity or validated standard PF2e lock tiers determine picking requirements. Unrelated items are rejected. Removing a lock resets its picking values to the existing default (DC 20, three successes); the native locked/closed state remains under GM control.

Dropped documents appear as clickable links below their boxes. Assignments/removals save immediately for the selected doors; Save changes only edited DC/toggle values. Removing one assignment from a mixed selection preserves different documents on the other doors. Existing unlinked trap/lock setups remain listed and removable. Opening this panel never rewrites unrelated settings or old peeking/soundproof choices.

Lock success adds one picking success and critical success two; failure preserves progress but never unlocks. Relocking resets progress. A usable native thieves' toolkit is required in inventory. **Force Open uses Lock DC by default**; Advanced can supply a separate Force Open DC. Leaving that override blank dynamically follows Lock DC. Success opens and breaks the door; critical success can avoid breaking it. Broken doors have a distinct icon and cannot close or lock. The GM can clear **Broken** in Advanced after resolving repairs. Critical failure jams the door, applying the native −2 circumstance penalty on later attempts.

The interaction menu displays only applicable actions, with icons, short descriptions and live door state. No private DC is included in player menu responses.

## Hazard drag-and-drop

Drop a PF2e hazard Actor from the Actors directory or a compendium into the door configuration. It links the hazard and fills its native Stealth DC. Supported native inline skill checks in its disabling description supply the available methods and DCs. The roll prompt offers alternatives such as Athletics or Religion, including explicit trained/expert/master/legendary prerequisites. Thievery uses the native Disable a Device action; other methods use the matching native contextual skill check. The drop saves immediately for all selected doors, with separate progress per door. Click the linked hazard to review its requirements.

Complex hazards leave the automated success requirement unset. Different supported method DCs remain separate and are resolved from the chosen method, including on older assignments. Prose-only/non-skill methods and unstructured success requirements remain GM-adjudicated; unsupported methods do not roll without a DC. Review the linked hazard for prerequisites, proficiency requirements, alternative skills, special sequences, reset behavior and reactions; those prose rules are not inferred automatically. Checks target the linked hazard Actor so native target-dependent rules can apply. Alternative hazard-specific actions remain available through its sheet.

If someone opens an **active trapped door**, including by an ordinary native click or Force Open, the active GM pauses the world and receives one short private message with a clickable linked hazard. Trap attacks, damage, reactions and other effects remain GM-resolved. Discovering a trap does not disarm it: opening a discovered active trap also pauses and alerts the GM. Disable it first to suppress the trigger. A Disable a Device critical failure uses the same alert and pause handler.

## Keys

Drop an existing Item into the Keys box to assign it to all selected doors. **Generate Key** opens an editable name, description and image picker, creates native equipment in the **Keys** Items folder, and assigns it to the selected doors. Key names/descriptions come from internal pools and can be changed before creation.

One key can operate multiple doors, and a door can accept several keys. Persistent item flags and native source identifiers recognize inventory copies and renamed keys. Locking/unlocking checks possession again and never consumes the item. The editor lists human-readable key names and supports removal from selected doors without clearing their other keys.

## Peeking and native systems

When an active saved Avoid Notice session exists, peeking reuses its current observer records without another roll or reactivating invalidated Stealth. Otherwise, peeking rolls native Hide once and resolves it through the existing Stealth system, including its applied effect, blind chat report, cover/feats/senses and per-observer records. Assessment completes before the view starts. Failure does not prevent peeking. Existing GM detection overrides remain independent and can mask a new calculated Hidden result until cleared.

Only the requesting client receives an additional native vision source at the doorway. The closed door and token stay stationary. A 60-degree cone follows the mouse, retaining native lighting, vision mode, elevation, surrounding wall geometry and fog behavior. Nonvisual detection modes do not receive extra reach from this source.

The doorway LOS polygon is built once, then intersected with the rotating cone. Mouse events coalesce to at most 20 updates per second with no idle polling or accumulated work queue. Escape, movement, changed walls/door state, scene changes, lost control, and actor/sense changes remove the temporary source and listeners.

Pick a Lock, Force Open, Hide and Disable a Device use native PF2e actions and roll options. Checks execute on the active GM. Pick a Lock, Force Open and Disable a Device are public rolls with hidden native DCs; public module summaries omit DCs and reconstructable margins. Peek Inside remains blind. Native modifiers and initial degrees of success apply. Broken toolkits, unusual hazard requirements and reconciliation after a subsequent hero-point reroll require GM handling; the feature does not invent toolkit HP or a general hazard scripting engine.

## Private data and architecture

DCs, hazard/lock references, keys and progress live in a private, NONE-permission JournalEntry text page, not player-readable wall flags or world settings. Keep that module journal private and include it in world backups. The store rejects player access grants. Public wall flags contain only the nonsecret peeking/soundproof options and the already discovered trap marker.

Player requests use server-authored ChatMessage creation events for identity validation; replies contain applicable actions and public state only. Checks execute on the active GM, revalidate pending results, and serialize writes. Concurrent first-time requests create one vault.

The feature is isolated under `scripts/doors/`, with injected document/roll/storage/detection adapters for future separation into another module. It reuses existing visual Seek geometry, one discovery pass, the existing hearing cache, native action rolls, and the existing per-creature state service. Separate Listen/Inspect propagation and duplicate result logic were removed. Shared physical scent/hearing connections remain shared unless a soundproof door requires distinct hearing connections.

## Verification

466 Node regression tests pass across the module. Door fixtures exercise action eligibility, ownership/adjacency/stale-result checks, native action dispatch, key copies, bulk patches, private vault initialization and concurrent writes, secret doors, traps, pauses, hazard links, disabling progress, native-control marker lifetime, and peeking cleanup. A 200-mouse-event fixture performs one doorway LOS build and coalesces rotation updates.

Twenty-seven current browser DOM checks cover the one-field/three-box editor, dirty-only bulk edits, typed hazard/key/lock drops, document links, Generate Key, Search in the HUD, restored toggles, Roll/Cancel skill selection and chat result reconstruction. The 1.4.1 check additionally verifies visible native-form attachment and Configure Controls placement/persistence, including preserving old click preferences and GM-only editing. It used test document adapters. Native Foundry v13/v14 APIs were inspected, but these checks do not constitute a live Foundry multiplayer/GPU test; live acceptance of peeking, Wall Height, third-party modules and real player/GM clients remains pending.

Rules: [Pick a Lock](https://2e.aonprd.com/Actions.aspx?ID=2412), [Force Open](https://2e.aonprd.com/Actions.aspx?ID=2375), [Seek](https://2e.aonprd.com/Actions.aspx?ID=2301), and [Disable a Device](https://2e.aonprd.com/Actions.aspx?ID=2411). Peeking and configurable door acoustics are module/table options, not additional core PF2e actions.

Peek Inside contributes its current clipped cone to the native roof vision mask on the peeking client. Turning or ending the peek updates the cutout without rebuilding doorway wall geometry. Native tile occlusion settings and elevation continue to apply. Discovered trap badges refresh on wall updates without requiring a door redraw, and retain their upper-right placement.

## Advanced door and lock controls (1.9.8)

Advanced starts collapsed. Lock checks contains Lock DC, optional Force Open DC and required picking successes. Lock state contains progress and jammed state. Door behavior contains Peekable, Soundproof and Broken. Discovery contains separate Door discovered and Trap discovered checkboxes; the existing Door Stealth DC field remains in simple setup above. Mixed checkboxes are indeterminate and stay unchanged unless edited.

Door discovered converts a secret door to a regular door; clearing it makes the door secret again. This preserves wall restrictions, lock state, keys and configuration. Trap discovered controls the existing party marker without arming/disabling the hazard or changing its Stealth/Disable DCs. Broken opens the door and prevents closing/locking; clearing it repairs the door without forcing it closed. GM configuration changes do not fire the trap trigger.

Only edited fields are saved across selected doors. Assigning a new lock loads its preset and clears its Force Open override; subsequent manual edits override the preset without editing the linked item. Hazard DCs and disable settings are absent from this editor and remain supplied by the hazard setup. Native wall geometry and open/closed/locked controls remain in their existing form.

## Roll ownership (1.10.5)

Door checks run on the user who clicked the menu, including the native modifier/roll dialog. An authority-issued one-use ticket links that roll to the specific door/action and requester. The GM retains the DC and applies the result only after revalidating the current door, ownership, adjacency and configuration. Non-authority clients never receive the DC. Pick a Lock, Force Open and Disable a Device stay public; Peek stays blind. Cancelled dialogs do not alter progress. Native degree adjustments are evaluated against the private DC on the GM. Rerolls retain the existing explicit GM-review workflow for door progress.
