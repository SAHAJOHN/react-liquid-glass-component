# Plan 09 testing contract

## Static commands

- Targeted Vitest: `npx vitest run src/__tests__/<file>.test.ts`.
- Full suite: `npm test`.
- Types: `npm run typecheck`.
- Lint: `npm run lint`.
- Build: `npm run build`.
- Dist contract: `node scripts/check-dist.mjs`.
- Demo lint: `cd web && yarn lint`.
- Demo build: `cd web && yarn build --webpack`.

## Browser and network probes

- Existing 3D coverage: `cd web && node scripts/verify-3d-coverage.mjs` and the
  Playwright WebKit runner over the same verify function.
- Existing regressions: `verify-css-coverage.mjs` (Chromium and WebKit),
  `verify-container-backdrop.mjs` (Chromium and WebKit) and
  `verify-managed-scene.mjs` (Chromium).
- New lazy probe in `web/scripts/verify-lazy-3d.mjs` (name fixed in Phase 0):
  - Builds splitting-aware browser fixtures with esbuild from local source.
  - Opens a 2D-only managed scene and a 2D-only container snapshot with
    `?glassPerf=1`, collects `performance.getEntriesByType('resource')` and
    browser network events, and asserts no 3D runtime chunk was requested.
  - Adds a 3D-transformed element, waits for ready, and asserts exactly one
    shared 3D chunk request, a pending transition before ready, correct pixels at
    interior/edge/outside probes and no console errors.
  - Mounts two scenes with 3D content and asserts one shared chunk request.
  - Covers a forced loader failure and a retry path with an explicit fallback
    reason and no partial 3D pixels.
  - Repeats the 2D-no-chunk and 3D-shared-chunk checks in Chromium and
    Playwright WebKit.
- Every browser fixture uses fixed viewport, DPR and solid colors. Raw output is
  stored under the session temp directory. Close every agent-browser session.

## Bundle and workload measurements

- `npm run build` then:
  - `node scripts/perf-gate.mjs bundle --baseline 0.6.0 --out <tmp>/bundle.json`.
  - Splitting-aware `LiquidGlass`-only eager measurement using the Plan 06
    method and a baseline `0.6.0` npm pack extraction.
  - Splitting-aware 2D managed scene bundle measurement: bundle the scene entry
    with splitting, sum only statically reachable chunks for a 2D fixture, and
    record the 3D chunk size separately.
  - Browser workload/frame timing for 2D and 3D probes, recorded as report-only.
- Values are report-only. No thresholds or gates are added or restored.

## Per-phase gate

- Static commands pass.
- New pure helpers have unit tests for positive, negative and invalid inputs.
- Compiler/renderer behavior is proven with a real 3D fixture after lazy load and
  with the 3D runtime already present; results match the pre-split output.
- Every browser-visible phase exercises the real fixture and saves evidence
  outside the repository.
- Firefox launch and real iPhone Safari checks are attempted and recorded with
  the exact error when unavailable. Headless evidence never proves thermal
  behavior.
- No commit, push, publish, deploy or version bump occurs until the user orders
  implementation or a later release action.
