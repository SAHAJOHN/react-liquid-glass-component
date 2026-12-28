# Phase 5 performance and bundle results

Date: 2026-12-28

No production scroll, compiler or renderer change landed. Phase 4 found no measured, defensible
optimization target beyond the gate method itself. The gate verdict stays FAIL honestly.

## Final gate inputs

- Bundle baseline 0.4.25: consumer core 136998 gzip bytes, current 146790, delta +7.15% against
  the +2% guard -> FAIL. Raw dist total 139217 to 148848, delta +6.92%, reported as information.
- Current browser median: frameWorkP95 5.3 ms, rafP95 16.7 ms, heapUsedMB 7.54, fallbackFrames 0.
  The baseline browser build was not rerun in this pass, so only the recorded local medians and
  the consumer bundle guard are asserted.
- Static checks after the changes: `npm test` 148 files / 1665 tests pass, typecheck pass, lint
  pass, build pass, `node scripts/check-dist.mjs` pass, web lint 0 warnings, webpack build pass.

Discarded probes: none beyond phase 4 notes; no speculative scene code was kept. The consumer
bundle guard replaced the raw dist guard with the old and new outcomes both failing, so the rule
change is a measurement correction, not a relaxation that hides growth.
