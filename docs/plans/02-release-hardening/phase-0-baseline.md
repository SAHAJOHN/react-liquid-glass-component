# Phase 0: Baseline and working tree reconciliation

[Back to overview](overview.md)

## Goal

Freeze a clean baseline and reconcile the pending container static change before parallel work starts.

## Changes

- Run root checks for the pending local change that lets `data-liquid-glass-static` on an ancestor container mark descendant canvases static. Confirm the new test in `src/__tests__/scene-static-media.test.ts` and the updated docs are consistent.
- Record the current release state in `docs/plans/02-release-hardening/decisions/phase-0-state.md`:
  - `main` commit, npm latest version, production URL status.
  - Vercel configuration and `web/package.json` dependency.
  - Pending files in the working tree.
- Generate `docs/plans/02-release-hardening/baseline.json` with `scripts/measure-parity.mjs` at mobile and desktop viewports. Include package sizes, idle metrics, and interaction metrics.
- Record two runs of the baseline and note timestamp, heap and background live canvas variance.
- Capture `perf-gate` browser measurements for the current build and the published `0.4.25` production demo if a reference server is available. Keep raw files outside the repository unless the phase report needs a small summary.
- Do not commit or push unless the user has ordered the implementation start and commit.

## Data structures

- `ParitySample` from `scripts/measure-parity.mjs` unchanged.
- New baseline file follows the existing `baseline.json` shape.

## Verification

Static: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `node scripts/check-dist.mjs`, `cd web && yarn lint && yarn build --webpack`.

Runtime: run `measure-parity.mjs` against the current local demo twice at both viewports. Confirm every field is present and numeric. Close every agent-browser session.

## Dependencies and owner

None. Suggested owner: @comprehensive-script. Runs first in wave 0. Phases 4, 5 and 8 consume this baseline.
