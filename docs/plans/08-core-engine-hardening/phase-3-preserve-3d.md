# Phase 3 preserve-3d integration and nested transforms

[Back to overview](overview.md)

## Goal

Wire true 3D intersection rejection into preserve-3d sorting and compose nested
preserve-3d transforms into cumulative plane matrices.

## Changes

- Use `plane-intersection.ts` when sorting a preserve-3d context. Reject
  intersecting or coplanar-overlapping visible planes with an explicit issue
  string; keep parallel separated planes and projected edge overlap valid.
- Track inherited 3D context transforms in compiler geometry so nested
  preserve-3d contexts with finite intermediate transforms compose into each
  plane's effective matrix. Reject non-provable contexts explicitly.
- Extend `projected-plane-plan.ts` only if a parent world matrix input is
  required, keeping existing inputs unchanged.
- Add compiler/browser probes for intersecting rejection, nested preserve-3d
  depth order, perspective-origin and backface interactions.
- Record decisions in
  `docs/plans/08-core-engine-hardening/decisions/phase-3-preserve-3d.md`.

## Data structures

- `Preserve3DContext { worldMatrix; perspective; element }`.
- Geometry `projected3d?: Preserve3DContext`.

## Verification

Targeted Vitest, full checks, `verify-3d-coverage.mjs` in Chromium and WebKit,
plus existing CSS coverage regressions.

## Dependencies and owner

Wave 2 after Phases 1 and 2. Owned by `@javascript`, `@typescript` and
`@frontend-architect-nextjs`.
