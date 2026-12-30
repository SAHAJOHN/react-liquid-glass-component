# Phase 9: Lazy scene runtime loading

[Back to overview](overview.md)

## Goal

Defer the scene compiler and renderer code until a managed scene mounts in the browser,
reducing the consumer core entry while preserving scene status and rendering behavior.

## Changes

- Refactor `src/LiquidGlassScene.tsx` and `src/scene/use-scene.ts` so compiler and
  renderer creation happen after a browser-only dynamic import. Keep the hook and context
  shape stable for `LiquidGlass`, `SegmentedControl` and `TabBar`; preserve loading,
  ready, pending and fallback status transitions.
- Cancel stale import work on unmount, dispose created compilers and renderers, keep
  SSR markup unchanged and preserve live media, scroll, visibility and intersection
  behavior after the runtime resolves.
- Keep the fast pane and fast clip paths on the loaded runtime. Do not add a second
  renderer or duplicate scene state.
- Add tests for async runtime resolution, unmount before resolve, repeated mounts,
  fallback when import rejects, and existing scene controller integration tests. Measure
  consumer core gzip and raw dist against `0.6.0` as report-only in
  `docs/plans/06-group-compositing/decisions/phase-9-lazy-scene.md` and run managed scene
  and viewport browser checks in Chromium and Playwright WebKit.

## Data structures

- `SceneRuntimeLoader { load(): Promise<SceneRuntime>; cancel(): void; status: 'idle' | 'loading' | 'ready' | 'failed' }`.
- `SceneRuntime { compiler; renderer; dispose(): void }`.

## Verification

Static checks: targeted tests, `npm run typecheck`, `npm run lint`, `npm test`,
`npm run build`, `node scripts/check-dist.mjs`, `cd web && yarn lint` and
`cd web && yarn build --webpack`.

Runtime checks: run `web/scripts/verify-managed-scene.mjs`,
`web/scripts/verify-viewport-assets.mjs` and responsive layout checks in Chromium plus
Playwright WebKit lab checks. Confirm no idle animation frames are introduced and scene
status callbacks remain accurate. Save evidence outside the repository and close every
agent-browser session.

## Dependencies and owner

Starts after phase 0 and phase 8 if `tsup.config.ts` needs a shared chunking change;
otherwise it can run in wave 1 because its source files are disjoint. Suggested owners
are @javascript for scene lifecycle integration and @typescript for runtime loader types.
