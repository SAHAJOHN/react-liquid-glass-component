# Phase 0: baseline marker metrics and probe contract

[Back to overview](overview.md)

## Goal

Capture the exact list marker mismatch in Chromium, Playwright WebKit and
Firefox and decide whether the fix belongs in marker geometry, the probe, or
both before changing engine code.

## Changes

- Run the CSS coverage fixture in Chromium, WebKit and Firefox and record the
  failing assertion, pixel samples and computed `::marker` styles for the list
  fixture.
- Compare browser-native marker placement with the synthetic marker painted by
  `planListMarker` and `paintListMarker` in `src/scene/list-markers.ts`.
- Trace `supportedListMarker` in `src/scene/dom-scene.ts`: marker width,
  `lineRect`, line center, gap, glyph size and final rect calculations.
- Record whether Firefox differs in `markerWidth`, line box height or line box
  top, and whether a stable formula can match native placement on all engines.
- Write `decisions/phase-0-marker-baseline.md` with measured values and a
  chosen fix path. Do not change engine source in this phase.

## Data structures

- `MarkerMetricSample { engine; markerWidth; markerHeight; lineTop; lineHeight; fontSize; glyphKind; nativePixel; paintedRect }`.
- `MarkerParityDecision { chosen: 'stable-geometry' | 'probe-branch' | 'documented-gap'; reasons; rejectedReasons }`.

## Verification

Run the three CSS coverage matrix commands and a small read-only browser probe
that records marker geometry and pixels. Confirm existing counts remain 131
Chromium, 129 WebKit and the exact Firefox stopping assertion. Save raw output
outside the repository. Close all browser sessions.

## Dependencies and owner

Wave 0. Owned by `@research` and `@debugging`. Depends on Plan 10 runner and
matrix support.
