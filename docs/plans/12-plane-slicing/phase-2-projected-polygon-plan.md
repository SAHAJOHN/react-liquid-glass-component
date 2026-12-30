# Phase 2: projected polygon plan support

[Back to overview](overview.md)

## Goal

Let an existing projected plane plan and pass render one source texture through
one or more local convex fragment polygons without changing single-rectangle
behavior.

## Changes

- Extend `ProjectedPlanePlanInput` in `src/scene/projected-plane-plan.ts` with
  an optional additive `localPolygons` input, each polygon expressed in the
  plane's local CSS coordinates.
- Validate every polygon: finite points, at least three vertices, non-zero
  area, within a bounded vertex count, and compatible with the source local
  bounds. Any invalid polygon returns an explicit unsupported plan.
- Project each polygon through the existing plane matrix, near-clip against
  the existing bounded clip window when needed, compute combined projected
  bounds and facing from the resulting polygons, and enforce the same texture
  and projected pixel budgets.
- Keep `localBounds` and `sourceRect` unchanged so fragments of one plane reuse
  one texture and one homography. `clippedPolygons` carries all fragment
  polygons for that plan.
- Ensure `projected-plane-pass.ts` renders multiple input polygons correctly.
  It already consumes polygon lists; verify triangulation, winding, clip and
  mask behavior and add renderer tests if gaps exist.
- Keep the projected plan cache key stable. If the cache key needs polygon
  identity, include a deterministic serialization without changing existing
  key shapes for single-rectangle plans.

## Data structures

- `ProjectedPolygonInput { vertices: readonly Point2[] }` or `readonly (readonly Point2[])[]` inside `ProjectedPlanePlanInput`.
- Reuse `ProjectedPlaneReadyPlan.clippedPolygons` and budget fields.

## Verification

Run targeted tests in `projected-plane-plan.test.ts`,
`projected-plane-cache.test.ts` and `projected-plane-pass.test.ts`, full
Vitest, typecheck, lint, build, dist contract and existing 3D coverage in
Chromium and WebKit. Single-quad pixel outputs must remain identical.

## Dependencies and owner

Wave 2 after Phase 1. Owned by `@javascript` and `@typescript`. Shared
projected-plane files stay serialized.
