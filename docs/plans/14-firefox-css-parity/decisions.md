# Plan 14 Firefox CSS coverage parity decision summary

Date: 2026-12-30
Status: implemented and verified locally; uncommitted and unreleased

## Implemented

- Phase 0: recorded cross-engine marker metrics. Chromium and WebKit report a
  7px `::marker` width with an 18px line box at the list item top. Firefox
  computes a 15.3667px marker width and a 16px line box at a 3.6px top offset.
  The existing pixel assertion was kept because the synthetic marker geometry
  was engine-dependent, not because the probe measured the wrong pixel.
- Phase 1: added pure `planMarkerGeometry` in `src/scene/list-markers.ts`. It
  clamps engine marker box width to the stable font-derived width, anchors the
  marker line center to border/padding top plus computed or default line height,
  and produces deterministic disc, circle, square and decimal rects within
  existing marker budgets. Added 7 model tests.
- Phase 2: `supportedListMarker` in `src/scene/dom-scene.ts` now uses the
  geometry model. Chromium and WebKit marker pixels and CSS coverage counts stay
  unchanged. Firefox passes the existing disc pixel assertion.
  Added deterministic CSS probe fixtures for circle, square and decimal markers
  with shared white-pixel and list background assertions across engines.
- Phase 3: added Firefox to `.github/workflows/browser-probes.yml` after the full
  Firefox matrix passed. Updated CI matrix wording in shipped docs.
- Phase 4: ran root, web and three-engine browser verification and updated docs.

## Verification summary

- Root suite: 193 files, 2,809 tests passed after marker model tests. Typecheck,
  lint, build and dist contract passed.
- Browser matrix Chromium: 3D 135, CSS 140, container 32, managed scene 82,
  contained scroll 12, lazy runtime 47, zero errors.
- Browser matrix WebKit: 3D 135, CSS 138, container 32, managed scene 82,
  contained scroll 12, lazy runtime 47, zero errors.
- Browser matrix Firefox: 3D 135, CSS 140, container 32, managed scene 82,
  contained scroll 12, lazy runtime 47, zero errors.
- Workflow YAML parsed locally; no publish, deploy, secret or token references.
  No GitHub-hosted run has occurred.

## Remaining

- Real iPhone Safari thermal and device behavior remain unverified.
- No commit, push, publish, deploy or version bump occurred.
