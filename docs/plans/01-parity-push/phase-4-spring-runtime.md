# Phase 4: Spring runtime

[Back to overview](overview.md)

## Goal

Package the demo spring integrator and rAF hook once, with stable callbacks, elapsed-time stepping and reduced-motion snap.

## Changes

- `src/segments/spring.ts` (new): pure integrator and presets.
- `src/segments/use-spring.ts` (new): React hook.
- `src/__tests__/segments-spring.test.ts` (new).

## Data structures

- `SpringConfig { response: number; dampingRatio: number }`
- `SpringState { value: number; velocity: number }`
- `stepSpring(state: SpringState, target: number, dtSeconds: number, config: SpringConfig): SpringState`
- `SPRING_PRESETS`: scrub (0.15, 1), settle (0.5, 1), idle (0.4, 0.85), liftOn (0.23, 0.55), liftOff (0.5, 0.7), taken from the demo hooks (`web/components/navbar.tsx:414-420`, `web/components/showcase/canvas-showcase.tsx:884-895`).
- `useSpring({ target, config, initial, onValue?, refOnly? }) => number`. Callbacks are read from a ref so changing a callback does not restart the animation. The hook owns no selection or settling phase state.

## Verification

Static: `npx vitest run src/__tests__/segments-spring.test.ts`, `npm run typecheck`, `npm run lint`.

Test groups (five): integration converges and stops at epsilon; retarget mid-flight keeps velocity; variable dt matches small substeps within tolerance; reduced-motion preference snaps and calls `onValue`; unmount cancels rAF and `refOnly` skips React state updates.

Runtime proof lands in phases 8, 9 and 10.

## Dependencies and owner

None. Suggested owner: @javascript. Runs in parallel with phases 0, 1, 2, 3, 7 and 11.
