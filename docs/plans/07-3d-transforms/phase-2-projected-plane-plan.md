# Phase 2: Flat 3D projected plane planner and bounds proof

[Back to overview](overview.md)

## Goal

Provide a pure planner that proves one bounded leaf or group plane can be
projected with a 3D transform, perspective context, clips, masks, backface
visibility and budgets before any paint wiring.

## Changes

- Add `src/scene/projected-plane-plan.ts` to combine the Phase 1 parser and
  matrix core into one bounded plane plan. It composes the element's own
  transform with inherited perspective and `perspective-origin`, extracts the
  plane homography and inverse, computes the projected quad, clips against
  positive `w`, computes the projected AABB and texture dimensions, resolves
  backface visibility and validates finite, non-singular and budget limits.
- Accept source bounds, untransformed local bounds, raster scale, ancestor
  perspective context, ancestor clips, local clip/mask presence, extra pass
  budgets (filter, blend, projection) and backface visibility. Return explicit
  unsupported reasons for camera-crossing shapes that cannot be triangulated,
  singular matrices, over-budget AABBs or textures, unsupported perspective
  contexts and invalid inputs.
- Keep the planner total and conservative. Never return ready for a partial
  polygon, unproven perspective origin, non-convex clipped shape or over-budget
  texture.
- Add unit tests in `src/__tests__/projected-plane-plan.test.ts` for
  `rotateX`, `rotateY`, `rotateZ`, `translateZ`, `scale3d`, `matrix3d`,
  `perspective()` and ancestor `perspective`, `perspective-origin`, 3D origin,
  backface hidden, near-plane clipped polygons, negative singular, overflow,
  invalid origin and budget cases.
- Record the proof contract in
  `docs/plans/07-3d-transforms/decisions/phase-2-projected-plane-plan.md`.

## Data structures

- `ProjectedPlanePlanInput { elementBounds; localBounds; sourceRect; transform: Transform3DPlan; perspectiveContext?; rasterScale; clips?; hasMask?; backfaceVisibility; rasterTargets?; maxTextureSize?; maxPixels? }`.
- `ProjectedPlaneReadyPlan { status: 'ready'; sourceRect; localBounds; matrix; homography; clippedPolygons; projectedBounds; rasterScale; textureWidth; textureHeight; facing; visibleForBackface; budgets }`.
- `ProjectedPlaneUnsupportedPlan { status: 'unsupported'; reason; sourceRect }`.

## Verification

Static checks: targeted Vitest, `npm run typecheck`, `npm run lint` and
`npm test`.

Runtime checks: no browser paint is wired in this phase. Add synthetic tests
for homography corner round trips, near-plane clipping, winding, backface
visibility and projected bounds.

## Dependencies and owner

Starts wave 2 after Phase 1. Suggested owners are @typescript for plan unions
and @frontend-architect-nextjs for projection and bounds proof review.
