# Phase 1 gradients and backgrounds

Date: 2026-12-29

## Implemented

- `paintGradient` supports conic gradients with `from` and `at` geometry, linear, radial and
  conic repeating gradients, and angle or percentage stops. Repeating gradients are accepted
  only when the expanded stop pattern has exact boundary stops at 0 and 1; otherwise the paint
  path returns unsupported instead of guessing a boundary color.
- Background layers support `background-blend-mode` for the Canvas blend operations that are
  enabled in `backgroundBlendOperation`: normal, multiply, screen, overlay, darken, lighten,
  color-dodge, hard-light, soft-light, difference and exclusion.
- Non-default gradient layer `background-size`, `background-position` or `background-repeat`
  reports an unsupported background issue instead of painting the gradient over the full box.
  URL background images keep the existing size, position and repeat support.
- Conic/repeating backgrounds on a background-only marked container take the lazy snapshot
  fallback when the CSS background painter cannot parse them.

## Follow-up after threshold removal

Per-layer gradient tile sizing, positioning and repeat and all Canvas `background-blend-mode`
values were restored after the user removed thresholds. Conic/radial mask gradients are covered
in phase 3.

## Verification

- `src/__tests__/scene-gradients.test.ts` covers conic geometry, orientation conversion,
  repeating stops, repeated gradient absence of `createConicGradient` and blend mode mapping.
- `verify-css-coverage.mjs` checks conic sectors, repeating tiles and multiply blending in
  Chromium and Playwright WebKit.
- Existing radial gradient and box layer tests pass.
