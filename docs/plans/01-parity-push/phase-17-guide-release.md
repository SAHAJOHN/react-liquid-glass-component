# Phase 17: Shipped guide, docs and release

[Back to overview](overview.md)

## Goal

Ship the new capabilities as a coherent release with an updated shipped agent guide, accurate docs and measured claims.

## Changes

- `AGENT-GUIDE.md`: document `TabBar`, `SegmentedControl`, standalone usage, the `data-liquid-glass-backdrop` contract, the `data-liquid-glass-static` canvas contract, the `--liquid-glass-*` tokens, accessibility media behavior, the real WebKit support contract, and the updated performance rules. Follow the `unslop` skill and the agent-facing prose rules.
- `README.md`, `docs/knowledge/README.md`, `docs/knowledge/api.md`, `docs/knowledge/architecture.md` and `docs/knowledge/performance.md`: update API lists, the fallback chain (no html2canvas), the browser support table, and the before/after numbers from `baseline.json` and the perf runs. Remove statements that are no longer true.
- `docs/plans/01-parity-push/baseline.json` and `decisions.md`: record the final parity checklist against the comparison library and the measured deltas.
- Version bump, publish and demo pin update only when the user explicitly orders them, following the release flow in `AGENTS.md` and `testing.md`.

## Data structures

None. This phase owns the written contract.

## Verification

Static: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `node scripts/check-dist.mjs`, `npm pack --dry-run` shows `AGENT-GUIDE.md` in the tarball.

Runtime: full demo walkthrough at 390x844 and 1920x1200 (click, drag, keyboard, scroll minimize, reduced-motion and other emulated media states). Run `perf-gate` compare and `measure-parity` compare against `baseline.json`. Re-read every guide claim against the code and command output. Close agent-browser after use.

## Dependencies and owner

Depends on all prior phases. Suggested owner: @documentation with @codereview. Runs in wave 7.
