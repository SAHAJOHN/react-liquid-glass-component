# Phase 5 decision: leaf sprites instead of renderer matrix support

Date: 2026-12-29
Status: decided for this plan; group transforms remain a follow-up

## Context

The renderer paints scene items as axis-aligned sprites, solids and media. Scene
items carry a rectangle, opacity, optional clip and optional clips, but no
per-item transform matrix, and shader clip intersection assumes axis-aligned
geometry. Phase 5 needs proven rotation, scale, skew, matrix and
transform-origin handling for leaves without destabilizing that path.

## Options compared

### Renderer matrix support

Extend scene items with a 2D matrix and transform their quads in the renderer.

- Sharp at any display scale because the source bitmap is sampled under the
  matrix instead of being baked once.
- Requires transformed clip and mask intersection in shader space, media UV
  updates, sampling-region propagation and backdrop dependency changes across
  every paint kind before one leaf case is proven.
- Changes shared renderer behavior, so regressions would surface in existing
  text, image, shadow, border and container snapshot cases at the same time as
  the new feature.

### Bounded leaf sprite rasterization

Rasterize one proven leaf source bitmap under its composed transform into a
padded axis-aligned sprite, following the existing affine icon, affine image
wrapper and quarter-turn image proofs.

- No renderer or scene-item change: the sprite consumes the current
  axis-aligned paint path, including opacity and clipping.
- The transform proof stays local to one leaf: finite 2D matrix validation,
  origin resolution, transformed corner bounds and allocation limits are
  checked before any canvas is allocated.
- Costs one bounded raster per transformed leaf and bakes pixels at the
  compile ratio, so very large painted bounds fall back instead of allocating.

## Decision

Choose bounded leaf sprite rasterization for this plan. Renderer matrix
support remains a later alternative if sprite sharpness or paint bounds fail
in practice. Group transforms stay a follow-up: a group transform affects
stacking, clipping, backdrop sampling and child paint order together, and
none of that is proven by a single-leaf raster.

## Consequences

- `src/scene/transform2d.ts` owns parsing and geometry: computed `transform`,
  individual translate, rotate and scale, transform-origin, strict finite
  validation, matrix multiplication and inversion, and transformed corner
  bounds. Perspective, preserve-3d, non-2D matrices, non-finite values and
  singular matrices produce an unsupported plan with a reason.
- `src/scene/paint-transform.ts` owns rasterization: it draws a bounded leaf
  source under the origin-wrapped matrix into a padded sprite within the 4096
  side and 2,000,000 pixel limits and returns the tight painted bounds plus
  the padded sprite bounds. Over-budget results are unsupported before
  allocation.
- The planner sees only the leaf's own style. Ancestor transforms, stacking
  and clipping remain the compiler integration phase's proof obligations.
- No public exports, fallback classes or renderer behavior change in this
  phase.

## Verification recorded for this phase

- Targeted unit tests cover parsing, origin resolution, rotation, scale,
  skew and mirrored bounds, 3D rejection, singular and non-finite rejection,
  sprite limits and mocked-canvas placement.
- Real-engine pixel probes for rotated, scaled and skewed leaves belong to
  the compiler integration and browser verification phases; they were not
  run as part of this helper phase.
