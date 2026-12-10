# Sense audit — 1.10.0

Reviewed on 2026-12-06 against PF2e's prepared sense schema, native ability/feat descriptions, Player Core and current Paizo errata. This covers the full native sense-selector catalog; it is not a claim to parse every creature's custom prose or every third-party sense.

## Acuity and detection

| Acuity | Best detection | Module cue |
| --- | --- | --- |
| Vague | Undetected: presence without a located token | User-approved directional ripple, with the existing random error/duration settings. This directional information is a table option, not an additional PF2e entitlement. The target token remains unrevealed. |
| Imprecise | Hidden | Existing hearing cue and confirmed nonvisual location cues; native filtered markers where already supported. Never upgraded to Observed by acuity alone. |
| Precise | Observed, or Concealed when an applicable specific effect requires it | Validated contact may use the native sensory token filter without granting terrain vision. No vague cue for an Observed contact. |

These are ceilings, not automatic successes against Stealth. Normal Seek degrees remain: ordinary success from Undetected reaches Hidden; critical success can reach Observed through an applicable precise sense. GM overrides, corrections, valid Stealth and conditions remain independent per observer.

Rules: [precise senses](https://2e.aonprd.com/Rules.aspx?ID=2406), [imprecise senses](https://2e.aonprd.com/Rules.aspx?ID=2407), [vague senses](https://2e.aonprd.com/Rules.aspx?ID=2408), [special senses](https://2e.aonprd.com/Rules.aspx?ID=2409). Disappearance's precise-sense invisibility uses the [Paizo errata](https://paizo.com/pathfinder/faq).

## Native catalog

Prepared native acuity is used. Native mandatory precise senses retain their required acuity; other senses retain their configured vague/imprecise/precise value. Only configured special senses are added; ordinary hearing retains the requested 30-foot default.

| Sense | Handling and limits |
| --- | --- |
| Vision | Native vision modes, light, range, angles, five safe origins and walls. Clear sight runs before other senses. |
| Darkvision | Native darkvision and magical-darkness restrictions; walls and roofs still apply. |
| Greater darkvision | Native stronger darkness handling; no wall penetration. |
| Low-light vision | Native dim-light handling; does not supply sight in complete darkness. |
| See the Unseen | Shared range-aware native invisibility exception; requires visual contact and leaves applicable invisibility Concealed. It does not remove separate successful Stealth. |
| Scent | Native token range, one mid-height center endpoint per creature, cached physical propagation, door policy and sight-blocking floors/roofs. Aroma suppression and incorporeal exclusions remain. Precise scent can observe through a valid scent path without visual LOS. |
| Echolocation | Native mandatory precise acuity. Cached sound path and sound-blocking surfaces. Deafness and an applicable Silence effect disable it. A quiet target is not automatically immune to reflected sound. |
| Infrared vision | Native mandatory precise acuity. Range, visual angle, physical barriers and blindness apply; ordinary illumination is not required by the thermal channel. Creature-specific thermal exceptions require GM adjudication. |
| Lifesense | Configured acuity; living/undead essence, not an ordinary construct. Physical barriers apply. Eclipsed Vitality supplies lifesense precautions and concealment against precise lifesense alone. Native essence-registration feats are respected. |
| Thoughtsense | Configured acuity. Mindless creatures and unconditional mental immunity are excluded. Physical barriers apply by default. A hazard's thinking nature requires confirmation. |
| Spiritsense | Configured acuity. Living/non-mindless undead and haunts; excludes ordinary constructs, mindless creatures and non-haunt hazards. Physical barriers apply. Unknown/projected spiritual essence remains an adjudication point. |
| Bloodsense | Configured acuity and range. Blood presence is not reliably structured in actor data, so it requires confirmation. Bleed immunity alone is not treated as proof of bloodlessness. Physical barriers are checked. |
| Tremorsense | Configured acuity. Native flying/hovering statuses exclude contact. Shared solid surface and movement/burrowing remain explicit requirements; equal elevation alone does not prove them. A sight-blocking wall does not itself prove that ground vibration is blocked. |
| Wavesense | Configured acuity. Shared liquid and target movement must be confirmed; equal elevation or water-themed traits do not prove a connected body of liquid. |
| Motion sense | Configured acuity and range. Source-specific vibration/air/movement applicability requires confirmation; merely owning a movement speed is not evidence of current motion. |
| Electromagnetic sense | Configured acuity and range. Living/technological signature and electromagnetic interference depend on the granting ability and environment; unknown facts remain for review. |
| Magicsense | Configured acuity and range. Magical signature, barriers and identification depend on the granting ability; not every actor is assumed to have a detectable aura. |
| Truesight | Native mandatory precise acuity and native/default range. Physical visual barriers and blindness apply. Magical counteract results are not invented or automatically bypassed by the environmental-assumption setting. |

Specific ability text can override generic assumptions. Unstructured exceptions are not silently inferred from names or artwork; the GM can use the existing review/correction tools. The optional special-sense automation switch retains its existing manual-adjudication behavior; scent remains independently active. Environmental assumptions remain explicitly labeled rather than becoming universal rules.

## Effects and Stealth

- Ordinary Invisibility does not erase an applicable precise nonvisual sense. Disappearance suppresses precise sensory observation; indirect Seek remains limited to Hidden where supported.
- Foil Senses and described precautions enable legitimate Stealth attempts; they do not grant permanent sense immunity or change acuity. Eclipsed Vitality applies only to lifesense. Independent observers keep independent results.
- Detection does not create a Stealth tracker. Only Hide, Sneak and Avoid Notice activate tracking effects. Search and cues do not activate them.
- Vague detection cannot reveal a hazard's exact token/position or mark it discovered merely because the roll succeeded. Unknown contact requirements generate a GM-only review row without applying speculative states or cues.

## Work and caching

Native token-to-token distance gates nonvisual paths. Out-of-range targets do not start path queries. Clear visual observation exits before special-sense work. Physical special-sense channels use a single center ray/path, not combinations of footprint corners. Scent retains its bounded shared propagation cache for detours and door penalties.

Compatible senses share a cached physical channel. Cache keys include environment revision, native geometry revision, endpoints/elevation/levels, native backend and source polygon. Movement, doors, walls, roofs, conditions and relevant sense changes invalidate the appropriate snapshots. Strict visual endpoint contacts prevent cube corners touching a closed door from being mistaken for open sight; attack-cover conventions remain separate.

Rendering a saved precise contact only reads its validated snapshot and existing native filter; it creates no terrain vision and does not raycast. Stale contacts are rejected after movement/environment changes. Repeated normalized reads reuse cached paths. Debug mode records special-sense center-path cache hits and ray profiles; inactive debug does not allocate profiles. No new persistent listeners or polling loop were added.

Cue triggers remain a newly rolled successful Seek/Search check only. Listener movement, ordinary door updates and passive detection do not emit repeated cues. Private cue packets contain the approximate anchor and listener endpoint, not a distant target's precise position or identity. Vague cues always use the cone, even if precise round location markers are selected for other detections.

## Verification and remaining live checks

591 automated tests and syntax checks passed. Added matrices cover native range boundaries and acuity limits; compatible-channel reuse; blocked/open doors; warm reads with no new physical queries; deafness/Silence; ordinary Invisibility versus Disappearance; target signatures; Eclipsed Vitality and essence registration; vague cues staying Undetected; review-only unknown contact; and read-only precise contact rendering.

Synthetic count checks show one physical channel query shared by three compatible senses, zero additional queries across 100 unchanged reads, and zero target path work after an out-of-range rejection. These are operation counts, not a live-frame-rate claim.

Live Foundry 13/14, PF2e, Levels, roofs/alpha holes, linked tokens and actual GPU animation remain an in-world acceptance check. Surface/liquid connectivity, aroma/wind, thermal/energy interference, projected spirits, unusual creature-specific exceptions and magical counteracts cannot all be established from the currently available structured actor/scene data.

Version 1.10.3: no movement-triggered cue replay. Check-result re-evaluation never replays the animation, even minutes later. Duration is playback only.

## Configurable Hearing (1.10.4)

Hearing appears in the native NPC Senses selector; PCs can configure it from their Perception sidebar. Enabled, Vague, 30 feet is the requested default (ordinary PF2e hearing is imprecise). Configure all three acuities and a non-negative range. Existing explicit prepared hearing values remain usable until overridden. The actor flag supplies this module-supported sense without injecting unsupported types into PF2e's native actor schema.

Vague hearing keeps the creature Undetected and can play the approved directional cue at a newly rolled Seek/Search. Imprecise hearing caps detection at Hidden; precise hearing can support Observed while respecting the Seek degree matrix, range, path and Disappearance. Hearing grants no visual terrain. Deafened disables all hearing. Native sound-emission restrictions and the native Silence effect suppress sound from the target. Rank-2 Silence does not prevent its bearer hearing others. Rank-4 Silence blocks sound within or passing through its 10-foot emanation; event-time 3D propagation can find legitimate paths around the aura. Special sound channels also test this barrier. Effects must be applied to the scene actors with their correct rank; spell text in an unapplied chat card creates no sound barrier.
