# Phase 3: interaction, accessibility and budgets

[Back to overview](overview.md)

## Goal

If the gate passes, prove projected panes preserve native interaction and stay
inside bounded rendering budgets.

## Changes

- Add browser probes for pointer hit testing, focus order, keyboard activation,
  aria attributes, native overlay controls and forced-colors or reduced-motion
  behavior at the projected visual position.
- Add lifecycle tests for context loss, target resize, pane option changes,
  scroll, DOM mutation invalidation, unmount and dispose.
- Add bounded optional diagnostics counters for offscreen targets, target
  pixels and projection failures without leaking DOM data.
- Measure target count, texture memory, compile and render frame work against
  the existing managed scene. Record report-only values and add no threshold.
- Keep every unsupported interaction, clip, mask or target case on explicit
  native fallback with the exact issue string.

## Data structures

- `GlassPaneProjectionCounters { targets; targetPixels; frames; failures }`.
- Reuse `GlassPaneProjectionProof` rows as test assertions.

## Verification

Run interaction, focus, accessibility and lifecycle probes in Chromium and
WebKit. Run full Vitest, typecheck, lint, build, dist contract and web checks.
Save raw output and screenshots outside the repo. If any proof fails after
integration, revert to the Phase 2 reject decision and keep native fallback.

## Dependencies and owner

Wave 3 after Phase 2. Owned by `@javascript`, `@frontend-architect-nextjs` and
`@codereview`.
