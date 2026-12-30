# Plan 19 low-risk fallback closure decision summary

Date: 2026-12-30
Status: implemented and verified locally; uncommitted and unreleased

## Implemented

- Phase 0 inventory confirmed the baseline browser counts and selected five low
  risk parser and shared painter extensions while rejecting high-risk boundaries.
- Phase 1 added built-in list marker styles `decimal-leading-zero`,
  `lower-greek`, `lower-latin` and `upper-latin` with bounded deterministic text
  conversion, shared text-marker geometry and unchanged existing marker pixels.
- Phase 2 extended generated pseudo text parsing to adjacent quoted strings and
  bounded simple or hex escapes. Counters, attributes, functions, raw nested
  quotes, unterminated strings and legacy invalid escapes keep their exact
  fallback reasons; line breaks and over-limit text or escapes fail closed.
- Phase 3 allowed supported solid, dotted, dashed and wavy decoration plans on
  single-line generated pseudo text through the existing shared decoration
  inspector and painter, with explicit vertical bounds checks.
- Phase 4 expanded single URL pseudo backgrounds to the size, position and repeat
  modes the existing box painter supports, added loading-state propagation for
  injected image assets so container snapshots retry instead of blocking, and
  kept malformed values, missing images and paint issues fail-closed.
- Phase 5 allowed ready supported border-image plans into the painted
  preserve-3d box-only capture path. Malformed or unavailable border images and
  all complex paint keep native fallback.
- Phase 6 extended CSS and 3D probes with positive and negative fixtures,
  updated lab fixtures and knowledge docs, and ran the full verification matrix.

## Additional decisions

- Chosen: bounded pure parser and shared painter extensions. Rejected: raising
  budgets, lowering proofs, approximating skip-ink or line-height, or arbitrary
  content functions and URL masks.
- Phase 4 added an optional loading-status callback rather than treating a
  loading asset as a permanent error. This preserves fail-closed invalid asset
  fallback while allowing container snapshots to retry when the image loads.
- Phase 2 retained the legacy trailing-content and unterminated fallback strings
  even after adjacent strings became valid, so previously unsupported inputs
  keep their exact issue strings.

## Verification summary

- Root suite: 194 files, 2,900 tests passed. Typecheck, lint, build and dist
  contract passed.
- Web lint passed with the existing `<img>` warning; webpack build passed with
  temporary build output removed and tsconfig restored.
- Browser matrices all engines zero errors:
  - Chromium: 3D 141, CSS 202, container 32, managed 82, contained scroll 12,
    media optics sharing 5, lazy runtime 57.
  - WebKit: 3D 141, CSS 200, container 32, managed 82, contained scroll 12,
    media optics sharing 14, lazy runtime 58.
  - Firefox: 3D 141, CSS 202, container 32, managed 82, contained scroll 12,
    media optics sharing 14, lazy runtime 58.
- Report-only measurements vs 0.6.0: raw ESM gzip 189,467 -> 238,813 bytes
  (+26.04%); consumer gzip 187,026 -> 231,609 bytes (+23.84%);
  `liquid-glass-eager` 10,721; scene 2D reachable 160,482; container 2D
  reachable 169,044; standalone optics runtime 5,822; 3D module 21,846. No
  thresholds or gates added.

## Remaining

- Custom counters, external marker images, `list-style-position: inside`,
  unsupported pseudo content functions, newline or unsupported escapes,
  unavailable images, over-budget tiling, unsupported decorations, complex paint
  on preserve-3d containers and 3D glass panes remain native fallback.
- Real iPhone behavior remains unverified without hardware.
- No commit, push, publish, deploy or version bump occurred.
