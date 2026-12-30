# Phase 4 decision: preserve-3d scene context planner and depth ordering

Date: 2026-12-29
Scope: new pure planner only (`src/scene/scene-3d-plan.ts`). No DOM traversal,
no renderer wiring, no public export changes, and no edits to existing files.
This phase consumes a caller-supplied candidate list; DOM context discovery
and compiler integration belong to later phases.

## Ordering semantics

- Planes sort by depth key ascending. CSS `z` grows toward the viewer, so the
  farthest plane paints first and the nearest plane paints last (painter
  order, far -> near).
- Depth keys within `1e-6` tie-break by `zIndex` ascending, then `order`
  ascending, then plane `key` lexicographically for determinism.
- DOM/`order` values never override a real depth difference: a nearer plane
  with an earlier order still paints after a farther plane.
- Hidden backface planes remain in the ready plan with `visible: false`; the
  renderer skips them. They still validate, consume shared budget, and count
  toward `depthRange`, but they never trigger intersection or ambiguity
  rejection. `visible` is exactly the projected plan's backface visibility:
  `false` only for a back-facing plane with hidden backface visibility.
- `zIndex` defaults to `0`. `order` in the plan is the candidate's supplied
  paint-order tiebreaker.

## Depth key formula

For each plane, take the local-bounds centre
`((localBounds.x + width / 2), (localBounds.y + height / 2), 0, 1)`, apply the
projected plane matrix with `applyPoint4Raw`, and use `depth = z / w`:

- Larger depth = closer to the viewer = painted later.
- Perspective is included because the projected matrix already contains the
  ancestor `perspective`/`perspective-origin` composition. For example a
  `translateZ(100px)` plane under a 400px perspective has depth
  `100 / (1 - 100/400) = 133.33`, which correctly orders nearer than a flat
  `translateZ(120px)` plane.
- A centre with `w <= 1e-12` or any non-finite component rejects the whole
  context as `ambiguous-depth` with that plane's key; a depth key is never
  guessed.

## Conservative intersection and ambiguity rules

Pair checks run over visible planes only, in candidate order; the reported
`key` is the later plane of the first offending pair.

- `intersecting-planes`: any edge pair from the two projected convex polygons
  (`clippedPolygons`) properly crosses — the crossing point lies strictly
  inside both segments beyond a `1e-7` segment-parameter tolerance.
  Shared-endpoint touching and collinear edge overlap do not count as proper
  crossings.
- `ambiguous-depth`: the projected AABBs overlap with positive area, the
  depth keys differ by at most `1e-4 * max(1, |depthKey|)` (larger magnitude
  of the pair), and neither plane is clearly ordered by the tie-breakers
  (`zIndex` equal and `order` equal). Overlapping near-coincident planes with
  distinct `zIndex` or `order` are resolved by the ordering rules above
  instead of being rejected.
- Either rejection discards the whole context; a ready plan always reports
  `intersections: 'none'`. Plane slicing is not attempted in this phase.

## Budgets

- Per-plane proofs still come from `planProjectedPlane` with the candidate's
  perspective context (`candidate.perspectiveContext ??
  input.perspectiveContext`), the candidate's `extraTargetPixels`, and the
  context `maxTextureSize`/`maxPixels`.
- Shared nested budget: each plane contributes
  `texturePixels + projectedPixels + extraTargetPixels`. The cumulative sum
  must stay within `maxPixels` (default `2_000_000`); exceeding it returns
  `over-budget` with the key of the plane that crosses the cumulative limit.
  `totalPixels` in a ready plan is that cumulative sum.
- Plane count defaults to 64 (`too-many-planes`). Node budget defaults to 600
  (`node-budget`) and is enforced against `nodeCount` when supplied and
  against the candidate count itself.

## Validation and fallback reasons

Validation order: input shape and `rasterScale`/limit sanity
(`invalid-input`), plane count (`too-many-planes`), node budget
(`node-budget`), key presence and uniqueness (`invalid-input` /
`duplicate-key`), then per-candidate field checks in candidate order
(opacity finite in `[0, 1]`, finite `order`/`zIndex`, non-negative finite
`extraTargetPixels`, valid `backfaceVisibility`/`hasMask`/`clips` shape, and a
ready transform). Any failure returns the whole context as `unsupported`
with `planeCount` set to the candidate count; the planner never throws and
never mutates its input.

Planner and transform reasons map onto the context union as follows:
`invalid-bounds` -> `invalid-input`; `invalid-homography` and `non-finite` ->
`invalid-transform`; an unsupported transform plan keeps
`singular-transform`, maps `invalid-perspective` /
`invalid-perspective-origin` to `invalid-perspective`, and maps every other
transform reason to `invalid-transform`. `over-budget`, `near-plane`,
`singular-transform`, and `invalid-perspective` from the projected-plane
planner pass through unchanged, always with the responsible plane key.

Full reason union: `invalid-input`, `invalid-transform`,
`invalid-perspective`, `singular-transform`, `near-plane`, `over-budget`,
`ambiguous-depth`, `intersecting-planes`, `too-many-planes`, `node-budget`,
`duplicate-key`.

## Verification (commands actually run)

- `npx vitest run src/__tests__/scene-3d-plan.test.ts` — passed:
  `Test Files 1 passed (1)`, `Tests 16 passed (16)`. Coverage includes
  far-to-near ordering with DOM order ignored, `zIndex` and `order`
  tie-breaks, backface-hidden planes, perspective-divide depth and
  perspective-origin projected bounds, proper edge intersection rejection,
  near-coincident overlapping ambiguity rejection, duplicate keys, plane and
  node budgets, shared over-budget rejection, singular/near-plane candidate
  mapping, invalid perspective/transform mapping, invalid input/NaN
  opacity/order/raster scale, missing root and empty candidate list, and
  input non-mutation.
- `npm run typecheck` (`tsc --noEmit`) — passed with zero errors (no
  diagnostics output).
- `npm run lint` — failed on one pre-existing error outside this phase's
  files: `src/scene/projected-plane-plan.ts` line 18 reports `Point2` defined
  but never used (`@typescript-eslint/no-unused-vars`). That file was not
  modified by this phase. Linting only this phase's new files
  (`npx eslint src/scene/scene-3d-plan.ts src/__tests__/scene-3d-plan.test.ts`)
  exits `0` with no problems. The lead should route the pre-existing unused
  import to the Phase 2 owner.

No commit, push, publish, deploy, or version bump was performed.
