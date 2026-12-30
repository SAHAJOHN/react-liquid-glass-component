# Phase 3: Group filter compiler and renderer integration

Date: 2026-12-29
Status: completed

## Changes

- `src/scene/renderer.ts` draws `filtered-group` items with `sigma: 0` without a blur pass,
  verifies the texture geometry against the expected output rect, and runs
  `createGroupFilterPass` after child paint and after an accepted leading blur. The existing
  `finally` state restore covers program, buffer, viewport, framebuffer, blend and texture units.
- `src/scene/dom-scene.ts` parses group filter chains on elements with children through
  `parseGroupFilterChain` and `planGroupCompositing`. A ready isolation/isolation-budget proof
  captures the subtree with the existing isolated child compiler, wraps it with
  `planFilteredGroup({ sigma, filterOps })` and removes the filter issue only by returning the
  group item. Leaf box, leaf text, leaf SVG and existing pure-blur group paths remain unchanged.
- Unsupported syntax (blur after color, drop-shadow, unknown functions, out-of-range values),
  backdrop roots, masks, glass panes, media, protected controls, shadow boundaries and failed
  budgets keep the native fallback with no partial group paint.
- `web/scripts/verify-css-coverage.mjs` flips the group color filter and blur-plus-color probes
  to snapshot and pixel assertions. It adds negative probes for blur-after-color ordering and a
  descendant backdrop root.
- `src/__tests__/scene-group-filter-compiler.test.ts` covers color-only groups, blur plus color,
  opacity, unsupported ordering, descendant backdrop roots and live media.

## Data shapes

- Reuses `SceneFilteredGroup.filterOps` and `SceneFilteredGroup.sigma` from Phase 2.
- `SceneFilteredGroup.sigma` is 0 for color-only groups and keeps the blur halo when positive.

## Verification

- `npx vitest run src/__tests__/scene-group-filter-compiler.test.ts` passed 6 tests.
- `npm test` passed the full suite after integration.
- `npx tsc --noEmit` and `npx eslint src --ext .ts,.tsx` passed.
- `cd web && node scripts/verify-css-coverage.mjs` passed 130 checks in Chromium after Phase 7
  additions; group filter and blur-plus-color probes are part of that run.
- Playwright WebKit run through the same verify function passed 128 checks with no console
  errors; the two differing checks are the existing WebKit Canvas image/leaf filter fallback
  branches.
- Pixel probes assert grayscale+contrast order, blur-plus-grayscale center values, outside
  pixels and native fallback for negative cases.

## Fallback boundaries kept

- Blur after a color operation, drop-shadow, unknown filter functions and out-of-range values.
- Group filter containing a backdrop-filter root, glass pane, mask, shadow boundary, media or
  protected control, or exceeding the 2048 side / 2,000,000 pixel budget.
- Existing leaf filters stay on the Canvas capability path.
