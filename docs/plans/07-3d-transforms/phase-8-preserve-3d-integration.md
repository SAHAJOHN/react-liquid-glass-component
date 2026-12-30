# Phase 8: Preserve-3d multi-plane compiler integration

[Back to overview](overview.md)

## Goal

Compile bounded `transform-style: preserve-3d` DOM contexts into ordered 3D
plane groups and paint them through the Phase 5 compositor, including
perspective, flat flattening, backface visibility and nested 3D contexts.

## Changes

- Extend `src/scene/types.ts` with a bounded `scene-3d-group` item carrying
  ordered plane items, projected plans, common perspective context, opacity,
  clips and budgets. Keep plane sources as proven leaf or group textures; do
  not add a parallel plane paint model.
- Update `src/scene/dom-scene.ts` to detect `preserve-3d` rendering contexts,
  invoke `planScene3D`, capture each flattened plane through the existing
  leaf/group capture path, compose ancestor perspective and origin, carry
  per-plane backface, clips and masks, and reject intersecting or ambiguous
  plane pairs unless the Phase 5 decision proved a bounded slicing rule.
  Keep existing flat, 2D and Phase 7 3D paths unchanged outside a proven
  preserve-3d context.
- Update `src/scene/renderer.ts` to render `scene-3d-group` planes through
  `createScene3DPass`, maintain target budgets and dispose new resources.
  Restore framebuffer, viewport, program, blend and texture state after every
  plane and context.
- Flip Phase 0 preserve-3d, backface and nesting probes in
  `web/scripts/verify-3d-coverage.mjs`; add negative intersecting, escaping
  stacking, node budget and overflow probes.
- Add compiler and renderer tests in
  `src/__tests__/scene-preserve-3d-compiler.test.ts` and
  `src/__tests__/scene-preserve-3d-renderer.test.ts`.
- Record decisions and pixel evidence in
  `docs/plans/07-3d-transforms/decisions/phase-8-preserve-3d-integration.md`.

## Data structures

- `Scene3DGroup { kind: 'scene-3d-group'; planes: readonly Scene3DPlaneItem[]; bounds; opacity; clips?; space; budgets }`.
- `Scene3DPlaneItem { owner; source: SceneOpacityPaint | SceneFilteredGroup; transform3d; order; depthKey; facing; clips?; mask? }`.

## Verification

Static checks: targeted Vitest, `npm run typecheck`, `npm run lint`, `npm test`,
`npm run build`, `node scripts/check-dist.mjs`, `cd web && yarn lint` and
`cd web && yarn build --webpack`.

Runtime checks: `cd web && node scripts/verify-3d-coverage.mjs` in Chromium and
Playwright WebKit. Probe two-plane depth order, overlap, transparency, backface
hiding, perspective-origin, nested preserve-3d and fallback cases; save raw
output outside the repo and close every session.

## Dependencies and owner

Starts wave 5 after Phases 4, 5 and 7. It owns shared compiler, renderer and
type files. Suggested owners are @javascript for compiler and renderer
integration and @frontend-architect-nextjs for preserve-3d semantics review.
