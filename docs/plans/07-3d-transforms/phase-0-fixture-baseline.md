# Phase 0: Fixture, baseline and verification contract

[Back to overview](overview.md)

## Goal

Add deterministic 3D lab fixtures and baseline fallback probes for CSS 3D
transforms and 3D rendering contexts, and record the Plan 06 workspace baseline
that later phases compare against.

## Changes

- Extend `web/app/lab/page.tsx` with `?case=3d-coverage` and a `ThreeDCoverageLab`
  fixture route. Include a leaf `rotateY` with `perspective`, a `matrix3d` leaf,
  an image and icon leaf 3D transform, a pseudo box 3D transform, a bounded
  group 3D transform, a group with blur plus 3D, a group with blend plus 3D, a
  clipped and masked 3D group, a `preserve-3d` two-plane card, a backface
  hidden pair, a `perspective-origin` case, a 3D transformed glass pane case
  and negative near-plane, singular and over-budget fixtures.
- Add `web/scripts/verify-3d-coverage.mjs` bundling `createContainerCapture`,
  `createSceneCompiler` and `createSceneRenderer` for the container snapshot
  and managed-scene probes. Assert the documented fallback route and original
  pixels for each new case until the matching integration phase flips it to a
  positive projection assertion.
- Record the Plan 06 workspace baseline in
  `docs/plans/07-3d-transforms/decisions/phase-0-baseline.md`: test counts,
  CSS and container check counts, bundle report-only numbers and baseline
  fallback behavior. Do not add a threshold.

## Data structures

- `ThreeDCoverageCaseId` union for leaf, image, icon, pseudo, group, combined
  filter/blend/mask, preserve-3d, backface, perspective-origin, 3D glass pane
  and negative fixtures.
- `ThreeDCoverageBaseline { caseId; expectedRoute; expectedFallback; checks }`.

## Verification

Static checks: `node --check web/scripts/verify-3d-coverage.mjs`, `cd web && yarn lint`, and
`cd web && yarn build --webpack` when fixture types change.

Runtime checks: run the 3D coverage script in Chromium with every new fixture
asserting its baseline fallback. Save output and screenshots in the session
temp directory. Close every agent-browser session.

## Dependencies and owner

Starts wave 0. It blocks feature phases because the lab fixture and the 3D
coverage script are shared. Suggested owners are @comprehensive-script for the
script and baseline record and @frontend-nextjs for the lab fixture.
