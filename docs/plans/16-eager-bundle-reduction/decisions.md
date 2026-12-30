# Plan 16 standalone eager bundle reduction decision summary

Date: 2026-12-30
Status: implemented and verified locally; uncommitted and unreleased

## Implemented

- Phase 0: inventoried the standalone eager graph. `LiquidGlass` eagerly
  reached `media-optics`, `webgl-refraction`, `shader-source` and
  `container-backdrop`. Chosen boundary: keep a small eager loader and move the
  WebGL refraction renderer and container background painter into a lazy
  `standalone-optics-runtime` chunk.
- Phase 1: added `src/standalone-optics-loader.ts` with one shared in-flight
  promise, cached runtime, explicit idle/loading/ready/failed status, failure
  reason, retry after failure and test hooks. Added 3 loader tests.
- Phase 2: moved value imports out of `media-optics.ts`. The hook keeps a
  synchronous rendered path when the runtime is already loaded and otherwise
  loads the chunk after paint while the CSS fallback stays active. Container
  capture lazy import behavior stays unchanged. Added a synchronous
  container-backdrop painter only when the shared runtime resolves.
- Phase 3: extended `verify-lazy-3d.mjs` with `standalone-plain` and
  `standalone-media` scenarios. Chromium SVG path requests zero standalone
  runtime chunks and creates no WebGL context; WebKit and Firefox marked panes
  share one chunk request and one WebGL context. Lazy probe checks are now 57
  Chromium and 58 WebKit/Firefox.
- Phase 4: updated measurements, shipped docs and decision notes.

## Verification summary

- Root suite: 194 files, 2,803 tests passed. Typecheck, lint, build and dist
  contract passed.
- Report-only bundle measurements against 0.6.0: `liquid-glass-eager` reachable
  gzip 16,190 -> 10,721 bytes (-33.8%); standalone-optics-runtime chunk 5,822
  bytes; raw dist ESM gzip 237,304 bytes (+25.25%); consumer gzip 230,008 bytes
  (+22.98%). No threshold or gate added.
- Existing probe counts do not drop; lazy runtime probe grew to 57 Chromium and
  58 WebKit/Firefox.

## Remaining

- Real iPhone behavior remains unverified without hardware.
- No commit, push, publish, deploy or version bump occurred.
