# Phase 10: Device proof, docs and release readiness

[Back to overview](overview.md)

## Goal

Prove the completed group compositing and bundle work on the browser matrix, record
honest device status, update shipped documentation and leave the release ready for the
user's order.

## Changes

- Update `AGENT-GUIDE.md`, `README.md`, `docs/knowledge/api.md`,
  `architecture.md`, `performance.md`, `setup.md` and `canvas-showcase.md` with the new
  group filter, blend and transform coverage, remaining fallback boundaries, bundle
  measurements, browser matrix and device status.
- Run the full browser matrix in Chromium and Playwright WebKit: CSS coverage script,
  container script, responsive layout, managed scene, viewport assets and lab fixtures.
  Attempt Firefox and record the exact launch result or error.
- Record real iPhone Safari checks explicitly: sharpness, glass quality, scroll,
  interaction and thermal behavior after a timed run. If no physical device is
  available, mark unverified instead of claiming a pass.
- Measure bundle and browser workload against `0.6.0` as report-only information and
  add the final coverage matrix, remaining fallback boundaries and decision record to
  `docs/plans/06-group-compositing/decisions.md`.
- Verify the demo build with `cd web && yarn lint && rm -rf .next && yarn build --webpack`.
  Confirm the lab cases are visible and production-readiness is recorded. Do not deploy
  without explicit user order.
- Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`,
  `node scripts/check-dist.mjs` and `npm pack --dry-run --json`. Confirm the tarball
  includes `AGENT-GUIDE.md` and zero runtime dependencies.

## Data structures

- `GroupCompositingMatrix { features; supported; fallback; engines; deviceStatus; testCounts }`.
- `WinMeasurement { baseline: '0.6.0'; current; delta; policy: 'report-only' }`.

## Verification

Static checks: every root and web check listed above.

Runtime checks: complete Chromium and WebKit browser scripts plus lab checks, attempt
Firefox, and record the iPhone checklist. Save screenshots, raw pixels and measurements
in the session temp directory. Close every agent-browser session. No commit, push,
publish, deploy or version bump without explicit user order.

## Dependencies and owner

Starts after phases 0, 3, 5, 7, 8 and 9 finish. Suggested owners are @documentation for
shipped docs, @comprehensive-script for the browser and measurement matrix, and
@codereview for final fallback and isolation review.
