# Phase 3 static DOM snapshot

Date: 2026-12-29

## Implementation

- `src/container-snapshot.ts` compiles the marked container subtree with `createSceneCompiler`,
  renders through the shared scene renderer and copies the transparent frame into a 2D snapshot
  canvas.
- Compiler frame uses document scroll coordinates. Renderer frame shifts by the container's
  viewport origin so compiled items are rendered in container-local coordinates. This was
  verified with pixel checks after an initial frame-shift discrepancy was found and fixed.
- The snapshot canvas is clipped to the marked container bounds. Per-pane drawing crops the
  snapshot at the current container viewport bounds into the media optics region.
- Snapshot renderer context uses alpha and preserved drawing buffer. The offscreen renderer is
  shared across all container entries to keep one additional WebGL context.
- Added `src/__tests__/container-snapshot.test.ts` covering frame coordinates, snapshot copy,
  loading issues, unsupported issues, budgets, renderer failure recovery, live media, animation
  detection and shared compilation.

## Verification

- Chromium capture script passes child DOM pixel, child mutation refresh and shared pane checks.
- WebKit `LiquidGlass` fixture shows the media and WebGL classes over both complex and simple
  marked containers and the child color mutation changes the rendered optics canvas.
- Unsupported rotated transform in the lab fixture was confirmed to trigger CSS background
  fallback; removing the rotation restored the snapshot route. This is documented as a compiler
  fallback boundary, not worked around in production code.
