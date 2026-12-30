# Phase 1: pure paint plans and parsers

[Back to overview](overview.md)

## Goal

Implement pure, bounded parsers and paint plans for the selected subset without
changing compiler behavior yet.

## Changes

- Extend `src/scene/list-markers.ts` with pure text conversion and paint plans
  for the selected built-in marker styles, keeping unsupported types
  fail-closed.
- Add pure text decoration geometry and dash/wave sampling helpers for the
  selected decoration styles and underline offsets.
- Extend `src/scene/border-image.ts` with pure tile geometry for `round` and
  `space` repeat modes, including destination tile rects, scaling and budget
  checks.
- Keep all helpers finite, deterministic, non-mutating and free of DOM reads
  where possible. Reject invalid sizes, negative widths and over-budget areas.
- Add unit tests for positive cases, exact boundary values, invalid values,
  non-mutation and deterministic output ordering.

## Data structures

- `MarkerCounterPlan { kind; value; text; rect }` or equivalent additive marker
  plan fields.
- `TextDecorationPlan { line; style; thickness; offset; bounds }`.
- `BorderImageTilePlan { slice; repeatX; repeatY; tiles: readonly Rect[]; scale }`.

## Verification

Run targeted pure tests, full `npm test`, `npm run typecheck`, `npm run lint`,
`npm run build` and `node scripts/check-dist.mjs`. No compiler behavior changes
are expected in this phase.

## Dependencies and owner

Wave 1 after Phase 0. Owned by `@typescript` and `@javascript`.
