# Phase 7: Bounded 3D group transform and combined compositing

[Back to overview](overview.md)

## Goal

Extend bounded group compositing to 3D transforms and exceed the Plan 06 2D
combination matrix by proving combined blur, color filters, blend modes,
opacity, clips and masks on projected groups.

## Changes

- Extend `src/scene/types.ts` and `src/scene/filtered-group-plan.ts` with a
  proven 3D transform field for filtered groups. Keep 2D `transform` behavior
  unchanged and reject mixed or partially proven 3D plans.
- Extend the Phase 6 group capture path in `src/scene/dom-scene.ts` to accept
  finite 3D matrices, perspective context, 3D origin, backface visibility and
  combinations with filter chains including leading blur, color operations,
  `mix-blend-mode`, opacity, ancestor and local clips, and masks when
  `planFilteredGroup` plus `planProjectedPlane` prove all effects and budgets.
  Keep glass panes, live media, protected controls, shadow boundaries,
  ambiguous stacking, rich inline text and over-budget groups on native
  fallback.
- Update `src/scene/renderer.ts` to order group passes as: paint children into
  the offscreen target, apply blur and ordered color operations, project the
  group texture through the projected plane pass, and when a blend mode is
  present composite the projected result against a destination snapshot. For
  blend plus projection, project into a bounded intermediate target then run
  the existing blend pass. Apply opacity, rounded clips and masks once, count
  every extra target in the shared 2 million pixel budget and restore all
  state in `finally`.
- Flip Phase 0 group 3D, blur plus 3D, blend plus 3D, clip and mask probes in
  `web/scripts/verify-3d-coverage.mjs`; add negative combined-budget,
  near-plane and unsupported-mask probes.
- Add compiler and renderer tests in
  `src/__tests__/scene-group-3d-compiler.test.ts` and
  `src/__tests__/scene-group-3d-renderer.test.ts`.
- Record ordering, budget, pixel evidence and fallback boundaries in
  `docs/plans/07-3d-transforms/decisions/phase-7-group-3d-integration.md`.

## Data structures

- `SceneFilteredGroup.transform3d?: { matrix: Mat4; inverseHomography; projectedBounds; facing; backfaceVisibility }`.
- `GroupProjectionOutcome { status: 'ready'; item?: SceneFilteredGroup; reason?: string }`.

## Verification

Static checks: targeted Vitest, `npm run typecheck`, `npm run lint`, `npm test`,
`npm run build`, `node scripts/check-dist.mjs`, `cd web && yarn lint` and
`cd web && yarn build --webpack`.

Runtime checks: `cd web && node scripts/verify-3d-coverage.mjs` in Chromium and
Playwright WebKit. Probe combined blur/color/blend/mask pixels, alpha edges,
backface, clips and fallback cases, plus regression probes for existing 2D
groups. Save evidence outside the repo and close every session.

## Dependencies and owner

Starts wave 4 after Phases 1, 2, 3 and 6. It owns shared compiler, renderer and
filtered-group plan files. Suggested owners are @javascript for pass ordering
and integration and @typescript for plan unions and budget tests.
