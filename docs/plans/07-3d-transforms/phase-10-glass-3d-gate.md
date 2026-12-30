# Phase 10: 3D projected glass panes and backdrop interaction gate

[Back to overview](overview.md)

## Goal

Prove or reject 3D transformed managed glass panes by rendering each pane's
glass result offscreen and compositing it through a projected 3D plane, with
honest fallback if refraction alignment, budgets, hit testing or accessibility
cannot be proven.

## Changes

- Add a pane projection helper for `src/LiquidGlassScene.tsx` and
  `src/scene/use-scene.ts` plus `src/scene/renderer.ts` that renders a pane's
  glass surface into a bounded offscreen target using the existing glass,
  studio and backdrop passes, then composites that texture through the
  projected plane pass. Reuse the existing pane options, target budget and
  dispose lifecycle; do not duplicate the glass shader.
- Prove pane placement, refraction source alignment, clip and mask coverage,
  opaque and transparent pane edges, opacity, backface visibility, perspective
  containing blocks and native overlay behavior. Keep hit testing, focus,
  accessibility and fallback DOM ownership unchanged.
- Prototype and compare in Chromium and Playwright WebKit with the real lab
  3D glass fixture and managed scene diagnostics. Measure extra targets,
  frame work and fallback behavior. If projection cannot meet pixel,
  refraction or budget proof, record a reject decision and keep 3D glass
  panes on native/CSS fallback with the exact boundary documented. Do not ship
  partial pane projection.
- Flip the Phase 0 3D glass probe to the verified positive or documented
  fallback assertion.
- Add managed-scene and renderer tests in
  `src/__tests__/scene-glass-3d.test.tsx` and
  `src/__tests__/scene-glass-3d-renderer.test.ts`.
- Record the keep or reject decision and evidence in
  `docs/plans/07-3d-transforms/decisions/phase-10-glass-3d-gate.md`.

## Data structures

- `PaneProjectionPlan { pane; rect; projected: ProjectedPlaneReadyPlan; sourceTarget; clips?; mask?; opacity; reason? }`.
- `SceneProjectedGlass { pane; textureTarget; transform3d; order; facing }`.

## Verification

Static checks: targeted Vitest, `npm run typecheck`, `npm run lint`, `npm test`,
`npm run build`, `node scripts/check-dist.mjs`, `cd web && yarn lint` and
`cd web && yarn build --webpack`.

Runtime checks: Chromium and Playwright WebKit managed scene probes for
refraction alignment, pane edges, clip and mask, backface, native overlay and
fallback. Save screenshots and raw output outside the repo and close every
session.

## Dependencies and owner

Starts wave 7 after Phases 7, 8 and 9. Suggested owners are @javascript for
pane projection integration, @frontend-architect-nextjs for refraction and
rendering review and @debugging for engine discrepancies.
