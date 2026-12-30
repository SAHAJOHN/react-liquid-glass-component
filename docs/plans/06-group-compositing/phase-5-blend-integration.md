# Phase 5: Mix-blend compiler and renderer integration

[Back to overview](overview.md)

## Goal

Render proven `mix-blend-mode` targets through the destination snapshot blend pass and
keep every unproven isolation or stacking case on native fallback.

## Changes

- Extend the filtered-group scene item in `src/scene/types.ts` with an optional
  `blendMode` field and allow zero-sigma blend groups. Keep existing blur and filter
  fields unchanged and reject unsupported modes at plan time.
- Update `src/scene/dom-scene.ts` to emit a bounded composite group for proven blended
  leaves and child groups. Use `planGroupCompositing`, `planMixBlend`,
  `planStackingOrder` and the shadow helpers to prove isolated backdrop, direct stacking
  order and no glass, backdrop root, mask or nested blend between the target and its
  backdrop. Remove `CSS blend modes require native HTML rendering` only when every
  proof and child paint succeeds. Keep escaping stacking, cross-shadow composition,
  protected controls, media and ambiguous overlap fallback.
- Update `src/scene/renderer.ts` to draw the group into its offscreen target, copy the
  destination rectangle from the parent framebuffer, and composite via
  `createGroupBlendPass` with clip, mask and opacity coverage. Preserve nested target
  depth and shared pixel budget accounting.
- Flip the phase 0 blend probes in `web/scripts/verify-css-coverage.mjs` to positive
  pixel assertions for multiply, difference and a blended child card. Add negative
  probes for unproven isolation, glass inside the group and unsupported mode.
- Add compiler and renderer tests for blend target geometry, clip and opacity, nested
  groups and fallback issues.

## Data structures

- `SceneFilteredGroup.blendMode?: MixBlendMode`.
- Reuse `GroupCompositingPlan`, `GroupBlendPassInput` and `MixBlendPlan`.

## Verification

Static checks: targeted Vitest, `npm run typecheck`, `npm run lint`, `npm test`,
`npm run build`, `node scripts/check-dist.mjs`, `cd web && yarn lint` and
`cd web && yarn build --webpack`.

Runtime checks: run `cd web && node scripts/verify-css-coverage.mjs` in Chromium and
Playwright WebKit. Probe all supported mode families and semi-transparent edges, then
confirm isolation failures keep the CSS background and no partial group pixels. Save
evidence outside the repository and close every agent-browser session.

## Dependencies and owner

Starts wave 3 after phases 1 and 4. It owns shared `renderer.ts`, `dom-scene.ts` and
`types.ts`, so it serializes with phases 3 and 7. Suggested owners are @javascript for
renderer and compiler integration and @typescript for mode types and tests.
