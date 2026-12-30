# Phase 4: verification, measurements and docs

[Back to overview](overview.md)

## Goal

Complete verification, record report-only context, frame and bundle changes and
document the shared standalone media-optics renderer.

## Changes

- Run root tests, typecheck, lint, build, dist contract, web lint and webpack
  build.
- Run Chromium, WebKit and Firefox full matrices and all existing standalone
  probes including contained scroll.
- Record report-only bundle, lazy split, WebGL context counts, ready latency
  and frame intervals before and after. Add no threshold or gate.
- Update `AGENT-GUIDE.md`, `README.md`, `docs/knowledge/architecture.md`,
  `docs/knowledge/performance.md`, `docs/knowledge/setup.md` and
  `docs/knowledge/canvas-showcase.md`.
- Write `decisions/phase-4-verification.md` and `decisions.md`, including
  context counts, pixel parity and any remaining unverified browser/device
  behavior.
- Leave `web/public/__review__/` untouched and close every browser session.

## Data structures

- `SharedOpticsMeasurement { commit; contextsPerPaneCount; contextsPerPage; readyMs; rawGzip; consumerGzip }`.
- `SharedOpticsVerificationRow { engine; scenario; result; evidence }`.

## Verification

All commands in [testing.md](testing.md). No commit, push, publish, deploy or
version bump occurs without explicit user order.

## Dependencies and owner

Wave 4 after Phases 0 to 3. Owned by `@documentation`,
`@comprehensive-script` and `@codereview`.
