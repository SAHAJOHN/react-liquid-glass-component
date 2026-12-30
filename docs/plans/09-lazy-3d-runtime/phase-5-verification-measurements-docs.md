# Phase 5: verification, measurements and docs

[Back to overview](overview.md)

## Goal

Run the complete verification matrix, record report-only bundle and workload
changes, and leave shipped docs ready for review.

## Changes

- Run all root and web static checks and the full browser matrix in Chromium and
  Playwright WebKit, including the new lazy chunk probe, 3D coverage, CSS
  coverage, container backdrop and managed scene probes.
- Record report-only measurements in
  `docs/plans/09-lazy-3d-runtime/decisions/phase-5-verification.md`:
  - 2D-only managed scene and 2D-only container statically reachable chunk bytes
    before and after the split.
  - 3D chunk gzip size and total ESM gzip, consumer metric and splitting-aware
    `LiquidGlass`-only eager gzip against `0.6.0` and commit `27796da`.
  - Browser resource requests and frame/workload timings for 2D and 3D fixtures.
- Attempt Firefox launch and record the exact result. Keep real iPhone Safari
  sharpness, glass quality, scroll, interaction and thermal behavior explicitly
  unverified without hardware.
- Update `AGENT-GUIDE.md`, `README.md`, `docs/knowledge/architecture.md`,
  `docs/knowledge/performance.md`, `docs/knowledge/setup.md` and write the final
  `docs/plans/09-lazy-3d-runtime/decisions.md`.
- Keep `web/public/__review__/` untracked and close every agent-browser session.

## Data structures

- `Lazy3DCoverageMatrix` summary rows recorded in the decision summary:
  `{ scenario; engine; resources; checks; result }`.
- `BundleSplitRecord` values recorded as report-only, never thresholds.

## Verification

All commands in [testing.md](testing.md). Browser probes pass in both engines
with zero console errors. Bundle and workload values are recorded as report-only
with no gate.

## Dependencies and owner

Wave 5 after Phases 0-4. Owned by `@comprehensive-script`, `@documentation` and
`@codereview`.
