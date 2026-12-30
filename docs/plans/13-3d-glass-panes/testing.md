# Plan 13 testing contract

## Static commands

- Targeted Vitest: new pane projection tests plus
  `src/__tests__/LiquidGlassScene.test.tsx` and renderer glass tests.
- Full suite: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`,
  `node scripts/check-dist.mjs`, `cd web && yarn lint`,
  `cd web && yarn build --webpack`.

## Proof-gate browser probes

- Deterministic 3D glass fixture at fixed viewport and DPR with solid colors:
  - centered rotated pane over a known solid and striped backdrop,
  - pane edges and corners with transparent and opaque backgrounds,
  - refraction alignment probes sampling known source pixels,
  - clip path and mask coverage,
  - backface hidden and visible,
  - nested preserve-3d parent,
  - opacity and brightness filter,
  - native overlay control above the pane with focus and keyboard events,
  - fallback cases with unsupported paint or over-budget target.
- Run in Chromium and Playwright WebKit. Record console errors, page errors,
  target bytes, frame work and raw pixel samples outside the repo.
- Hit testing and focus probes must confirm native DOM buttons remain clickable
  and focusable at the projected visual position.
- Close every browser context and page.

## Report-only measurements

- Before and after: `node scripts/perf-gate.mjs bundle --baseline 0.6.0`,
  `node scripts/measure-lazy-split.mjs`, managed scene checks and 3D coverage.
- Record offscreen target counts, texture bytes, compile and render timings
  using existing diagnostics or bounded new counters. Keep report-only with no
  threshold.

## Per-phase gate

- Phase 0 records baseline fallback issue and exact reject criteria before any
  prototype code.
- Phase 1 runs a prototype in an isolated branch or temporary module and
  compares Chromium and WebKit pixel output. It must stop or recommend reject
  if alignment, alpha edges, interaction or budget proof fails.
- Phase 2 cannot start integration without a pass decision. A reject decision
  must keep existing tests and probe counts unchanged.
- Existing minimum counts: lazy runtime 47 each, 3D 72 each, CSS 131/129,
  container 32 each, managed scene 82 Chromium. WebKit managed-scene status is
  recorded honestly.
- No commit, push, publish, deploy or version bump occurs without explicit user
  order.
