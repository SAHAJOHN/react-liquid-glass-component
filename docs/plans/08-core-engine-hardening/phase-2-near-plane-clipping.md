# Phase 2 near-plane bounded clipping

[Back to overview](overview.md)

## Goal

Make near-plane crossing planes compile to a bounded ready plan when the
visible polygon clipped to the destination rect fits the projected budget.

## Changes

- Extend `planProjectedPlane` with an optional `clipRect` input. When a quad
  crosses the near plane and produces a clipped polygon, clip that polygon to
  `clipRect` before computing projected bounds and budgets. Non-crossing planes
  keep existing projected AABB behavior.
- Add convex polygon rectangle clipping and tests for near-plane crossing with
  the full viewport rect, clipping away, and non-crossing over-budget behavior.
- Record the proof and budget rule in
  `docs/plans/08-core-engine-hardening/decisions/phase-2-near-plane-clipping.md`.

## Data structures

- `ProjectedPlanePlanInput.clipRect?: SceneRect` in scene coordinates.

## Verification

Targeted Vitest, typecheck, lint, full suite, and browser near-plane probe in
Chromium and WebKit.

## Dependencies and owner

Wave 1 after Phase 0. Owned by `@javascript` and `@typescript`.
