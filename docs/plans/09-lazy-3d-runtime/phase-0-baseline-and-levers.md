# Phase 0: baseline and measurement lever

[Back to overview](overview.md)

## Goal

Record the exact 2D-only scene and container chunk payload before any split and
provide a deterministic lever that fails while 3D modules are still reachable
from a 2D-only runtime.

## Changes

- Add a browser probe script under `web/scripts/` that bundles the local runtime
  with splitting, serves/opens fixture pages, and records resource requests plus
  rendered pixels for 2D-only and 3D cases.
- Add a splitting-aware measurement for a 2D managed scene bundle and record the
  3D chunk bytes separately from the 2D reachable bytes. Reuse
  `scripts/perf-gate.mjs` for the existing raw/consumer/eager numbers.
- Record baseline counts, chunk names/sizes and the current 2D scene requesting
  the shared scene chunk containing 3D helpers in
  `docs/plans/09-lazy-3d-runtime/decisions/phase-0-baseline.md`.

## Data structures

- `LazyRuntimeProbeResult { engine; scenario; resources: string[]; chunks: string[];
  checks: number; pixels?: Record<string, number[]> }`.
- `BundleSplitRecord { entry; reachableChunks; reachableGzip; allChunks; totalGzip;
  threeDChunkGzip }`.

## Verification

Run the new probe in Chromium and Playwright WebKit against the unmodified
workspace and record its expected baseline failure (2D fixture requests the 3D
chunk). Run `npm run build` and `scripts/perf-gate.mjs bundle --baseline 0.6.0`.

## Dependencies and owner

Wave 0. Owned by `@comprehensive-script` and `@research`; no shared source edits.
