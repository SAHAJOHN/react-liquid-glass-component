# Phase 11: 3D performance, lazy chunks, docs, device proof and release readiness

[Back to overview](overview.md)

## Goal

Keep 3D code lazy for 2D consumers, prove the complete browser and device
matrix, record report-only measurements, update shipped documentation and
leave the release ready for the user's order.

## Changes

- Add browser-only dynamic imports for 3D parsers, planners and passes so a
  pure 2D scene or standalone container does not load them. Keep 2D fast
  paths synchronous, ESM code splitting intact, CJS output working, public
  exports stable and SSR markup unchanged. Add shader compaction patterns for
  every new 3D pass in `tsup.config.ts`.
- Add 3D region culling, cache/warm reuse and conservative sampling watches so
  static 2D scenes schedule no idle animation frames and off-region 3D planes
  defer without losing pixels when they reach the glass. Verify diagnostics
  count only real 3D work.
- Update `AGENT-GUIDE.md`, `README.md`, `docs/knowledge/api.md`,
  `architecture.md`, `performance.md`, `setup.md` and `canvas-showcase.md`
  with the 3D coverage matrix, parity with 2D, 3D-only capabilities,
  remaining fallback boundaries, lazy chunk behavior, browser matrix and
  device status.
- Run the full browser matrix in Chromium and Playwright WebKit: 3D coverage
  script, 2D CSS coverage regression, container script, responsive layout,
  managed scene, viewport assets and lab fixtures. Attempt Firefox and record
  the exact launch result or error.
- Measure bundle and browser workload against `0.6.0` and the Plan 06
  workspace as report-only information. Record both perf-gate consumer output
  and splitting-aware eager reachability. Never add a threshold.
- Record real iPhone Safari checks explicitly: sharpness, glass quality,
  scroll, interaction and timed thermal behavior. If no physical device is
  available, mark unverified instead of claiming a pass.
- Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`,
  `node scripts/check-dist.mjs`, `npm pack --dry-run --json`,
  `cd web && yarn lint && rm -rf .next && yarn build --webpack`, replay the
  browser scripts, verify the tarball includes `AGENT-GUIDE.md` and zero
  runtime dependencies, and add the final matrix and decision summary to
  `docs/plans/07-3d-transforms/decisions.md`. Do not deploy or publish without
  explicit user order.

## Data structures

- `Transform3DCompositingMatrix { features; supported; fallback; engines; deviceStatus; testCounts; parity }`.
- `WinMeasurement3D { baseline: '0.6.0'; plan06Baseline; current; delta; policy: 'report-only' }`.

## Verification

Static checks: every root and web check listed above.

Runtime checks: complete Chromium and WebKit browser scripts plus lab checks,
attempt Firefox and record the iPhone checklist. Save screenshots, raw pixels
and measurements in the session temp directory. Close every agent-browser
session. No commit, push, publish, deploy or version bump without explicit
user order.

## Dependencies and owner

Starts wave 8 after Phases 0, 6, 7, 8, 9 and 10 finish. Suggested owners are
@documentation for shipped docs, @comprehensive-script for the browser and
measurement matrix and @codereview for final fallback and isolation review.
