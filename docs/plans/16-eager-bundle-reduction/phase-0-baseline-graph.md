# Phase 0: baseline graph and target split

[Back to overview](overview.md)

## Goal

Record the standalone eager module graph and choose the exact lazy runtime
boundary before moving source files.

## Changes

- Extend the splitting-aware measurement or add a temporary analysis script
  outside production source to list modules statically reachable from
  `src/index.ts` exports of `LiquidGlass`, with gzip sizes.
- Identify which eager modules belong to SVG filter rendering and which belong
  only to media optics or container fallback paint.
- Verify how `tsup` currently splits ESM and CJS entries and what
  `node scripts/check-dist.mjs` guarantees for both.
- Prototype a lazy import boundary in a temporary fixture or throwaway entry to
  confirm the new chunk shape and async fallback timing.
- Write `decisions/phase-0-graph.md` with the chosen runtime modules, expected
  eager reduction and any modules that must remain eager for SSR or SVG path.
- No production source edits in this phase.

## Data structures

- `StandaloneEagerModule { path; gzipBytes; reason; targetChunk }`.
- `StandaloneSplitDecision { eagerModules; runtimeModules; expectedRequests; reasons; rejectedReasons }`.

## Verification

Run current `npm test`, `npm run build`, `node scripts/check-dist.mjs`,
`node scripts/measure-lazy-split.mjs` and
`node scripts/perf-gate.mjs bundle --baseline 0.6.0`. Save outputs outside the
repository. No threshold or gate is added.

## Dependencies and owner

Wave 0. Owned by `@research` and `@typescript`. Depends on Plan 10 measurement
tooling.
