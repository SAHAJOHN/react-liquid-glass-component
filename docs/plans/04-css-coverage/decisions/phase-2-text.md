# Phase 2 text effects, borders and markers

Date: 2026-12-29

## Implemented

- `inspectTextEffect` now accepts combined bounded effects on a single-style text leaf:
  one shadow, one stroke and a gradient fill can be combined in the same text element.
- Gradient-clipped text accepts linear, radial, conic and repeating gradients through the
  expanded `paintGradient` support.
- `paintTextEffect` composites the shadow, gradient fill and stroke as separate bounded
  layers so the gradient does not recolor shadow or stroke pixels.
- `dom-scene.ts` removes the corresponding fallback issues when the combined effect is
  prepared, and skips painting the gradient text background as an ordinary box.

## Follow-up after threshold removal

Multiple bounded text shadows up to four layers were restored. Border-image, list markers and
decoration combinations with text effects remain native fallback.

## Verification

- `src/__tests__/scene-text-effects.test.ts` covers single effects, combined shadow/stroke,
  combined gradient/stroke/shadow and radial/conic/repeating gradient text.
- `verify-css-coverage.mjs` probes white fill, green stroke and blue shadow pixels for a
  combined text fixture and checks multiple colors for gradient-clipped text in Chromium and
  Playwright WebKit.
