# Phase 6: Group transform core and prototype decision

[Back to overview](overview.md)

## Goal

Prove bounded group transform geometry and choose the renderer representation before
any compiler or renderer integration.

## Changes

- Add `src/scene/group-transform.ts` to parse computed group transform, individual
  translate, rotate and scale and transform-origin using the existing `transform2d.ts`
  rules. Compute local source bounds, transformed AABB, raster scale, texture bounds and
  fallback reasons. Reject 3D, perspective, preserve-3d, singular and non-finite input
  and over-budget geometry.
- Prototype two renderer representations in a throwaway worktree: matrix-aware
  transformed offscreen group sampling with shader clip and mask intersection, and a
  bounded baked group sprite. Compare edge sharpness, semi-transparent edges, clip
  intersection, shadow halos, texture budget and Chromium/WebKit pixel output.
- Record the decision in
  `docs/plans/06-group-compositing/decisions/phase-6-group-transform.md`. Prefer the
  matrix-aware path when it fits the budget and clip proof; keep the sprite as the
  documented fallback only if the prototype rejects the shader path.
- Add unit tests for parsing, origin, rotation, scale, skew, matrix, transformed bounds,
  budget rejection, 3D rejection and fallback reasons.

## Data structures

- `GroupTransformPlan { status: 'ready' | 'unsupported'; matrix; origin; sourceBounds; transformedBounds; rasterScale; reason? }`.
- `GroupTransformSample { sourceRect; targetRect; inverseMatrix; clipSpace? }`.

## Verification

Static checks: targeted Vitest, `npm run typecheck`, `npm run lint`, `npm test`,
`npm run build` and `node scripts/check-dist.mjs`.

Runtime checks: run throwaway pixel probes for rotated, skewed, scaled and clipped groups
in Chromium and Playwright WebKit. Save screenshots and raw pixels in the session temp
directory and close every agent-browser session.

## Dependencies and owner

Starts wave 1 after phase 0. It owns only the new helper, tests and decision note.
Suggested owners are @frontend-architect-nextjs for the representation decision,
@typescript for plan types and @javascript for geometry tests and prototype probes.
