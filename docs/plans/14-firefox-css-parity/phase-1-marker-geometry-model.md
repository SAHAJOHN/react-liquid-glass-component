# Phase 1: marker geometry model and unit tests

[Back to overview](overview.md)

## Goal

Create one pure, bounded marker geometry model that normalizes synthetic marker
placement for all supported marker kinds across engines.

## Changes

- Add a pure helper in `src/scene/list-markers.ts` or a new small pure module
  that takes font size, marker kind, native line metrics and optional marker box
  metrics and returns a deterministic marker rect and glyph size.
- Keep existing `planListMarker` and `paintListMarker` contracts available and
  additive. Keep unsupported markers, custom content, external images and
  invalid sizes fail-closed with their existing reasons.
- Cover disc, circle, square and decimal markers, including values that exceed
  one digit, and preserve the current marker pixel budgets.
- Add unit tests for:
  - normal computed metrics and Firefox-like tall marker metrics,
  - high DPR and fractional font sizes,
  - zero and invalid metrics,
  - deterministic repeat and non-mutation,
  - exact budget boundaries.
- Do not change DOM reads, compiler wiring or probe assertions yet.

## Data structures

- `MarkerGeometryInput { kind; fontSize; lineCenterY; markerWidth; markerHeight; value? }`.
- `MarkerGeometryPlan { status: 'ready' | 'unsupported'; kind; rect; glyph; text; reason? }`.

## Verification

Run targeted marker tests, `npm test`, `npm run typecheck`, `npm run lint`,
`npm run build`, `node scripts/check-dist.mjs` and a read-only browser check that
compares the new pure output against the recorded Phase 0 native pixels. No
threshold or gate is added.

## Dependencies and owner

Wave 1 after Phase 0. Owned by `@typescript` and `@javascript`.
