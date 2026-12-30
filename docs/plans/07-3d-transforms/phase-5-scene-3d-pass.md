# Phase 5: Preserve-3d multi-plane compositor pass and ordering gate

[Back to overview](overview.md)

## Goal

Implement and prove the bounded multi-plane WebGL compositor for ordered
projected planes, and decide between sorted painter planes, depth accumulation
and plane slicing for intersections before `preserve-3d` compiler integration.

## Changes

- Add `src/scene/scene-3d-pass.ts` consuming ordered projected plane inputs
  and a destination framebuffer. Validate destination dimensions, plane count,
  polygon counts, clip depth, source/mask textures, depth order and shared
  pixel budget before allocation. Reuse the Phase 3 projected plane pass or
  its shader core for per-plane sampling; do not duplicate homography math.
- Composite planes in the proven order into the destination target with
  source-over blending. Handle per-plane opacity, clips, masks and backface
  visibility, restore destination state in `finally`, and reject any plane
  whose geometry or budget disagrees with the planned order.
- Prototype three strategies in a throwaway worktree or temp harness:
  sorted painter plane quads, depth-buffer accumulation with explicit
  transparent-plane rules, and bounded plane slicing for intersecting planes.
  Compare Chromium and Playwright WebKit pixels for separated, overlapping,
  transparent, backface, near-plane and intersecting two-plane fixtures.
  Measure texture count, target pixels and shader cost. Record the keep or
  reject decision, accepted intersection rule and fallback boundaries in
  `docs/plans/07-3d-transforms/decisions/phase-5-scene-3d-pass.md`.
- Add mocked GL unit tests in
  `src/__tests__/scene-3d-pass.test.ts` for ordering, validation, budget
  rejection, state restoration and dispose.

## Data structures

- `Scene3DPassPlane { texture; sourceRect; polygons; inverseHomography; depthKey; opacity; clips?; localClips?; mask?; backfaceVisible? }`.
- `Scene3DPassInput { planes; destinationFramebuffer; destinationWidth; destinationHeight; viewportWidth; viewportHeight; maxTextureSize?; maxPixels? }`.
- `Scene3DPass { render(input): boolean; dispose(): void }`.

## Verification

Static checks: targeted Vitest, `npm run typecheck`, `npm run lint`, `npm test`,
`npm run build` and `node scripts/check-dist.mjs`.

Runtime checks: Chromium and Playwright WebKit pixel probes for separated,
overlapping, transparent and intersecting planes; comparison against native
browser reference or computed projected reference. Save raw output in the
session temp directory and close every agent-browser session.

## Dependencies and owner

Starts wave 2 after Phase 3 with a disjoint new module; Phase 4 supplies the
eventual planner order contract. Suggested owners are @javascript for the
compositor and probes and @frontend-architect-nextjs for ordering strategy
review.
