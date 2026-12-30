# Phase 2: compiler and renderer injection

[Back to overview](overview.md)

## Goal

Remove static 3D imports from the 2D scene compiler and renderer, inject the 3D
runtime when loaded, and add a synchronous-safe pending handshake to the scene
runtime loader and controller.

## Changes

- In `src/scene/dom-scene.ts`:
  - Remove top-level imports of `matrix4`, `transform3d`,
    `projected-plane-cache`, `plane-intersection` and the 3D proof module.
  - Accept an optional `Scene3DHost` through the internal compiler options
    surface (final optional parameter, keeping existing callers working).
  - Before any 3D operation, run the Phase 1 detector. If the module is not
    loaded yet, add a single pending issue (for example
    `3D runtime is loading`), call `host.request3D()`, and produce no projected
    items or partial 3D writes.
  - When the module is present, call its functions with identical arguments and
    preserve all current plan cache, containing-block, preserve-3d, issue and
    fallback behavior. Pass the same host into nested group compilers.
- In `src/scene/renderer.ts`:
  - Remove static imports of `projected-plane-pass` and `projected-plane-plan`.
  - Resolve the projected-plane pass and translated plan operations through an
    injected 3D runtime getter. A 2D scene never creates the pass; a 3D item
    requires the getter and keeps current validation and render behavior.
- In `src/scene/scene-runtime-loader.ts`:
  - Extend `SceneRuntime` and `SceneRuntimeLoader` with a shared `load3D()`
    promise, a synchronous `current3D()` accessor and dispose/cancel semantics
    mirroring the existing scene runtime loader.
  - Cache one shared 3D module promise across scenes and containers; keep failed
    loads retryable and let `cancel()` invalidate only its own loader state.
- In `src/scene/use-scene.ts` and `src/scene/continuity.ts`:
  - Handle the pending 3D issue by requesting the shared load, keeping the scene
    in pending state without painting partial pixels, and marking dirty again
    once the module resolves.
  - Report an explicit fallback reason if the 3D chunk load fails.
  - Pass the renderer's 3D getter and compiler host when creating the compilers
    and renderer.
- Add unit tests with stub 2D/3D runtimes for ordered 3D, pending-before-load,
  load-after-request, nested projected groups and renderer without 3D.

## Data structures

- `Scene3DHost { current: Scene3DRuntime | null; request(): void }`.
- `Pending3DIssue = '3D runtime is loading'`.
- `Scene3DRuntimeLoader { load3D(): Promise<Scene3DRuntime>;
  current3D(): Scene3DRuntime | null; status: 'idle' | 'loading' | 'ready' |
  'failed' }`.
- `Renderer3DProvider = () => Pick<Scene3DRuntime, 'createProjectedPlanePass' |
  'translateProjectedPlanePlan'> | null`.

## Verification

Targeted compiler/renderer/loader tests, existing 3D coverage in Chromium and
Playwright WebKit, managed scene regression, `npm test`, `npm run typecheck`,
`npm run lint`, `npm run build` and `node scripts/check-dist.mjs`.

## Dependencies and owner

Wave 2 after Phase 1. Shared-file write scope serializes through one integrator:
`@javascript` owns compiler/use-scene integration and `@typescript` reviews the
runtime types and renderer boundary.
