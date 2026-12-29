# Phase 8 performance and parity record

Date: 2026-12-29

## Bundle

Command:
`node scripts/perf-gate.mjs bundle --baseline 0.5.0 --out <tmp>/rlh-container-bundle.json`.

| Metric | Baseline 0.5.0 | Current | Delta | Rule | Result |
| --- | ---: | ---: | ---: | --- | --- |
| Consumer core gzip (bytes) | 147,476 | 149,170 | +1.15% | Max +2% | PASS |
| Raw dist ESM gzip (bytes) | 149,724 | 151,491 | +1.18% | Informational | reported |

## Browser performance

Command:
`node scripts/perf-gate.mjs browser --label current-container --build-id mG5jWEhV-6Hz0w9cAqo6n --runs 3 --url http://127.0.0.1:3100/?glassPerf=1 --out <tmp>/container-perf-current.json`.

| Metric | Current median | Runs |
| --- | ---: | --- |
| `frameWorkP95` (ms) | 4.9 | 5.1, 4.8, 4.9 |
| `rafP95` (ms) | 16.7 | 16.7, 16.7, 16.7 |
| `heapUsedMB` | 6.733 | 6.788, 6.733, 6.732 |
| `fallbackFrames` | 0 | 0, 0, 0 |

Reports per run were 2 and frames were 180 to 182. The `0.5.0` baseline browser demo was not
freshly rebuilt and rerun in this pass, so no baseline pairing verdict is claimed. The previous
strict scroll gate against `0.4.25` remains FAIL in
`docs/plans/02-release-hardening/decisions.md`; this container pass did not change gate rules or
make a 5% scroll performance claim.

## Parity sample

Command:
`node scripts/measure-parity.mjs --url http://127.0.0.1:3100/ --out <tmp>/container-parity.json`.

- Mobile 390x844 DPR 3: idle rAF 600 over 5 seconds, mutations 0, heap 5.801 MB; bottom tab
  drag mutations 913; segmented drag mutations 930; long tasks 0; slow frames 0.
- Desktop 1920x1200 DPR 1: idle rAF 600, mutations 0, heap 9.889 MB; segmented drag mutations
  906; long tasks 0; slow frames 1.
- Package values remain zero runtime dependencies and 17 tarball files; local tarball size grew
  with the new source in the working tree.

## Verdict

Bundle guard PASS against `0.5.0`. Browser pairing against `0.5.0` is unverified because the
baseline demo was not rerun. No performance gate thresholds were relaxed.
