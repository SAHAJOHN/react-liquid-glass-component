# Phase 1: 4x4 matrix, CSS 3D parser and projection core

[Back to overview](overview.md)

## Goal

Provide the pure 4x4 matrix and CSS 3D transform core that every planner,
compiler and renderer phase consumes.

## Changes

- Add `src/scene/matrix4.ts` with row-major `Mat4` values, multiplication,
  identity, translation, scaling, rotation around an arbitrary axis,
  perspective projection, general inverse, determinant, finite and singular
  checks, CSS composition order helpers, `applyPoint4`, perspective divide,
  projected plane corner computation, homography extraction from a plane's
  columns, 3x3 inverse, convex polygon clipping against positive `w`,
  triangulation of the clipped convex polygon, projected AABB, and
  backface/winding orientation helpers. Keep all operations total on invalid
  input by returning `null` or a structured unsupported result rather than
  throwing.
- Add `src/scene/transform3d.ts` parsing computed CSS 3D transform values:
  `matrix3d`, 3D translate, scale and rotate functions, `rotate3d`,
  `perspective()`, 2D functions, individual `translate`, `rotate` and `scale`
  3D forms, 3D `transform-origin`, `perspective`, `perspective-origin`,
  `transform-style` and `backface-visibility`. Reuse existing 2D parsing rules
  and fast-path classification where they match, but do not duplicate 2D paint
  math. Return a discriminated plan with explicit unsupported reasons.
- Add a `VisibleTransform3D` classification helper so callers can keep truly
  2D matrices on the existing 2D path and only enter 3D when a z component,
  perspective or 3D origin is non-identity.
- Record the exact matrix layout, origin and perspective composition order and
  near-plane epsilon in
  `docs/plans/07-3d-transforms/decisions/phase-1-matrix-parser.md`.
- Add unit tests in `src/__tests__/matrix4.test.ts` and
  `src/__tests__/transform3d.test.ts`.

## Data structures

- `Mat4` row-major 16-number matrix.
- `Mat3` for homographies and plane normals.
- `Transform3DPlan { status: 'ready'; matrix: Mat4; transformOrigin; perspectiveOrigin; perspective; transformStyle; backfaceVisibility; uses3d } | { status: 'unsupported'; reason }`.
- `ProjectivePlane { sourceRect; forward: Mat3; inverse: Mat3; quad; clippedPolygons; facing; projectedBounds }`.
- `NearClipPolygon { vertices; winding; area }`.

## Verification

Static checks: targeted Vitest files, `npm run typecheck`, `npm run lint` and
`npm test`.

Runtime checks: no browser paint is wired in this phase. Add synthetic
mathematical probes in Vitest for projection round trips, near-plane clipping
and backface orientation.

## Dependencies and owner

Starts wave 1 after phase 0. Suggested owners are @typescript for matrix types
and @javascript for parser and geometry tests.
