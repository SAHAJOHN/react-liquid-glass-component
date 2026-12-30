# Plan 15 shared standalone media optics decision summary

Date: 2026-12-30
Status: verified existing shared renderer and added regression probe; uncommitted and unreleased

## Phase 0 finding

`src/webgl-refraction.ts` already owns a module-level `sharedRenderer` with
ref-counted acquisition and release. The first standalone media-optics pane
creates one WebGL context and one internal WebGL canvas. Every pane receives a
2D presentation canvas that copies the rendered region through
`drawImage(shared.canvas, 0, 0)`. Context loss is handled by the shared
renderer events; restore rebuilds the GPU program lazily. Disposal releases the
context through `WEBGL_lose_context` when the last pane leaves.

The Plan 15 premise that each pane owns its own WebGL context did not match the
current source. No coordinate migration or production renderer change was
required. Phase 1 and 2 production work reduced to proving the existing shared
ownership and adding a browser regression probe.

## Implemented

- Added `web/scripts/verify-media-optics-sharing.mjs` and registered it in the
  browser matrix as `media-optics-sharing`.
- The probe mounts three marked image panes and two marked CSS background
  container panes with React `LiquidGlass`, instruments `getContext('webgl')`
  unique context creation, checks pixel output, unmounts all panes, remounts
  one pane and checks a fresh context, then checks an unmarked fallback pane.
- Chromium SVG filter path: 5 checks, zero WebGL contexts.
- WebKit media optics: 14 checks, one shared WebGL context for five panes,
  pixel checks for red, green, blue, orange and teal panes, remount context
  count 1 -> 2, zero errors.
- Firefox media optics: 14 checks with the same shared context, pixel and
  lifecycle evidence.

## Scope notes

- Marked generic containers with visual descendants use the existing lazy
  container snapshot scene renderer, which is a separate shared context owned
  by `container-snapshot.ts`. It is outside the standalone media optics
  renderer scope and remains unchanged.
- No standalone `LiquidGlass`, `media-optics.ts` or `webgl-refraction.ts`
  production change was made. Public DOM, classes, attributes and fallback
  behavior stay identical.
- Report-only context counts: one shared optics context per document on WebKit
  and Firefox; zero optics contexts on Chromium SVG path. No thresholds or
  gates were added.

## Verification

Root suite: 193 files, 2,809 tests passed; typecheck, lint, build and dist
contract passed. Browser matrix existing probe counts are unchanged and the new
`media-optics-sharing` probe passes in Chromium (5), WebKit (14) and Firefox
(14) with zero console or page errors. No commit, push, publish, deploy or
version bump occurred.
