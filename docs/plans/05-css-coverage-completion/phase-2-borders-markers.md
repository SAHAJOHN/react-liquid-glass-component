# Phase 2: Border images, border styles and list markers

[Back to overview](overview.md)

## Goal

Add bounded helper paint paths for border images, practical border styles, unequal rounded border widths and simple static list markers.

## Changes

- Add `src/scene/border-image.ts` with a plan for source image or gradient, slice, width, outset and repeat values, a 9-slice painter within the existing side and pixel limits, and explicit rejection for complex source or repeat syntax.
- Extend `src/scene/paint-box.ts` for dashed, dotted and double border styles on straight or rounded borders and for unequal border widths on rounded boxes using clipped per-side paths. Keep groove, ridge, inset and outset borders on the native fallback path.
- Add `src/scene/list-markers.ts` for static disc, circle, square and decimal markers with deterministic geometry and color. Reject custom counters, quoted or external marker content and unsupported list styles.
- Add unit tests and temporary Chromium and WebKit pixel probes for border slices, dashed edges and marker pixels.

## Data structures

- `BorderImagePlan { source; slice; width; outset; repeat; status: 'ready' | 'unsupported' }`.
- `MarkerPaintPlan { kind: 'disc' | 'circle' | 'square' | 'decimal'; text; rect; color }`.

## Verification

Static checks: targeted Vitest files, `npm run typecheck`, `npm run lint` and `npm test`.

Runtime checks: probe border-image corners and edges, a dashed border gap, an unequal rounded border and a decimal marker in Chromium and Playwright WebKit. Confirm unsupported border styles and marker syntax keep fallback. Save artifacts in the session temp directory.

## Dependencies and owner

Starts wave 1 after phase 0. `paint-box.ts` is shared with phase 8, not another wave 1 phase. Suggested owners are @javascript for paint helpers and @typescript for plan types and tests.
