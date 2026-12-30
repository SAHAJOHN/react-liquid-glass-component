# Phase 6 decision: group transform representation

Date: 2026-12-29
Status: representation decided; pixel prototype unverified (Phase 7 gate)

## Decision

Use **matrix-aware transformed offscreen group sampling** — paint the group
untransformed into the existing offscreen group target, then draw it through
an inverse-matrix quad in the shader, with clip and mask coverage evaluated
in shader space — instead of a baked group sprite.

The baked sprite stays the documented fallback only if the Phase 7 shader
probes reject the matrix path. It is not built in this phase, and no group
transform is emitted by the compiler or renderer yet.

## Representation shipped in this phase

`src/scene/group-transform.ts` is a pure, dependency-free helper with no
public package export. It reuses `planLeafTransform` from
`src/scene/transform2d.ts` for all style parsing and validation and only adds
scene-space re-basing and texture-budget checks.

- `planGroupTransform(input)` returns a discriminated `GroupTransformPlan`:
  - ready: effective origin-wrapped `matrix`, local `origin`, untransformed
    `sourceRect`, transformed axis-aligned `transformedRect`, `rasterScale`,
    and `textureWidth`/`textureHeight` (`ceil(sourceRect size * rasterScale)`);
  - unsupported: a reason (`invalid-input`, `perspective`, `preserve-3d`,
    `invalid-origin`, `invalid-individual-transform`, `invalid-transform`,
    `singular-transform`, `invalid-bounds`, `over-budget`) and the echoed
    `sourceRect`. Unsupported input never yields a partial plan.
- Ready `matrix` is the leaf plan's **effective** matrix (transform-origin
  already wrapped), not the pre-origin composed matrix.
- `sampleGroupTransform(plan)` returns `sourceRect`, `targetRect`
  (the transformed rect), `rasterScale`, and
  `inverseMatrix = invertTransform2D(plan.matrix)`; it returns `null` when
  the matrix is singular or non-finite or the plan is not ready.

## Coordinate and sampling convention

All transform math is in CSS pixels, unscaled by `rasterScale`.

- Local points `q` are relative to the local bounds' top-left corner.
- `sourceRect` is the same box in scene space: its top-left corner is the
  scene position of the local origin, and its size is the local box size.
- A local point paints at scene point
  `P = sourceRect.xy + matrix * q`.
- `transformedRect.x = sourceRect.x + painted.x - localBounds.x`
  (likewise for y), where `painted` is the leaf painted bounds. With
  `localBounds` at `(0, 0)` this reduces to `sourceRect.x + painted.x`.
- Sampling a destination fragment at scene point `P` recovers the source
  local point with `q = inverseMatrix * (P - sourceRect.xy)`. Texture
  coordinates are `q / sourceRect size`; the raster scale cancels.
- Proposed Phase 7 clip handling: test scene-space ancestor clips against
  the destination fragment `P`, discard fragments whose recovered `q`
  lands outside the source rect, and test local-space clips/masks against
  `q` in shader space before sampling.

## Proposed Phase 7 integration representation

Not implemented here; Phase 7 owns the shared compiler/renderer files. The
proposal is to extend the existing filtered-group item rather than add a
second group model:

```ts
// SceneFilteredGroup gains one optional field; sourceRect, rasterScale,
// items and clips keep their current meaning.
transform?: {
  matrix: SceneTransform2D // effective matrix, local coords
  inverseMatrix: SceneTransform2D
  origin: TransformPoint
  transformedRect: SceneRect // scene-space destination AABB (sample targetRect)
}
```

The compiler (Phase 7) would call `planGroupTransform` with the group
element's computed style, its local border box, the untransformed scene
box, and the scene raster scale, and emit `transform` only for a ready
plan. The renderer would paint items untransformed into the existing
offscreen target at `textureWidth` x `textureHeight`, then draw the final
quad over `transformedRect` using the inverse matrix. Any unsupported
reason keeps the whole group on the existing native fallback; there is no
partial group paint.

## Why matrix-aware sampling over a baked sprite

- **Sharpness:** inverse sampling recomputes the source point per
  destination fragment at the frame raster scale. A baked sprite is
  rasterized once into the rotated AABB and then drawn again, so rotation
  and scale-up soften edges twice.
- **Semi-transparent edges:** one inverse sample preserves the offscreen
  group's alpha edge; a baked canvas sprite resamples that edge.
- **Clip intersection:** coverage in recovered local coordinates (`q`) is
  exact for both rotated output and local clips. A sprite would need its
  clip baked into the transformed raster.
- **Texture budget:** the offscreen texture is the tight untransformed
  `sourceRect`. A baked sprite needs the inflated rotated AABB (for
  example a -8deg rotation already grows both sides), wasting pixels
  against the same 4096 / 2,000,000 limits.
- **Reuse:** the existing filtered-group target, pass ordering and budget
  already paint ordered children; a sprite would be a second group model.

## Budget and fallback rules in the planner

Defaults 4096 per side and 2,000,000 pixels. Both the source texture and
the transformed footprint must fit: each `ceil(size * rasterScale)` side
must be within `maxTextureSize` and each pixel count within `maxPixels`.
3D forms (perspective, preserve-3d, non-2D matrix3d), singular matrices,
invalid origins/individual transforms/transforms, invalid bounds and
invalid numeric input are rejected with the reasons listed above, via the
existing leaf rules.

## Prototype status and evidence

Verified in this phase (pure geometry only):

- `npx vitest run src/__tests__/group-transform.test.ts` — 54 tests passed.
- `npx eslint src/scene/group-transform.ts src/__tests__/group-transform.test.ts`
  — clean, exit 0. Prettier was applied to both new files.
- `npx tsc --noEmit` — exit 0, no errors. (An earlier parallel-wave run
  briefly reported unrelated errors in concurrently edited files outside
  this phase; the final run is clean.)

Not done in this phase, explicitly unverified:

- No shader prototype and no baked-sprite prototype were built.
- No Chromium or WebKit pixel probes were run; no screenshots or raw
  pixels were saved. Edge sharpness, semi-transparent edges, clip
  intersection, shadow/filter halos, and WebKit inverse-sampling precision
  are therefore **unverified** and must not be read as proven by the unit
  tests.

Phase 7 gate: before shipping the integration, run rotated, skewed,
scaled and clipped probes in Chromium and Playwright WebKit, save evidence
outside the repository, and close every browser session. If those probes
reject the shader path, fall back to the baked sprite decision above
instead of shipping a partial or soft-edged result.

## Risks and open questions for Phase 7

- `sourceRect` must be the scene-space version of `localBounds`. A
  halo-expanded source rect would need its own transformed-corner math;
  do not silently pass one and expect the element-box AABB.
- Scale-up sharpness depends on the caller's `rasterScale` input; the
  planner budgets pixels but does not choose the scale.
- Combined filter-plus-transform ordering and blur halos in the
  transformed footprint are not covered by this planner's budget; Phase 7
  must prove them or keep combinations on fallback.
- The shared nested-target pixel budget across nested groups is a
  compiler-level check; this planner is per-group.
- Mirrored matrices (negative determinant, accepted by the leaf rules)
  need winding-agnostic quad drawing in the renderer.
- Edge antialiasing at the recovered-source-rect boundary needs a pixel
  probe decision, not a guessed epsilon.

## Files

- `src/scene/group-transform.ts`
- `src/__tests__/group-transform.test.ts`
- `docs/plans/06-group-compositing/decisions/phase-6-group-transform.md`
