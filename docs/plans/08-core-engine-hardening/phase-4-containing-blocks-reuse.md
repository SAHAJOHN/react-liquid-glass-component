# Phase 4 containing blocks and engine reuse

[Back to overview](overview.md)

## Goal

Prove perspective containing-block behavior for fixed and absolute descendants
and reduce repeated 3D engine allocation.

## Changes

- Add containing-block proof for perspective roots and projected groups. Reject
  unprovable fixed/absolute placement; allow positions measured in the actual
  containing block when the proof is complete.
- Cache projected plane plans and reusable isolated 3D captures by stable key
  while preserving mutation invalidation and budgets.
- Count reuse/cache behavior in existing performance diagnostics without adding
  gates. Record measurements in
  `docs/plans/08-core-engine-hardening/decisions/phase-4-containing-blocks-reuse.md`.

## Data structures

- `ContainingBlock3DProof { fixed; absolute; perspectiveRoot; reason? }`.
- `ProjectedPlaneCacheKey` value tuple for stable plan reuse.

## Verification

Targeted Vitest, full checks, browser container and managed-scene probes,
report-only bundle/workload output.

## Dependencies and owner

Wave 3 after Phase 3. Owned by `@javascript`, `@typescript` and `@codereview`.
