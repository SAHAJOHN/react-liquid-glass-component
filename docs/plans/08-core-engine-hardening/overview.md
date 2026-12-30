# Plan 08 core engine hardening

Date: 2026-12-29
Status: implemented and verified locally on 2026-12-29; uncommitted and unreleased

## Context

Plan 07 added the shared 3D matrix, projected plane pass, compiler and renderer
paths. The remaining core engine gaps are correctness of 3D plane
intersections, near-plane clipping that survives projected bounds budgets,
nested preserve-3d transform composition, containing-block proofs, and
performance reuse of the new 3D work. This plan focuses on the core engine and
extends the browser verification contract.

## Scope

Included:

- True 3D finite quad intersection detection for preserve-3d contexts and
  rejection with explicit fallback.
- Near-plane clipped polygons clipped to the bounded destination viewport before
  projected AABB budget checks.
- Nested preserve-3d cumulative transform composition for flat planes.
- Perspective containing-block proofs and fixed/absolute placement checks.
- Reuse/caching of projected plans and isolated 3D captures, plus report-only
  bundle/workload measurements.
- Positive, negative and regression probes extended in
  `web/scripts/verify-3d-coverage.mjs` for Chromium and Playwright WebKit.

Excluded:

- Arbitrary 3D engines, meshes, cameras, WebXR and animated 3D keyframes.
- 3D glass pane projection remains rejected unless a separate proof passes.
- Lazy 3D chunk split is tracked as report-only architecture work in Phase 4;
  no threshold or gate is added.
- Commit, push, publish, deploy or version bump without explicit user order.

## Constraints

- Keep zero runtime dependencies, React/React DOM peer `>=18`, public exports,
  fallback classes, DOM ownership and accessibility unchanged.
- Keep 2D fast paths and Plan 06/07 pixel results compatible.
- Shared limits stay 4096 px per side and 2,000,000 nested pixels.
- Shared compiler/renderer/type files serialize through one integrator per
  wave. Pure geometry helpers may run in parallel.
- Never mention the comparison library name, URL or attribute names.
- Browser evidence runs Chromium and Playwright WebKit; Firefox and real iPhone
  status stay explicit.

## Work distribution

| Wave | Phase | Write scope | Depends on |
| --- | --- | --- | --- |
| 0 | Phase 0 baseline fixture and probes | `web/scripts/verify-3d-coverage.mjs`, lab fixtures | none |
| 1 | Phase 1 true 3D plane intersection | new `src/scene/plane-intersection.ts`, tests, decision note | 0 |
| 1 | Phase 2 near-plane bounded clipping | `projected-plane-plan.ts`, tests, decision note | 0 |
| 2 | Phase 3 preserve-3d integration and nested transforms | `dom-scene.ts`, `matrix4.ts`, tests, probes | 1, 2 |
| 3 | Phase 4 containing blocks and engine reuse | `dom-scene.ts`, `renderer.ts`, caching helpers, tests | 3 |
| 4 | Phase 5 browser matrix, performance and docs | verification scripts, decision summary, shipped docs | 0-4 |

## Definition of done

1. Intersecting preserve-3d planes produce an explicit fallback issue instead of
   a silently mis-sorted paint.
2. Near-plane crossing planes whose visible intersection fits the destination
   budget compile to a ready projected plane in both engines.
3. Nested preserve-3d contexts with finite inherited transforms compose into
   cumulative plane matrices, or reject with a named reason when not provable.
4. Fixed and absolute containing blocks under perspective are proven or kept on
   explicit fallback.
5. Unit tests, wall-clock/compile reuse measurements and browser probes pass;
   decisions and report-only measurements are recorded under
   `docs/plans/08-core-engine-hardening/decisions/`.
