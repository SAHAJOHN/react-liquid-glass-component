# Phase 3: compiler ordering integration

[Back to overview](overview.md)

## Goal

Use the Phase 1 slices and Phase 2 polygon plans in the preserve-3d compiler
path so intersecting planes render in correct painter order.

## Changes

- Replace the preserve-3d pair rejection in `src/scene/dom-scene.ts` with a
  slicing attempt for visible finite intersecting pairs:
  - collect plane items and their source textures, matrices, local bounds,
    opacity, clips, masks, facing and original DOM order,
  - call the chosen slice core from Phase 0,
  - create fragment scene items from the original items sharing the same
    bitmap/capture and metadata, with each fragment carrying its local polygon
    list through `transform3d` metadata,
  - keep DOM order for coplanar unsliced planes,
  - keep the exact existing fallback issue for unsupported, budget or cyclic
    cases, and keep hidden backface planes out of intersection requirements.
- Decide and execute the Phase 0 planner decision:
  - either extend `scene-3d-plan.ts` and `scene-3d-pass.ts` and wire them into
    the compiler, or
  - integrate the same pure core in the compiler path and retire duplicate
    planning logic while keeping its tests meaningful.
- Ensure renderer texture reuse: fragments from one source item must not upload
  duplicate bitmap textures.
- Keep caches, projected plan capture reuse and diagnostics counters coherent.
  A sliced context must invalidate and reuse the same way as unsliced planes.
- Add positive compiler tests and a deterministic browser fixture with two
  crossing planes at a fixed perspective.

## Data structures

- `SlicedSceneItem { sourceIndex; fragmentIndex; item: SceneItem; fragment: SlicedPlaneFragment }`.
- `Preserve3DSliceOutcome { status: 'unchanged' | 'sliced' | 'fallback'; reason?; itemCount }`.

## Verification

Run targeted compiler tests, full Vitest, typecheck, lint, build, dist
contract and Chromium/WebKit 3D coverage with the new crossing-plane fixture.
Assert front quadrant colors on both sides of the intersection line and assert
segment-free output for projects without intersections.

## Dependencies and owner

Wave 3 after Phases 1 and 2. Owned by `@javascript` and
`@frontend-architect-nextjs`. `dom-scene.ts`, `scene-3d-plan.ts` and
`scene-3d-pass.ts` stay serialized.
