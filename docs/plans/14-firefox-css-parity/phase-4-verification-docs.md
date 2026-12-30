# Phase 4: verification, measurements and docs

[Back to overview](overview.md)

## Goal

Complete the verification matrix, record report-only bundle and workload
changes and document Firefox CSS parity honestly.

## Changes

- Run root tests, typecheck, lint, build, dist contract, web lint and webpack
  build.
- Run Chromium, WebKit and Firefox browser matrices and existing standalone
  probes.
- Record report-only bundle and workload values if engine source changed.
- Update `AGENT-GUIDE.md`, `README.md`, `docs/knowledge/architecture.md`,
  `docs/knowledge/performance.md`, `docs/knowledge/setup.md` and
  `docs/knowledge/canvas-showcase.md` with Firefox parity status and counts.
- Write `decisions/phase-4-verification.md` and `decisions.md` with exact
  engines, counts, unresolved gaps and explicit no-commit or publish status.
- Leave `web/public/__review__/` untouched and close every browser session.

## Data structures

- `EngineVerificationRow { engine; probe; checks; result; evidence }`.
- `MarkerParityMeasurement { commit; rawGzip; consumerGzip; checks }`.

## Verification

All commands in [testing.md](testing.md). No commit, push, publish, deploy or
version bump occurs without explicit user order.

## Dependencies and owner

Wave 4 after Phases 0 to 3. Owned by `@documentation`,
`@comprehensive-script` and `@codereview`.
