# Phase 1: standalone optics detector and loader

[Back to overview](overview.md)

## Goal

Create the eager detector and shared loader state for standalone media optics
without importing the WebGL and container runtime modules.

## Changes

- Add a small pure module that determines whether a standalone pane needs the
  media-optics runtime from browser engine classification, marked source kind
  and source props, with no DOM reads beyond values already passed to it.
- Add a shared standalone loader with a single in-flight promise, `load`,
  `current`, `cancel`, failure reason and retry semantics. Keep it separate
  from the managed scene loader so scene runtime code stays out of the
  standalone entry.
- Define explicit states for idle, loading, ready and failed. Failed or
  cancelled loads emit no runtime reference and keep CSS fallback active.
- Keep the existing `detectStandaloneEngine` behavior and tests compatible.
- Add pure and React lifecycle tests for shared loads, retry, cancel,
  duplicate requests, SSR first render and unmount before resolution.

## Data structures

- `StandaloneOpticsNeed { engine; sourceKind; requiresRuntime }`.
- `StandaloneOpticsLoader { load(): Promise<StandaloneOpticsRuntime>; current(): StandaloneOpticsRuntime | null; cancel(): void; status(): 'idle' | 'loading' | 'ready' | 'failed' }`.
- `StandaloneOpticsRuntime` is a typed namespace of renderer helpers loaded
  from the lazy runtime module.

## Verification

Run targeted detector/loader tests, full `npm test`, `npm run typecheck`,
`npm run lint`, `npm run build` and `node scripts/check-dist.mjs`. Confirm no
runtime module import exists in the eager entry graph.

## Dependencies and owner

Wave 1 after Phase 0. Owned by `@typescript` and `@javascript`.
