# Phase 0: Fixture, baseline and verification contract

Date: 2026-12-29
Status: completed

## Fixtures added

`web/app/lab/page.tsx` now renders seven group compositing cases under
`?case=css-coverage`:

- `css-coverage-group-filter`: child group with `grayscale(1) contrast(0.5)`.
- `css-coverage-group-blur-filter`: child group with `blur(2px) grayscale(1)`.
- `css-coverage-isolated-blend`: isolated split backdrop with a multiply leaf.
- `css-coverage-blend-unisolated`: same leaf without an isolated root.
- `css-coverage-blend-card`: blended child inside a colored card.
- `css-coverage-group-transform`: rotated child group with nested content.
- `css-coverage-group-perspective`: 3D perspective child group.

The lab CSS uses stable class names for each case so later probes can read
pixels without depending on DOM position.

## Baseline coverage probes

`web/scripts/verify-css-coverage.mjs` now asserts fallback for every new case
before integration:

- group color filter and blur plus color keep the CSS background and do not
  return a snapshot route.
- isolated and unisolated mix-blend leaves fall back with the CSS background.
- blended child cards fall back with the CSS background.
- rotated child groups fall back with the CSS background.
- perspective child groups fall back with the CSS background.

Chromium run after the fixture addition:

```text
PASS CSS coverage: {"checks":106}
```

The seven new baseline cases add 14 checks to the previous 92 checks. The
command exits non-zero on any failure. Agent-browser sessions close in `finally`.

## Bundle baseline

Command:

```text
node scripts/perf-gate.mjs bundle --baseline 0.6.0 \
  --out <tmp>/plan06/baseline-bundle.json
```

Output observed on 2026-12-29:

```text
baseline 0.6.0 ESM gzip total 189467
current          ESM gzip total 189467
dist delta 0% (reported, not gated)
consumer LiquidGlass+LiquidGlassScene+ScrollEdge gzip baseline=187026 current=187037 delta=0.01% (reported)
```

Bundle measurements remain report-only. No threshold was added.

## Browser workload baseline

The browser workload baseline recorded in the Plan 05 decision trail stays the
reference for headless Chromium and WebKit checks: managed scene 82 assertions,
viewport assets 95 checks, container checks 32 in both engines, responsive 33
route/viewport combinations, and CSS coverage 92 checks before this phase.
Firefox stays unverified because cached Firefox 162 fails launch with
`Could not find profile folder`. Headless measurements never prove real iPhone
thermal behavior.

## Verification

- `node --check web/scripts/verify-css-coverage.mjs` passes.
- `cd web && node scripts/verify-css-coverage.mjs` passes 106 checks in Chromium.
- `cd web && yarn lint` passes.
- No browser session remains open after the script exits.
