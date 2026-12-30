# Phase 1: shared optics coordinator core

[Back to overview](overview.md)

## Goal

Build the pure shared coordinator and renderer ownership core with explicit
pane registration, scheduling and cleanup states.

## Changes

- Add a shared module for document-level standalone optics coordination. Keep
  pure registration, geometry and scheduling helpers separate from WebGL calls
  so tests can run with fake renderers.
- Support one WebGL refraction renderer per document, or the bounded pool from
  Phase 0, with ref-counted acquisition and release.
- Represent each standalone pane as a registration with canvas, source,
  region, options, visibility, revision, dirty flag and presentation state.
- Provide shared frame scheduling that wakes only for dirty/live/visible panes,
  stops when idle or hidden and respects reduced-motion and static markers.
- Keep renderer creation failure, context loss and retry explicit. A pane must
  retain its CSS fallback state until the shared renderer produces a ready
  frame.
- Add unit tests with fake WebGL context and fake canvas surfaces for:
  - one and many pane registrations,
  - ref-count acquisition and last-pane disposal,
  - visibility and live scheduling,
  - invalid registration and duplicate owner cases,
  - context loss, retry and cleanup without stale callbacks.

## Data structures

- `OpticsPaneRegistration { id; canvas; source; region; options; live; visible; dirty; revision }`.
- `StandaloneOpticsCoordinator { acquirePane(input): OpticsPaneRegistration; release(pane): void; requestFrame(): void; dispose(): void }`.
- `OpticsContextStats { contexts; registeredPanes; frames; failures }`.

## Verification

Run targeted coordinator tests, full `npm test`, `npm run typecheck`,
`npm run lint`, `npm run build` and `node scripts/check-dist.mjs`. No DOM or
public component integration yet.

## Dependencies and owner

Wave 1 after Phase 0. Owned by `@typescript` and `@javascript`.
