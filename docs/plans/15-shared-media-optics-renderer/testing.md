# Plan 15 testing contract

## Static commands

- Targeted Vitest: new shared optics coordinator tests plus
  `src/__tests__/media-optics*.test.*`, `src/__tests__/container-backdrop.test.ts`
  and `src/__tests__/LiquidGlass.test.tsx`.
- Full suite: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`,
  `node scripts/check-dist.mjs`, `cd web && yarn lint`,
  `cd web && yarn build --webpack`.

## Browser probes

- New deterministic fixture with multiple marked panes on one page:
  - three marked images with solid or striped sources,
  - two marked videos or canvases with one live and one static,
  - two marked generic containers with CSS background and child DOM,
  - mixed standalone panes plus one Chromium SVG filter pane.
- Measure WebGL contexts created by standalone panes (instrumented
  `HTMLCanvasElement.prototype.getContext` count in the fixture page) and
  verify it matches the Phase 0 bound.
- Verify pixels at fixed viewport, DPR and solid colors for every pane, live
  updates for videos/canvases, static markers, pause/visibility and reduced
  motion.
- Verify context-loss recovery and disposal produce no console errors or
  leaked animation frames.
- Run in Chromium, Playwright WebKit and Firefox through the repo-owned matrix
  and keep existing probe counts unchanged: 3D coverage 73, CSS coverage
  131/129, container backdrop 32, managed scene 82, contained scroll 12 and
  lazy runtime 47.
- Close every browser context, page and agent-browser session. Save raw output
  outside the repository.

## Report-only measurements

- Before and after source changes run
  `node scripts/perf-gate.mjs bundle --baseline 0.6.0 --out <tmp>/bundle.json`,
  `node scripts/measure-lazy-split.mjs --out <tmp>/split.json`, and record
  standalone WebGL context counts, pane ready latency and frame intervals.
  No threshold or gate is added.

## Per-phase gate

- Phase 0 records exact WebGL context counts and chooses one shared context
  layout or bounded pool with evidence.
- Phase 1 proves coordinator registration, ref-counting, frame scheduling and
  cleanup with fake WebGL and invalid input cases.
- Phase 2 proves identical pixels for one pane and shared-renderer pixels for
  multiple panes with the lab fixture.
- Phase 3 proves live/static, visibility, context loss, unmount and retry
  behavior in Chromium, WebKit and Firefox.
- Phase 4 runs full static, browser and report-only checks and updates docs and
  decision notes.
- No commit, push, publish, deploy or version bump occurs without explicit user
  order.
