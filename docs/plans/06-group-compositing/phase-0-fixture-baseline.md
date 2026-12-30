# Phase 0: Fixture, baseline and verification contract

[Back to overview](overview.md)

## Goal

Add deterministic lab fixtures and baseline fallback probes for group color filters,
`mix-blend-mode` and group transforms, and record the `0.6.0` measurements that later
phases compare against.

## Changes

- Extend `web/app/lab/page.tsx` with `?case=css-coverage` fixtures for a child group
  with a color filter chain, a child group with blur plus color filter, `mix-blend-mode`
  over an isolated split backdrop, a blended child inside a card, a bounded group
  transform with children, and negative isolation and 3D transform cases.
- Extend `web/scripts/verify-css-coverage.mjs` with stable baseline probes for those
  cases. Assert the existing fallback route and original pixels until the matching
  integration phase flips them to positive snapshot assertions.
- Record `0.6.0` bundle and browser workload baselines in
  `docs/plans/06-group-compositing/decisions/phase-0-baseline.md` using
  `scripts/perf-gate.mjs`. Numbers stay report-only. Do not add a threshold.

## Data structures

- `GroupCompositingCaseId` union for group filter, blur plus filter, blend, isolated
  blend and group transform fixtures.
- `GroupCompositingBaseline { caseId; expectedRoute; expectedFallback; checks }`.

## Verification

Static checks: `cd web && yarn lint`, `cd web && yarn build --webpack` when the fixture
affects types, and `node --check web/scripts/verify-css-coverage.mjs`.

Runtime checks: run the coverage script in Chromium with every new case asserting the
documented fallback. Save output and screenshots in the session temp directory. Close
every agent-browser session.

## Dependencies and owner

Starts wave 0. It blocks feature phases because the lab fixture and coverage script are
shared files. Suggested owners are @comprehensive-script for the browser script and
baseline record and @frontend-nextjs for the lab fixture.
