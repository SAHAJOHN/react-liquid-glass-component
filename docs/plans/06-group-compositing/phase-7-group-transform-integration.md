# Phase 7: Group transform compiler and renderer integration

[Back to overview](overview.md)

## Goal

Paint proven bounded group 2D transforms through the accepted matrix-aware renderer
path while preserving leaf transform proofs and native fallback for unproven groups.

## Changes

- Add the accepted group transform representation to `src/scene/types.ts`, using the
  phase 6 decision. Keep existing leaf transform and filtered group behavior compatible
  and validate matrix, origin and texture bounds at plan time.
- Update `src/scene/renderer.ts` to sample the offscreen group texture through the
  inverse transform matrix, apply clip and mask coverage in shader space and respect
  the existing nested target depth and pixel budgets. Restore all state after the draw
  and reject any geometry that cannot match the planned bounds.
- Update `src/scene/dom-scene.ts` to accept a proven element subtree transform when
  `planGroupCompositing` and `planFilteredGroup` prove child paint, isolation, bounds
  and budgets. Remove the transform issue only for that proven group path. Keep existing
  leaf box, pseudo, quarter-turn image, affine image wrapper and Lucide icon paths
  unchanged. Keep 3D, perspective, non-axis-aligned ancestors, escaping stacking,
  shadow-crossed groups, media and over-budget groups on fallback.
- Flip the phase 0 group transform probes in `web/scripts/verify-css-coverage.mjs` to
  positive snapshot and pixel assertions. Add negative probes for perspective,
  singular matrix and clipping escape.
- Add compiler and renderer tests for rotated, scaled, skewed and translated child
  groups, shared clip and mask, opacity and fallback issues.

## Data structures

- Reuse `GroupTransformPlan` from phase 6 and the accepted group item field or new item
  variant recorded in the phase 6 decision.
- `GroupTransformOutcome { status: 'ready' | 'unsupported'; item?; reason? }`.

## Verification

Static checks: targeted Vitest, `npm run typecheck`, `npm run lint`, `npm test`,
`npm run build`, `node scripts/check-dist.mjs`, `cd web && yarn lint` and
`cd web && yarn build --webpack`.

Runtime checks: run `cd web && node scripts/verify-css-coverage.mjs` in Chromium and
Playwright WebKit. Probe transformed corners, child text and shape pixels, clip edges
and opacity, then confirm perspective and over-budget groups keep fallback without
partial pixels. Save evidence outside the repository and close every agent-browser session.

## Dependencies and owner

Starts wave 4 after phases 1 and 6. It owns shared `types.ts`, `renderer.ts` and
`dom-scene.ts`, so it runs after phases 3 and 5. Suggested owners are @javascript for
renderer and compiler integration and @typescript for transform types and tests.
