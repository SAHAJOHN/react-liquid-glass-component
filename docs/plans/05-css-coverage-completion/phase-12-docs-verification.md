# Phase 12: Documentation and browser matrix

[Back to overview](overview.md)

## Goal

Bring documentation, coverage matrix, browser evidence and verification results in line with the completed coverage.

## Changes

- Update `AGENT-GUIDE.md`, `README.md`, `docs/knowledge/api.md`, `architecture.md`, `performance.md`, `setup.md` and `canvas-showcase.md` with supported additions, remaining fallback boundaries and report-only measurement policy.
- Fix stale documentation found during planning, including the narrow scene effect list and container clip-path descriptions in `docs/knowledge/api.md` and `README.md`.
- Run the full browser matrix in `web/scripts/verify-css-coverage.mjs`, `web/scripts/verify-container-backdrop.mjs`, responsive, managed scene and viewport asset scripts in Chromium and Playwright WebKit. Attempt Firefox and mark the exact launch failure when unavailable.
- Record report-only bundle and performance measurements, final test counts, build ids and unverified surfaces in `docs/plans/05-css-coverage-completion/decisions.md`. Do not add or restore gate thresholds.
- Run `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `node scripts/check-dist.mjs`, `cd web && yarn lint` and `cd web && yarn build --webpack`.

## Data structures

- `CssCoverageMatrix { categories; supported; fallbackBoundaries; engines; testCounts }`.
- `MeasurementRecord { baseline; current; delta; policy: 'report-only' }`.

## Verification

Static checks: all root and web static commands above plus `npm pack --dry-run --json` confirming `AGENT-GUIDE.md` and zero runtime dependencies.

Runtime checks: run every applicable browser script and probe positive and negative coverage cases in both required engines. Close every agent-browser session and keep artifacts outside the repository. Confirm `web/public/__review__/` is untouched. No commit, push, publish, version bump or deploy without explicit user order.

## Dependencies and owner

Starts wave 6 after all feature phases. Suggested owners are @documentation for shipped documentation, @comprehensive-script for final browser and measurement runs, and @codereview for the final coverage and fallback review.
