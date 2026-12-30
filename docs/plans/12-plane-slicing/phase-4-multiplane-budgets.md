# Phase 4: multi-plane budgets and cycle handling

[Back to overview](overview.md)

## Goal

Harden multi-plane ordering, budget enforcement and fallback transitions so
slicing never produces unstable or partial results.

## Changes

- Extend tests for three or more planes, shared intersection lines, cyclic
  ordering, duplicate depths and coplanar overlaps.
- Ensure deterministic fragment count and order across repeated compiles and
  across Chromium and WebKit.
- Enforce every budget from Phase 0 at the exact boundary and on overflow,
  including total fragments, per-plane fragments, polygon vertices and the
  existing pixel budget.
- Add bounded optional diagnostics counters for sliced contexts, fragments and
  fallback reasons under the existing `?glassPerf=1` report if they fit the
  current shape without DOM data. Keep them report-only.
- Review capture reuse, bitmap texture reuse, masks and clips across fragments.
  Free fragment allocations on dispose and context loss.
- Add negative probes for over-budget, cyclic and invalid slice fallback with
  the explicit issue string.

## Data structures

- `SliceDiagnostics { slicedContexts; fragmentCount; fallbackReasons: Record<string, number> }`.
- Reuse `PlaneSlicingResult` reason union and existing `ProjectedPlaneUnsupportedReason`.

## Verification

Run targeted budget/order tests with deterministic fixtures, full Vitest,
typecheck, lint, build, dist contract and Chromium/WebKit 3D coverage. Confirm
fallback cases produce zero partial pixels and recover after DOM mutation.

## Dependencies and owner

Wave 4 after Phase 3. Owned by `@javascript` and `@codereview`. Shared
compiler and diagnostics files stay serialized.
