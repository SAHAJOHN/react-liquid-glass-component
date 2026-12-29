# Phase 9 documentation and release readiness

Date: 2026-12-29

## Updated documents

- `AGENT-GUIDE.md` documents the simple CSS background fast path, bounded supported-DOM snapshot
  route, fallback order, budgets, refresh triggers, static marker behavior and unverified Firefox
  caveat.
- `README.md` updates the standalone backdrop bullets, subtitle and browser behavior summary.
- `docs/knowledge/api.md` updates standalone backdrop modes, container route behavior, budget and
  fallback contract, refresh rules and marker contracts.
- `docs/knowledge/architecture.md` adds `src/container-capture.ts`, `src/container-snapshot.ts`,
  the shared offscreen renderer and renderer context options.
- `docs/knowledge/performance.md` records the container bundle, parity and browser measurements.
- `docs/knowledge/setup.md` and `docs/knowledge/canvas-showcase.md` describe the new branch state
  and lab fixture.
- `docs/knowledge/agent-guide.md` date refreshed to 2026-12-29.

## Checks

- Root typecheck, lint, 152 test files / 1688 tests, build and dist contract pass.
- Web lint 0 warnings, webpack build pass, responsive 33 route/viewport combinations pass.
- Chromium container script 25 checks pass; WebKit lab checks pass; Firefox launch failed and is
  marked unverified.
- npm pack dry-run includes `AGENT-GUIDE.md` and reports zero runtime dependencies.
- Documentation uses generic "the comparison library" wording only and does not include its name,
  URL or attribute names.
- No commit, push, publish, version bump or deploy was performed.
