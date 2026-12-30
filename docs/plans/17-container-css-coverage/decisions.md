# Plan 17 extended container CSS coverage decision summary

Date: 2026-12-30
Status: implemented and verified locally; uncommitted and unreleased

## Implemented

- Phase 0/1 bounded subset selected from the Plan 17 candidates:
  - built-in alphabetic (`lower-alpha`, `upper-alpha`) and Roman
    (`lower-roman`, `upper-roman`) list markers with bounded values and
    deterministic text conversion, alongside existing decimal and shape markers;
  - dotted, dashed and wavy text decoration styles on supported single-leaf
    decoration paths and combined text effects, with bounded thickness and offset;
  - border-image `round` and `space` repeat modes for already supported simple
    border-image sources with deterministic tile geometry and existing tile
    budgets.
- Phase 2 compiler integration: updated list marker value/text handling,
  text decoration inspection and painting, and border-image repeat parsing and
  edge tiling. Unsupported custom markers, external marker images, malformed
  repeat tokens, invalid metrics and over-budget rects still fail closed.
- Phase 3 probes: extended CSS coverage fixtures for dotted, dashed and wavy
  decorations, border-image round/space repeats, and upper-roman and lower-alpha
  markers. Lab fixtures updated with border-image repeat and ordered marker cards.
- Phase 4: full root, web, probe and report-only verification completed.

## Verification summary

- Root suite: 194 files, 2,812 tests passed. Typecheck, lint, build and dist
  contract passed.
- Browser matrix Chromium: 3D 135, CSS 157, container 32, managed scene 82,
  contained scroll 12, media optics sharing 5, lazy runtime 57, zero errors.
- Browser matrix WebKit: 3D 135, CSS 155, container 32, managed scene 82,
  contained scroll 12, media optics sharing 14, lazy runtime 58, zero errors.
- Browser matrix Firefox: 3D 135, CSS 157, container 32, managed scene 82,
  contained scroll 12, media optics sharing 14, lazy runtime 58, zero errors.
- Report-only measurements against 0.6.0: raw ESM gzip 189,467 -> 238,082 bytes
  (+25.66%); consumer gzip 187,026 -> 230,882 bytes (+23.45%);
  `liquid-glass-eager` 10,720 bytes; scene 2D reachable 159,627; container 2D
  reachable 168,190; standalone optics runtime 5,822; 3D module 21,846. No
  thresholds or gates added.

## Remaining

- Custom `@counter-style`, external marker images, rich inline text, complex
  masks, live media length positions and unsupported decoration combinations
  remain explicit native fallback.
- Real iPhone behavior remains unverified without hardware.
- No commit, push, publish, deploy or version bump occurred.
