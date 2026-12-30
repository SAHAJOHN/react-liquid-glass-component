# Phase 3: budgets, negative cases and lab fixture

[Back to overview](overview.md)

## Goal

Harden budgets and negative cases, add a deterministic lab fixture and browser
probe coverage for the extended container CSS subset.

## Changes

- Add exact limit and overflow tests for marker counts, text decoration bounds,
  border-image tile counts and destination pixels, and container snapshot node
  and pixel budgets.
- Add deterministic lab fixtures under `web/app/lab/` for the chosen marker,
  decoration and border-image repeat cases plus expected fallback examples.
- Add a browser probe or extend existing scripts with positive and negative
  checks at fixed viewport, DPR and solid colors. Register a new probe in
  `verify-browser-matrix.mjs` if it remains separate.
- Verify fallback cases produce zero partial pixels and recover after a DOM
  mutation removes the unsupported style.
- Check Chromium and WebKit pixel results and record Firefox matrix status
  honestly.

## Data structures

- `ContainerCoverageProbeCase { name; fixture; expectedRoute; samples; expectedFallbackIssue? }`.
- Reuse existing container snapshot budget constants.

## Verification

Run the new browser probe in Chromium and WebKit, the full matrix in all
available engines and standalone Chromium scripts. Save raw output outside the
repository and close every browser session. Confirm existing probe counts do
not drop.

## Dependencies and owner

Wave 3 after Phase 2. Owned by `@javascript` and `@codereview`.
