# Phase 4: verification, measurements and docs

[Back to overview](overview.md)

## Goal

Complete verification, record report-only eager and runtime chunk changes and
document the standalone lazy runtime boundary.

## Changes

- Run root tests, typecheck, lint, build, dist contract, `npm pack --dry-run`,
  web lint and webpack build.
- Run Chromium, WebKit and Firefox full matrices and standalone probes.
- Record before/after `liquid-glass-eager` reachable gzip, standalone runtime
  chunk gzip, raw dist/consumer metrics, chunk request counts and pane ready
  latency. Add no threshold or gate.
- Update `AGENT-GUIDE.md`, `README.md`, `docs/knowledge/architecture.md`,
  `docs/knowledge/performance.md`, `docs/knowledge/setup.md` and
  `docs/knowledge/canvas-showcase.md`.
- Write `decisions/phase-4-verification.md` and `decisions.md` with exact
  measurements, failed/rejected cases and unverified boundaries.
- Leave `web/public/__review__/` untouched and close every browser session.

## Data structures

- `StandaloneSplitMeasurement { commit; eagerGzip; runtimeChunkGzip; consumerGzip; chunkRequests }`.
- `StandaloneSplitVerification { scenario; engine; checks; errors }`.

## Verification

All commands in [testing.md](testing.md). No commit, push, publish, deploy or
version bump occurs without explicit user order.

## Dependencies and owner

Wave 4 after Phases 0 to 3. Owned by `@documentation`,
`@comprehensive-script` and `@codereview`.
