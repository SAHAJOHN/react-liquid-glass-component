# Phase 4 performance gate method and profiling

Date: 2026-12-28

## Baseline and gate policy

- Comparison baseline for this release: npm `0.4.25`, the latest published version before the
  branch. The earlier `0.4.18` baseline stays in historical performance notes only.
- Primary and guard thresholds stay at 5% frameWork improvement, 5% rafP95 regression, 10% heap
  regression, non-increasing fallback frames and 2% bundle growth.
- Heap stabilization: three samples before the workload and five after it, each with a 120 to
  150 ms gap, reduced by median. Each run stores `heapStartMB`, `heapUsedMB`, `heapDeltaMB`,
  `heapSamplesMB` and `heapSpreadMB`; the gate guards the median `heapUsedMB`.
- Bundle metric replacement: the gate now compares a tree-shaken esbuild consumer bundle of
  `LiquidGlass`, `LiquidGlassScene` and `ScrollEdge` against the same import from the baseline
  tarball. Raw `dist/*.js` gzip totals remain reported and stored as `deltaPct`. Rationale: raw
  totals count every packaged export and file even when a consumer does not import them, while
  the consumer core import measures the shared entry a consumer pays for. The old raw rule would
  also fail this pass, so the replacement does not hide a regression.

## Measurements

- Bundle: baseline raw 139217 / current 148848 (+6.92%); baseline consumer core 136998 / current
  146790 (+7.15%), both against the +2% guard and both FAIL.
- Current browser runs, build `WC8qumRcLSUTNWGXpMW6j429`, 1920x1200 headless Chrome, URL
  `http://127.0.0.1:3100/?glassPerf=1`: frameWorkP95 runs 5.2, 5.3, 5.3 ms (median 5.3);
  rafP95 16.7, 16.8, 16.7 ms (median 16.7); heap medians 7.543, 7.540, 7.396 MB (median 7.54,
  end spread 1.136 to 2.608 MB); fallback 0; 2 reports and 180 frames per run.
- The 0.4.25 demo was not rebuilt and rerun in this pass. The parity push recorded baseline
  medians of 5.3 ms frameWorkP95, 16.8 ms rafP95 and 6.53 MB heap under the older single-sample
  heap method; those numbers are historical, not a fresh pairing for this gate verdict.

## Profiling notes and target

The current diagnostics split shows compileP95 3.3 ms, setSceneP95 0.1 ms, renderSubmitP95
5.1 ms, scrollToSubmitP95 5.2 ms and frameWorkP95 5.3 ms. No new profiler trace identified a
smaller safe optimization with a defensible measured win in this pass. Phase 5 therefore lands
no speculative scene or renderer code change. The next levers stay incremental compile reuse and
splitting the shared entry so packaged exports are not eagerly evaluated; both need their own
measured pass.
