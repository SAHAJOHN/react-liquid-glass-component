# Phase 2: compiler integration and CSS coverage parity

[Back to overview](overview.md)

## Goal

Wire the pure marker geometry model into list marker compilation so Firefox
passes the existing CSS coverage marker pixel assertion while Chromium and
WebKit behavior stays unchanged.

## Changes

- Update `supportedListMarker` in `src/scene/dom-scene.ts` to use the Phase 1
  geometry model and marker cache key fields.
- Preserve existing marker fallback reasons for unsupported styles, custom
  content, images and invalid boxes.
- Add unit or browser fixture coverage for marker kinds and the bordered
  container snapshot path.
- If the marker geometry model alone does not clear Firefox, apply only the
  Phase 0 reviewed probe fix decision; keep the assertion explicit and record
  why. Do not silently skip the assertion.
- Record any Chromium or WebKit marker pixel delta and confirm it stays within
  existing assertions and no visual regression appears in the CSS coverage
  script.
- Add one deterministic lab marker fixture if the existing `3d-coverage` or
  `css-coverage` lab does not display the changed geometry clearly.

## Data structures

- Reuse `MarkerPaintPlan` and `MarkerRect`.
- `MarkerPaintCacheKey` fields must include any new geometry inputs that can
  change output.

## Verification

Run `node scripts/verify-browser-matrix.mjs --engine chromium --only css-coverage`,
`--engine webkit --only css-coverage` and `--engine firefox --only css-coverage`.
Chromium must stay at least 131, WebKit at least 129, and Firefox must pass all
CSS coverage assertions. Run targeted marker tests and full root checks.

## Dependencies and owner

Wave 2 after Phase 1. Owned by `@javascript` and `@frontend-nextjs`.
