# Detection states and GM tools — 1.2.0

## State records

Each observer-target pair has a calculated state and an independent optional GM override. The effective state uses the override while it is enabled. Calculations, cause tracking and Stealth invalidation continue underneath. Clearing an override applies the latest calculated state without rolling or rebuilding geometry. Legacy records are upgraded as they are used; no world migration deletes data.

When natural observation discovers a creature, its old Stealth result is invalidated for that observer. Returning to cover cannot reuse that result to become Hidden/Undetected again. Other observers keep their results. A new valid Hide/Sneak/Avoid Notice action can establish new results. Environmental limitations (invisibility, blindness, obstruction and senses) can still restrict awareness independently of an invalidated Stealth roll.

Records retain simultaneous causes and the latest calculated/effective transition with cause and timestamp. They are current records, not an unlimited event history. GM corrections remain a recorded cause until superseded by exposure or a new action.

## Overrides versus review corrections

The Stealth Management dropdown creates a persistent override, highlighted as such. Automatic updates do not remove it. Clear override (or Clear all) returns to the calculated state. Reveal ends the underlying Stealth session; an explicit override remains until cleared.

Chat shows a bold clickable **GM review required** label only to GMs. Results that can be calculated apply immediately. Click the label to inspect reasons, check/DC, senses, geometry and current record. Select one or several pairs, then apply selected corrections or dismiss selected reviews. Corrections update underlying detection and invalidate obsolete Stealth for that pair; they do not create overrides. An already active override remains independent.

Reviews use pair revisions. If movement, another action, an override change or a newer calculation has updated that pair, the old review cannot change it. Open current findings through Stealth Management after Update to review the latest assessment. Resolved/superseded reviews are marked. Dismissal suppresses identical findings until relevant assessment inputs change or a new action is rolled. Missing essential inputs still cannot produce a valid outcome.

## Automatic updates

Configure Settings → Module Settings → Karses Wonderful Module → Stealth & Detection:

- **Update scene stealth after creature movement** defaults off. When enabled, the active GM updates the current scene after character/NPC/familiar movement completes. Overlapping moves are combined; animation and dragging must finish. Loot, hazards, previews, rotation and unrelated actor changes do not trigger this scene update.
- Updates reuse saved rolls. They do not roll checks, track movement legality or operate continuously during rendering.
- Relevant invisibility/sense changes update existing calculated records on the active scene beneath overrides. Unrelated HP/item updates do not rebuild pair geometry. Off-scene geometry waits for its scene to be viewed and updated.
- Scent's separate movement setting remains independent. Search keeps its configured area; a global update refreshes active saved Search results, without new dice.

## Debugging and profiling

Enable **Detection debugging and profiling**, then reload to refresh Token Controls. The GM-only bug tool opens a local report. It shows calculated/effective states, overrides, simultaneous causes, transitions, Stealth validity, sample points, cover rays, polygon/path cache hits and calculation times. Show latest samples/rays adds a temporary noninteractive diagnostic overlay; it never becomes a vision source or changes fog. Hide overlay or disable debugging to remove it. Export saves a troubleshooting JSON file locally.

Debugging defaults off. Disabled collection performs no clock reads or sample-buffer writes. Enabled profiling retains the latest 100 measurements, up to 500 rays each; the window shows up to 250 pairs and 10 measurements, while export includes all captured entries. Scene teardown/disable clears measurements. Persistent detection records are separate from these temporary profiling buffers. Native internal polygon raycasts are not intercepted: the report exposes module cover/origin rays and native polygon sampling locations.

## Regression and live acceptance checks

343 Node tests cover state transitions, per-observer invalidation, new action recovery, override separation, revision-guarded bulk reviews, dismissal, latest assessment selection, invisibility beneath overrides, report-only mode, movement coalescing/animation waits and scene cancellation. Syntax checks include every runtime module. These are automated fixtures, not live Foundry/GPU certification.

In a test world, reload all clients and check:

1. Hide from two observers. Move into clear view of one and Update. Only that observer should become Observed. Return to cover and Update repeatedly: it must remain discovered. Roll a new valid Hide to regain Stealth.
2. Set an Undetected override; expose the target and Update. The manager should show calculated Observed beneath it. Clear override: Observed applies immediately. Add/remove Invisibility while overridden and check the underlying state changes.
3. Trigger a genuinely uncertain sense/feat case. Its computable result should apply immediately; only the GM sees the compact review label. Correct/dismiss selected pairs. Repeat using an old popup after a new check/update: stale corrections must be refused.
4. Enable movement updates. Move two creatures together, then individually. No extra dice/cards should appear. Moving loot/hazards or changing HP should not trigger global geometry. Change scene during an animation and verify the old scene is not updated afterward.
5. Enable debugging, reload and inspect/export a report. Compare center/corner samples, cover rays and cache counters. Disable it and verify overlays/data are cleared. Confirm player clients have no debug controls or review details.
6. Repeat around walls/windows, with invisibility, blindness, precise/imprecise scent and Foil Senses. Check native Hidden token rendering, external flat checks and fog behavior with your installed modules.

Synthetic benchmark (Node 22.16, 60×60 scene, 561 walls, four observers, 100 target cells, median of five): repeated wall-correct searches took about 496 ms / 400 area builds; cached searches about 9.0 ms / four builds with matching detections. 40,000 warm cell lookups took about 6.5 ms with zero extra builds/wall queries. The faster legacy straight-distance check is incorrect around walls and is not an equivalent reference. This is a synthetic CPU benchmark, not browser FPS or a promise for every scene.

Native token rendering, center vision, corner safety, wall/window geometry and fog remain the integration path. Special environmental assumptions, linked-token actor-wide conditions and third-party adapters retain their documented limitations. Reviews are advisory; automatic results are still approximations where a feat or environment needs GM judgment.

## Visual rendering and passive records (1.9.7)

An observer record saying Hidden or Undetected does not mean its subject is actively using Stealth. Only Hide, Sneak and Avoid Notice start tracking effects. Passive detection and GM state changes do not activate a Stealth session. Native unanimous condition projection remains separate from the tracking effect.

The render path reuses native visual point tests for ordinary sensory/geometry records. It does not run cover sampling, sound propagation, new geometry sampling or document writes. A short-lived observer-specific visual result is invalidated by environment, token pose, source polygon or saved-record changes. Active overrides, GM corrections, valid Stealth, external unseen conditions and invisibility are not bypassed. A successful ordinary Seek remains subject to the normal degree matrix; refreshing the same geometry is not a second success.

Background updates prioritize visual discoveries, skip their sensory checks and yield between bounded batches so native vision can paint before slower calculations and saved-record updates. This reduces blocking but is not a guarantee of a particular latency on every scene.
