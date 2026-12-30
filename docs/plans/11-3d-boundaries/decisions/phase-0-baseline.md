# Phase 0 baseline fixtures and decision matrix

## Baseline observed

- Painted preserve-3d container with no own transform already compiled as a 2D
  container box plus projected children, but a container with its own 3D
  transform fell back with `Rotated, skewed, mirrored or perspective transforms
  require native HTML rendering`. Before the box plane existed, the container
  was painted as a flat 2D box, so a behind child plane could paint over it.
- Inner fixed descendant inside an inner transformed or perspective containing
  block inside a 3D group fell back with
  `Unproven 3D containing block placement requires native HTML rendering` and
  the transform fallback issue.
- Fixed 3D root without an anchored capture containing block fell back with
  `Fixed placement of the 3D root has no containing block inside the capture`
  internally and the same public containing-block issue.

## Selected subsets

- Implement inner fixed anchors only when the anchor creates a fixed containing
  block through a positive perspective value and no transform, individual
  transform, filter, backdrop filter, containment, content-visibility or
  will-change. The ancestor chain to the root must contain only plain elements or
  perspective-only fixed anchors.
- Implement painted preserve-3d containers with own box paint, solid or gradient
  backgrounds supported by the box painter, borders, border radius and supported
  shadow paint. Require no masks, filters, backdrop filters, clip paths, overflow
  clipping, border images, direct text, visible pseudo content, opacity below 1
  or custom elements.
- Implement fixed 3D roots only when the capture root is a viewport-aligned fixed
  host or an existing capture containing block. Keep unanchored fixed roots and
  absolute placement without a capture containing block on fallback.
- Keep the fixed-root positive fixture in the browser probe and managed compile
  tests instead of a lab viewport overlay. Lab fixtures cover painted
  preserve-3d containers and inner fixed anchors.

## Fixtures and checks

- Added `Painted preserve-3d container` and `Inner fixed anchor` cards under
  `?case=3d-coverage` in `web/app/lab/page.tsx`.
- No engine source changes were made in this phase.
