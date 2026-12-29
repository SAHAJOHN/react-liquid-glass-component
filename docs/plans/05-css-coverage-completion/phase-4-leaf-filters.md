# Phase 4: Leaf element filters

[Back to overview](overview.md)

## Goal

Generalize the proven image filter path to bounded leaf element sprites without changing compiler integration yet.

## Changes

- Refactor `src/scene/image-filter.ts` to expose a generic bounded canvas filter application while preserving the exact `brightness(0) invert(1)` source-in path and the Canvas 2D capability probe.
- Add `src/scene/element-filter.ts` to normalize supported filter functions for a leaf source bitmap, check bounds and report whether the browser Canvas 2D filter changes pixels. Keep `drop-shadow`, `blur` beyond the existing isolated paths and unknown functions on fallback.
- Add unit tests for normalization, capability probing, fallback and allocation limits. Add temporary Chromium and WebKit pixel probes that confirm Chromium changes pixels and WebKit reports the documented fallback.

## Data structures

- `ElementFilterPlan { functions; filterString; supportsCanvasFilter; status: 'ready' | 'unsupported' }`.
- `SupportedFilterFunction { kind: 'brightness' | 'contrast' | 'saturate' | 'grayscale' | 'sepia' | 'invert' | 'hue-rotate'; amount: number }`.

## Verification

Static checks: targeted Vitest files, `npm run typecheck`, `npm run lint` and `npm test`.

Runtime checks: probe grayscale, contrast and hue-rotate output on a leaf sprite in Chromium. Probe the capability check in Playwright WebKit and confirm it returns fallback instead of unchanged pixels. Save artifacts in the session temp directory.

## Dependencies and owner

Starts wave 1 after phase 0. `image-filter.ts` and the new helper are disjoint from other wave 1 files. Suggested owners are @javascript for filter math and canvas work and @typescript for plan types and tests.
