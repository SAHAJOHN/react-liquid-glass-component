# Phase 6: Shared snapshots and performance

[Back to overview](overview.md)

## Goal

Share snapshot compilation for multiple standalone panes over one marked container and
verify the capture path stays within a measured budget.

## Changes

- Add a container snapshot store keyed by the marked container element. One compile and
  raster per revision feeds all subscribed panes. Each pane keeps its own media optics
  renderer and sample region, and the entry is disposed when the last pane unsubscribes.
- Route invalidation through the shared entry so one mutation causes one recompile and a
  fan-out draw for subscribers. Preserve per-pane route selection and fallback when a
  pane's region is outside a shared snapshot budget.
- Add tests for two panes sharing one compile, revision fan-out, unsubscribe cleanup,
  route changes and disposal with pending animations.
- Measure compile count, frame work, idle rAF and bundle size against `0.5.0`. Record
  measurements and any optimization choices in
  `docs/plans/03-generic-container/decisions/phase-6-performance.md`. Do not change perf
  gate rules to hide a regression.

## Data structures

- `ContainerSnapshotStore` keyed by `Element` with `subscribe(element, options, listener)`
  and `dispose()`.
- `ContainerSnapshotEntry { element; revision; snapshot; subscribers; watches }`.
- `ContainerSnapshotSubscriber { region; listener; dispose() }`.

## Verification

Static checks: run targeted store, snapshot and media optics tests, `npm test`,
`npm run typecheck`, `npm run lint`, `npm run build` and `node scripts/check-dist.mjs`.

Runtime checks: place two panes over one complex marked container in the lab fixture
during the phase or a temp page. Confirm one compile per mutation through an internal
counter or script diagnostic, both panes update, and disposal stops observers and loops.
Run `node scripts/perf-gate.mjs bundle --baseline 0.5.0` and record the bundle delta.
Compare against a recorded 0.5.0 browser run when making any performance claim. Close
every agent-browser session.

## Dependencies and owner

Depends on phase 5. Suggested owners are @javascript for the shared store and
@frontend-architect-nextjs for the multi-pane and lifecycle design. This runs in wave 6.
Shared files are a new snapshot store module, `src/container-capture.ts`,
`src/media-optics.ts` and targeted tests.
