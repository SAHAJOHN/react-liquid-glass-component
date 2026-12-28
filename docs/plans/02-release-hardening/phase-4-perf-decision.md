# Phase 4: Performance gate method and profiling

[Back to overview](overview.md)

## Goal

Make the performance gate trustworthy and choose measured optimization targets before changing production code.

## Changes

- Record the current gate outcome from the prior pass: `frameWorkP95` 5.3 to 5.2 ms against a required 5% improvement, heap +15.57% on a noisy sample, bundle gzip +6.74% against the `0.4.18` 2% guard, `rafP95` and fallback rules passing.
- Set the comparison baseline for the next release to the latest published version before the branch, normally `0.4.25`. Do not silently switch baselines without recording the reason.
- Stabilize heap measurement in `scripts/perf-gate.mjs`. Evaluate forcing GC through a browser flag or CDP, multiple samples per run, or reporting heap variance instead of one post-run value. Keep the gate readable and preserve existing output compatibility.
- Measure actual consumer bundle size with a small import smoke check (only the public exports a consumer uses) alongside raw `dist/*.js` gzip totals. Decide whether the 2% raw dist guard is still the right release rule once the controls are part of the package. Record the decision, including why raw total grew.
- Profile the scroll workload to locate frame work. Test two or three hypotheses with isolated probes or focused tests, for example reducing redundant style reads, compile work, or per-frame allocations. Do not land speculative production changes in this phase.
- Record numbers, variance, profiling notes and the chosen target in `docs/plans/02-release-hardening/decisions/phase-4-perf.md`.

## Data structures

- Gate result fields remain compatible with existing `perf-gate.mjs` output unless a documented versioned schema change is approved.
- `PerfDecision` records baseline version, heap method, bundle metric and chosen optimization target.

## Verification

Static: `node --check scripts/perf-gate.mjs`, `npm run typecheck`, `npm run lint`, `npm test` if unit tests cover changed script logic.

Runtime: run three browser runs per label with the stabilized method and compare medians and variance. Run the bundle command against the chosen baseline. Save raw JSON outside the repository and summarize it in the phase report. Close every agent-browser session.

## Dependencies and owner

Depends on phase 0 baseline. Suggested owner: @frontend-architect-nextjs with @comprehensive-script. Runs in wave 1. Blocks phase 5.
