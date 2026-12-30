# Phase 0 baseline and probes

[Back to overview](overview.md)

## Goal

Record the Plan 07 workspace baseline and define probes for plane
intersections, near-plane clipping, nested preserve-3d and containing blocks.

## Changes

- Extend `web/scripts/verify-3d-coverage.mjs` with fixtures for intersecting
  planes, nested preserve-3d with an intermediate transform, close-up near-plane
  crossing inside the viewport, and fixed/absolute descendants under
  perspective.
- Record baseline counts and fallback behavior in
  `docs/plans/08-core-engine-hardening/decisions/phase-0-baseline.md`.

## Data structures

- `CoreEngineCoverageCaseId` union for intersection, near-plane, nested
  preserve-3d and containing-block cases.

## Verification

`node --check web/scripts/verify-3d-coverage.mjs`, Chromium run, WebKit runner,
and recorded baseline counts.

## Dependencies and owner

Wave 0. Owned by `@comprehensive-script` and `@frontend-nextjs`.
