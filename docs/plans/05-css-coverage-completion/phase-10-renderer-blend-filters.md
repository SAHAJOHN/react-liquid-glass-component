# Phase 10: Renderer integration for blend and filter chains

[Back to overview](overview.md)

## Goal

Integrate the accepted phase 9 blend, backdrop and group filter paths into the renderer while preserving isolation and fallback guarantees.

## Changes

- Update `src/scene/filtered-group-plan.ts`, `src/scene/renderer.ts` and the shader or pass module chosen in phase 9 to support the accepted group filter, blend and backdrop chain operations within the existing depth and pixel budget.
- Update `src/scene/dom-scene.ts` to emit the new group plans only for proven isolated elements. Keep media, glass panes, unsupported masks, nested backdrop roots and ambiguous stacking on native fallback.
- Extend grouped paint tests and `web/scripts/verify-css-coverage.mjs` with positive blend and filter pixels and negative isolation cases. Preserve existing blur, opacity group and backdrop tests.
- If phase 9 rejected the renderer route, record the decision and skip renderer wiring while keeping the existing fallback contract unchanged.

## Data structures

- Reuse `MixBlendPlan`, `BackdropFilterChain` and `BackdropOperation`.
- `GroupEffectPlan { kind: 'filter' | 'blend' | 'backdrop'; ops; isolation; status: 'ready' | 'unsupported' }` if a combined renderer input is needed.

## Verification

Static checks: targeted group, backdrop, filter and renderer tests, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `node scripts/check-dist.mjs`.

Runtime checks: run the relevant scene, grouped paint, container and CSS coverage scripts in Chromium and Playwright WebKit. Probe blend color output, extended backdrop color output and filter output, and confirm unsupported groups report fallback without stale pixels. Close every agent-browser session and save evidence in the session temp directory.

## Dependencies and owner

Starts wave 4 after phases 8 and 9. It edits shared renderer and compiler files. Suggested owners are @frontend-architect-nextjs for renderer design and @javascript for integration and browser tests.
