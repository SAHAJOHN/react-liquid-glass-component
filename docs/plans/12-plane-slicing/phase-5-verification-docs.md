# Phase 5: verification, measurements and docs

[Back to overview](overview.md)

## Goal

Complete the verification matrix, record report-only bundle and workload
changes and document exactly which plane slicing cases are supported and which
still fall back.

## Changes

- Extend `web/scripts/verify-3d-coverage.mjs` or add a dedicated slicing probe
  under Plan 10's browser matrix for all Phase 0 fixtures.
- Run root tests, typecheck, lint, build, dist contract, web lint and web build.
- Run 3D coverage, CSS coverage, container backdrop, managed scene and lazy
  runtime probes in Chromium and WebKit.
- Record report-only bundle, 2D reachable chunk, 3D chunk and workload values
  before and after Plan 12. Add no threshold or gate.
- Add lab fixture display for crossing planes and fallback cases if not already
  added in Phase 0.
- Update `AGENT-GUIDE.md`, `README.md`, `docs/knowledge/architecture.md`,
  `docs/knowledge/performance.md`, `docs/knowledge/setup.md` and
  `docs/knowledge/canvas-showcase.md`.
- Write `decisions/phase-5-verification.md` and `decisions.md`, including exact
  budgets, fallback boundaries and unverified device status.
- Leave `web/public/__review__/` untracked and close every browser session.

## Data structures

- `SlicingCoverageRow { fixture; engine; expected; checks; result }`.
- `SlicingMeasurement { commit; rawGzip; consumerGzip; sceneReachableGzip; threeDChunkGzip; workload }`.

## Verification

All commands in [testing.md](testing.md). No commit, push, publish, deploy or
version bump occurs without explicit user order.

## Dependencies and owner

Wave 5 after Phases 0 to 4. Owned by `@comprehensive-script`, `@documentation`
and `@codereview`.
