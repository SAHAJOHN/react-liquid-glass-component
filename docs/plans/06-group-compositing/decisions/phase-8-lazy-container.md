# Phase 8: Lazy container snapshot loading

Date: 2026-12-29
Status: implemented. One existing test file needs an async adaptation by the integrator.

## Summary

`src/media-optics.ts` no longer statically imports `createContainerCapture`.
The value import became a type-only import. The container capture module now loads
through a dynamic import inside the media optics effect. The import runs only when
the backdrop source is a marked generic container. Direct image, video and canvas
optics keep their initial synchronous behavior. Public exports did not change.
`src/LiquidGlass.tsx` did not need a change. The hook returns the same ready boolean.

## Lazy lifecycle

The exported `LazyContainerCapture` interface carries a status of `idle`,
`loading`, `ready` or `unsupported`, an optional capture, and a `dispose` method.

The effect keeps the existing `capture` variable as the current capture source.
Every existing reader (`drawNow`, `scheduleDraw`, the live loop guards and the
cleanup) reads that variable, so no call site changed its meaning.

The lifecycle works as follows:

- For `media.kind === 'element'`, the effect first creates the synchronous CSS
  background painter from `container-backdrop`. That module has no scene imports.
  The first draw can therefore paint a simple container background in the same
  frame as before. The effect then starts the dynamic import and marks the lazy
  capture as `loading`.
- While the import is in flight, `drawNow` uses the painter when no capture exists
  yet. The painter paints only the container own background. Unsupported
  backgrounds report not drawn, exactly as before.
- When the import resolves, the effect checks the disposed flag and a generation
  counter. A stale resolution creates nothing. A fresh resolution creates the
  capture, disposes the synchronous painter, stores the capture, marks the status
  as `ready`, and runs the existing container update path. The update path
  schedules a draw and starts the live element loop when the capture reports live
  content.
- The per-capture update callback checks capture identity. An update from a
  disposed or replaced capture returns early. The existing disposed check in the
  shared update handler stays in place.
- When the import rejects, the effect marks the status as `unsupported`, deletes
  any capture reference, and schedules a draw. The synchronous painter stays
  active for the life of the effect. The rejection handler consumes the error.
  No console output is added.
- Cleanup sets the disposed flag and calls the lazy dispose method. Dispose bumps
  the generation, disposes the capture and the painter, and clears references.
  A late import resolution after cleanup does nothing. Repeated mounts run the
  same path again and the bundler chunk is already cached by the runtime.

Server rendering stays safe. No dynamic import runs at module scope or during
render. The import call sits inside the browser effect.

## tsup decision

`tsup.config.ts` did not change. The existing config already emits split ESM
chunks for dynamic imports, as the WebGPU renderer chunk proves. The build now
emits `dist/container-capture-ICXS5Q5S.js` at 18.22 KB raw. The entry references
that chunk only through a dynamic import of the container chunk. No other dist
file references the chunk. The CJS entry stays a single `dist/index.cjs` file and
`scripts/check-dist.mjs` passes. Phase 9 does not need to serialize behind a
tsup change from this phase.

## Bundle measurement

Report-only numbers. No threshold applies.

Command:

```text
npm run build
node scripts/check-dist.mjs
node scripts/perf-gate.mjs bundle --baseline 0.6.0 --out <session tmp>/plan06/phase8-bundle.json
```

Exact output:

```text
OK 4 entries expose "use client" and expected exports
baseline 0.6.0 ESM gzip total 189467
current          ESM gzip total 195670
dist delta 3.27% (reported, not gated)
consumer LiquidGlass+LiquidGlassScene+ScrollEdge gzip baseline=187026 current=190427 delta=1.82% (reported)
```

The container chunk in the current dist measures 18,655 raw bytes and 6,385 gzip
bytes. The perf-gate consumer bundle builds one file without code splitting, so
the bundler inlines dynamic chunks back into the measured output. That method
cannot credit lazy loading. The working tree also contains concurrent phase work
from other agents at measurement time. The current dist therefore includes more
than Phase 8 code. A supplementary splitting-aware measurement was run outside
the repository. It bundles only `LiquidGlass` with code splitting on and sums the
statically reachable output files. Baseline eager gzip was 177,085 bytes from 2
files. Current eager gzip was 49,378 bytes from 5 files. The delta is -72.12
percent. That figure is cumulative for the shared tree. Phase 9 work landed in
the same tree during this phase and also moved scene code behind dynamic imports.
The Phase 8 structural contribution is the container chunk reachability change
recorded above. Phase 9 owns the rest of the eager reduction.

## Tests

New file `src/__tests__/media-optics-lazy-container.test.tsx` adds seven tests:

- CSS painter fallback when the chunk import rejects. This test runs first in
  the file because the mock module factory executes on first load.
- Capture creation only after the dynamic import resolves.
- Live loop start after the lazy capture resolves.
- Synchronous CSS background paint while the import is pending.
- No capture creation when unmounted before the import resolves.
- Disposal after resolve and stale update rejection.
- Fresh create and dispose across repeated mounts.

Commands run:

```text
npx vitest run src/__tests__/media-optics-lazy-container.test.tsx
  7 passed

npx vitest run src/__tests__/media-optics-lazy-container.test.tsx src/__tests__/media-optics.test.tsx src/__tests__/media-optics-container.test.tsx src/__tests__/media-optics-live.test.tsx src/__tests__/container-capture.test.ts src/__tests__/container-backdrop.test.ts src/__tests__/container-snapshot.test.ts src/__tests__/container-bounds.test.ts
  Test Files  1 failed | 7 passed (8)
  Tests  4 failed | 66 passed (70)

npx tsc --noEmit
  exit 0, zero errors

npx eslint src/media-optics.ts src/__tests__/media-optics-lazy-container.test.tsx
  exit 0, no findings
```

The four failures sit in the existing `media-optics-container.test.tsx`. Each one
asserts capture calls synchronously after `renderHook`. A dynamic import resolves
in a microtask, so those assertions run before any capture exists. The failures
are at the synchronous assertions after mount and after a scheduled draw. The
phase scope forbid rewriting existing tests. The integrator should make those
four tests async and flush microtasks after mount. The new lazy test file covers
the same live loop, disposal and repeated mount behaviors in async form.

## Browser check

`web/scripts/verify-container-backdrop.mjs` bundles the current source with
esbuild and drives Chromium through agent-browser. It passed with 32 checks.
The script checks snapshot routing, the CSS background fast path, unsupported
fallback, live child refresh and static freeze behavior. The script closed its
browser session. A session list check afterwards reported no active sessions.
Playwright WebKit was not run in this phase. The script boundary covers the
capture module directly and does not exercise the lazy hook path in a browser.
The hook path is covered by the Vitest suite above.

## Risks and follow-up

- The integrator must adapt the four synchronous tests in
  `media-optics-container.test.tsx` to async flushing.
- A simple container now paints its CSS background synchronously and repaints
  through the capture after the chunk resolves. Steady state pixels are the same.
  The first frame for a complex container can show the background only painter
  result until the capture draw replaces it.
- CJS consumers load the capture code with the entry because CJS output does not
  split. The package main entry keeps working. ESM consumers get the deferred
  chunk.
