# Phase 2 inner fixed containing-block integration

## Implemented

- The projected-group capture path now uses
  `proveContainingBlock3DPlacement` through the lazy 3D runtime.
- Inner fixed anchors are accepted only when every anchor is inside the 3D root,
  its chain reaches the root, the anchor is perspective-only and intermediate
  chain elements are plain or perspective-only.
- `allowFixedDescendants` and isolation proofs use the combined root, inner and
  absolute placement result.
- Negative cases keep the exact
  `Unproven 3D containing block placement requires native HTML rendering` issue
  and emit no projected item.

## Verification

`src/__tests__/scene-3d-boundaries.test.ts` covers positive inner perspective
anchor, negative inner transformed anchor, perspective plus 3D transform anchor
and unmeasurable anchor. Browser probe covers positive inner fixed anchor and two
negative fixtures in Chromium, WebKit and Firefox.
