# Optional eye-height vision and 3D cover — 1.3.2

Available in the 1.3.2 release through the existing stable manifest. 2D remains the default. Keep a test-world backup and reload every client after switching builds/modes. Start live acceptance in a test scene before enabling 3D in an active session.

## Settings and dimensions

Configure Settings → Module Settings → Karses Wonderful Module → Vision → **Vision and cover geometry** selects 2D (default) or 3D. Reload clients after changing modes. **3D hierarchical occlusion** is optional and defaults off.

GM Token Configuration and Prototype Token Configuration expose width, length, height (feet), and eye-height percentage overrides beside the ordinary dimensions/elevation controls. Blank/zero uses the default. Prototype overrides apply to tokens created from that prototype; existing tokens need their own edit. These flags do not resize artwork or change native token grid occupancy. Programmatic actor-level defaults are also read from this module's dimensions3D flag, with token overrides taking precedence.

| Size | Default width × length × height |
| --- | --- |
| Tiny | 1.5 × 1.5 × 1.5 ft |
| Small | 3 × 3 × 3 ft |
| Medium | 5 × 5 × 5 ft |
| Large | 10 × 10 × 10 ft |
| Huge | 15 × 15 × 15 ft |
| Gargantuan | At least 20 × 20 ft footprint; 20 ft height |

A larger Gargantuan native footprint expands the default horizontal dimensions; GM overrides can increase any dimension, including height. Feet are PF2e scene units; other measurement units are not converted. Footprints are axis-aligned and ignore artwork rotation/texture scaling. Native Token document geometry determines positions. Foundry v14 updates those values along the animated path, so vision follows its animation positions; the module does not independently interpolate the artwork. Source coordinates use Foundry’s integer rounding and actual native center wall offset.

Rendered vision uses the proven native five-point pipeline: token center and four slightly inset token-footprint corners at base elevation + 90% of creature height (or the chosen eye percentage). The existing native bidirectional sight/physical safety checks reject corners on/across walls. Native source polygons, lighting, detection modes, condition filters, fog and animation remain responsible for rendering. There is no full-body cache gate or body sampler in ordinary rendering/movement. Width/length overrides define the body used for 3D calculations; native rendered corner positions retain the token footprint.

The target body is split along square grid boundaries into occupied horizontal columns, clipping partial/off-grid edge columns. Each column spans the full body height and contributes **eight corners plus its center**. There are no extra stacked vertical cubes. Adjacent columns share vertices. Those vertices are deduplicated, and their weights are summed: a 2×2-column body has 36 logical samples represented by 22 unique points. A vertex shared by four columns retains weight four. This is mathematically equivalent to testing the original 36 samples separately.

Gridless scenes use virtual five-foot columns. Hex grids are currently unsupported in 3D. A 10,000-column safety limit rejects an oversized footprint rather than silently approximating it.

## Walls and native integration

Wall Height's current wall-height bottom/top flags and legacy wallHeightBottom/wallHeightTop data supply vertical bounds. Missing bounds are infinite. Rays test elevation at the actual wall intersection, not just the attacker's height. Open doors permit sight; windows, proximity, directions and limited walls retain native inclusion rules through an isolated native polygon inclusion probe. The probe has no token-body height context, preventing Wall Height's horizontal-plane test from replacing the sloped ray test.

Foundry v14 native surface collision is also checked, retaining region floors/ceilings. Changes to walls, doors, regions, scene environment, geometry and relevant lighting invalidate the necessary collision context. Cross-native-level token sight is denied and attack cover reports unavailable; this build does not guess about different native Level surfaces. Same-level tokens can have different elevations.

Native visual detection is left untouched and decides LOS, range, lighting, angle, conditions and filters. Native Hidden outlines remain only where the established detection/Stealth pipeline calls for them; a missing body cache cannot force normal tokens into outlines. Scent, fog, terrain and roofs do not gain a custom renderer. Explicit Seek/Search use 3D body sight with early termination, then retain their existing special-sense/Stealth logic. Routine detection reads use native eye-height polygons.

This is a wall-volume/token-sampling system, not a general 3D mesh engine. Roof tiles remain controlled by their native occlusion mode. Terrain/fog are still native horizontal vision-source projections; finite-height body sampling does not turn them into volumetric terrain rendering. Arbitrary 3D models and third-party tile solids are not inferred. v13 floor/ceiling solids supplied only by third-party Levels geometry are not added to the new ray engine. Wall Height/Levels/roof integration requires live acceptance testing on the supported builds.

## Cover and migration

The GM controls a category for exact 0% and for each positive 20% band. Defaults:

| Visible fraction from the best single origin | Cover |
| --- | --- |
| 0% | Not visible / blocked line of sight |
| More than 0%, up to 20% | Greater |
| More than 20%, up to 40% | Standard |
| More than 40%, up to 60% | Lesser |
| More than 60%, up to 80% | None |
| More than 80%, up to 100% | None |

This convention preserves the previous mapping at 0/1/2/3/4/5 of five points. The active GM migrates existing custom categories once; already saved percentage settings are preserved, and hidden old settings remain available for backward compatibility. Both modes use the migrated choices. Arbitrary/nonmonotonic GM category mappings remain supported.

3D attack cover uses the largest weighted visible fraction from one of the five safe origins; it never unions points seen from different origins. Take Cover and existing nonstacking AC behavior remain in the attack path. Blocked is still a warning rather than cancellation of the roll. The old relaxed sampling margin belongs to the existing 2D cover path. 3D uses its explicit full-height points without shifting those points to gain a better result.

Full 3D percentage cover runs only when attack cover is requested. Ordinary rendering uses native eye-height source polygons and never prepares full-body LOS matrices. The pre-existing Hide/Sneak cover eligibility and cover-bonus calculations intentionally retain their established 2D path; they do not run the new 3D percentage solver. This preserves that behavior but means vertically unusual hiding situations still need GM adjudication in this development build.

## Optimization and exactness

- Shared target points retain summed weights.
- Previously visible points are prioritized, followed by central and nearby 3D samples. Priority affects work order, not weights or outcomes.
- Cover retains a lower/upper bound on the best-origin visible percentage. It can stop when every category band intersecting that interval has the same category, including with nonmonotonic GM settings. An early stop reports the interval, with exact percentage/count left null; it never presents an unmeasured percentage as exact.
- Optional hierarchy proves empty swept regions clear only when no native surface can intervene. It proves blocked regions only when the same normal two-way rectangular wall blocks every corner of the enclosing region. Ambiguous regions subdivide; remaining ambiguity uses individual rays. Limited/proximity/directional walls are not guessed into whole-region proofs.
- Explicit boolean body sight stops once visibility is established. Ordinary rendered vision uses native tests instead; it does not build per-observer full-body visibility matrices.
- Geometry persists until its token/dimensions/grid signature changes. Collision and native-inclusion caches are bounded at 20,000 entries each; adaptive pair preferences are bounded at 1,000 pairs. Unchanged rays survive movement-only updates. Wall/environment changes invalidate collision context; stale native entries fail closed until rebuilt.
- Native source/position animation updates retain the same five-point pipeline as 2D, raised to eye height when 3D is selected. There is no automatic body preparation or body raycasting during movement. Dimension override edits coalesce a native source refresh. Unrelated Stealth flag writes/HP changes do not rebuild body geometry.

The existing GM debugger now collects 3d-attack-cover, 3d-vision and 3d-native-preparation profiles, including elevations, weighted/raw/unique counts, raycasts, subdivisions, classified samples, interval stops, collision cache hits/misses and timings. The overlay is a 2D projection of samples/rays; export retains elevations. Debugging remains off by default.

## Reproducible benchmark

Run npm run benchmark:3d. The synthetic benchmark uses 35 finite-height walls, two observers, twenty Medium/Huge targets, 40 attacks/pass, Node 22.16 and the median of five cold runs. It compares the existing strict 2D solver, exhaustive weighted 3D, optimized 3D and optional hierarchy. All 3D methods must produce identical categories. 2D has different geometry and is not expected to give the same categories. A warmed-cache pass is primed with exhaustive rays before measurement.

Timings vary; the measured report is in the local ignored dist/geometry-3d-benchmark.json. In one run, 2D took about 3.7 ms/40 attacks, exhaustive 3D 30.4 ms, adaptive 3D 26.3 ms and hierarchy 30.7 ms. Hierarchy reduced uncached rays from 8,356 to 1,969 but increased total spatial queries; fewer rays did not make that scene faster. A warm 3D pass took about 14.7 ms and made zero new collision/spatial queries. These are synthetic CPU results, not browser FPS or a guaranteed improvement. Native inclusion probes, surface collision, rendering and third-party module overhead require real-world measurement.

## Live acceptance checklist

Automated tests compare duplicate/weighted sampling, 800 randomized interval/adaptive cases, 70 randomized hierarchical scenes, custom category bands, finite walls, elevation, door/window inclusion, surface collisions, migration, source eye height, native cache reads and animation batching. They do not certify a live Foundry/PF2e session.

1. In a test world, compare default 2D behavior before enabling 3D. Enable 3D and reload every client.
2. Inspect Medium/Large/Huge/Tiny dimensions and eye positions in debugging. Set custom height and eye percentage in Token Configuration and verify the next native source initialization uses them.
3. Attack a full-height target behind a low wall, a taller wall, an elevated wall and an open/closed door. Change elevation on both tokens. Compare optimized and exhaustive categories in the developer test harness.
4. Test transparent, proximity and one-way windows, limited walls, exact wall contacts and sealed diagonal corners. Verify sight respects light, cones, invisibility and native Hidden filters.
5. Exercise partial/off-grid footprints and a 2×2-column body. Debug output should show 36 logical points and 22 unique points for an aligned 2×2 body.
6. Enable/disable hierarchy. Categories must agree; debug intervals may differ. Try customized category mappings and percentage boundaries.
7. Move several tokens together and edit walls/doors/regions. Verify native eye-height vision follows the animation, normal visible tokens retain normal rendering, the body-sampler counters remain unchanged, and movement creates no cover rolls.
8. Check fog, roofs, Seek/Search, per-observer Stealth, flat checks and Mirror Image. Then switch back to 2D and reload to check fallback behavior. GM adjudicates vertically unusual Hide/Sneak eligibility until that separate path is upgraded.

## Historical 1.3.1 animated-vision benchmark — no longer the runtime path

Run npm run benchmark:3d-motion. It compares 24 fractional-position movement steps with 2 active vision observers, 8 targets and 18 finite-height walls, using the median of three runs. Every observer-target sample visibility set must match the full-scene/per-ray-query reference. One measured run took 132 ms for the reference and 45 ms for affected-pair/batched-query preparation across all 24 steps. Spatial queries fell from 16,620 to 156; both performed 16,176 uncached rays. This is an algorithm comparison, not a measurement of the old build's browser FPS. The report is saved under ignored dist/geometry-3d-motion-benchmark.json.

The 1.3.1 body-matrix preparation path was removed in 1.3.2 following live lag reports. The synthetic speedup did not establish acceptable browser performance. The current regression measures zero additional body-sampler rays, spatial queries or pair preparations across 120 movement frames; the native five-point pipeline still performs its established source-polygon and corner-safety work. This is not volumetric terrain rendering.

## Active detection geometry (1.6.0)

Explicit Seek/Search checks use 3D visual body sampling independently of the canvas rendering setting. Scent and active hearing use a bounded, cached 3D propagation lattice. Cross-level reach is governed by actual wall intervals and horizontal surface barriers rather than matching level labels. Shared surface checks use native scene surfaces and sight-restricting roof/tile geometry, with native texture-alpha containment where available. Hearing uses sound restrictions. See SCENT.md for limits and benchmarking. Ordinary canvas rendering and native fog stay unchanged.
