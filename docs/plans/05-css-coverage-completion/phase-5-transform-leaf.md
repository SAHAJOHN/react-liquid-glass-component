# Phase 5: Transform core and leaf painter

[Back to overview](overview.md)

## Goal

Add a pure 2D transform core and a bounded leaf sprite painter for rotation, scaling, skew, matrix and transform-origin.

## Changes

- Add `src/scene/transform2d.ts` to parse computed `transform`, individual rotate, scale and translate values and transform-origin. Validate finite 2D matrices, compute transformed corner bounds and inverse helpers, and reject perspective, preserve-3d and non-finite input.
- Add `src/scene/paint-transform.ts` to rasterize a proven leaf source bitmap with a transform matrix into a padded bounded sprite. Reuse the existing affine image and icon proof rules where possible, enforce side and pixel limits, and return the painted bounds and bitmap.
- Record the representation decision in `docs/plans/05-css-coverage-completion/decisions/phase-5-transform.md` after comparing renderer matrix support with bounded leaf sprite rasterization. Choose leaf sprites for this plan and keep group transforms as a follow-up.
- Add unit tests and synthetic pixel probes for rotation, scale, skew, transform-origin and negative 3D rejection.

## Data structures

- `SceneTransform2D { a; b; c; d; e; f }`.
- `TransformOrigin { x; y }`.
- `LeafTransformPlan { matrix; origin; localBounds; paintedBounds; status: 'ready' | 'unsupported' }`.

## Verification

Static checks: targeted Vitest files, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `node scripts/check-dist.mjs`.

Runtime checks: render synthetic rotated, scaled and skewed leaf tiles in Chromium and Playwright WebKit and probe corner and center pixels. Confirm perspective and unproven geometry remain fallback. Save artifacts in the session temp directory.

## Dependencies and owner

Starts wave 1 after phase 0. It produces helpers consumed by phase 8. Suggested owners are @frontend-architect-nextjs for the representation decision, @javascript for matrix and sprite math, and @typescript for transforms and tests.
