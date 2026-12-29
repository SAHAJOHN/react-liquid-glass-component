# Phase 1: Mask layers and advanced clip paths

[Back to overview](overview.md)

## Goal

Provide pure planning and rasterization helpers for multi-layer gradient masks and bounded advanced `clip-path` shapes.

## Changes

- Add `src/scene/mask-layers.ts` to parse mask layer lists, mask size, position, repeat, alpha or luminance mode for gradients and add, subtract, intersect and exclude composite operations. Rasterize each layer with `paintGradient`, composite on one bounded canvas, and reject URL masks or syntax outside the supported parser.
- Extend `src/scene/clip-shapes.ts` with a bounded `path()` grammar, `rect()` and `xywh()` shapes, length resolution for `calc()`, `min()`, `max()` and `clamp()`, and per-corner `inset(... round ...)` radii. Keep the existing inset, circle, ellipse, polygon and legacy rect outputs compatible.
- Add unit tests for positive, negative and boundary cases. Add temporary pixel probes saved outside the repository to check layer compositing and path clipping in Chromium and WebKit.

## Data structures

- `MaskLayerPlan { layers: MaskLayer[]; width; height; ratio; status: 'ready' | 'unsupported' }`.
- `MaskLayer { image; mode: 'alpha' | 'luminance'; position; size; repeat; composite }`.
- `ClipPathPlan { kind; rect?; radius?; points?; path?; status: 'ready' | 'unsupported' }`.

## Verification

Static checks: targeted Vitest files, `npm run typecheck`, `npm run lint` and `npm test`.

Runtime checks: probe multi-layer intersect, subtract and luminance masks and a `path()` clip at inside and outside pixels in Chromium and Playwright WebKit. Confirm unsupported syntax returns `unsupported` without painting a partial mask. Save artifacts in the session temp directory.

## Dependencies and owner

Starts wave 1 after phase 0. Helper files are disjoint from the other wave 1 phases. Suggested owners are @javascript for parsers and canvas compositing and @typescript for plan unions and tests.
