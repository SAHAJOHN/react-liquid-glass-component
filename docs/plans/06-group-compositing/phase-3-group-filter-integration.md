# Phase 3: Group filter compiler and renderer integration

[Back to overview](overview.md)

## Goal

Wire proven group color filter chains into the scene compiler and renderer, flipping
the group filter coverage probes while preserving fallback for unproven cases.

## Changes

- Update `src/scene/renderer.ts` so `drawFilteredGroup` handles `sigma: 0` groups
  without invoking the blur pass and runs `createGroupFilterPass` after child paint and
  after any accepted leading blur. Restore shader state, framebuffer bindings and
  texture units in the existing `finally` pattern.
- Update `src/scene/dom-scene.ts` to parse filter chains for elements with paintable
  children through `planGroupCompositing` and `planFilteredGroup`. Remove the
  `CSS filters outside LiquidGlass require native HTML rendering` issue only when the
  group plan, child capture, isolation proof, bounds and filter budget all succeed.
  Keep leaf element filters on the existing Canvas capability path and keep blur after a
  color operation, drop-shadow, unknown functions, media, glass, masks, backdrop roots
  and protected controls on native fallback.
- Flip the phase 0 group filter and blur-plus-filter probes in
  `web/scripts/verify-css-coverage.mjs` to positive snapshot and pixel assertions. Add
  negative probes for order rejection, missing isolation and over-budget bounds.
- Add compiler tests for a filtered child group, combined blur plus color, opacity and
  clip interaction, unsupported order and descendant failures.

## Data structures

- Reuse `GroupCompositingPlan`, `SceneFilteredGroup.filterOps` and `SceneFilteredGroup.sigma`.
- `GroupFilterOutcome { status: 'ready' | 'unsupported'; item?: SceneFilteredGroup; reason?: string }`.

## Verification

Static checks: targeted Vitest, `npm run typecheck`, `npm run lint`, `npm test`,
`npm run build`, `node scripts/check-dist.mjs`, `cd web && yarn lint` and
`cd web && yarn build --webpack`.

Runtime checks: run `cd web && node scripts/verify-css-coverage.mjs` in Chromium and
Playwright WebKit. Probe grayscale, contrast, blur plus color and semi-transparent edge
pixels, and confirm unsupported forms fall back with no partial snapshot. Save evidence
outside the repository and close every agent-browser session.

## Dependencies and owner

Starts wave 2 after phases 1 and 2. It owns shared `renderer.ts` and `dom-scene.ts`, so
it runs serially with later integration phases. Suggested owners are @javascript for
renderer and compiler integration and @typescript for plan typing and integration tests.
