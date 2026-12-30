# Phase 3: decorated pseudo generated text

[Back to overview](overview.md)

## Goal

Allow the existing supported solid, dotted, dashed and wavy decoration plans
on single-line generated pseudo text using the shared decoration model.

## Changes

- Reuse the existing decoration inspection and painting helpers instead of
  adding a pseudo-only decoration painter.
- Extend pseudo content planning to store a validated decoration plan when the
  pseudo generated text has supported lines, style, thickness, offset, color
  and skip-ink constraints.
- Update generated pseudo text painting to draw decorations at the same baseline
  positions as regular text and fail closed when decoration extent would exceed
  the measured pseudo box or bitmap budget.
- Keep decoration combinations outside the supported model and transformed
  pseudo text on exact fallback.
- Add compiler tests and CSS probes for dotted, dashed and wavy pseudo text
  decoration and a negative unsupported example.

## Data structures

- `PseudoContentPlan` carries an optional validated `TextDecorationPlan`.
- Reuse `TextDecorationStyle` and marker-safe bounds checks.

## Verification

Run targeted pseudo and text effect tests, full root checks and CSS coverage
probes in Chromium, WebKit and Firefox.

## Dependencies and owner

Wave 3 after Phase 2. Owned by `@javascript` and `@typescript`.
