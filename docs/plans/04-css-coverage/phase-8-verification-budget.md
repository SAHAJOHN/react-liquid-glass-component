# Phase 8: Browser proof, bundle and performance

[Back to overview](overview.md)

## Goal

Prove the complete coverage matrix across browsers and keep bundle and runtime costs honest.

## Changes

- Finish `web/scripts/verify-css-coverage.mjs` with the full positive, negative and regression
  matrix. Run Chromium and Playwright WebKit at mobile and desktop viewports, and Firefox when
  launchable. Record engine status and exact unverified reasons.
- Run the bundle comparison against the `0.5.0` baseline and the browser workload. Thresholds
  were removed by user order on 2026-12-29; record bundle and performance deltas as informational
  measurements and use `scripts/perf-gate.mjs compare` report-only output.
- Add a coverage matrix summary to the phase decision record with every supported category,
  unsupported boundary, test count, pixel tolerance and bundle delta. Record parity and browser
  performance results honestly, including unpaired baselines.
- Run the existing scene, container, responsive and accessibility verification scripts to catch
  regressions across feature interactions.

## Data structures

- `CssCoverageReport` from phase 0, extended with pass and fallback status per case.
- Existing `BundleResult`, `LabelResult` and `GateResult` shapes from `scripts/perf-gate.mjs`.

## Verification

Static checks: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`,
`node scripts/check-dist.mjs`, `cd web && yarn lint` and `cd web && yarn build --webpack`.

Runtime checks: run the full CSS coverage script in Chromium and WebKit, try Firefox and mark it
unverified when launch fails, run responsive and container scripts, and capture screenshots in the
session temp directory. Record bundle delta, browser runs, build ids and verdicts. Close every
agent-browser session.

## Dependencies and owner

Depends on all feature phases 1 through 7. Suggested owners are @comprehensive-script for the
browser matrix and measurements, @frontend-architect-nextjs for bundle/packaging judgment and
@codereview for review. Starts wave 7. Shared files are the coverage fixture, coverage script and
decision records.
