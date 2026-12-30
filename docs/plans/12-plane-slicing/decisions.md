# Plan 12 plane slicing decision summary

Date: 2026-12-30
Status: implemented and verified locally; uncommitted and unreleased

## Implemented

- Phase 0: recorded the current fallback behavior for intersecting preserve-3d
  planes, added lab fixtures for sliced planes, a three-plane fan and coplanar
  overlap, and selected the shared pure core path over extending the unwired
  Plan 07 builders. Details in `decisions/phase-0-baseline.md`.
- Phase 1: added pure `src/scene/plane-slicing.ts` with 4D plane covector
  construction, convex local polygon clipping, camera-side fragment ordering,
  topological sort with deterministic tie-breaks, coplanar and hidden-plane
  handling, and explicit invalid, cyclic-order, ambiguous-depth and over-budget
  failures. Added 9 unit tests.
- Phase 2: added `clipPlanePolygon` to `matrix4.ts`, optional `localPolygons`
  input to `planProjectedPlane`, and `planProjectedPlaneFragment` to reuse one
  source texture, local bounds, homography and matrix across fragments. Added 4
  projected plane tests and cache bypass for polygon plans (existing cache key
  shape unchanged).
- Phase 3: replaced the preserve-3d intersection rejection in `dom-scene.ts`
  with slicing through the lazy 3D runtime. Fragments clone source items and
  share bitmaps, metadata, masks, clips and opacity. Non-intersecting contexts
  keep the previous item order and count; coplanar overlaps keep DOM order;
  unsupported slicing keeps the exact existing fallback issue. The unwired
  `scene-3d-plan.ts` and `scene-3d-pass.ts` modules and their tests were retired
  so only one multi-plane planning path remains.
- Phase 4: verified plane, fragment, per-plane and vertex budgets plus invalid
  and non-mutation tests. Hidden backface planes do not cut visible planes.
- Phase 5: extended the 3D coverage probe to 133 checks with crossing, three
  plane fan, nested crossing, masked crossing, coplanar overlap, near-plane
  slicing fallback and over-budget fallback fixtures. Updated shipped docs.

## Architecture choices

| Choice | Rationale | Rejected alternative |
| --- | --- | --- |
| Pure local-quad clipping with shared homography | Exact fragment edges reuse the existing projected-plane shader and texture | Per-pixel depth compositing or stencil buffers |
| Camera-side pair ordering plus topological sort | Deterministic far-to-near fragment order and explicit cyclic fallback | Depth-only centroid sort for intersecting surfaces |
| Shared pure core in the compiler path | Uses the live compiler item, cache and renderer architecture | Extending and wiring the unused Plan 07 planner modules |
| Fragment metadata clones sharing bitmap and masks | Keeps texture, clip, mask and opacity behavior consistent | Re-capturing every fragment separately |
| Cache bypass for polygon plans | Keeps existing cache key tuple stable and avoids stale polygon collisions | Changing the public cache key shape |
| 16 planes, 64 fragments, 16 per plane, 16 vertices | Bounded deterministic work with fast fail-closed budget checks | Unbounded polygon splitting |

## Verification summary

- Root suite: 193 files, 2,793 tests passed. Typecheck, lint, build and dist
  contract checks passed.
- Browser matrix Chromium: 3D coverage 133, CSS coverage 131, container backdrop
  32, managed scene 82, contained scroll 12, lazy runtime 47, zero errors.
- Browser matrix WebKit: 3D coverage 133, CSS coverage 129, container backdrop
  32, managed scene 82, contained scroll 12, lazy runtime 47, zero errors.
- Browser matrix Firefox: 3D coverage 133, container backdrop 32, managed scene
  82, contained scroll 12, lazy runtime 47; CSS coverage remains stopped at
  `List marker paints the disc pixel`.
- Report-only bundle measurements against 0.6.0: raw ESM gzip 189,467 ->
  236,269 bytes (+24.7%); consumer gzip 187,026 -> 229,633 bytes (+22.78%).
  Splitting-aware 2D reachable gzip: managed scene 158,389, container snapshot
  166,955, both zero 3D modules; 3D runtime module 21,846 bytes. No threshold or
  gate was added.

## Remaining

- Intersecting pairs that overrun slice budgets, have cyclic or ambiguous depth
  order, cross the near plane or mix non-plane paint keep the explicit
  `Intersecting 3D planes require native HTML rendering` fallback.
- Arbitrary CSG, holes inside polygons, non-convex fragments and 3D glass panes
  remain out of scope.
- Real iPhone behavior remains unverified without physical hardware.
- No commit, push, publish, deploy or version bump occurred.
