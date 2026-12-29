# Phase 4: Transform core and renderer

[Back to overview](overview.md)

## Goal

Introduce bounded 2D affine transform support in scene item types and the renderer before wiring
arbitrary transforms in the compiler.

## Changes

- Prototype the transform representation and record the decision in
  `docs/plans/04-css-coverage/decisions/phase-4-transform-core.md`. Compare extending scene items
  with a 2D affine matrix and transformed clip geometry versus bounded offscreen rasterization
  into a sprite. Choose the smaller path that preserves shader clipping, opacity and masks.
- Add `src/scene/transform2d.ts` with pure matrix, transform-origin, bounds and inverse helpers.
  Reject non-finite matrices and non-2D matrices at the boundary.
- Extend `src/scene/types.ts` and `src/scene/renderer.ts` so a proven transformed sprite, solid or
  media item renders in the right quad with clip and mask intersection. Preserve existing
  axis-aligned behavior and all current render paths.
- Add synthetic renderer tests with known colored tiles, transformed rectangles, clips and
  opacity. Measure bundle delta and keep 3D perspective as an explicit unsupported path.

## Data structures

- `SceneTransform2D { a; b; c; d; e; f }` with finite-number validation.
- `SceneTransformOrigin { x; y }`.
- `TransformedSceneItem` or an optional transform field on supported scene paint items, finalized
  by the phase decision.

## Verification

Static checks: targeted transform helper and renderer tests, `npm test`, `npm run typecheck`,
`npm run lint`, `npm run build` and `node scripts/check-dist.mjs`.

Runtime checks: render synthetic transformed tiles in Chromium and Playwright WebKit at mobile
and desktop viewports. Probe corner and center pixels for rotation, scale, skew and translation,
with and without a clip and opacity. Verify non-2D perspective remains unsupported. Save evidence
outside the repository and close every agent-browser session.

## Dependencies and owner

Depends on phase 3 types and renderer decisions. Suggested lead is @frontend-architect-nextjs
with @javascript and @typescript for matrix helpers, renderer changes and tests. Starts wave 3.
Shared files are `types.ts`, `renderer.ts` and the new transform module.
