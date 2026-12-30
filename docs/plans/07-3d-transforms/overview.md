# 3D transforms and 3D scene compositing plan

Date: 2026-12-29
Status: planned; implementation awaits explicit user order

## Context

Plan 06 added bounded 2D group compositing and lazy chunk loading. The remaining
scene gap is CSS 3D. A rotated card, a tilted image, a `preserve-3d` stack of
layers, or a `perspective` ancestor still falls back to native HTML because the
compiler, planners and renderer only prove 2D affine geometry.

The user requirement is parity plus depth: anything supported in 2D must work
with a 3D or projective matrix, and 3D must add capabilities 2D does not have.
Those extra capabilities are `perspective` and `perspective-origin`, 3D
transform functions, 3D transform-origin, `backface-visibility`,
`preserve-3d` multi-plane rendering contexts with depth ordering, combined
blur/color-filter/blend/mask effects on projected groups, 3D containing-block
and stacking behavior, and 3D projected glass panes.

The comparison library remains a product reference only. This plan never adds
its name, URL or attribute names to any file.

The Plan 06 workspace baseline is 182 test files and 2,363 tests, Chromium CSS
coverage 130 checks, WebKit CSS coverage 128 checks, container checks 32 in both
engines, managed scene 82 assertions and viewport assets 95 checks. Bundle and
performance numbers remain report-only.

## Scope

Included:

- A pure 4x4 matrix and CSS 3D transform core: `matrix3d`, 3D translate,
  rotate, scale, skew combinations, `perspective()` transform function,
  individual `translate`, `rotate` and `scale` 3D forms, 3D transform-origin,
  `perspective`, `perspective-origin`, `transform-style` and
  `backface-visibility`.
- Projective plane math: forward and inverse homography for a local plane,
  projected corner polygons, near-plane clipping against positive `w`,
  convex polygon triangulation, sign and facing checks, projected AABB and
  shared budgets.
- A bounded projected-plane WebGL1 pass for leaf and group source textures:
  inverse homography sampling, backface visibility, near-plane clipping,
  ancestor and local clips, mask coverage, opacity and source-over blending.
- 3D parity for existing leaf, pseudo, image, SVG, icon and affine-wrapper
  transform paths.
- 3D bounded group transforms with filter chains including blur, blend modes,
  opacity, clip and mask combinations, reusing the existing offscreen group
  target and filter/blend passes.
- `preserve-3d` rendering contexts with multiple planes in one bounded context,
  depth sorting and a prototype gate comparing sorted painter planes, optional
  depth-buffer accumulation and plane slicing for intersections.
- 3D stacking order, z-index participation, fixed and absolute containing
  blocks, overflow and clip intersections, and region culling for 3D content.
- 3D transformed glass panes in managed scenes through a prototype gate that
  renders the pane result offscreen and projects it, with an honest fallback if
  the refraction or budget proof fails.
- 3D fixtures, baseline probes, positive, negative and regression pixel tests
  in Chromium and Playwright WebKit, report-only bundle and performance
  measurements, lazy loading of 3D code, documentation and honest device
  status.

Excluded:

- An arbitrary 3D engine, scene graph, meshes, cameras, models, physics or
  WebXR. This plan covers CSS 3D transforms and CSS 3D rendering contexts only.
- Animated 3D transform keyframes. Animated transforms remain subject to the
  existing translate-only animation rule unless a later plan proves them.
- Arbitrary CSS 3D features outside the parsed grammar, such as `calc()` inside
  computed 3D transform arguments when the browser does not resolve it to
  simple lengths, or non-finite and singular matrices.
- Closed Shadow DOM, URL or complex masks, border-image `round`/`space`,
  custom markers and counters, rich inline text whose local layout cannot be
  measured untransformed, active editing controls, native widgets, iframes,
  object and embed content.
- Glass panes or live media inside a projected flat group. 3D transformed
  glass panes are handled only by Phase 10's explicit pane projection gate.
  Live media inside a projected plane stays on fallback.
- 3D transforms on transformed or scaled ancestors when the composed matrix
  cannot be proven within budget, and unbounded or ambiguous plane
  intersections when the Phase 5 prototype rejects slicing.
- A new runtime dependency, public export change, bundle threshold or
  performance gate. Measurements stay report-only.
- Commit, push, publish, deploy or version bump without explicit user order.

## Parity matrix

| 2D capability | 3D parity target | 3D-only capability |
| --- | --- | --- |
| Leaf box, pseudo, image, SVG, icon and affine-wrapper transforms | Phase 6 projects the same sprite/texture through a 3D matrix | Perspective, 3D rotate, translateZ, 3D origin z, backface visibility |
| Bounded group transforms with opacity, clips and sigma-0 color filters | Phase 7 adds 3D matrices to bounded group rendering | Blur plus color, blend and masks combined with the projection |
| Perspective and transform-origin on ancestors | Phase 2 and 9 compose ancestor perspective and containing blocks | `perspective`, `perspective-origin`, 3D transform-origin |
| Container snapshot and managed scene compilation | Phases 6 to 9 use the shared compiler and renderer | `preserve-3d` depth-sorted planes in Phase 8 |
| Stacking contexts and direct paint order | Phase 9 extends stacking and containing-block proofs | 3D z-depth ordering, backface culling, projected clips |
| Marked container glass snapshots | All phases keep container snapshot routing | 3D transformed glass panes in Phase 10 if the gate passes |
| Lazy scene and container code | Phase 11 keeps 2D scenes free of 3D chunks | Report-only 3D bundle and workload measurements |

## Constraints

- React and React DOM stay peer dependencies at `>=18`. Runtime dependencies
  stay empty. Existing public exports, fallback classes, DOM ownership and
  accessibility stay unchanged.
- Never keep a partial projected plane, partial group or partial 3D rendering
  context after a proof fails. Fallback preserves the existing issue contract
  and native HTML or CSS painter behavior.
- Stay WebGL1 compatible. A WebGL2-only path may be prototyped only when a
  WebGL1 fallback remains, and the default peer of the current renderer must
  stay supported on WebKit.
- Shared limits remain conservative: 4096 px per side, 2,000,000 pixels for
  nested buffers and 600 nodes. 3D projected AABBs, textures, blur targets and
  blend snapshots share the same nested pixel budget.
- Preserve the Plan 06 2D paths and their pixel results. 2D fast paths stay
  synchronous and Magic 3D parsing stays behind the 2D proof when a matrix is
  truly 2D.
- One phase per wave may edit shared files such as `src/scene/dom-scene.ts`,
  `src/scene/renderer.ts`, `src/scene/types.ts`,
  `src/scene/filtered-group-plan.ts`, `web/app/lab/page.tsx` and
  `web/scripts/verify-3d-coverage.mjs`. Helper phases run in parallel on new
  disjoint modules and merge through one integrator.
- Browser evidence uses Chromium and Playwright WebKit. Firefox is attempted
  and recorded with its exact error when launch fails. Headless evidence never
  proves real iPhone thermal behavior.
- No file or code may mention the comparison library by name, URL or attribute
  names. Never commit `web/public/__review__/` or screenshots. Close every
  agent-browser session.

## Alternatives

- **Chosen for 3D math: explicit 4x4 matrices and plane homographies.** A
  single `Mat4` model parses every CSS 3D function and carries perspective
  through the tree. Extracting the destination plane homography avoids
  persisting a separate projection path for every transform function. A
  stack of 2D affine transforms was rejected because it cannot represent
  perspective, depth or `preserve-3d`.
- **Chosen for projected sampling: inverse homography WebGL pass.** One
  destination pixel maps through the inverse plane homography to a local source
  point, so the group remains sharp at frame raster scale and clips and masks
  stay evaluable in shader space. Canvas 2D baking was rejected because it
  cannot do perspective or reliable 3D alpha edges and would round-trip
  textures.
- **Chosen for near-plane handling: clip the projected quad against `w > eps`
  before draw.** Rejecting every plane that crosses the camera plane would
  leave common CSS `perspective` close-ups on fallback. A prototype gate still
  keeps the conservative fallback if polygon triangulation, winding or
  antialias coverage fails in either engine.
- **Chosen for `preserve-3d`: bounded plane context with a prototype gate
  between sorted painter planes, depth accumulation and plane slicing.**
  Planes are compiled as separate projected textures with cumulative 3D
  matrices. Painter sorting is WebGL1 friendly and alpha-correct for separated
  planes, while depth buffers need transparency rules and intersecting planes
  need polygon slicing. Phase 5 measures all three before integration; any
  rejected case becomes an explicit fallback boundary.
- **Chosen for 3D glass panes: offscreen pane render then projected plane
  composite.** 2D glass refraction cannot be transformed by projecting its
  final quad alone because the scene source must match the pane backing. A
  Phase 10 gate compares projected pane output with native fallback and keeps
  native fallback if refraction alignment, budget or hit-test behavior cannot
  be proven.
- **Chosen for lazy loading: browser-only dynamic imports for the 3D modules.**
  The 2D scene must not pay for the 3D parser, planners or passes. Static
  imports from 2D entry paths were rejected because they regress the Plan 06
  bundle result.

### Design gates

- Phase 1 records the canonical `Mat4` layout, transform composition order,
  origin and perspective formulas and supported CSS grammar before any paint
  wiring.
- Phase 3 proves inverse homography sampling, backface culling, near-plane
  clipping, clip and mask coverage and alpha edges in Chromium and Playwright
  WebKit before compiler integration.
- Phase 5 compares sorted painter planes, depth accumulation and intersection
  slicing and records the keep or reject decision before `preserve-3d`
  integration.
- Phase 7 proves 3D plus blur, color filter, blend, opacity, clip and mask
  ordering and shared pixel budgets before flipping combined group probes.
- Phase 10 proves or rejects projected 3D glass panes with explicit evidence
  and fallback boundaries.
- Phase 11 records the full matrix, bundle and workload deltas against `0.6.0`
  and the Plan 06 workspace as report-only information. No threshold accepts
  or rejects a phase.

## Applicable skills

- **poteto-mode** for principles, decisions, verification and reply style.
- **how** over the scene compiler, filtered group, renderer, stacking and
  media optics before changing them.
- **test-driven-development** for parsers, planners, shader passes, compiler
  integration and fallback decisions.
- **systematic-debugging** and **verification-before-completion** when pixels,
  winding, alpha edges or engines disagree.
- **typescript-best-practices** for matrix types, projected plan unions and
  exhaustive fallback reasons.
- **control-ui** or the repository agent-browser workflow for browser-visible
  phases. Close every session.
- **show-me-your-work** for phase decisions and measurement records.
- **unslop** for prose and **deslop** over each diff before any ordered commit.
- **requesting-code-review** and **babysit** after any PR the user requests.

## Work distribution

Shared write targets are `src/scene/types.ts`, `src/scene/dom-scene.ts`,
`src/scene/renderer.ts`, `src/scene/filtered-group-plan.ts`,
`src/scene/group-compositing.ts`, `src/scene/group-transform.ts`,
`web/app/lab/page.tsx`, `web/scripts/verify-3d-coverage.mjs`,
`AGENT-GUIDE.md`, `README.md`, `docs/knowledge/*` and `tsup.config.ts`. Only
one phase per wave may edit a shared file. Helper modules and unit tests run
in parallel worktrees or disjoint files and merge through one integrator in
phase order.

| Wave | Phase | Suggested owner | Main write scope | Depends on |
| --- | --- | --- | --- | --- |
| 0 | [Phase 0: Fixture, baseline and verification contract](phase-0-fixture-baseline.md) | @comprehensive-script, @frontend-nextjs | `web/app/lab/page.tsx`, new `web/scripts/verify-3d-coverage.mjs`, baseline note | none |
| 1 | [Phase 1: 4x4 matrix, CSS 3D parser and projection core](phase-1-matrix-parser.md) | @typescript, @javascript | new `src/scene/matrix4.ts`, `src/scene/transform3d.ts`, unit tests, decision note | 0 |
| 1 | [Phase 3: Projected plane WebGL pass and prototype gate](phase-3-projected-plane-pass.md) | @javascript, @frontend-architect-nextjs | new `src/scene/projected-plane-pass.ts`, unit tests, browser probe, decision note | 0 |
| 2 | [Phase 2: Flat 3D projected plane planner and bounds proof](phase-2-projected-plane-plan.md) | @typescript, @frontend-architect-nextjs | new `src/scene/projected-plane-plan.ts`, unit tests, decision note | 1 |
| 2 | [Phase 4: Preserve-3d rendering context planner and depth ordering](phase-4-scene-3d-plan.md) | @frontend-architect-nextjs, @typescript | new `src/scene/scene-3d-plan.ts`, unit tests, decision note | 1 |
| 2 | [Phase 5: Preserve-3d multi-plane compositor pass and ordering gate](phase-5-scene-3d-pass.md) | @javascript, @frontend-architect-nextjs | new `src/scene/scene-3d-pass.ts`, unit tests, browser probe, decision note | 3 |
| 3 | [Phase 6: 3D leaf, pseudo, image and icon compiler integration](phase-6-leaf-integration.md) | @javascript, @typescript | `src/scene/types.ts`, `dom-scene.ts`, `renderer.ts`, new `paint-projected.ts`, tests, probes, decision note | 0, 1, 2, 3 |
| 4 | [Phase 7: Bounded 3D group transform and combined compositing](phase-7-group-3d-integration.md) | @javascript, @typescript | `types.ts`, `filtered-group-plan.ts`, `dom-scene.ts`, `renderer.ts`, tests, probes, decision note | 1, 2, 3, 6 |
| 5 | [Phase 8: Preserve-3d multi-plane compiler integration](phase-8-preserve-3d-integration.md) | @javascript, @frontend-architect-nextjs | `types.ts`, `dom-scene.ts`, `renderer.ts`, tests, probes, decision note | 4, 5, 7 |
| 6 | [Phase 9: 3D clipping, masks, stacking and containing blocks](phase-9-clip-stacking-integration.md) | @javascript, @typescript | `types.ts`, `dom-scene.ts`, `renderer.ts`, stacking/clip helpers, tests, probes, decision note | 8 |
| 7 | [Phase 10: 3D projected glass panes and backdrop interaction gate](phase-10-glass-3d-gate.md) | @javascript, @frontend-architect-nextjs, @debugging | `use-scene.ts`, `renderer.ts`, pane projection helper, managed scene probe, decision note | 7, 8, 9 |
| 8 | [Phase 11: 3D performance, lazy chunks, docs, device proof and release readiness](phase-11-performance-docs-release.md) | @documentation, @comprehensive-script, @codereview | lazy imports, `tsup.config.ts`, docs, final matrix, decision summary | 0, 6, 7, 8, 9, 10 |

Blocking first step: phase 0 owns the fixture ids, baseline script and lab
route. Phase 1 and Phase 3 start in wave 1 on disjoint new modules using the
contracts in this overview. Phase 2, 4 and 5 start in wave 2 after Phase 1 or
Phase 3 land. Phases 6, 7, 8, 9, 10 and 11 serialize because they touch shared
compiler, renderer and type files. Smallest safe decomposition keeps every
helper pure and every integration serialized on one renderer path.

## Implementation guidance

- Read the affected modules and their `how` explanations before editing. Name
  data shapes before writing paint or renderer code. Keep 2D fast paths and
  Plan 06 behavior byte-for-byte compatible unless a test is intentionally
  expanded by a named phase.
- Keep unsupported forms conservative. Never emit a projected plane unless
  the matrix, homography, near-plane polygon, facing, clips, masks, bounds and
  budgets all prove ready. Never keep a partial 3D paint after a failure.
- Reuse the existing filtered-group target, backdrop pass, group filter pass,
  group blend pass, group transform pass, mix-blend plan, stacking helpers and
  shared nested pixel budget. Do not add a parallel 2D renderer.
- Keep WebGL1 compatibility, shader compaction and `use client` outputs.
- Record one decision note per phase under
  `docs/plans/07-3d-transforms/decisions/` before calling the phase complete.
- Add positive, negative and regression pixel probes for every new CSS 3D form
  in Chromium and Playwright WebKit. Record engine, viewport, build id, pixel
  tolerance, console errors and browser session closure.
- Record bundle delta and browser workload against `0.6.0` and the Plan 06
  workspace as report-only information. Never add or restore a threshold.
- Keep real iPhone Safari and Firefox launch status explicit. Missing hardware
  or a failed launch is unverified, never a pass.
- Do not commit, push, publish, deploy or bump the version unless the user
  orders it.

## Definition of done

1. Every 2D transform capability in the parity matrix has a proven 3D or
   projective counterpart in both Chromium and Playwright WebKit, plus the
   3D-only capabilities in scope.
2. Leaf, image, icon, pseudo, bounded group, combined filter/blend/mask group,
   `preserve-3d` multi-plane scenes, clipping, stacking and containing-block
   cases paint through proven 3D paths with explicit native fallback for
   unsupported forms and isolation failures.
3. Every feature has positive, negative and regression pixel probes in both
   engines plus unit and compiler integration tests.
4. 3D code stays lazy for 2D consumers, and bundle and browser workload
   measurements against `0.6.0` and the Plan 06 workspace are recorded as
   report-only information.
5. `AGENT-GUIDE.md`, `README.md`, `docs/knowledge/*` and the Plan 07 decision
   summary match implemented coverage, remaining fallback boundaries, browser
   matrix and device status.
6. Full root and web checks pass. No commit, push, publish, deploy or version
   bump happens without explicit user order. `web/public/__review__/` stays
   uncommitted and every agent-browser session is closed.

## Phases

- [Phase 0: Fixture, baseline and verification contract](phase-0-fixture-baseline.md)
- [Phase 1: 4x4 matrix, CSS 3D parser and projection core](phase-1-matrix-parser.md)
- [Phase 2: Flat 3D projected plane planner and bounds proof](phase-2-projected-plane-plan.md)
- [Phase 3: Projected plane WebGL pass and prototype gate](phase-3-projected-plane-pass.md)
- [Phase 4: Preserve-3d rendering context planner and depth ordering](phase-4-scene-3d-plan.md)
- [Phase 5: Preserve-3d multi-plane compositor pass and ordering gate](phase-5-scene-3d-pass.md)
- [Phase 6: 3D leaf, pseudo, image and icon compiler integration](phase-6-leaf-integration.md)
- [Phase 7: Bounded 3D group transform and combined compositing](phase-7-group-3d-integration.md)
- [Phase 8: Preserve-3d multi-plane compiler integration](phase-8-preserve-3d-integration.md)
- [Phase 9: 3D clipping, masks, stacking and containing blocks](phase-9-clip-stacking-integration.md)
- [Phase 10: 3D projected glass panes and backdrop interaction gate](phase-10-glass-3d-gate.md)
- [Phase 11: 3D performance, lazy chunks, docs, device proof and release readiness](phase-11-performance-docs-release.md)

## Verification

Project commands and browser rules live in [testing.md](testing.md). Every
phase must pass `npm run typecheck`, `npm run lint`, targeted Vitest files and
the full `npm test`. Browser-visible phases use the real lab fixture and save
evidence outside the repository. Bundle and performance measurements are
recorded as information only. Every phase records decisions and measurements
under `docs/plans/07-3d-transforms/decisions/`.
