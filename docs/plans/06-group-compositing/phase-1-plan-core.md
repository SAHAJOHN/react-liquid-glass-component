# Phase 1: Group compositing plan core and isolation proof

[Back to overview](overview.md)

## Goal

Provide a pure planner that proves whether one element subtree can be composited as a
group with a filter, blend mode or transform, before any compiler or renderer wiring.

## Changes

- Add `src/scene/group-compositing.ts` to combine filter operations, `mix-blend-mode`
  mode validation and 2D transform parsing into one bounded plan. Use
  `src/scene/mix-blend-plan.ts`, `src/scene/backdrop-filter.ts`,
  `src/scene/transform2d.ts`, `src/scene/stacking-order.ts` and
  `src/scene/shadow-tree.ts` semantics instead of duplicating them.
- Prove isolation and safety: one proven stacking context and backdrop root, no glass
  pane or nested blend or unsupported mask between the target and its backdrop, no
  protected control or live media inside, no unproven shadow composition, bounded
  transformed and filter halos, and the shared side and pixel budgets.
- Support combined effects only when all effects in the same group plan are proven.
  Never return a ready plan for a subset of the element's effects. Return explicit
  unsupported reasons.
- Add unit tests for positive plans, unproven isolation, escaping stacking, shadow or
  slot boundaries, backdrop root, nested blend, media, protected controls, 3D transform,
  singular matrices and over-budget bounds.
- Create `docs/plans/06-group-compositing/decisions/phase-1-plan-core.md` recording the
  proof contract and representations.

## Data structures

- `GroupEffectPlan`: filter ops, blend mode or transform matrix plus origin.
- `GroupIsolationProof { stackingContext; backdropRootFree; shadowFree; escaping; bounds; reason? }`.
- `GroupCompositingPlan { status: 'ready' | 'unsupported'; effects; bounds; rasterScale; reason? }`.

## Verification

Static checks: targeted Vitest, `npm run typecheck`, `npm run lint` and `npm test`.

Runtime checks: no browser paint is wired in this phase. Add a small synthetic plan
probe in Vitest. Any temporary browser sanity check stays outside the repository.

## Dependencies and owner

Starts wave 1 after phase 0. Suggested owners are @typescript for plan unions and
isolation types and @javascript for stacking and shadow proof integration tests.
