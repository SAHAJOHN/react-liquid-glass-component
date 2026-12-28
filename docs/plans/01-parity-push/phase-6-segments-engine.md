# Phase 6: Shared segments engine

[Back to overview](overview.md)

## Goal

Build one shared React hook that drives selection, springs and pointer gestures for both `SegmentedControl` and `TabBar`.

## Changes

- `src/segments/use-segments.ts` (new): shared engine hook.
- `src/__tests__/use-segments.test.tsx` (new).

## Data structures

- `UseSegmentsOptions { values: readonly string[]; value?: string | null; defaultValue?: string | null; onValueChange?: (value: string) => void; orientation?: SegmentOrientation; direction?: SegmentDirection; onSample?: (sample: ScrubSample) => void }`
- `UseSegmentsResult { index: number; selectedValue: string | null; select(index: number, reason: 'click' | 'keyboard'): void; handlers: { onPointerDown; onPointerMove; onPointerUp; onPointerCancel }; onKeyDown: KeyboardEventHandler }`
- Behavior: uncontrolled state uses `defaultValue`, controlled `value` wins, `onValueChange` fires only when the value changes. Pointer press starts lift with a 235 ms minimum hold, movement past 8 px starts scrubbing with the rubber-band ratio from phase 3, pointerup commits the nearest slot, pointercancel restores the previous value, non-primary mouse buttons are ignored. Reduced motion snaps through the spring hook. Application of `ScrubSample` follows the phase 5 decision.

## Verification

Static: `npx vitest run src/__tests__/use-segments.test.tsx`, `npm run typecheck`, `npm run lint`.

Test groups (five): uncontrolled selection and callback; controlled value ignores internal changes; press lifts then pointerup commits nearest slot after the minimum hold; pointercancel and sub-threshold movement do not commit; keyboard navigation selects and moves focus target through the selection math.

Runtime proof lands in phases 8, 9 and 10.

## Dependencies and owner

Depends on phases 2, 3, 4 and 5. Suggested owner: @typescript with @javascript. Runs in wave 3.
