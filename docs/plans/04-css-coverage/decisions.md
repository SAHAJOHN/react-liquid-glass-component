# Maximum CSS coverage decisions

Date: 2026-12-29
Status: partially implemented locally; thresholds removed by user order; transforms and structural DOM deferred

## Landed coverage

- Phase 0: coverage fixture, browser script and baseline record.
- Phase 1: conic and repeating gradients, gradient layer size/position/repeat, all Canvas
  background blend modes, non-default gradient layer fallback guard.
- Phase 2: combined shadow/stroke/gradient text effects, multiple bounded text shadows and
  gradient-clipped text with all supported gradient kinds.
- Phase 3: basic inset/circle/ellipse/polygon clip-path, legacy rectangular clip and
  single-layer linear, radial and conic gradient masks.
- Phase 6: bounded image color filter chains with a Canvas 2D capability probe; WebKit falls back
  because its property is accepted without changing pixels.
- Phase 8: 42 Chromium checks and 41 WebKit checks pass; container script 25 checks; responsive
  33 combinations; managed scene 82 assertions; viewport assets 95 checks; root 154 files /
  1703 tests.
- Phase 9: guide, README and knowledge docs updated.

## Deferred engineering work

General 2D transforms and transform-origin, filters on non-image elements, complex backdrop
chains and mix-blend-mode, complex masks, border images, list
markers, open Shadow DOM, overflow outside the marked container box and native editing controls
still fallback. These are now deferred by engineering complexity, not by bundle thresholds.

## Measurements

- Consumer core gzip `0.5.0` 147,476 to current 154,123, +4.51% reported only.
- Raw dist ESM gzip 149,724 to 156,486, +4.52% reported only.
- Bundle guard and performance gate thresholds were removed by user order on 2026-12-29.
- No commit, push, publish, version bump or deploy was performed.
