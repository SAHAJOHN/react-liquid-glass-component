# Phase 2: Segment selection core

[Back to overview](overview.md)

## Goal

Share one set of pure rules for value to index mapping and keyboard navigation between `SegmentedControl` and `TabBar`.

## Changes

- `src/segments/selection.ts` (new): selection types and pure helpers.
- `src/__tests__/segments-selection.test.ts` (new).

## Data structures

- `SegmentOrientation = 'horizontal' | 'vertical'`
- `SegmentDirection = 'ltr' | 'rtl'`
- `NavigationKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Home' | 'End'`
- `indexOfValue(values: readonly string[], value: string | null | undefined): number` returns -1 for null, absent or unmatched values.
- `indexForKey(key: string, state: { index: number; count: number; orientation: SegmentOrientation; direction: SegmentDirection }): number | null` returns the next index or null for a non-navigation key or an empty list.

Rules fixed here: wrapping arrows like the demo, Home is 0, End is count - 1, horizontal arrows flip under RTL, vertical arrows ignore direction.

## Verification

Static: `npx vitest run src/__tests__/segments-selection.test.ts`, then `npm run typecheck`, `npm run lint`.

Test groups (five): value mapping including null and unmatched; forward and backward arrow wrap; Home and End with one and many items; RTL flips horizontal arrows only; vertical arrows and non-navigation keys return null.

Runtime proof lands in phases 8 and 9.

## Dependencies and owner

None. Suggested owner: @typescript. Runs in parallel with phases 0, 1, 3, 4, 7 and 11.
