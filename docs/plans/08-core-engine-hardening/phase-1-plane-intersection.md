# Phase 1 true 3D plane intersection proof

[Back to overview](overview.md)

## Goal

Provide a pure 3D finite quad intersection helper for preserve-3d plane
rejection before wiring it into the compiler.

## Changes

- Add `src/scene/plane-intersection.ts` deriving scene-space plane origin and
  axes from rows 0..2 of a plane matrix, ignoring the perspective `w` row, and
  testing finite quad intersection in 3D. Distinguish `none`, `intersect`,
  `coplanar` and `invalid`.
- Add unit tests in `src/__tests__/plane-intersection.test.ts` for parallel
  separated, coplanar disjoint/overlap, perpendicular crossing inside and
  outside both quads, touching edges, skew misses, singular/invalid matrices.
- Record proof semantics and tolerance in
  `docs/plans/08-core-engine-hardening/decisions/phase-1-plane-intersection.md`.

## Data structures

- `PlaneQuad3D { origin; u; v; bounds }`.
- `PlaneIntersectionResult = 'none' | 'intersect' | 'coplanar' | 'invalid'`.

## Verification

Targeted Vitest, typecheck, lint and full test.

## Dependencies and owner

Wave 1 after Phase 0. Owned by `@typescript` and `@javascript`.
