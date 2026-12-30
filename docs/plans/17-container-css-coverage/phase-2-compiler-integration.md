# Phase 2: compiler integration and fallbacks

[Back to overview](overview.md)

## Goal

Wire the selected pure paint plans into the scene compiler and container
snapshot path with exact fallback for unsupported cases.

## Changes

- Update `supportedListMarker`, text painting and border-image handling in
  `src/scene/dom-scene.ts` and related helpers to consume the Phase 1 plans.
- Update container bounds/paint paths only where the selected features change
  measured bounds or paint areas.
- Preserve existing cache keys and add new plan fields that affect bitmaps or
  geometry.
- Keep existing fallback reason strings for all unsupported forms. Ensure a
  failed plan leaves the existing CSS background fast path or native fallback
  intact without partial pixels.
- Add positive and negative compiler tests for each selected feature, including
  nesting inside a snapshot container and budget failure.
- Confirm 2D fast path and marked container route selection remain unchanged.

## Data structures

- Reuse `MarkerPaintPlan`, `ElementFilterPlan`-style ready/unsupported unions
  and border-image plans.
- Extend cache key inputs for new decoration/tile geometry and marker styles.

## Verification

Run targeted compiler tests, full root checks, dist contract and existing CSS
and container probes. Confirm Chromium and WebKit existing check counts and
pixels do not regress. Add no threshold.

## Dependencies and owner

Wave 2 after Phase 1. Owned by `@javascript` and `@frontend-nextjs`.
