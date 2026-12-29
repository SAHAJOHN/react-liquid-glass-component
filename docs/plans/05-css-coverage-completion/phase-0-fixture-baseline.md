# Phase 0: Fixture and baseline

[Back to overview](overview.md)

## Goal

Create the shared coverage fixture contract and record the current fallback baseline before feature work starts.

## Changes

- Extend `web/app/lab/page.tsx` with `?case=css-coverage` fixtures for multi-layer masks, `clip-path: path()`, border images, dashed and unequal borders, pseudo generated content, list markers, leaf filters, transformed leaves, container overflow, blend and backdrop chains, open Shadow DOM and stacking overlap.
- Extend `web/scripts/verify-css-coverage.mjs` with stable case ids, per-case pixel probes and expected fallback assertions for cases not yet implemented. Keep positive, negative and regression case structure ready for feature phases to flip.
- Record the baseline build id, browser engines, existing supported cases and expected fallback messages in `docs/plans/05-css-coverage-completion/decisions/phase-0-baseline.md`.
- Record the report-only commands and baseline bundle numbers as information. Do not add a threshold or gate.

## Data structures

- `CssCoverageCaseId` union for the new fixture cases.
- `CssCoverageCaseResult { id; status; route; checks; messages; failures }`.

## Verification

Static checks: `cd web && yarn lint`, `cd web && yarn build --webpack` when the fixture affects types, and `node -c web/scripts/verify-css-coverage.mjs`.

Runtime checks: run the coverage script in Chromium with every new case asserting the documented fallback. Save the output and screenshots in the session temp directory. Close every agent-browser session.

## Dependencies and owner

Starts wave 0. It blocks every feature phase because the lab fixture and coverage script are shared files. Suggested owners are @comprehensive-script for the browser script and baseline record and @frontend-nextjs for the lab fixture.
