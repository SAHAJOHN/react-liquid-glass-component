# Phase 8 browser proof and measurements

Date: 2026-12-29

## Threshold policy update

The user removed the bundle guard and performance gate criteria on 2026-12-29. Bundle and
performance measurements remain report-only and no longer defer features. `scripts/perf-gate.mjs`
prints `VERDICT REPORT-ONLY` and exits successfully.

## Browser proof

- `cd web && node scripts/verify-css-coverage.mjs`: PASS 42 checks in Chromium via
  agent-browser. Covers conic sectors, repeating tiles, gradient layer geometry, background
  blend, inset/circle/ellipse/polygon clip-path, unsupported path fallback, combined text effects, gradient text, image
  filter, radial mask, multiple text shadows, ellipse and polygon clip-path.
- Playwright WebKit 27.2 passes 41 checks with no console errors; WebKit takes the documented
  image-filter fallback path because Canvas `filter` does not change its pixels.
- `node scripts/verify-container-backdrop.mjs`: PASS 25 checks.
- `cd web && node scripts/verify-responsive-pages.mjs http://127.0.0.1:3100`: PASS 33
  route/viewport combinations.
- WebKit lab checks for `?case=container` and `?case=css-coverage` use media WebGL and have no
  console errors.
- Firefox remains unverified because cached Firefox 162 fails headless launch with
  `Could not find profile folder`.

## Measurements

Bundle command:
`node scripts/perf-gate.mjs bundle --baseline 0.5.0 --out <tmp>/rlh-final-bundle.json`.

| Metric | Baseline 0.5.0 | Current | Delta | Policy |
| --- | ---: | ---: | ---: | --- |
| Consumer core gzip (bytes) | 147,476 | 154,123 | +4.51% | reported only |
| Raw dist ESM gzip (bytes) | 149,724 | 156,486 | +4.52% | reported only |

## Root and web checks

- Root typecheck, lint, 154 test files / 1703 tests, build and dist contract pass.
- Web lint 0 warnings and webpack build pass.
- npm pack dry-run includes `AGENT-GUIDE.md`, 17 files and zero runtime dependencies.
