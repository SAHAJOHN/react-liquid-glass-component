# Phase 0 baseline

Date: 2026-12-28

Two `scripts/measure-parity.mjs` runs against `http://127.0.0.1:3100/` at commit `65bd040`.
Raw repeated runs are stored in `baseline.json` under `repeatRuns`; `samples` is the first run.

| Run timestamp | Viewport | Idle rAF (5 s) | Idle mutations | Heap MB | Bottom tab mutations | Segmented mutations | Slow frames (segmented) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2026-12-28T06:30:24Z | 390x844 DPR 3 | 897 | 0 | 7.755 | 913 | 909 | 1 |
| 2026-12-28T06:30:24Z | 1920x1200 DPR 1 | 897 | 0 | 9.015 | 0 | 897 | 1 |
| 2026-12-28T06:31:13Z | 390x844 DPR 3 | 900 | 0 | 6.302 | 925 | 897 | 1 |
| 2026-12-28T06:31:13Z | 1920x1200 DPR 1 | 897 | 0 | 8.638 | 0 | 918 | 0 |

Package metrics both runs: JS gzip 145978, CSS gzip 3030, tarball 312770, 17 files, zero runtime
dependencies. Heap varied by 1.45 MB on mobile and 0.38 MB on desktop between identical runs.
Idle rAF stayed near 900 per 5 s because the demo's live background canvas keeps the scene loop
alive by design. Long tasks were zero in every idle and drag sample. Desktop bottom tab drag
reports zero mutations because the gesture target is outside the scene's compiled host.
