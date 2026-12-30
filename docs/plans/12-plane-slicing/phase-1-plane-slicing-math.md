# Phase 1: plane slicing math module

[Back to overview](overview.md)

## Goal

Implement bounded pure mathematics that turns intersecting finite plane quads
into convex local polygons with deterministic ordering metadata and explicit
fallback results.

## Changes

- Add `src/scene/plane-slicing.ts` as a pure, total module. It may import
  types and pure helpers from `matrix4.ts` and `plane-intersection.ts`, but it
  must not read DOM, GPU state or timers.
- Expose the existing intersection segment geometry needed for clipping from
  `plane-intersection.ts` through an additive internal function or shared
  helper. Keep `planeIntersection3D` result values unchanged.
- Convert each plane's local rectangle into a convex polygon and clip it by
  other plane half-spaces in local 2D coordinates. Keep local polygons inside
  the original local bounds and preserve original plane identity.
- Compute fragment ordering metadata from the existing depth convention
  (`local center z / w`, with clear tie-breaks) and detect cyclic or ambiguous
  pair order. Coplanar overlapping planes keep DOM order and are marked
  unsliced.
- Enforce the Phase 0 budgets and return a discriminated result without
  throwing or mutating inputs. Invalid inputs and over-budget cases return an
  explicit unsupported reason.
- Add thorough unit tests for:
  - two crossing squares at multiple angles and offsets,
  - near-parallel and near-degenerate tolerances,
  - coplanar overlap and edge touches,
  - three-plane non-cyclic and cyclic fans,
  - non-mutation and deterministic output ordering,
  - budgets at exact limits,
  - invalid matrices, bounds and polygons.

## Data structures

- `SlicedPlaneFragment { planeIndex; polygon: readonly Point2[]; localBounds: SceneRect; depthKey: number; unsliced: boolean }`.
- `PlaneSlicingInput { planes: readonly PlaneSliceSource[]; maxPlanes?; maxFragments?; maxFragmentsPerPlane?; maxVertices? }`.
- `PlaneSlicingResult = { status: 'ready'; fragments; order; slicedPlaneIndices; copiedPlanes: readonly number[] } | { status: 'unsupported'; reason: 'invalid' | 'cyclic-order' | 'ambiguous-depth' | 'over-budget'; planeIndex?; pair? }`.

## Verification

Run `npx vitest run src/__tests__/plane-slicing.test.ts`, `npm run typecheck`,
`npm run lint`, `npm run build` and `node scripts/check-dist.mjs`. Confirm the
pure module has no runtime import of DOM or 2D-only compiler code and no 2D
reachable chunk regression with `node scripts/measure-lazy-split.mjs`.

## Dependencies and owner

Wave 1 after Phase 0. Owned by `@javascript` and `@typescript`. New pure module
can run in parallel with Phase 2 plan design.
