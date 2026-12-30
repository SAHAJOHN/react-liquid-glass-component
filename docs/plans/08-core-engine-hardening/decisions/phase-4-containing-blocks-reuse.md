# Phase 4 containing blocks and engine reuse

## Implemented

- Added pure `src/scene/containing-block-3d.ts` with `ContainingBlock3DProof`
  (`{ fixed; absolute; perspectiveRoot; reason? }`), `createsFixedContainingBlock`,
  `createsAbsoluteContainingBlock` and `proveContainingBlock3D`.
  - `perspectiveRoot` reports whether the 3D root establishes a fixed containing
    block (transform, individual transforms, perspective, filter, backdrop
    filter, paint/layout containment, non-visible content-visibility or relevant
    `will-change`).
  - Fixed descendants must resolve their containing block to the 3D root itself
    and have an offset-parent chain that reaches the root. A fixed descendant
    anchored to an inner transform/filter/perspective/contain block fails the
    proof with an explicit reason.
  - Absolute descendants must resolve a containing block inside the root and an
    offset-parent chain reaching the root.
  - The root's own fixed/absolute placement is proved against the outer capture
    root when it differs from the 3D root. Fixed placement without an anchored
    containing block inside the capture fails; absolute placement without an
    ancestor containing block inside the capture fails.
  - Traversal is bounded to 512 descendant visits and 128 offset-parent steps,
    skips `hidden` and `display: none` subtrees, and fails closed on unreadable
    styles, unreadable offset parents, cycles, invalid input or node budget.
- Wired the proof into projected-group capture in `src/scene/dom-scene.ts`.
  - Safe projected groups now require a complete containing-block proof; failures
    add `Unproven 3D containing block placement requires native HTML rendering`
    and keep native fallback.
  - `group-compositing.ts` accepts `allowFixedDescendants` only from the
    projected-group path after the proof passes, so 2D group compositing keeps
    rejecting fixed descendants by default.
  - Geometry now tracks `fixedContaining`; fixed descendants anchored to a
    perspective/transform containing block keep the inherited scene space instead
    of switching to viewport space. Nested projected-group compilers seed
    `fixedContaining: true` because their neutralized root's real transform is
    the containing block. This allows fixed descendants inside 3D groups and
    fixed leaves under perspective roots to paint inside the projected snapshot.
- Added `src/scene/projected-plane-cache.ts` with the `ProjectedPlaneCacheKey`
  value tuple, `projectedPlaneCacheKey`, `projectedPlaneCacheKeyString` and a
  bounded 64-entry LRU `createProjectedPlaneCache`.
  - Keys normalize planner defaults (`sourceRect`, `backfaceVisibility`,
    `extraTargetPixels`, `maxTextureSize`, `maxPixels`) and include bounds,
    transform matrix, perspective context, parent matrix, clip rect, raster scale
    and budgets so mutations or budget changes never reuse a stale plan.
  - Invalid or non-cacheable inputs bypass storage without throwing and still
    count as misses. Both ready and unsupported plans are cached by value.
  - Compiler instances own one plan cache used by projected group initial/final
    plans and projected pseudo planes. No plan cache is shared between compilers.
- Instrumented reuse in `createSceneCompiler` through an optional
  `onCacheCounters` callback (7th argument). `use-scene.ts` forwards the callback
  to `createPerformanceDiagnostics().cache()`, which accumulates per-session
  counters in `liquid-glass:performance` reports under `cache`:
  `projectedPlanHits`, `projectedPlanMisses`, `projectedCaptureReuses`,
  `projectedCaptureMisses`. No thresholds or gates were added.
  - Projected plan cache hits/misses are counted per compile delta including
    nested compiler children.
  - Reusable isolated projected captures (the existing per-element nested
    compiler map) now count reuses and misses; DOM mutation still recompiles the
    nested compiler and repaints changed colors (probed in Chromium and WebKit).

## Verification

- New unit tests:
  - `src/__tests__/containing-block-3d.test.ts`: 66 tests.
  - `src/__tests__/projected-plane-cache.test.ts`: 15 tests.
  - `src/__tests__/scene-performance-diagnostics.test.ts`: 10 tests including
    cache accumulation and per-session reset.
  - `src/__tests__/scene-group-compositing.test.ts`: added the
    caller-proven `allowFixedDescendants` case (84 tests total).
- Root suite: 191 files, 2,584 tests passed; typecheck, lint, build and dist
  contract checks pass.
- `verify-3d-coverage.mjs`: 72 checks in Chromium and 72 in Playwright WebKit
  with zero console errors. New probes cover a fixed descendant inside a 3D
  group, a fixed leaf under a perspective root, an inner fixed containing-block
  fallback, a fixed 3D element without an anchored block fallback, managed
  compile of a fixed descendant 3D group, plan-cache hits, capture reuse, and
  DOM mutation invalidation of a reused projected capture.

## Report-only measurements

- Node plan-cache microbenchmark (4000 iterations, median of 5 runs, same
  perspective/rotation input): direct `planProjectedPlane` 18.25 ms total
  (4.56 µs/call) versus cached hit 2.22 ms total (0.55 µs/call), 8.22x speedup.
  Cache stats for the loop: 3,999 hits, 1 miss, 1 entry.
- Chromium managed compile of one projected group with a child (61 compiles,
  60 timed after warmup): median 0.3 ms, p95 0.7 ms, max 0.8 ms; cumulative
  counters 120 plan hits, 2 plan misses, 60 capture reuses, 1 capture miss.
- Bundle/workload numbers after Plan 08 are recorded in the Phase 5 decision
  note. All numbers are report-only; no threshold or gate was added.

## Remaining

- Planes intersecting inside a preserve-3d context continue to fall back;
  plane slicing is not shipped.
- 3D glass panes remain a rejected gate with native fallback.
- Real iPhone Safari sharpness, scroll, interaction and thermal behavior remain
  unverified without physical hardware.
