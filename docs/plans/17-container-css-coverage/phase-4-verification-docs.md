# Phase 4: verification, measurements and docs

[Back to overview](overview.md)

## Goal

Complete verification, report-only measurements and documentation for the
extended container snapshot CSS coverage.

## Changes

- Run root tests, typecheck, lint, build, dist contract, web lint and webpack
  build.
- Run Chromium, WebKit and Firefox browser matrices and standalone probes.
- Record report-only bundle and workload values before and after; add no
  threshold or gate.
- Update `AGENT-GUIDE.md`, `README.md`, `docs/knowledge/architecture.md`,
  `docs/knowledge/performance.md`, `docs/knowledge/setup.md` and
  `docs/knowledge/canvas-showcase.md` with the newly supported subset and
  remaining fallback boundaries.
- Write `decisions/phase-4-verification.md` and `decisions.md` with exact
  counts, browser gaps and no-commit or publish status.
- Leave `web/public/__review__/` untouched and close every browser session.

## Data structures

- `ContainerCoverageVerification { fixture; engine; route; result; evidence }`.
- `ContainerCoverageMeasurement { commit; rawGzip; consumerGzip; probeChecks }`.

## Verification

All commands in [testing.md](testing.md). No commit, push, publish, deploy or
version bump occurs without explicit user order.

## Dependencies and owner

Wave 4 after Phases 0 to 3. Owned by `@documentation`,
`@comprehensive-script` and `@codereview`.
