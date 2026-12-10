# Scent and Seek hearing in 3D (1.6.0)

All settings are GM-only world settings under the Scent category. Seek always prepares scent when the observer has a prepared PF2e scent sense. Optional movement detection defaults off. It checks committed positions after movement animation, without rolling new checks or tracking Sneak routes. Search reuses the same reach checks.

## Rules and controls

Precise scent permits Observed through a valid physical scent path, independently of visual LOS. Imprecise scent permits Hidden; vague scent never reveals location. These are detection ceilings: successful Stealth and manual per-observer overrides still apply. Foil Senses supplies scent precautions while using Stealth; it is not permanent scent immunity. Seek still compares against the target's Stealth DC. Existing supported aroma suppression, Disappearance and incorporeal exclusions remain active.

Propagation ignores darkness, invisibility and visual concealment. Scent and Seek/Search hearing now propagate across elevations and native scene levels using their physical barriers. Scent additionally respects sight-blocking floor/roof tiles and native sight-restricting surfaces. Hearing uses sound-restricting surfaces instead. Roof cutout/fade rendering does not remove a physical barrier. Physical movement-blocking walls block air by default. Open doors pass; closed/locked doors default to blocking. Alternative door modes charge a fixed distance penalty (default 10 feet per crossed door), or halve the remaining range at each crossing. The optional adjacent-door exemption uses observer footprint distance within 5 feet and waives penalties only: it never opens a blocking door. Distances and configured penalties round down to multiples of 5 feet.

Wall configuration adds Scent propagation: physical rules, Always block scent, or Always allow scent. The forced choices override open/closed status. Sealed diagonal corners cannot be crossed.

The module retains PF2e's token rendering and native detection filter. Scent does not add vision sources, illuminate terrain or change fog exploration. A scent-only token can use the native outline rather than its normal visible artwork. GM-hidden tokens remain hidden. Undetected and Unnoticed targets do not render.

## Performance and boundaries

A bounded 3D, goal-directed search stores diagonal parity for the module's alternating 5/10 diagonal model. Valid direct paths avoid volume expansion. Completed reachable components are reused per observer, with lazy cached 3D connections queried through Foundry's wall and tile indexes. Moving targets test cached areas; observer/sense changes and relevant wall/door changes invalidate them. Distant wall updates preserve unaffected bounded areas. Rendering reads cached records and performs no path search or wall queries.

Square grids use native cell geometry. Gridless scenes use an internal 5-foot square lattice. Fractional token coordinates remain unchanged; one token center connects to the lattice. Final distances round down to 5 feet. This is a grid path approximation, not an exact continuous shortest-path solver: very narrow/subcell passages can be conservatively rejected. Hex grids are unsupported. Scent is no longer restricted to identical elevation or level labels. One center point samples each creature at mid-height, using the existing creature dimensions and overrides. Wall Height and native level intervals bound walls; native surface collision and alpha-tested tile footprints bound floors/roofs. Unknown legacy tile meshes use conservative rotated rectangular bounds. Infinite range uses a finite scene/target-height search bound. Searches are capped at 20,000 expanded states; incomplete/unsupported results request review rather than granting detection. No live Foundry performance or rendering certification is implied by automated fixtures.

Run `npm run benchmark:scent` to reproduce the deterministic synthetic benchmark (60x60 cells, 561 wall segments, 4 observers, 100 targets, 40-foot range; median of five runs). On the development machine:

| Method | Time | Area builds |
| --- | ---: | ---: |
| Previous straight-distance check, ignores walls | 0.16 ms | 0 |
| Wall-correct reference, repeated per target | 445 ms | 400 |
| Cached wall-correct search per observer | 7 ms | 4 |

The cached and wall-correct reference results match. The old straight-distance method detects unreachable targets and is not a correctness-equivalent comparison. A separate 40,000 warmed cell-lookup pass took about 6 ms with zero additional searches or wall queries; it excludes event-time endpoint/filter preparation. Timings vary by machine and scene. Benchmark JSON is generated locally under dist and is not installed.

## Live acceptance checklist

Test in a disposable world on both Foundry 13.351/PF2e 7.12.2 and Foundry 14.370/PF2e 8.7.1, first with only this module, then with your automation and Levels modules. Reload all clients after installation.

1. Use a real player with an owned observer. Test precise, imprecise and vague scent, finite ranges, darkness and invisible targets. Check precise with/without visual LOS, and no location for vague. Confirm unrevealed terrain and fog remain unchanged.
2. Seek around a wall, through an open door, against a sealed corner and against a closed door. Compare block, fixed penalty, and halved remaining range, multiple doors, both adjacency choices and wall overrides. In block mode adjacency must never bypass the door.
3. Test off-grid positions just below/above 5-foot boundaries, large footprints and gridless scenes. Tokens must never snap. Check vertical range, sealed floors/roofs, openings, level transitions and unsupported sense warnings.
4. Enable movement detection. Move a target, then the observer; verify refreshed detection only after committed movement. Close/open/move nearby walls and verify no stale reveal. Use the module API scentStats() for build/query counts: repeated renders must add no searches. Disable movement detection and verify Seek still works.
5. Roll successful Sneak with Foil Senses against a scent observer. Move without rerolling: stored Undetected/Hidden must persist. Test Legendary Sneak, aroma suppression, Disappearance and manual overrides. Seek must still use dice and Stealth DC; review warnings must not suppress supported computed results.
6. Open Stealth Management: verify amber GM override labels, live special-sense ranges and the scrollable list. Confirm all six settings categories save values, and existing strict-mode selections survive upgrade.

## Seek hearing (1.1.5)

Seek and Search also prepare a separate 30-foot imprecise hearing area with the same physical-wall paths, door policy, penalty and adjacency exemption. They share the graph cache pool and door policy, but keep distinct channel keys and reachable components because sight-blocking roofs and sound-blocking surfaces need different treatment. Hearing ignores aroma suppression and incorporeal scent exclusions; Deafened observers and explicitly silent targets cannot hear/be heard. Hearing never grants Observed. No hearing searches run during rendering or optional scent movement updates. Native hearing behavior outside Seek/Search is retained. The 30-foot radius and door model are table rules. Wall scent overrides now also apply to Seek hearing.

## Invisibility and Disappearance hotfix (1.2.1)

Ordinary Invisibility does not block scent propagation. Within range, precise scent can permit Observed through a valid physical scent path even when sight is obstructed. Imprecise scent caps awareness at Hidden; vague scent does not disclose location. Blinded observers can still use their nonvisual senses. Physical scent barriers still apply; precision is no longer downgraded merely because a visual path is absent.

Disappearance applies invisibility against precise senses. The physical scent-path cache remains available for an active Seek to find indirect signs, with a Hidden ceiling. It does not let precise scent automatically observe the target. See the Unseen retains its visual exception within its prepared range; Truesight counteract requires GM judgment. This follows the current [Paizo errata clarification](https://paizo.com/pathfinder/faq) rather than treating Disappearance as permanent immunity to Seek.

Relevant spell/condition changes invalidate cached target results, including effect expiry and removal, without discarding an unchanged reachable observer area. Rendering still performs no path/wall queries. Valid Undetected/Unnoticed Stealth and explicit GM overrides are preserved. Foil Senses supplies precautions rather than scent immunity. Negate Aroma and incorporeal exclusions still block scent applicability.

Regression checks: test Invisibility and Disappearance against precise/imprecise/vague scent, with and without geometric sight; repeat with Blinded/Deafened, outside scent range, through a closed door, with Negate Aroma, and after removing/expiring the spell effect. A successful Sneak remains Undetected until legitimately discovered. Check See the Unseen at, inside and outside its range. Truesight should request counteract attention without automatically observing the target. Reload clients and use Seek/Update on older saved assessments. Automated fixtures cover these rule paths; they do not certify live native rendering or every third-party module combination.

## Imprecise senses and Hide (1.2.3)

A confirmed in-range imprecise special sense cannot make a successfully hidden creature Observed. It knows the location, not the full details: Hidden. Without appropriate precautions, it also prevents Undetected/Unnoticed outcomes from ordinary Hide/Sneak/Avoid Notice resolution. Foil Senses or the GM's assume-precautions setting permits the normal dice-based Stealth outcomes. Out-of-range/blocked/vague senses do not impose this limit; uncertain applicability still requests review. This does not waive Hide's cover/concealment requirements or make Foil Senses automatic success.

A GM override is separate. If the popup shows Calculated: hidden and Override: observed, clear that observer's override in the hiding token's Stealth Management window. New GM chat summaries label the override and its separate calculation. Rolls and updates never silently clear an explicit override.

## 3D validation

Run `npm run benchmark:scent-3d` for the current synthetic 12x12 scene with 20 elevated targets and a 30-foot sense. Open-air preparation took about 1 ms; a sealed partition took about 130 ms cold and under 1 ms warm on the development machine. Warm checks perform zero new wall/surface queries. The original 2D benchmark above remains a historical reference, not a claim about live 3D rendering.

Seek and Search area membership includes vertical body distance. Newly placed bursts and Search areas use the seeker's elevation. Explicit visual detection uses the existing five eye-level origins and weighted body sample geometry regardless of the canvas vision setting. No 3D path search runs in rendering or animation callbacks.

## Native range and one-center propagation (1.9.7)

Range is checked with native PF2e token.distanceTo before any target wall/path queries. That retains native creature size and elevation behavior. Only in-range creatures enter propagation, with one mid-height center origin and one mid-height center endpoint. The center-path budget accounts for the difference from native size-aware distance, so a large creature does not acquire an unintended stricter center-distance range. Detours and configured door penalties still consume propagation budget. The reported native distance and physical path cost are separate. Ordinary hearing is imprecise and capped at 30 feet; an explicitly listed ranged hearing sense may extend it. A generic/unlimited native hearing detection mode alone does not extend ordinary hearing. Deafness, silence, walls, soundproof doors and roof/floor restrictions remain applicable.

## Directional hearing markers (1.9.8)

Configure Hearing detection ripple style in Seek & Search: Directional cone (default) or the original Round ripple. The cone is six open 60-degree Wi-Fi-like arcs, with no dot or radial edges, expanding toward the listener. Origin error is a numeric field, default 1 foot, clamped to 0–5 feet. Each qualifying trigger chooses a fresh uniformly distributed point within that radius of the heard creature. The animation starts on the line from the listener toward that randomized point, at 15 feet from the listener or at the randomized point when closer. Arcs grow toward the listener and stop at its snapshotted location. They indicate direction rather than the distant target location. Round mode retains the original circular location marker.

The existing duration setting and private owner/GM delivery remain. The trigger rules are unchanged: a newly rolled successful Seek/Search check only, not listener movement, door changes or passive updates. Animations add no vision, fog, token visibility or detection-state changes. Cone transport contains only the visual anchor and listener endpoint, not the exact target position or target identity. Native pulse timing, photosensitivity behavior and cleanup are reused.

Hotfix 1.9.9 treats a target cube corner touching an opaque wall as blocked for visual detection. Closed-door hearing stays Hidden and emits a ripple; opening the door permits normal visual detection. Visual and cover endpoint conventions have separate cache entries.

## Shared special-sense audit (1.10.0)

See [SENSES.md](SENSES.md). Ripple settings now use sensory labels while keeping existing setting keys/values. A confirmed vague-only contact can emit the user-approved directional cue at a newly rolled successful Seek/Search check only, while remaining Undetected and without rendering the target token. Vague cues always use the cone. Confirmed imprecise nonvisual contacts also share the cue service; precise contacts use the appropriate detection state and validated native filtered token marker rather than a vague cue. No passive update generates these pulses.

Version 1.10.3: no movement-triggered cue replay. Check-result re-evaluation never replays the animation, even minutes later. Duration is playback only.

Hearing 1.10.4: enabled state, acuity and range now come from the actor’s Hearing control (default Vague, 30 feet). Native Deafened and sound emission apply. Rank-2 Silence mutes only the sound source; rank-4 Silence blocks the existing 3D sound graph within/through its emanation. The aura does not change scent propagation.
