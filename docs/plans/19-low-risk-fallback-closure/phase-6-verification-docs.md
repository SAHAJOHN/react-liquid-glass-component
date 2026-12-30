# Phase 6: verification, measurements and docs

[Back to overview](overview.md)

## Goal

Run the complete verification matrix, record report-only measurements and leave
documentation accurate about the new low-risk support and remaining fallback.

## Changes

- Run root tests, typecheck, lint, build, dist contract, web lint and webpack
  build.
- Run Chromium, WebKit and Firefox browser matrices and standalone probe
  scripts required by the repository.
- Record report-only bundle and lazy-split measurements before and after with
  no thresholds or gates.
- Update `README.md`, `AGENT-GUIDE.md`, `docs/knowledge/architecture.md`,
  `docs/knowledge/performance.md`, `docs/knowledge/setup.md` and
  `docs/knowledge/canvas-showcase.md` for the new marker, pseudo and 3D
  box-paint support and remaining fallback boundaries.
- Write `decisions/phase-6-verification.md` and `decisions.md` with exact
  counts, browser evidence and no-commit status.
- Leave `web/public/__review__/` untouched and close every browser context.

## Data structures

- `LowRiskCoverageRow { fixture; engine; positive; negative; checks }`.
- `LowRiskMeasurement { commit; rawGzip; consumerGzip; eagerGzip; runtimeGzip }`.

## Verification

All commands in [testing.md](testing.md). No commit, push, publish, deploy or
version bump occurs without explicit user order.

## Dependencies and owner

Wave 6 after Phases 0 to 5. Owned by `@documentation`, `@comprehensive-script`
and `@codereview`.
