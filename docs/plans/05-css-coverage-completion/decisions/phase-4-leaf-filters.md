# Phase 4 leaf element filters

Date: 2026-12-29

## Implemented

- `src/scene/image-filter.ts` exports the cached Canvas 2D capability probe and a generic bounded `paintCanvasFilter`, keeping the exact `brightness(0) invert(1)` source-in path and existing image filter exports.
- `src/scene/element-filter.ts` adds `ElementFilterPlan`, `SupportedFilterFunction`, `inspectElementFilter` and `paintElementFilter` for bounded leaf color filter chains. Unsupported functions, `drop-shadow`, blur beyond existing isolated paths, out-of-range amounts and inert browser filters return unsupported/null.

## Verification

`npx vitest run src/__tests__/scene-element-filter.test.ts src/__tests__/scene-image-filter.test.ts src/__tests__/scene-image-filter-compiler.test.ts` passed 3 files and 56 tests. The capability probe is covered by mocks in this helper phase; real Chromium and WebKit pixel probes are required in phase 8 and phase 12.
