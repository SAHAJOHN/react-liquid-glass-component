# Phase 9: 3D clipping, masks, stacking and containing blocks

[Back to overview](overview.md)

## Goal

Complete 3D parity for clipping, masks, stacking order, z-index, fixed and
absolute containing blocks, region culling and shadows on 3D content.

## Changes

- Extend `src/scene/clip-geometry.ts`, `src/scene/stacking-order.ts`,
  `src/scene/stacking-bounds.ts` or new pure helpers so 3D planes carry
  ancestor and local clip geometry, rounded mask coverage, intersection
  checks and conservative region bounds. Keep 2D helpers unchanged and add
  3D-specific functions where needed.
- Update `src/scene/dom-scene.ts` to prove:
  - `position: fixed` and absolute containing blocks under perspective and 3D
    transforms, or reject when the composed containing block is not provable.
  - 3D stacking layers, z-index participants, escaping stacking and negative
    layers, using existing stacking helpers plus explicit 3D depth ordering.
  - Overflow, clip-path and mask intersections on projected planes, including
    clips from preserve-3d contexts, without clip escape or double application.
  - 3D shadow and filter halos in local space and their projected footprint
    within budgets and region culling.
- Update `src/scene/renderer.ts` for clip stack limits and shader coverage on
  projected planes and 3D groups, and region culling that does not drop planes
  whose projected footprint reaches a sampling region. Keep source and
  sampling watch geometry conservative.
- Flip Phase 0 clip, mask, perspective-origin and stacking probes in
  `web/scripts/verify-3d-coverage.mjs`; add negative containing-block,
  escaping-stack and over-clip probes.
- Add tests in `src/__tests__/scene-3d-clip-stacking.test.ts` and
  `src/__tests__/scene-3d-containing-block.test.ts`.
- Record decisions and evidence in
  `docs/plans/07-3d-transforms/decisions/phase-9-clip-stacking-integration.md`.

## Data structures

- `Clip3DPlan { clips; localClips; mask?; bounds; intersectionProof; reason? }`.
- `ContainingBlock3DProof { fixed; absolute; perspectiveRoot; reason? }`.

## Verification

Static checks: targeted Vitest, `npm run typecheck`, `npm run lint`, `npm test`,
`npm run build`, `node scripts/check-dist.mjs`, `cd web && yarn lint` and
`cd web && yarn build --webpack`.

Runtime checks: `cd web && node scripts/verify-3d-coverage.mjs` in Chromium and
Playwright WebKit. Probe clipped corners, masks, fixed descendants,
perspective containing blocks, stacking overlap, shadow halos and fallback
cases. Save evidence outside the repo and close every session.

## Dependencies and owner

Starts wave 6 after Phase 8. It owns shared compiler, renderer, type and
stacking/clip helpers. Suggested owners are @javascript for compiler and
renderer integration and @typescript for geometry and stacking proofs.
