# Phase 8: Performance and parity record

[Back to overview](overview.md)

## Goal

Measure the finished container capture path against the `0.5.0` baseline without
weakening any gate, and record an honest verdict for every metric.

## Changes

- Run bundle comparison against `0.5.0`, parity samples at mobile and desktop viewports,
  and browser performance runs with the recorded build ids. If a performance claim needs
  a baseline browser comparison, rebuild and rerun the `0.5.0` demo with the same
  workload and machine.
- Record raw metrics, workload, engine, viewport, build ids and deltas in
  `docs/plans/03-generic-container/decisions/phase-8-performance.md`. State PASS, FAIL or
  unverified per rule. Do not alter `scripts/perf-gate.mjs` thresholds in this plan.
- If the consumer core bundle grows beyond the +2% guard or capture frame work regresses
  beyond the guard, perform a measured optimization in the capture code, rerun checks
  and record the result. If no safe optimization exists, keep the honest failed verdict
  and document the follow-up lever.
- No behavior changes in this phase without rerunning the targeted tests and browser
  checks.

## Data structures

- Existing `BundleResult`, `LabelResult` and `GateResult` shapes from
  `scripts/perf-gate.mjs`.
- `ContainerPerformanceRecord { baselineBuildId; currentBuildId; engine; viewport; bundleDeltaPct; idleRaf; compileMsP95; frameWorkP95; verdict }`.

## Verification

Static checks: rerun the full static set if any optimization changes source:
`npm run typecheck`, `npm run lint`, `npm test`, `npm run build`,
`node scripts/check-dist.mjs`, `cd web && yarn lint`, `cd web && yarn build --webpack`.

Runtime checks: run the bundle, parity and browser performance commands against `0.5.0`
and the current build. Verify Chrome, WebKit and Firefox status as available. Keep
screenshots and raw JSON in the session temp directory or local temp output, not in the
repository. Close every agent-browser session.

## Dependencies and owner

Depends on phase 7. Suggested owners are @comprehensive-script for measurements and
@frontend-architect-nextjs for performance judgment. This runs in wave 8. Shared files
are the phase decision note and any measured capture optimization if required.
