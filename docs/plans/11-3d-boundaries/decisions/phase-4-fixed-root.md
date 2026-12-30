# Phase 4 fixed root and absolute placement closure

## Implemented

- Added `proveFixedRootPlacement` in `containing-block-3d.ts` returning
  `{ stable; space: 'viewport' | 'fixed-host' | 'unanchored'; reason? }`.
- The compiler accepts an unanchored fixed 3D root only when there are no
  unanchored fixed descendants and the capture root is a viewport-aligned fixed
  host with no transformed ancestor and an exact viewport-sized fixed rect.
- Fixed 3D root layout uses `offsetLeft` and `offsetTop` viewport metrics when
  the fixed element has no offset parent, so scroll does not shift layout.
- Absolute roots without a capture containing block and fixed roots without a
  proven host keep the existing explicit fallback issue.

## Verification

Added unit tests for fixed-host, viewport-host, unanchored and invalid proof
cases, plus compiler positive scroll-stability and negative fallback tests.
Browser probe verifies native and projected viewport coordinates across a real
scroll and verifies the exact unanchored fallback issue string.
