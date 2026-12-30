# Phase 1 containing-block placement proof model

## Implemented

- `proveContainingBlock3DPlacement` returns discriminated fixed and absolute
  placement targets (`root`, `inner`, `unanchored`, `invalid`), every proven
  inner fixed anchor with its descendant, anchor and chain to the root,
  `unanchoredFixedDescendants`, `fixedRootUnanchored`, `perspectiveRoot` and an
  optional reason.
- `proveContainingBlock3D` delegates to the placement traversal and maps results
  to the unchanged `{ fixed; absolute; perspectiveRoot; reason? }` shape with the
  same legacy reason strings.
- `createsFixedContainingBlockByPerspective` accepts a positive perspective with
  no other fixed containing-block creator.
- Added 32 tests covering placement classes, inner anchor chains, multiple inner
  anchors, unreadable styles, budget failure, legacy parity and perspective-only
  anchor validation.

## Verification

Targeted test file passed with 98 tests.
