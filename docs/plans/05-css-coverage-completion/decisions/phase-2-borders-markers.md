# Phase 2 borders and markers

Date: 2026-12-29

## Implemented

- `src/scene/border-image.ts` parses bounded source, slice, width, outset and repeat values and paints a 9-slice border image or gradient within 4096 side, 2,000,000 pixel and 10,000 tile limits.
- `src/scene/paint-box.ts` supports dashed, dotted and double borders on straight and rounded boxes and unequal border widths on rounded boxes through clipped per-side paths. Groove, ridge, inset, outset and unproven cases keep existing fallback issues.
- `src/scene/list-markers.ts` plans and paints static disc, circle, square and decimal markers with deterministic geometry; custom counters and marker content stay fallback.

## Verification

`npx vitest run src/__tests__/scene-border-image.test.ts src/__tests__/scene-list-markers.test.ts src/__tests__/scene-border-styles.test.ts src/__tests__/scene-gradients.test.ts src/__tests__/scene-backdrop-mask.test.ts src/__tests__/scene-paint-box-layers.test.ts` passed 6 files and 108 tests.

`src/__tests__/scene-rounded-top-border.test.ts` intentionally reports 6 old fallback expectations now that thicker, dashed and unequal-radius borders are supported; phase 6 updates those expectations and wires the helpers into `dom-scene.ts`. Browser probes are phase 6 and phase 12.
