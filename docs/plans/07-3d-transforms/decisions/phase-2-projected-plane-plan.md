# Phase 2 projected plane planner proof

`src/scene/projected-plane-plan.ts` combines a ready `Transform3DPlan` with an
optional ancestor perspective context and the element box.

## Coordinate contract

- `elementBounds` is the untransformed element border box in scene space
  (document or viewport pixels).
- `localBounds` is the texture source rect in element-local CSS pixels. The
  plane matrix maps local coordinates to scene homogeneous coordinates:
  `T(perspectiveOrigin) * P(distance) * T(-perspectiveOrigin) *
  T(elementBounds.x, elementBounds.y) * transform.matrix`.
- `sourceRect` defaults to `elementBounds`; its texture dimensions are
  `ceil(width * rasterScale)` by `ceil(height * rasterScale)`.
- `homography` maps local `(x, y, 1)` to scene `(X, Y, W)`. The stored
  `inverseHomography` maps scene screen coordinates back to element-local CSS
  pixels for the projected plane pass.

## Proofs and fallback reasons

- Invalid input/bounds/transform/perspective, non-finite matrices, singular
  transforms, non-invertible homographies, near-plane clipping failures and
  over-budget textures or projected AABBs return `unsupported` with no partial
  plan.
- Backface-hidden planes return a ready plan with `visibleForBackface: false`
  so the compiler can clear the transform issue and the renderer can skip the
  draw without treating the plane as unsupported.
- Budget sharing checks texture pixels, projected AABB pixels and caller
  `extraTargetPixels` against the 4096 side limit and 2,000,000 pixel limit.

Unit tests cover rotateX/Y/Z, translateZ, scale3d, matrix3d, perspective() and
ancestor perspective, perspective-origin, 3D origin, backface visibility,
near-plane clipping failure, invalid inputs and budgets. Verification:
`npx vitest run src/__tests__/projected-plane-plan.test.ts`, `npm run typecheck`.
