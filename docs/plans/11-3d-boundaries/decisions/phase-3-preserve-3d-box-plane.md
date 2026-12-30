# Phase 3 preserve-3d painted container

## Implemented

- Added `ignoreChildren` to `IsolatedRootOptions` for a box-only isolated
  capture. The children traversal returns before pseudo, ellipsis and child
  walking for the isolated root.
- The scene compiler plans and captures a painted preserve-3d container box
  through the existing isolated capture cache with a `boxOnly` mode, adds the
  projected container plane to the preserve-3d depth-sorted slice before child
  planes, and computes the composed `preserve3dChildrenMatrix` for children.
- The box plane keeps backface visibility, parent matrix and perspective context
  from the existing projected plane planner.
- Fixed `groupLayoutViewportRect` to add ancestor border offsets when summing
  `offsetLeft` and `offsetTop`, so child planes inside bordered transformed
  containers land in the correct layout coordinates.
- Complex paint, masks, filters, backdrop filters, clip paths, overflow clips,
  border images, direct text, pseudo content and opacity below 1 return to the
  existing native fallback path.

## Verification

Positive solid, gradient with border and radius, front and behind depth order
and transformed container checks passed in Chromium, WebKit and Firefox probes.
Negative mask, filter and direct text probes kept the native fallback pixels.
Added four compiler unit tests in `scene-3d-boundaries.test.ts`.
