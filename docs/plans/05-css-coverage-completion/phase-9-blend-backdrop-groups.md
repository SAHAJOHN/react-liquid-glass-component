# Phase 9: Blend, backdrop and group filter plans

[Back to overview](overview.md)

## Goal

Plan and prototype isolated blend modes, extended backdrop filter chains and group color filter chains before changing the renderer.

## Changes

- Add `src/scene/mix-blend-plan.ts` to validate supported blend modes and isolation requirements for leaf and bounded group targets. Keep unsupported modes and ambiguous stacking or backdrop roots on fallback.
- Extend `src/scene/backdrop-filter.ts` with a bounded ordered chain model covering blur and supported color filter functions with finite limits. Preserve existing blur, saturate and brightness behavior.
- Run a throwaway prototype in a worktree comparing an isolated Canvas 2D target using `globalCompositeOperation` with a WebGL shader path for group filters, blend modes and backdrop color operations. Measure Chromium and WebKit behavior, especially WebKit Canvas filter pixel changes.
- Record the keep or reject decision in `docs/plans/05-css-coverage-completion/decisions/phase-9-blend-backdrop.md`. If the prototype rejects a path, keep the existing fallback and land only the pure plan helpers with negative tests.
- Add unit tests for plan parsing, chain order, bounds and fallback decisions.

## Data structures

- `MixBlendPlan { mode; isolation: 'leaf' | 'group'; status: 'ready' | 'unsupported' }`.
- `BackdropFilterChain { sigma: number; ops: BackdropOperation[] }`.
- `BackdropOperation { kind: 'saturate' | 'brightness' | 'contrast' | 'grayscale' | 'sepia' | 'invert' | 'hue-rotate'; amount: number }`.

## Verification

Static checks: targeted Vitest files, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `node scripts/check-dist.mjs`.

Runtime checks: run the prototype pixel probes in Chromium and Playwright WebKit, save raw evidence outside the repository, and record the engine behavior and keep or reject decision. Close every agent-browser session.

## Dependencies and owner

Starts wave 3 after phases 0 and 4. It may run parallel with phase 8 because its files are disjoint. It gates phase 10. Suggested owners are @frontend-architect-nextjs for the prototype decision and @javascript for filter plans and tests.
