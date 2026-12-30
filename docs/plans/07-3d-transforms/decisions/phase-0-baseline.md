# Phase 0 baseline and fixture contract

Recorded before any 3D integration code is wired into the compiler or renderer.

## Lab fixture

`web/app/lab/page.tsx` now serves `?case=3d-coverage` with `ThreeDCoverageLab`.
The fixture contains deterministic solid-color cases for leaf rotateY, matrix3d,
image, icon, pseudo box, bounded group, blur plus 3D, blend plus 3D, clipped
group, masked group, preserve-3d two-plane depth order, backface visibility,
perspective-origin, a 3D transformed managed glass pane, and negative
near-plane, singular and over-budget cases.

## Baseline verification

`web/scripts/verify-3d-coverage.mjs` bundles the local container capture,
scene compiler and scene renderer. It runs 13 container snapshot fallback
probes and 3 managed scene issue probes: 30 checks passed in Chromium headless
at 1280x900 on the Plan 06 workspace. Every 3D case currently reports the
native fallback route and original pixels; no 3D paint is produced.

## Plan 06 workspace baseline

- Root tests: 182 files, 2,363 tests.
- Chromium CSS coverage: 130 checks. Playwright WebKit CSS coverage: 128 checks.
- Container backdrop: 32 checks in Chromium and WebKit.
- Managed scene: 82 assertions. Viewport assets: 95 checks.
- Report-only bundle record: raw dist ESM gzip 208,234 bytes; perf-gate
  consumer metric 202,045 bytes; splitting-aware `LiquidGlass`-only eager gzip
  49,493 bytes.
- Firefox launch remains unverified (`Could not find profile folder`).
- Real iPhone Safari is unverified without physical hardware.

No threshold or gate is added. Later phases flip the matching fallback probes
to positive projection assertions and record their evidence separately.
