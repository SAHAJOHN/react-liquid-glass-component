# Phase 0: baseline, inventory and proof gaps

[Back to overview](overview.md)

## Goal

Capture the exact proof baseline at `147435b` and list every missing or
non-repeatable verification surface before changing scripts or CI.

## Changes

- Record the current probe commands, checks, engines and known limitations in
  `decisions/phase-0-baseline.md`.
- Inventory `web/scripts/*.mjs`: which scripts use agent-browser, which need
  temp extraction, which accept `--engine`, and which need Playwright.
- Inventory lab views and fixtures in `web/app/lab/page.tsx`, including which
  Plan 08 and Plan 09 cases are missing.
- Search the repo for unused imports or orphaned modules and record candidates.
  Confirm `web/components/showcase/animated-background.tsx` has no importer and
  confirm `src/scene/scene-3d-plan.ts` and `src/scene/scene-3d-pass.ts` are
  reserved for Plan 12 rather than cleanup.
- Attempt Firefox launch with the current environment and record the exact
  error. Record WebKit managed-scene stopping assertion verbatim.
- Record bundle and workload baseline values from Plan 09 as report-only
  context. Do not add thresholds.

## Data structures

- `ProofInventoryRow { script; engine; status; checks; limitation; ownerPlan }`.
- `GapRecord { area; currentEvidence; missingEvidence; decision }`.

## Verification

Run read-only searches and the existing probe commands that do not modify the
repository. Save raw output under the session temp directory. Confirm every
claim in the baseline note against a command output. No source edits in this
phase.

## Dependencies and owner

Wave 0. Owned by `@research` and `@comprehensive-script`. No source changes.
