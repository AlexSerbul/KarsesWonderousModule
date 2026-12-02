# Door interactions

Control one owned creature adjacent to a door, then **Alt + left-click** its native door control. Change the combination in **Configure Controls → Karses Wonderful Module → Door interaction click**. Ordinary door clicks retain Foundry's behavior. Extended interactions require an active GM viewing the same scene.

The menu offers only currently applicable actions: Open/Close, Peek Inside, Pick a Lock, Force Open, Lock/Unlock with an assigned key, and Disable a Device for a discovered active trap. It refreshes when the door or inventory changes and validates ownership, adjacency and the door again before applying a rolled result. Movement closes the menu.

There are no separate Listen or Inspect buttons. Existing Seek/Search handles hearing and configured door/trap discovery. No extra discovery die is rolled.

## Configure one or several doors

Select the door walls and open wall configuration. The **Door interactions** section supports bulk editing: only changed fields are saved, preserving individual DCs, keys and unrelated native wall settings.

- **Peekable** allows the peeking action. **Soundproof** prevents existing Seek hearing propagation through the closed door, including when ordinary door penalties would allow it. Opening the door allows hearing again. Soundproof does not block scent.
- **Lock DC** and **Required successes** control picking. Successful picking adds one success; a critical success adds two. Failure does not erase progress and never unlocks the door. Relocking resets progress. A usable native thieves' toolkit must be in inventory; renamed native copies work, replacement picks alone do not. Reaching the requirement on a successful check unlocks the door.
- **Force Open DC** follows the current Lock DC when blank. Native success opens and marks the door broken, with a distinct icon. Broken doors cannot close or lock through either native controls or this menu until the GM clears **Broken door** after repair; critical success can avoid damage. Critical failure jams it, applying the native −2 circumstance penalty to subsequent Force Open attempts.
- **Secret door Stealth DC** enables discovery by Seek/Search. Blank disables automatic secret-door discovery. Success or critical success converts the secret door to a regular door while preserving its lock state, keys and remaining settings.
- **Trap Stealth DC**: blank means untrapped. A number makes the trap eligible for the same Seek/Search roll. A successful discovery adds a small trap warning overlapping the native door icon’s upper-right corner for the whole party. It inherits the door control's native visibility; it does not reveal doors through fog or expose an undiscovered secret door control.
- **Disable a Device DC**, **Disabling successes required**, **Disabling progress** and **Trap disabled** control disarming. Success adds one success; critical success adds two. Reaching the requirement disables the trap and removes its active warning. Critical failure pauses and alerts the GM to resolve the trap. Blank DC or success count leaves completion to GM adjudication.

Choose Manual, PF2e level-based DC/difficulty, or a compendium lock preset. Presets populate editable fields. Supported PF2e builds do not expose their DC helper publicly, so level presets use the native DC table, difficulty adjustments and active Proficiency Without Level variant. Unstructured compendium locks use validated standard lock tiers; unrelated items are rejected rather than guessed.

## Hazard drag-and-drop

Drop a PF2e hazard Actor from the Actors directory or a compendium into the door configuration. It links the hazard and fills its native Stealth DC. A single unambiguous native Thievery check in its disabling description supplies the Disable a Device DC. Review the fields before saving; all selected doors receive the preset, with separate progress per door.

Complex hazards leave the required successes blank. Multiple or unstructured disabling DCs leave that DC blank. Review the linked hazard for prerequisites, proficiency requirements, alternative skills, special sequences, reset behavior and reactions; those prose rules are not inferred automatically. The door action uses native PF2e Disable a Device, targeting the linked hazard Actor so native target-dependent rules can apply. Alternative hazard-specific actions remain available through its sheet.

If someone opens an **active trapped door**, including by an ordinary native click or Force Open, the active GM pauses the world and receives one short private message with a clickable linked hazard. Trap attacks, damage, reactions and other effects remain GM-resolved. Discovering a trap does not disarm it: opening a discovered active trap also pauses and alerts the GM. Disable it first to suppress the trigger. A Disable a Device critical failure uses the same alert and pause handler.

## Keys

Choose an existing Item or drop it into the editor to assign it to all selected doors. **Generate Key** opens an editable name, description and image picker, creates native equipment in the **Keys** Items folder, and assigns it to the selected doors. Key names/descriptions come from internal pools and can be changed before creation.

One key can operate multiple doors, and a door can accept several keys. Persistent item flags and native source identifiers recognize inventory copies and renamed keys. Locking/unlocking checks possession again and never consumes the item. The editor lists human-readable key names and supports removal from selected doors without clearing their other keys.

## Peeking and native systems

Peeking rolls native Hide once and resolves it through the existing Stealth system, including its applied effect, blind chat report, cover/feats/senses and per-observer records. Assessment completes before the view starts. Failure does not prevent peeking. Existing GM detection overrides remain independent and can mask a new calculated Hidden result until cleared.

Only the requesting client receives an additional native vision source at the doorway. The closed door and token stay stationary. A 60-degree cone follows the mouse, retaining native lighting, vision mode, elevation, surrounding wall geometry and fog behavior. Nonvisual detection modes do not receive extra reach from this source.

The doorway LOS polygon is built once, then intersected with the rotating cone. Mouse events coalesce to at most 20 updates per second with no idle polling or accumulated work queue. Escape, movement, changed walls/door state, scene changes, lost control, and actor/sense changes remove the temporary source and listeners.

Pick a Lock, Force Open, Hide and Disable a Device use native PF2e actions and roll options. Private rolls execute on the active GM. Native modifiers and initial degrees of success apply. Broken toolkits, unusual hazard requirements and reconciliation after a subsequent hero-point reroll require GM handling; the feature does not invent toolkit HP or a general hazard scripting engine.

## Private data and architecture

DCs, hazard references, keys and progress live in a private, NONE-permission JournalEntry text page, not player-readable wall flags or world settings. Keep that module journal private and include it in world backups. The store rejects player access grants. Public wall flags contain only the nonsecret peeking/soundproof options and the already discovered trap marker.

Player requests use server-authored ChatMessage creation events for identity validation; replies contain applicable actions and public state only. Checks execute on the active GM, revalidate pending results, and serialize writes. Concurrent first-time requests create one vault.

The feature is isolated under `scripts/doors/`, with injected document/roll/storage/detection adapters for future separation into another module. It reuses existing visual Seek geometry, one discovery pass, the existing hearing cache, native action rolls, and the existing per-creature state service. Separate Listen/Inspect propagation and duplicate result logic were removed. Shared physical scent/hearing connections remain shared unless a soundproof door requires distinct hearing connections.

## Verification

445 Node regression tests pass across the module. Door fixtures exercise action eligibility, ownership/adjacency/stale-result checks, native action dispatch, key copies, bulk patches, private vault initialization and concurrent writes, secret doors, traps, pauses, hazard links, disabling progress, native-control marker lifetime, and peeking cleanup. A 200-mouse-event fixture performs one doorway LOS build and coalesces rotation updates.

Browser DOM checks cover actual configuration inputs, dirty-only bulk edits, hazard drops and key assignment/name display. The 1.4.1 check additionally verifies visible native-form attachment and Configure Controls placement/persistence, including preserving old click preferences and GM-only editing. It used test document adapters. Native Foundry v13/v14 APIs were inspected, but these checks do not constitute a live Foundry multiplayer/GPU test; live acceptance of peeking, Wall Height, third-party modules and real player/GM clients remains pending.

Rules: [Pick a Lock](https://2e.aonprd.com/Actions.aspx?ID=2412), [Force Open](https://2e.aonprd.com/Actions.aspx?ID=2375), [Seek](https://2e.aonprd.com/Actions.aspx?ID=2301), and [Disable a Device](https://2e.aonprd.com/Actions.aspx?ID=2411). Peeking and configurable door acoustics are module/table options, not additional core PF2e actions.
