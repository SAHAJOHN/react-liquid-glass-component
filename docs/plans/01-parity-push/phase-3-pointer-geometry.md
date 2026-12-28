# Phase 3: Pointer geometry core

[Back to overview](overview.md)

## Goal

Share pure pointer-to-slot and pointer-to-ratio math with rubber-band edges, preserving the demo feel.

## Changes

- `src/segments/pointer.ts` (new): geometry types and pure helpers.
- `src/__tests__/segments-pointer.test.ts` (new).

## Data structures

- `PointerTrack { left: number; width: number; count: number; paddingPx?: number }`. Padding is inside the track like the bottom tab bar's 4 px; the segmented control uses 0.
- `RubberBand { maxPx: number; factor: number }`, defaults 12 and 0.55 from the demo (`web/components/navbar.tsx:450-460`, `web/components/showcase/canvas-showcase.tsx:936-945`).
- `nearestSlotIndex(x: number, track: PointerTrack): number` returns the slot under the pointer, clamped to 0..count-1.
- `scrubRatio(x: number, track: PointerTrack, rubberBand?: RubberBand): number` returns percent where slot 0 center is 0 and the last slot center is `(count - 1) * 100`, matching the hooks' transform units. The pointer center clamps to the item centers inside the track and rubber-bands past the ends.

## Verification

Static: `npx vitest run src/__tests__/segments-pointer.test.ts`, `npm run typecheck`, `npm run lint`.

Test groups (five): nearest slot at boundaries and outside the track; scrub ratio at slot centers; pointer clamped inside the first and last slot; rubber-band overflow monotonic and bounded by `maxPx` at both ends; padding shifts geometry.

Runtime proof lands in phases 8, 9 and 10.

## Dependencies and owner

None. Suggested owner: @javascript. Runs in parallel with phases 0, 1, 2, 4, 7 and 11.
