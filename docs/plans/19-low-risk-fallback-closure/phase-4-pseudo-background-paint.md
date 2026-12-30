# Phase 4: pseudo background paint expansion

[Back to overview](overview.md)

## Goal

Let pseudo single URL backgrounds use the sizing, position and repeat modes
that the existing box painter already proves, with paint issues failing closed.

## Changes

- Remove only the pseudo pre-rejections that duplicate existing `paintBox`
  support for single URL backgrounds, including explicit background size,
  two-value position and repeat modes such as no-repeat, repeat-x, repeat-y,
  space and round where paintBox supports them.
- Keep background origin, border-box, multiple layer, missing image and asset
  errors fail-closed with existing or bounded issue strings.
- Ensure pseudo content measurement neutralizes background paint as today and
  paint issues from `paintBox` still prevent partial output.
- Add unit tests for accepted and rejected pseudo background cases and CSS
  probes at fixed viewport, DPR and solid colors.

## Data structures

- Reuse `PseudoContentPlan` and `PseudoContentOptions` asset injection.
- Reuse existing box painter repeat and position helpers.

## Verification

Run targeted pseudo tests, full root checks and CSS coverage probes in
Chromium, WebKit and Firefox. Confirm undecorated and existing pseudo pixels stay
unchanged.

## Dependencies and owner

Wave 4 after Phase 2. Owned by `@javascript` and `@frontend-nextjs`.
