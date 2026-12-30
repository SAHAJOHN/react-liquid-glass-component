# Phase 4: verification, measurements and docs

[Back to overview](overview.md)

## Goal

Complete the final matrix and document the accepted or rejected 3D glass pane
boundary without overstating unverified device behavior.

## Changes

- Extend the 3D coverage probe or a dedicated probe for every accepted 3D pane
  fixture and every documented fallback.
- Run root tests, typecheck, lint, build, dist contract, web lint and web build.
- Run Chromium and WebKit browser matrices including lazy runtime, 3D coverage,
  CSS coverage, container backdrop and managed scene.
- Record report-only bundle, reachable chunk, target memory and frame workload
  values. Add no thresholds or gates.
- Update `AGENT-GUIDE.md`, `README.md`, `docs/knowledge/architecture.md`,
  `docs/knowledge/performance.md`, `docs/knowledge/setup.md` and
  `docs/knowledge/canvas-showcase.md` with the final gate result.
- Write `decisions/phase-4-verification.md` and `decisions.md`. Record Firefox,
  WebKit managed-scene and real iPhone limitations honestly.
- Leave `web/public/__review__/` untracked and close every browser session.

## Data structures

- `GlassPaneVerificationRow { fixture; engine; proof; result; evidence }`.
- `GlassPaneMeasurement { commit; rawGzip; consumerGzip; targetPixels; frameWork; fallbackCount }`.

## Verification

All commands in [testing.md](testing.md). No commit, push, publish, deploy or
version bump occurs without explicit user order.

## Dependencies and owner

Wave 4 after Phases 0 to 3. Owned by `@comprehensive-script`, `@documentation`
and `@codereview`.
