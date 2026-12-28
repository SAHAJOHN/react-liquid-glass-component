# Phase 8: Guide, docs and parity evidence

[Back to overview](overview.md)

## Goal

Make the shipped agent guide and repository docs match the final implementation, browser checks and measured results.

## Changes

- Update `AGENT-GUIDE.md` with:
  - the Firefox, WebKit and Chromium standalone contract from phase 1;
  - the chosen generic container background scope and fallback from phases 2 and 3;
  - `data-liquid-glass-static` container inheritance for scene and standalone canvases;
  - fast pane and fast clip semantics, presentation limits and fallback;
  - updated performance rules and measured gate results from phases 4 and 5.
- Update `README.md`, `docs/knowledge/README.md`, `docs/knowledge/api.md`, `docs/knowledge/architecture.md`, `docs/knowledge/performance.md`, `docs/knowledge/setup.md` and `docs/knowledge/canvas-showcase.md` where behavior, browser support, commands, defaults or release pin instructions changed. Remove statements that are no longer true.
- Assemble `docs/plans/02-release-hardening/decisions.md` from the phase decision files and include a final check against the comparison library using generic wording only. Include measured before and after numbers from `baseline.json` and phases 4 and 5.
- Re-read every guide and doc claim against the code and command output actually run in this pass. Use clean prose per the unslop skill. Do not mention the comparison library by name, URL or attribute names.
- Do not bump the version or publish in this phase.

## Data structures

- None. This phase owns the written contract and decision summary.

## Verification

Static: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `node scripts/check-dist.mjs`, `cd web && yarn lint && yarn build --webpack`, `npm pack --dry-run` shows `AGENT-GUIDE.md` and no runtime dependencies. Check plan markdown links and search the repo for forbidden comparison names.

Runtime: full demo walkthrough at 390x844 DPR 3 and 1920x1200 covering click, drag, keyboard, scroll minimize, reduced motion, reduced transparency, contrast and forced colors. Run `measure-parity` compare and `perf-gate compare` with the recorded baseline. Close every agent-browser session.

## Dependencies and owner

Depends on phases 0 through 7. Suggested owner: @documentation with @codereview. Runs in wave 4.
