# Phase 4: lifecycle, failure and reuse

[Back to overview](overview.md)

## Goal

Harden shared loading, retry, cancellation and disposal across concurrent scenes,
containers and nested compilers, and count the new lazy runtime behavior in
bounded optional diagnostics without adding gates.

## Changes

- Add tests for:
  - Two managed scenes requesting 3D at the same time sharing one promise and one
    chunk request.
  - A scene requesting 3D while a container snapshot is loading.
  - Unmount or dispose before the 3D chunk resolves leaving no stale compiler,
    renderer pass, callback or animation frame.
  - Loader rejection followed by a later retry succeeding, with an explicit
    fallback reason on the first attempt.
  - Nested projected group compilers inheriting the host and disposing cleanly.
  - A forced 3D candidate that later proves flat only loading the chunk once and
    producing no behavior change.
- Add bounded optional diagnostic counters for 3D runtime load requests, ready
  and failures under the existing `?glassPerf=1` report only if they can reuse
  the existing diagnostics shape without leaking DOM data. Counters stay
  report-only with no threshold.
- Review the diff for duplicate import boundaries, dead re-exports and any
  accidental 3D dependency back in the 2D chunk; keep the detector conservative
  and documented.

## Data structures

- `Scene3DLoadCounters { requests; ready; failed; pendingFrames }` in the
  optional performance report when enabled.
- Loader state remains `'idle' | 'loading' | 'ready' | 'failed'`.

## Verification

Targeted lifecycle tests with fake timers and mocked chunk promises, full root
suite, `npm run typecheck`, `npm run lint`, browser probes in Chromium and
WebKit, and a chunk-graph inspection confirming no 3D import reaches the 2D-only
reachable chunk set.

## Dependencies and owner

Wave 4 after Phases 2 and 3. `@javascript` owns lifecycle implementation;
`@codereview` audits failure/cancel paths and the chunk graph.
