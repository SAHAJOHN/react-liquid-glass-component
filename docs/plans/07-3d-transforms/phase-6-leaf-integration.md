# Phase 6: 3D leaf, pseudo, image and icon compiler integration

[Back to overview](overview.md)

## Goal

Provide full 3D parity for every 2D leaf transform path: boxes, pseudo boxes,
images, inline SVG, Lucide/affine icons and affine image wrappers, with
perspective context, backface visibility, clips, masks, filters and shadow
content where the existing leaf path already proves it.

## Changes

- Extend `src/scene/types.ts` with a bounded projected-plane item variant or
  optional projected field carrying the Phase 2 plan fields and paint
  reference. Keep existing `SceneItem` variants compatible.
- Add `src/scene/paint-projected.ts` for the leaf-side adapter: convert the
  proven 2D leaf paint input into a bounded source texture plan, select the
  projected-plane renderer path and keep the existing 2D sprite path when the
  transform is truly 2D.
- Update `src/scene/dom-scene.ts` to parse 3D transforms for leaf boxes,
  pseudo boxes, images, SVG leaves, Lucide icons and affine image/icon
  wrappers through `planGroupCompositing`/`planProjectedPlane` when the 2D
  path rejects or the matrix uses3d. Compose ancestor `perspective` and
  `perspective-origin`, 3D transform-origin, individual 3D properties and
  backface visibility. Remove transform and perspective issues only when the
  projected plan and leaf paint both prove ready. Keep rich inline text,
  live media, active controls, closed shadow and unsupported masks on native
  fallback.
- Update `src/scene/renderer.ts` to upload or reuse the leaf source texture and
  draw the projected plane item through `createProjectedPlanePass`, restoring
  program, buffer, viewport, framebuffer, blend and texture state in the
  existing `finally` pattern. Count projection targets in the shared nested
  budget and dispose the new pass.
- Flip Phase 0 leaf, image, icon, pseudo, perspective-origin, backface and
  negative probes in `web/scripts/verify-3d-coverage.mjs` to positive or
  fallback assertions.
- Add compiler and mocked renderer tests in
  `src/__tests__/scene-leaf-3d-compiler.test.ts` and
  `src/__tests__/scene-leaf-3d-renderer.test.ts`.
- Record decisions and pixel evidence in
  `docs/plans/07-3d-transforms/decisions/phase-6-leaf-integration.md`.

## Data structures

- `SceneProjectedPlane` item variant with `plan`, `paint`, `texture` metadata,
  `clips`, opacity and paint order.
- `LeafProjectedOutcome { status: 'ready'; item?: SceneProjectedPlane; reason?: string }`.

## Verification

Static checks: targeted Vitest, `npm run typecheck`, `npm run lint`, `npm test`,
`npm run build`, `node scripts/check-dist.mjs`, `cd web && yarn lint` and
`cd web && yarn build --webpack`.

Runtime checks: `cd web && node scripts/verify-3d-coverage.mjs` in Chromium and
Playwright WebKit. Probe center, transformed corners, outside pixels,
backface hidden, clip and mask edges and negative fallbacks. Save evidence
outside the repo and close every session.

## Dependencies and owner

Starts wave 3 after Phases 0, 1, 2 and 3. It owns shared compiler and renderer
files for this wave. Suggested owners are @javascript for compiler and
renderer integration and @typescript for plan types and integration tests.
