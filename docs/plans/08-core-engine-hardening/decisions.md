# Plan 08 core engine decision summary

Date: 2026-12-29
Status: implemented and verified locally; uncommitted and unreleased

## Implemented

- Phase 0: recorded the Plan 07 workspace baseline and extended the 3D coverage
  lever; no commit, push, publish, deploy or version bump.
- Phase 1: added pure `plane-intersection.ts` with 26 tests. Preserve-3d plane
  pairs returning `intersect` or `invalid` add
  `Intersecting 3D planes require native HTML rendering` and fall back instead of
  mis-sorting; coplanar overlaps stay in DOM order and plane slicing is not
  shipped.
- Phase 2: added bounded near-plane clipping in `planProjectedPlane` via an
  optional scene-space `clipRect`. Crossing polygons clip to a bounded window
  before projected AABB and 2,000,000-pixel budget checks; common close-ups such
  as `perspective(20px) rotateY(60deg)` now project. Non-crossing over-budget
  planes still fall back.
- Phase 3: integrated plane intersection rejection and nested preserve-3d
  cumulative transforms via Geometry `preserve3dParent` and planner
  `parentMatrix`. Intermediate preserve-3d transforms compose into child planes;
  preserve-3d containers with their own box paint remain fallback.
- Phase 4:
  - Added `containing-block-3d.ts` (`ContainingBlock3DProof`,
    `createsFixedContainingBlock`, `createsAbsoluteContainingBlock`,
    `proveContainingBlock3D`) with 66 tests. It proves fixed/absolute placement
    for perspective roots and projected groups, rejects inner fixed containing
    blocks, unanchored fixed 3D roots and absolute placement without an ancestor
    containing block inside the capture, requires offset-parent chains reaching
    the 3D root, and fails closed on unreadable styles, cycles, invalid input or
    the 512-node budget.
  - Wired the proof into projected-group capture. Geometry now tracks
    `fixedContaining` so fixed descendants anchored to a transform or perspective
    containing block keep the inherited scene space; nested projected compilers
    seed `fixedContaining: true`. `proveGroupIsolation` accepts fixed descendants
    only through the caller-proven `allowFixedDescendants` flag used by the
    projected path. Fixed descendants inside 3D groups and fixed leaves under
    perspective roots now paint in projected snapshots; unprovable placement
    adds `Unproven 3D containing block placement requires native HTML rendering`
    and keeps native fallback.
  - Added `projected-plane-cache.ts` (`ProjectedPlaneCacheKey` value tuple,
    normalized default keying, 64-entry bounded LRU) with 15 tests. The compiler
    uses it for projected group initial/final plans and projected pseudo planes;
    keys include bounds, matrix, perspective, parent matrix, clip, raster scale,
    backface and budgets so mutations or budget changes never reuse stale plans.
  - Instrumented reusable isolated 3D captures and plan-cache hits/misses in the
    existing optional diagnostics. `use-scene.ts` forwards per-compile counters to
    `createPerformanceDiagnostics().cache()`; reports expose `cache` with
    `projectedPlanHits`, `projectedPlanMisses`, `projectedCaptureReuses` and
    `projectedCaptureMisses` per session. No thresholds or gates were added.
- Phase 5: completed root, web, browser and report-only measurements; updated
  `AGENT-GUIDE.md`, `README.md`, `docs/knowledge/{api,architecture,performance,setup}.md`
  and these decisions.

## Verification matrix

- Root: 191 test files, 2,584 tests passed.
- `npm run typecheck`, `npm run lint`, `npm run build`,
  `node scripts/check-dist.mjs` passed.
- Web: `yarn lint` passed with the existing `<img>` optimization warning in
  `web/app/lab/page.tsx`; `rm -rf .next && yarn build --webpack` passed.
- 3D coverage: 72 checks in Chromium and 72 checks in Playwright WebKit, zero
  console errors. New probes cover fixed descendant in 3D group positive, fixed
  leaf under perspective root positive, inner fixed containing-block fallback,
  fixed 3D element without anchored block fallback, managed fixed-descendant
  compile, plan-cache hits, capture reuse and DOM mutation invalidation of a
  reused projected capture.
- CSS coverage regression: 131 checks Chromium, 129 checks Playwright WebKit,
  zero console errors.
- Container backdrop: 32 checks Chromium, 32 checks Playwright WebKit, zero
  console errors.
- Managed scene: 82 assertions passed in Chromium (473 refracted DOM text
  pixels, 8 asset invalidations). The Playwright WebKit managed scene probe
  stops at `Legacy blur changes rendered pixels: 0`; this remains recorded as a
  WebKit managed-probe limitation, not a pass.
- Firefox launch attempted with Playwright Firefox: failed with
  `Could not find profile folder`.
- Real iPhone Safari sharpness, glass quality, scroll, interaction and thermal
  behavior remain unverified without physical hardware; headless Chromium and
  WebKit results do not prove thermal behavior.
- `agent-browser session list` reports `No active sessions`.

## Report-only measurements

- Bundle against published 0.6.0: raw dist ESM gzip 189,467 -> 225,966 bytes
  (+19.26%); perf-gate consumer metric (LiquidGlass + LiquidGlassScene +
  ScrollEdge) 187,026 -> 219,810 bytes (+17.53%); splitting-aware
  `LiquidGlass`-only eager gzip 49,495 -> 49,653 bytes (+158 bytes, +0.32%).
  No 3D module enters eager reachability; the eager delta is the diagnostics
  cache counters. No threshold or gate was added.
- Plan cache microbenchmark (Node, 4,000 iterations, median of 5 runs):
  direct `planProjectedPlane` 18.25 ms (4.56 µs/call) versus warm cache 2.22 ms
  (0.55 µs/call), 8.22x; loop stats 3,999 hits, 1 miss, 1 entry.
- Chromium managed compile of one projected group with a child (61 compiles,
  60 timed after warmup): median 0.3 ms, p95 0.7 ms, max 0.8 ms; cumulative
  counters 120 plan hits, 2 plan misses, 60 capture reuses, 1 capture miss.
- The full `perf-gate browser` scroll workload was not rerun because the demo
  remains pinned to published 0.6.0 and no paired baseline build was produced;
  compile-reuse timing and the browser probe matrix above are the report-only
  workload record for this pass.

## Remaining boundaries

- Intersecting preserve-3d quads fall back; plane slicing is not shipped.
- 3D glass pane projection remains a rejected gate with native fallback.
- Fixed/absolute placement without a proven containing block inside the capture
  keeps native fallback.
- Near-plane crossings outside the bounded clip window or over budget keep
  native fallback.
- Firefox launch and real iPhone device/thermal checks remain unverified.
- No commit, push, publish, deploy or version bump was performed;
  `web/public/__review__/` remains untracked.
