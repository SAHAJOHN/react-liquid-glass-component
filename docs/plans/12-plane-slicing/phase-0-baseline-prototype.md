# Phase 0: baseline, fixtures and prototype decision

[Back to overview](overview.md)

## Goal

Record the current intersect fallback and choose between extending the
uncompiled `scene-3d-plan.ts` and `scene-3d-pass.ts` modules or extending the
compiler path, before implementing slicing.

## Changes

- Add deterministic lab fixtures for crossing planes, a three-plane fan,
  coplanar overlap, nested preserve-3d, masks and clip rectangles to the lab.
- Capture current fallback issue behavior and current item order in Chromium
  and WebKit. Save raw output outside the repo.
- Inspect `scene-3d-plan.ts` and `scene-3d-pass.ts` against the live compiler
  path. Document overlap, differences in depth keys, budgets, mask/clip
  support, backface handling and tests. Decide one path and record why.
- Define initial budgets:
  - maximum projected planes in one sliced context: 16,
  - maximum fragments in one context: 64,
  - maximum fragments per source plane: 16,
  - maximum vertices per fragment polygon: 16,
  - existing 2,000,000 pixel and texture limits remain unchanged.
- Record fallback rules for invalid input, non-sliceable near-plane cases,
  cyclic depth order, coplanar overlap and budget overflow.

## Data structures

- `PlaneSlicingFixture { name; planes; expectedCurrentIssue; targetResult; budgets }`.
- `PlannerPathDecision { chosen: 'extend-scene-3d-plan' | 'extend-compiler-path' | 'shared-pure-core'; reasons; rejectedReasons }`.

## Verification

Open new labs in Chromium and WebKit and record console errors and current
fallback. Confirm existing 3D coverage checks stay at 72 each and existing
bundle values are recorded as baseline. No engine changes in this phase.

## Dependencies and owner

Wave 0, after Plan 10 Phase 1 provides the repeatable browser matrix. Owned by
`@research` and `@frontend-architect-nextjs`.
