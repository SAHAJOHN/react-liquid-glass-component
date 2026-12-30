# Phase 1: 3D detector and runtime entry

[Back to overview](overview.md)

## Goal

Create the 3D-only runtime entry and a pure, lightweight detector so the 2D
runtime can recognize 3D candidates without importing any 3D math or parser.

## Changes

- Add `src/scene/scene-3d-runtime.ts` as the single aggregator that imports
  `matrix4`, `transform3d`, `projected-plane-plan`, `projected-plane-cache`,
  `plane-intersection`, `projected-plane-pass` and the 3D containing-block proof.
  It exports a `Scene3DRuntime` value object containing only the operations the
  compiler and renderer need.
- Split `src/scene/containing-block-3d.ts`:
  - Move `createsFixedContainingBlock` and `createsAbsoluteContainingBlock` into a
    tiny shared module that stays in the 2D runtime for fixed-space geometry.
  - Keep `proveContainingBlock3D` and its 3D proof in the 3D runtime and have it
    reuse the shared helpers. Re-export the public helper names expected by
    existing tests and `dom-scene.ts` call sites during migration.
- Add a pure detector that recognizes potential 3D transforms, perspective roots
  and preserve-3d contexts without calling `planTransform3D`. The detector is
  conservative: it may request the 3D runtime for candidates that later turn out
  to be flat, but it must never miss a style that `planTransform3D` marks
  `uses3d` or a perspective containing-block proof case.
- Add unit tests for the detector, the 3D runtime shape and the containing-block
  split. Keep all existing 3D and containing-block tests green.

## Data structures

- `Scene3DRuntime`: immutable value object of `planTransform3D`,
  `planProjectedPlane`, `createProjectedPlaneCache`, `planeIntersection3D`,
  `proveContainingBlock3D`, `createProjectedPlanePass` and
  `translateProjectedPlanePlan`.
- `Scene3DDetectionInput { style; hasPerspectiveAncestor?: boolean }` and
  `Scene3DDetectionResult { candidate: boolean; reason?: string }`.
- `ContainingBlockProof` remains `{ fixed; absolute; perspectiveRoot; reason? }`.

## Verification

Targeted Vitest for detector, containing-block split, transform3d and
projected-plane-plan; `npm run typecheck`; `npm run lint`; `npm run build` with a
check that the 3D runtime module can be imported independently.

## Dependencies and owner

Wave 1 after Phase 0. Pure modules may run in parallel: `@typescript` owns
runtime types/detector tests, `@javascript` owns the containing-block split and
runtime aggregator.
