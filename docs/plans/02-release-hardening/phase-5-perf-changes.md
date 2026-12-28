# Phase 5: Measured performance and bundle changes

[Back to overview](overview.md)

## Goal

Apply only the performance and bundle changes justified by phase 4 and leave a gate that reflects measured product behavior.

## Changes

- Implement the smallest optimization or gate adjustment selected in phase 4. Possible locations depend on the decision: scene compile or render hot paths, frame scheduler, package entries, or `scripts/perf-gate.mjs` rules.
- If the gate rule changes, document the old rule, the new rule, the measured reason, and how regressions remain blocked. Do not loosen a guard without a replacement measurement.
- Add regression tests for any production optimization. Keep all unit and browser tests green.
- If phase 4 finds no defensible scroll optimization, do not change scene code. Record that result and keep the gate verdict honestly failed until a real improvement exists.
- Record final numbers, commands and discarded probes in `docs/plans/02-release-hardening/decisions/phase-5-perf-results.md`.

## Data structures

- No new public API unless an optimization requires an internal helper with explicit tests.
- Baseline and current JSON artifacts stay outside the repository; summarized tables go in the phase report.

## Verification

Static: targeted tests, `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `node scripts/check-dist.mjs`.

Runtime: three-run browser comparison with the phase 4 method, bundle comparison against the chosen baseline, and `measure-parity` compare against the phase 0 baseline. Verify no console errors and no fallback regression on the demo. Close every agent-browser session.

## Dependencies and owner

Depends on phase 4. Coordinate with phase 6 if both touch `src/scene/use-scene.ts`; phase 6 lands first in wave 2. Suggested owner: @javascript with @frontend-architect-nextjs review. Runs in wave 2.
