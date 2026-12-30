# Phase 1: offscreen pane target prototype

[Back to overview](overview.md)

## Goal

Prototype rendering one glass pane into a bounded offscreen target and
compositing that target through a projected plane, then measure whether the
proof contract can pass.

## Changes

- Prototype a pane projection helper using existing glass/Studio/backdrop
  passes to render a pane surface into a bounded offscreen target. Keep the
  prototype isolated from public exports and unit tests until the gate result.
- Map the offscreen target through the projected-plane pass with the pane's
  computed 3D matrix, local bounds, source rect, clip list, mask, opacity and
  backface state.
- Compare prototype pixels against native reference layouts at deterministic
  probe points. Record alignment error, edge coverage, alpha behavior, target
  bytes, texture uploads and frame time.
- Prototype both Chromium and WebKit. Record browser differences honestly.
- Define a bounded `PaneProjectionPlan` draft and disposal lifecycle for targets
  and framebuffers.

## Data structures

- `PaneProjectionPlan { pane; rect; projected; sourceTarget; clips?; mask?; opacity; backfaceVisible; reason? }`.
- `SceneProjectedGlass { pane; textureTarget; transform3d; order; facing }`.

## Verification

Run prototype-only tests and browser fixtures in Chromium and WebKit. Save raw
metrics and images outside the repo. Do not wire public APIs yet. If the proof
contract fails clearly (for example edge alpha, alignment, focus overlay or
budget), write a reject recommendation and stop integration.

## Dependencies and owner

Wave 1 after Phase 0. Owned by `@javascript` and
`@frontend-architect-nextjs`. Prototype files stay isolated from shared source
until the gate decision.
