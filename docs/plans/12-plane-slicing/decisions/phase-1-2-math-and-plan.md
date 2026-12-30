# Phase 1 and 2 slicing math and projected polygon plans

## Implemented

- `src/scene/plane-slicing.ts` exposes `slicePlanes` and returns discriminated
  ready or unsupported results with fragments, order, sliced plane indices and
  copied plane indices.
- Plane covectors are derived from matrix columns in 4D homogeneous space.
  Local rectangles are clipped against other plane half-spaces with bounded
  clean-up, deterministic ordering and camera-side pair classification.
- `matrix4.clipPlanePolygon` clips arbitrary convex local polygons near the
  camera plane and `clipPlaneQuad` now delegates to it.
- `planProjectedPlane` accepts `localPolygons` with validation, near clip,
  clip-rect clipping, facing and bounds checks. `planProjectedPlaneFragment`
  re-plans one polygon against an existing ready plan without changing texture,
  bounds, homography or matrix.
- `projectedPlaneCacheKey` returns null for polygon plans so existing cache key
  shapes stay stable and fragment plans never collide.

## Verification

`plane-slicing.test.ts` 9 tests, `projected-plane-plan.test.ts` 16 tests and
`matrix4.test.ts` 28 tests pass.
