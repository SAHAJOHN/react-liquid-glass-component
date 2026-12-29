# Phase 2 capture seam

Date: 2026-12-29

## Implementation

- Added `src/container-capture.ts` with `ContainerCaptureRoute`, `ContainerCaptureResult`,
  `ContainerCapture` and `createContainerCapture`.
- Added `src/container-snapshot.ts` with the shared snapshot store, renderer, compiler entry,
  budget checks, observer lifecycle and `acquireContainerSnapshot`.
- Updated `src/media-optics.ts` to consume `createContainerCapture` instead of constructing the
  CSS painter directly.
- Added `alpha` and `preserveDrawingBuffer` options to `createSceneRenderer` and its internal
  context helper. Existing callers keep the old opaque, non-preserved context attributes.
- Simple containers with no element children or direct text remain on `createContainerBackdropPainter`.
  Containers with visual descendants acquire the snapshot lease.

## Verification

- `src/__tests__/container-capture.test.ts` covers simple fast path, snapshot selection,
  unsupported fallback retry, dual unsupported fallback and live delegation.
- Existing container painter, media optics and LiquidGlass tests pass unchanged.
- WebKit and Chromium direct capture checks confirm the seam preserves the old simple background
  behavior while adding snapshot routing for descendant content.
