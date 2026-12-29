# Phase 6 filters, backdrop filters and blend modes

Date: 2026-12-29

## Implemented

- Image color filter chains normalize brightness, contrast, saturate, grayscale, sepia, invert and
  hue-rotate values through `inspectImageFilter`.
- `paintImageFilter` keeps the exact `brightness(0) invert(1)` source-in path and uses Canvas 2D
  `filter` for general chains only after a capability probe proves grayscale changes red pixels.
- WebKit reports the `filter` property as accepted while leaving pixels unchanged, so it takes
  the documented fallback path. Chromium applies the filter.
- All Canvas background blend modes are enabled for `background-blend-mode`.

## Deferred

General element filter chains, nested backdrop-filter combinations and mix-blend-mode compositing
remain fallback.

## Verification

`scene-image-filter.test.ts` covers normalization, capability probing, fallback and bounded
allocation. `scene-image-filter-compiler.test.ts` covers compiler caching and fallback. The CSS
coverage browser script tests the grayscale image result in Chromium and documents the WebKit
fallback path.
