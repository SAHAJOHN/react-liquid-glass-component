# Phase 11 performance, docs, device proof and release readiness

## Verification matrix

- Root: 188 test files, 2,472 tests passed.
- `npm run typecheck`, `npm run lint`, `npm run build` and
  `node scripts/check-dist.mjs` passed.
- Web: `yarn lint` passed with one existing `<img>` optimization warning in the
  lab fixture; `rm -rf .next && yarn build --webpack` passed.
- 3D coverage script: 50 checks in Chromium headless and 50 in Playwright WebKit
  with zero console errors.
- CSS coverage regression: 131 checks in Chromium and 129 in Playwright WebKit
  with zero console errors.
- Container backdrop: 32 checks in Chromium and WebKit. Managed scene: 82
  assertions.
- Firefox launch remains unverified (`Could not find profile folder`).
- Real iPhone Safari sharpness, glass quality, scroll, interaction and thermal
  behavior remain unverified without physical hardware. Headless Chromium and
  WebKit results do not prove thermal behavior.

## Report-only bundle measurements

- Raw dist ESM gzip against published 0.6.0: 189,467 -> 220,559 bytes
  (`+16.41%`, reported, not gated).
- Perf-gate consumer metric (LiquidGlass + LiquidGlassScene + ScrollEdge):
  187,026 -> 214,400 bytes (`+14.64%`, reported, not gated).
- Splitting-aware `LiquidGlass`-only eager gzip: 49,495 bytes vs Plan 06
  workspace 49,493 bytes (`+2` bytes, reported).
- Lazy status: 3D helper modules are imported inside the existing lazy scene and
  container runtime chunks, so standalone `LiquidGlass` eager reachability is
  unchanged. Pure 2D managed scenes still share the lazy scene/container chunk
  with the 3D modules; a separate 3D-only chunk was not split in this pass and
  is recorded as an explicit gap versus the Phase 11 ideal. No threshold or gate
  was added.

## Shipped docs

`AGENT-GUIDE.md`, `README.md` and `docs/knowledge/*.md` describe the 3D coverage
matrix, remaining fallback boundaries, browser matrix, lazy status and unverified
device status.

No commit, push, publish, deploy or version bump was performed.
`web/public/__review__/` remains uncommitted, and every agent-browser session was
closed.
