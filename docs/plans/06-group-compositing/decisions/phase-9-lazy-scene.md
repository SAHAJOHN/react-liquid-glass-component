# Phase 9 decision: lazy scene runtime loading

Date: 2026-12-29
Scope: `src/scene/scene-runtime-loader.ts` (new), `src/scene/use-scene.ts`,
`src/LiquidGlassScene.tsx` (unchanged — no edit needed), new tests, and minimal
`await` adaptations in existing scene tests. No public export, SSR markup, or
status-contract changes. Zero runtime dependencies added.

## Runtime lifecycle

- `createSceneRuntimeLoader()` returns `{ load(), cancel(), status }` with
  `status: 'idle' | 'loading' | 'ready' | 'failed'`, plus
  `SceneRuntime { createSceneCompiler, createSceneRenderer, dispose() }`.
- `load()` starts one shared dynamic import of `./dom-scene` and `./renderer`
  (`Promise.all([import('./dom-scene'), import('./renderer')])`), caches the
  resolved runtime per loader, and returns the same pending promise to
  concurrent callers. A rejected chunk load clears the shared module promise
  so a later mount can retry; the loader reports `failed` and the promise
  rejects.
- `cancel()` bumps a generation token, drops the pending/cached runtime, calls
  `dispose()` on a cached runtime, and resets `status` to `idle`. An in-flight
  import still settles for its original caller, but a stale generation never
  caches, never reports `ready`, and cannot attach to a remounted effect.
- Runtime `dispose()` only drops that loader's module-namespace references.
  Chunk modules hold no per-instance state beyond their factory functions, so
  other loaders keep reusing the loaded chunks. Factory wrappers read through
  the module namespace on every call and throw (compiler) after dispose.
- `useScene` creates one loader per effect run. The effect installs
  `invalidate`/`repaint`/`refresh` synchronously as before; `refresh` returns
  `false` while the runtime is pending because there is no compiled scene.
  On resolution it creates the renderer (including the attached-panes and
  native-foreground accelerated variants via the existing `makeRenderer`),
  the compiler, and the optional viewport compiler, then marks dirty.
  Cleanup cancels the loader and disposes runtime, renderer, and compilers.
- Frames that fire before the runtime resolves return early without reporting
  a status and without losing the dirty flag; the resolution handler
  re-dirties and schedules the first real frame, preserving the existing
  ready/pending/fallback reporting from that frame onward.
- A rejected runtime import reports the same fallback used when the renderer
  is unavailable (`WebGL could not render this scene. Check media CORS and
  device support.`) and never throws out of the effect. Native HTML stays
  visible, matching the existing unavailable-renderer path.

## Unchanged behavior

- Hook/context shape for `LiquidGlass`, `SegmentedControl`, and `TabBar` is
  unchanged; `LiquidGlassScene.tsx` needed no edit.
- SSR markup is unchanged: the loader only runs inside the client effect.
  Verified by rendering the built CJS bundle with `renderToString` (scene
  root and canvas present, exports intact).
- Fast pane and fast clip paths run on the loaded runtime exactly as before;
  `refresh` is a no-op returning `false` until the first compile exists.
- Live media, scroll, visibility, intersection (pane observers), pointer and
  visual-viewport handling all keep their existing wiring; they operated on
  `markDirty`/`start` before and still do.

## Existing test adaptation (no assertion weakened)

The scene tests drive frames through a stubbed `requestAnimationFrame` and
assert synchronously after `render()`. With a lazy runtime, the first frame
can only run after the import promise settles, so `tick()` helpers in 11 test
files became async: they flush microtasks (50 `await Promise.resolve()` turns
inside `act`, which also works under the fake timers used by
`glass-only-presentation`) before running the queued RAF callbacks, and call
sites/fixtures await them. Every assertion is unchanged; the only other edit
was one `expect(() => tick()).not.toThrow()` becoming
`await expect(tick()).resolves.toBeUndefined()`.

Files adapted: `LiquidGlassScene.test.tsx`,
`scene-fast-path-integration.test.tsx`, `scene-animation-scheduler.test.tsx`,
`scene-contained-canvas.test.tsx`, `scene-backdrop-recovery.test.tsx`,
`a11y-media.test.ts`, `glass-only-presentation.test.tsx`,
`scene-ancestor-animation.test.tsx`,
`scene-individual-translate-anchor.test.tsx`,
`scene-native-foreground.test.tsx`, `scene-static-media.test.ts`.

## Bundle measurement (report-only, no threshold)

Measured with `node scripts/perf-gate.mjs bundle --baseline 0.6.0` after
`npm run build` (report saved outside the repo). Note this build also contains
the concurrent phase 8 `container-capture` chunk, so deltas are not phase 9
in isolation.

- Total dist ESM gzip: 189,467 (0.6.0) -> 194,152 (+2.47%).
- Core entry `index.js` gzip: 164,132 -> 31,149. The compiler and renderer now
  live in lazy chunks loaded only when a managed scene mounts in the browser
  (`dom-scene-*.js`, `renderer-*.js`, plus shared chunks), visible as dynamic
  `import()` calls in the built entry.
- Consumer metric (LiquidGlass + LiquidGlassScene + ScrollEdge, following
  import edges including dynamic ones): 187,026 -> 188,826 (+0.96%).

## Verification

- New loader tests: `scene-runtime-loader.test.ts` — 8 passed (status
  transitions, shared pending load, cancel-before-resolve, cancel-after-ready
  dispose, failed status + retry, independent instances, real default import).
- New hook tests: `use-scene-lazy-runtime.test.tsx` — 5 passed (ready only
  after resolve, unmount-before-resolve creates nothing, repeated mounts
  dispose per mount, refresh false pre-load then fast-pane patch post-ready,
  import rejection reports fallback without throwing).
- Targeted existing files: `LiquidGlassScene` (17),
  `scene-fast-path-integration` (5), `scene-animation-scheduler` (1),
  `scene-contained-canvas` (4), `scene-backdrop-recovery` (3) — all passed in
  the combined 7-file run (43 tests) and individually after adaptation.
- The other scene-rendering files listed above also passed after adaptation
  (60 tests across 6 files); `LiquidGlass`, `plain-css-compat`,
  `scene-stable-props`, and `scene-scroll-reuse-scheduler` passed unchanged.
- `npx tsc --noEmit`: clean (0 errors) at measurement time.
- ESLint on new/changed source files: 0 errors; 4 warnings in
  `scene-runtime-loader.ts` for the `import()` type annotations mandated by
  the phase design (`@typescript-eslint/consistent-type-imports`).
- `npm run build` succeeded; `node scripts/check-dist.mjs` passed
  (`OK 4 entries expose "use client" and expected exports`). Built CJS and
  ESM entry smoke checks + `renderToString` SSR check passed.

## Browser checks

Skipped for this phase: `web/package.json` pins the published npm `0.6.0`
release, so the demo app cannot exercise this source without a local
`file:` build. Phase 10 runs the Chromium/WebKit matrix after the local build
exists. No browser result is claimed here.
