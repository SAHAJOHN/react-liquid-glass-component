# Phase 1: Gradients and layered backgrounds

[Back to overview](overview.md)

## Goal

Support conic and repeating gradients, more background layer syntax and deterministic background
blending inside scene and snapshot paint paths.

## Changes

- Extend `src/scene/paint-box.ts` or add a focused gradient parser module. Support conic gradients,
  repeating linear, repeating radial and repeating conic gradients with the same bounded
  validation style as the current linear and radial parser.
- Support multiple background layers with per-layer position, size and repeat values that can be
  reproduced by the paint canvas. Add a bounded plan for `background-blend-mode` using exact
  Canvas composite operations only.
- Keep unsupported syntax returning `unsupported` rather than painting a subset. Check allocations
  before creating gradient objects or canvases.
- Add parser tests and paint pixel tests. Update the coverage fixture and browser lever for
  positive and negative cases.
- Record supported and rejected background syntax in
  `docs/plans/04-css-coverage/decisions/phase-1-backgrounds.md` and measure the consumer bundle.

## Data structures

- `GradientKind = 'linear' | 'radial' | 'conic' | 'repeating-linear' | 'repeating-radial' | 'repeating-conic'`.
- `SceneGradientSpec { kind; angle; position; size; stops }`.
- `BackgroundLayerPlan { kind: 'gradient' | 'image' | 'color'; size; position; repeat; blend? }`.

## Verification

Static checks: targeted gradient and paint-box tests, `npm test`, `npm run typecheck`,
`npm run lint`, `npm run build` and `node scripts/check-dist.mjs`.

Runtime checks: render positive gradient and multi-layer cases in Chromium and Playwright WebKit
at mobile and desktop viewports. Probe known pixels for direction, stop colors and layer order.
Run negative cases for unsupported syntax and verify fallback classes and compiler issues. Confirm
existing linear and radial gradient tests still pass. Save evidence outside the repository and
close every agent-browser session.

## Dependencies and owner

None beyond phase 0. Suggested owners are @javascript for gradient parsing and painting and
@typescript for parser and plan types. Starts wave 1 in a separate worktree from phase 2 helper
modules. Shared compiler integration lands through the integrator in phase order.
