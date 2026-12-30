# Phase 0 baseline fixtures and planner decision

## Baseline

- Intersecting preserve-3d quads hit `Intersecting 3D planes require native HTML
  rendering` and compiled no snapshot.
- Coplanar overlapping planes stayed in DOM order and were not flagged as
  intersecting.
- Lab fixtures added under `?case=3d-coverage`: `Sliced preserve-3d planes`,
  `Three-plane preserve-3d fan` and `Coplanar overlap`.

## Planner path decision

Chosen path: shared pure core integrated in the compiler path. The live compiler
already produces full projected plane plans, isolated captures, shared bitmap
textures and renderer polygon support. `plane-slicing.ts` supplies pure local
fragment math and ordering, and `planProjectedPlaneFragment` reuses the source
plan. The unwired `scene-3d-plan.ts` and `scene-3d-pass.ts` modules were retired
with their tests rather than keeping a divergent second planner.

## Budgets and fallback rules

- Maximum projected planes in one sliced context: 16.
- Maximum fragments in one context: 64.
- Maximum fragments per source plane: 16.
- Maximum vertices per fragment polygon: 16.
- Existing 2,000,000 pixel and 4096 texture limits remain unchanged.
- Fallback on invalid input, cyclic order, ambiguous depth, over-budget slicing,
  near-plane fragment failure and mixed non-plane slices. Coplanar overlaps stay
  unsliced in DOM order. Hidden backface planes do not cut visible planes.
