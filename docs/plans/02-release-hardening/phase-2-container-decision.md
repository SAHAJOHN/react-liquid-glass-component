# Phase 2: Standalone container backdrop decision

[Back to overview](overview.md)

## Goal

Decide the smallest safe way to support a generic marked container background behind standalone glass on WebKit and Firefox without requiring `LiquidGlassScene` and without reintroducing full-page DOM capture.

## Context

`resolveBackdropSource` already returns `{ kind: 'element' }` for a marked generic container, but `LiquidGlass` falls back to CSS frost and rim because media optics only handles `img`, `video` and `canvas`. Arbitrary DOM refraction already works inside `LiquidGlassScene`. A standalone container path must not duplicate the whole scene compiler by accident.

## Changes

- Prototype two or three bounded candidates in a throwaway branch or local lab case, not merged into `src`:
  - **A. CSS background sampling.** Render supported computed container background layers (solid color, CSS image URL, simple gradients) into the media optics source canvas, refreshed on load, resize, scroll and visibility changes.
  - **B. Mirrored filtered DOM layer.** Duplicate or filter the container DOM with CSS/SVG only, clipped by the pane shape. Record duplicate ID, accessibility, scroll synchronization, cross-origin and performance problems.
  - **C. Reuse the scene snapshot compiler for one marked region.** Evaluate whether an offscreen compile of the container bounds can be isolated cleanly without a scene wrapper, and measure compile cost and fallback behavior.
  - **D. Scene delegation only.** Keep standalone generic containers on CSS fallback and document that arbitrary DOM needs `LiquidGlassScene`.
- Define the chosen API contract, supported background subset, unsupported features and fallback behavior. Record measurements, screenshots and the decision in `docs/plans/02-release-hardening/decisions/phase-2-container.md`.
- Do not add runtime dependencies. Any prototype code is removed before the phase ends.
- If the chosen path is D, write the exact documentation contract for phase 3 and phase 8 and skip implementation changes in phase 3 except tests and docs.

## Data structures

- `ContainerBackdropPlan` decision record with chosen mode, supported layers, update triggers, limitations and rejected modes.

## Verification

Runtime prototypes in Chromium and WebKit, with Firefox if available: compare refracted output, console errors, resize and scroll refresh, and idle behavior. Capture evidence in the session temp directory. Close every browser session.

Static: if any helper or test is added, run its targeted Vitest file, `npm run typecheck`, and `npm run lint`. Confirm no prototype code remains in the production source.

## Dependencies and owner

None. Suggested owner: @frontend-architect-nextjs with @research. Runs in wave 1. Blocks phase 3.
