# Phase 1: additional built-in list markers

[Back to overview](overview.md)

## Goal

Support additional pure-text built-in list marker styles with bounded values
using the existing marker geometry and text painter.

## Changes

- Extend `src/scene/list-markers.ts` to accept `decimal-leading-zero`,
  `lower-greek`, `lower-latin` and `upper-latin` with deterministic bounded
  conversions and explicit unsupported reasons for out-of-range values.
- Extend marker geometry handling for these text kinds using the existing
  text-marker rect path and safe side and pixel limits.
- Update `src/scene/dom-scene.ts` marker value and text advance branches so all
  text marker kinds share the existing list-item value resolution and canvas
  measure path.
- Keep existing disc, circle, square, decimal, alphabetic and Roman output
  unchanged. Keep custom styles, external images and invalid values on exact
  fallback.
- Add pure marker tests for conversions, aliases, range limits, non-mutation
  and deterministic output.

## Data structures

- Reuse `MarkerKind` with the additional text styles or an explicit text-kind
  helper.
- `ListMarkerRange { kind; minimum; maximum; text }` for bounded conversion.

## Verification

Run targeted marker tests, full `npm test`, `npm run typecheck`, `npm run lint`,
`npm run build`, `node scripts/check-dist.mjs` and Chromium, WebKit and Firefox
CSS coverage probes with new marker fixtures.

## Dependencies and owner

Wave 1 after Phase 0. Owned by `@typescript` and `@javascript`.
