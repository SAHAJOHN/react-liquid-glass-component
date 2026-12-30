# Phase 4: Preserve-3d rendering context planner and depth ordering

[Back to overview](overview.md)

## Goal

Provide a pure planner that builds one bounded `preserve-3d` rendering context,
accumulates 3D matrices, flattens `flat` boundaries, computes plane depth and
backface state, and proves a conservative paint order before any 3D context
rendering is wired.

## Changes

- Add `src/scene/scene-3d-plan.ts` to traverse one DOM context rooted at a
  `transform-style: preserve-3d` element or a perspective context and produce
  a bounded list of planes. Each plane records the plane owner, accumulated
  `Mat4`, local/source bounds, perspective origin, backface visibility,
  projected-plane plan reference and stacking layer.
- Respect `transform-style: flat`: flat descendants are flattened into their
  parent plane and never participate in the parent's 3D depth sort. Preserve
  nested open `preserve-3d` contexts within bounded depth. Reject closed
  shadow boundaries, custom elements, slots, fixed elements, glass/media,
  protected controls and escaping stacking that cannot be represented.
- Compute depth keys in view space after cumulative projection, order planes
  per CSS painting rules and existing stacking helpers, and flag intersecting,
  edge-on or ambiguous plane pairs. For the first implementation, return
  unsupported for intersecting or ambiguous pairs unless the Phase 5 gate
  explicitly accepts a slicing strategy. Keep explicit reason codes.
- Validate budgets: node and plane count, projected AABBs, source textures,
  depth range, clip count and total nested pixel budget. Never return ready
  with missing plane proofs.
- Add unit tests in `src/__tests__/scene-3d-plan.test.ts` for two separated
  planes, nested preserve-3d, flat flattening, perspective and
  perspective-origin, backface flags, z-index layering, intersecting rejection,
  ambiguous sorting rejection, node budget, over-budget projections, escaping
  stacking and invalid inputs.
- Record ordering semantics and fallback reasons in
  `docs/plans/07-3d-transforms/decisions/phase-4-scene-3d-plan.md`.

## Data structures

- `Scene3DPlaneInput { element; matrix: Mat4; localBounds; sourceRect; perspectiveOrigin; backfaceVisibility; clips; mask?; opacity; stacking }`.
- `Scene3DPlanePlan { owner; matrix; projected: ProjectedPlaneReadyPlan; depthKey; facing; visible; clips; stacking; sourceKind }`.
- `Scene3DContextPlan { status: 'ready'; root; planes; order; intersections: 'none' | 'rejected' | 'sliced'; budgets; perspective? } | { status: 'unsupported'; reason; planeCount }`.

## Verification

Static checks: targeted Vitest, `npm run typecheck`, `npm run lint` and
`npm test`.

Runtime checks: no browser paint is wired in this phase. Add synthetic plan
probes for depth order, flatten boundaries and projected bounding boxes.

## Dependencies and owner

Starts wave 2 after Phase 1. Suggested owners are
@frontend-architect-nextjs for preserve-3d ordering semantics and @typescript
for plan unions and budget tests.
