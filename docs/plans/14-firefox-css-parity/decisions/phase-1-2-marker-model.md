# Phase 1 and 2 marker geometry model and compiler integration

## Implemented

- `planMarkerGeometry` validates kind, font size, line top, line height,
  marker width and decimal text advance; clamps engine marker width to
  `fontSize * 0.4375`; computes the line center as `lineTop + lineHeight / 2`
  with default `lineHeight = fontSize * 1.125`; keeps the existing gap,
  glyph and decimal formulas and safe marker side/pixel limits.
- `supportedListMarker` computes line top from border and padding top, passes
  computed line height when finite and uses canvas text advance for decimals.
  The cache key already includes marker rect, kind, text, color, font size,
  font family and raster ratio.
- Added CSS coverage fixtures for circle, square and decimal markers at fixed
  viewport and DPR.

## Verification

Targeted marker tests pass 34 tests. CSS coverage passes 140 checks in Chromium,
138 in WebKit and 140 in Firefox with zero errors.
