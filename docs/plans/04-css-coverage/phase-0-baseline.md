# Phase 0: Coverage baseline and fixture matrix

[Back to overview](overview.md)

## Goal

Freeze the current CSS support and fallback behavior and build one reusable coverage fixture and
browser lever that every later phase extends.

## Changes

- Add a deterministic CSS coverage view to `web/app/lab/page.tsx`, for example `?case=css-coverage`,
  with named cases for gradients, text effects, borders, markers, masks, clipping, transforms,
  filters, blend modes, Shadow DOM and overflow. Each case exposes a stable selector and a
  fallback probe hint.
- Add `web/scripts/verify-css-coverage.mjs` as the browser lever. It bundles the compiler or
  capture modules with esbuild, exercises cases in Chromium and supports a documented WebKit run,
  and records active mode, sample probes, fallback reasons, idle rAF and console errors.
- Record the current support matrix, exact unsupported issue strings, bundle headroom and existing
  browser measurements in `docs/plans/04-css-coverage/decisions/phase-0-baseline.md`.
- Snapshot the consumer core bundle baseline with `node scripts/perf-gate.mjs bundle --baseline 0.5.0`
  and record the remaining headroom below the +2% guard. Do not change the gate.

## Data structures

- `CssCoverageCase { id; category; selector; expectedSupport: 'supported' | 'fallback'; probe: { x; y; color? } }`
- `CssCoverageReport { engine; viewport; caseId; mode; fallbackReasons; sampleHash; idleRaf; consoleErrors }`
- No production compiler types in this phase.

## Verification

Static checks: run targeted tests for existing scene paint helpers, `npm run typecheck`,
`npm run lint`, `npm test`, `npm run build`, `node scripts/check-dist.mjs`, web lint and webpack
build.

Runtime checks: run `web/scripts/verify-css-coverage.mjs` against the current working tree in
Chromium and record baseline gaps. Run the related existing container and scene verification
scripts. Save screenshots in the session temp directory and close every agent-browser session.

## Dependencies and owner

None. Suggested owners are @comprehensive-script for the script and baseline record and
@frontend-nextjs for the lab fixture. Runs first in wave 0. The files are disjoint; coordinate
through one integrator before merge.
