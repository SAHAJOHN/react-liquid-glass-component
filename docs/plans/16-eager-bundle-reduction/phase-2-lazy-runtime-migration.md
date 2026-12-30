# Phase 2: lazy media-optics runtime and LiquidGlass migration

[Back to overview](overview.md)

## Goal

Move standalone WebGL refraction, container background paint and lazy container
capture helpers behind the shared lazy runtime while preserving first paint and
all standalone behavior.

## Changes

- Split the modules selected in Phase 0 out of the eager `LiquidGlass` graph,
  likely `webgl-refraction`, `container-backdrop`, media-optics effect helpers
  and lazy container capture entry behind a browser-only dynamic import.
- Update `LiquidGlass.tsx` and `src/media-optics.ts` to use the Phase 1 loader.
  Keep the synchronous CSS fallback and SVG path live while the chunk loads.
- Preserve pending, failure, cancel and retry behavior. No partial canvas or
  blank pane on failure; marked media and container fallbacks stay available.
- Preserve the current CSS stylesheet inlining and DOM output so tests and SSR
  markup stay compatible.
- Verify ESM lazy chunk output and CJS single-file contract with
  `node scripts/check-dist.mjs`; update `measure-lazy-split.mjs` if the new
  measurement entries belong there.
- Add integration tests for Chrome SVG path not requesting runtime and
  WebKit/Firefox marked paths requesting shared runtime once.

## Data structures

- Reuse `MediaOpticsOptions`, `BackdropSource` and `ContainerCapture`.
- `LazyStandaloneRuntime { load(): Promise<StandaloneOpticsRuntime> }`.
- `StandaloneOpticsRuntime { createRefraction(...); createContainerPainter(...); loadContainerCapture(...) }`.

## Verification

Run targeted React/media tests, full root checks, dist contract, `npm pack
--dry-run` and a bundle measurement comparison. Confirm no eager import of the
runtime module in ESM output. No commit or publish.

## Dependencies and owner

Wave 2 after Phase 1. Owned by `@frontend-nextjs` and `@javascript`.
