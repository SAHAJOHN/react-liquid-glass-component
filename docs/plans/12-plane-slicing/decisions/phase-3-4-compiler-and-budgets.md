# Phase 3 and 4 compiler ordering and budgets

## Implemented

- Preserve-3d contexts detect intersecting visible projected pairs with the
  existing 3D intersection test.
- When intersecting, all slice items must be projected planes; visible and
  hidden planes enter the pure slicer through the lazy runtime. Ready results
  clone source items per fragment, reuse source bitmaps and metadata and replace
  the slice in far-to-near order. Unsliced fragments keep the original item.
- Unsupported slicing adds the existing exact fallback issue
  `Intersecting 3D planes require native HTML rendering`.
- Non-intersecting contexts keep the previous depth sort and item count.
- Budgets are enforced at exact limits with deterministic over-budget fallback.

## Verification

Compiler unit test covers positive crossing fragments. Browser probes cover
crossing, three-plane fan, nested crossing, masked crossing, coplanar overlap,
near-plane slicing fallback and 17-plane over-budget fallback with the exact
fallback issue.
