# Phase 3: container snapshot integration

[Back to overview](overview.md)

## Goal

Make marked generic container snapshots use the same shared 3D runtime loader and
pending contract without loading 3D code for 2D-only containers.

## Changes

- In `src/container-snapshot.ts`:
  - Create the compiler with the shared `Scene3DHost` or an equivalent
    per-entry host backed by the shared loader.
  - Treat the pending 3D issue like the existing loading state: return
    `{ status: 'loading', issues }`, subscribe once to the shared 3D promise and
    mark the entry dirty plus notify subscribers when it resolves or fails.
  - Keep 3D container fixture rendering identical after the chunk resolves and
    keep the existing failure fallback to CSS background painter where possible.
- In `src/container-capture.ts`:
  - Keep the synchronous CSS background painter first-paint path unchanged.
  - Propagate loading status from the snapshot route without marking it
    unsupported, and resample once the shared 3D runtime resolves.
- Add container tests for a 2D-only container with no 3D request, 3D container
  content resolving after load, concurrent container subscribers sharing one load
  and loader rejection reporting a stable unsupported/loading transition.

## Data structures

- `Container3DState { status: 'idle' | 'pending' | 'ready' | 'failed';
  promise: Promise<Scene3DRuntime> | null }`.
- Existing `ContainerSnapshotResult { status; issues }` and
  `ContainerCaptureResult { status; route; issues? }`.

## Verification

Targeted `container-snapshot`, `container-capture` and container backdrop tests;
`verify-container-backdrop.mjs` in Chromium and Playwright WebKit; new lazy
container probe from Phase 0; `npm test`; typecheck, lint, build and dist checks.

## Dependencies and owner

Wave 3 after Phase 2. Owned by `@javascript`; loader contract review from
`@typescript`.
