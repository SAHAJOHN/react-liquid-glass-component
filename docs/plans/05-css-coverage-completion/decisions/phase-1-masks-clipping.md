# Phase 1 masks and clip paths

Date: 2026-12-29

## Implemented

- `src/scene/mask-layers.ts` parses 1+ linear, radial, conic and repeating gradient mask layers with size, position, repeat, alpha or luminance mode and add/subtract/intersect/exclude composites. It uses `paintGradient`, enforces 4096 side and 2,000,000 pixel limits, and rejects URL masks and unsupported syntax without partial output.
- `src/scene/clip-shapes.ts` adds bounded `path()` parsing, `rect()`/`xywh()`, `calc()/min()/max()/clamp()` length resolution, per-corner inset round radii, `ClipPathPlan` and `paintClipPathPlan`, while preserving existing basic clip APIs.

## Verification

`npx vitest run src/__tests__/scene-mask-layers.test.ts src/__tests__/scene-clip-shapes.test.ts` passed 2 files and 37 tests.

Remaining syntax limits: URL/var/currentColor masks, non-border-box mask origin or clip, `space`/`round` repeats, four-value positions, mismatched list lengths, complex path syntax, unit types outside px/% and `var()` lengths keep fallback. Compiler wiring is phase 6; real browser pixel probes are phase 6 and phase 12.
