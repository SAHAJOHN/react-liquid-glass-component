# Phase 0 baseline

Plan 07 workspace before Plan 08 changes:

- Root tests: 188 files, 2,472 tests.
- 3D coverage: 50 checks in Chromium and WebKit.
- CSS coverage: 131 checks Chromium, 129 checks WebKit.
- Container backdrop: 32 checks Chromium.
- Managed scene: 82 assertions.
- Report-only bundle: raw ESM gzip 220,559 bytes, consumer metric 214,400
  bytes, LiquidGlass-only eager gzip 49,495 bytes.

Baseline fallback behavior preserved for near-plane crossing, singular and
over-budget planes, intersecting preserve-3d planes (not detected), nested
preserve-3d with an intermediate transform, fixed descendants in projected
groups and 3D glass panes.
