# Phase 5: verification, measurements and docs

[Back to overview](overview.md)

## Goal

Run the full matrix after all boundary waves, record report-only measurements
and leave documentation accurate about the new support and remaining fallback.

## Changes

- Extend `web/scripts/verify-3d-coverage.mjs` (and the Plan 10 matrix runner)
  with the positive and negative cases from Phases 2 to 4.
- Run root tests, typecheck, lint, build, dist contract, web lint and web build.
- Run 3D coverage, CSS coverage, container backdrop, managed scene and lazy
  runtime probes in Chromium and WebKit through the Plan 10 runner.
- Record report-only bundle, reachable chunk, projected target and workload
  numbers. Compare with `147435b` and `0.6.0`; add no threshold.
- Update `AGENT-GUIDE.md`, `README.md`, `docs/knowledge/architecture.md`,
  `docs/knowledge/performance.md`, `docs/knowledge/setup.md` and
  `docs/knowledge/canvas-showcase.md`.
- Write `decisions/phase-5-verification.md` and `decisions.md`.
- Keep every unsupported boundary and every unverified device/engine status
  explicit.

## Data structures

- `BoundaryCoverageRow { fixture; engine; positive; negative; checks }`.
- `MeasurementRecord { commit; rawGzip; consumerGzip; sceneReachableGzip; threeDChunkGzip; workload }`.

## Verification

All commands in [testing.md](testing.md). No commit, push, publish, deploy or
version bump occurs without explicit user order. Close all browser sessions and
keep review assets untracked.

## Dependencies and owner

Wave 5 after Phases 0 to 4. Owned by `@comprehensive-script`, `@documentation`
and `@codereview`.
