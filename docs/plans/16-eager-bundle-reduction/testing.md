# Plan 16 testing contract

## Static commands

- Targeted Vitest: new standalone detector/loader tests, `LiquidGlass` tests,
  media-optics tests and container-backdrop tests.
- Full suite: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`,
  `node scripts/check-dist.mjs`, `cd web && yarn lint`,
  `cd web && yarn build --webpack`.
- Package contract: `npm pack --dry-run` verifies the tarball still contains only
  allowed files, zero runtime dependencies and unchanged exports and peer ranges.

## Browser probes

- Add a deterministic browser probe for standalone split behavior and register
  it in the repo-owned matrix if practical:
  - Chromium standalone `LiquidGlass` without marked media loads zero new
    standalone media-optics chunks and uses the SVG filter path.
  - WebKit and Firefox standalone marked media panes request one shared
    standalone media-optics chunk for multiple panes.
  - Forced chunk failure keeps CSS frost/rim fallback visible with no partial
    pixels and retries successfully.
  - Unmount before chunk resolution leaves no callback or frame work.
  - Marked image, video, canvas, generic container, lazy container snapshot and
    static marker cases preserve pixels and behavior.
- Run Chromium, WebKit and Firefox matrices and existing standalone probes.
  Existing minimum counts remain 3D 73, CSS 131/129, container 32, managed 82,
  contained scroll 12 and lazy runtime 47.
- Close every browser context, page and agent-browser session. Save raw output
  outside the repository.

## Report-only measurements

- Extend `scripts/measure-lazy-split.mjs` with a standalone eager entry and a
  standalone media-optics runtime measurement, or add a dedicated companion
  script.
- Before and after: `node scripts/perf-gate.mjs bundle --baseline 0.6.0 --out <tmp>/bundle.json`
  and `node scripts/measure-lazy-split.mjs --out <tmp>/split.json`.
- Record eager gzip, runtime chunk gzip, request counts and pane ready latency;
  no threshold or gate is added.

## Per-phase gate

- Phase 0 records the exact eager module set and module sizes and decides the
  lazy boundary.
- Phase 1 proves detector and loader state transitions, shared promise, cancel,
  failure and retry with pure tests.
- Phase 2 proves no static import of the lazy runtime from the eager entry and
  verifies SSR/CJS/ESM contract and `check-dist`.
- Phase 3 proves resource requests, pixel parity, fallback, lifecycle and
  multi-engine behavior in real browsers.
- Phase 4 runs full static, browser and report-only checks and updates docs.
- No commit, push, publish, deploy or version bump occurs without explicit user
  order.
