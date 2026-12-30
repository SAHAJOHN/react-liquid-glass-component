# Phase 7: Group transform compiler and renderer integration

Date: 2026-12-29
Status: completed

## Changes

- `src/scene/types.ts` adds optional `transform: { matrix, origin }` to `SceneFilteredGroup`;
  `rect` is then the transformed destination AABB and `sourceRect` is the untransformed texture
  box.
- `src/scene/group-transform-pass.ts` implements the matrix-aware inverse-sampling WebGL1 pass:
  it draws a quad over the destination AABB, recovers local points with the inverse effective
  matrix, discards out-of-source samples, applies ancestor rounded clips in shader space and
  source-over blends the sampled premultiplied texture with opacity.
- `src/scene/renderer.ts` validates the transform matrix, keeps blur groups with transforms on
  fallback, paints children and optional color filter into the offscreen target, verifies the
  pre-transform texture rect against `sourceRect`, then runs `createGroupTransformPass` against
  the parent framebuffer. State is restored in the existing `finally` path.
- `src/scene/dom-scene.ts` adds a bounded group transform branch for elements with children and
  a transform/translate/rotate/scale effect when `planGroupTransform` and `planGroupCompositing`
  prove a 2D matrix, isolation, descendant paint safety, layout bounds and budgets. Layout rects
  for descendants are measured in the untransformed group space through a positioned offset
  chain and injected into the isolated child compiler; text range rects are inverse-mapped
  approximately into the same space. The group target keeps ordered color filters (sigma 0) and
  opacity, then receives the conjugated texture-space matrix so the offscreen texture margin
  samples correctly under rotation, scale and skew.
- `src/scene/filtered-group-plan.ts` rejects nested transformed groups in a parent filtered
  group and permits the internal zero-sigma transform-group planning path.
- `web/scripts/verify-css-coverage.mjs` flips the rotated group transform probe to snapshot and
  pixel assertions and adds scaled and ancestor-clipped probe cases. Perspective stays a
  fallback probe.
- `src/__tests__/scene-group-transform-compiler.test.ts` covers translated, scaled,
  filter-plus-transform plus opacity, perspective fallback and singular fallback.
  `src/__tests__/group-transform-pass.test.ts` covers uniforms, clip/geometry rejection,
  dispose and context loss.
- `tsup.config.ts` includes the three new WebGL pass files in the shader compaction plugin.

## Data shapes

- `SceneFilteredGroup.transform?: { matrix: SceneTransform2D; origin: TransformPoint }`.
- `GroupTransformPassInput` carries source/target rects, matrix, destination framebuffer,
  viewport, opacity and viewport-space clips.

## Verification

- Phase 6 planner tests: 54 passed.
- `npx vitest run src/__tests__/scene-group-transform-compiler.test.ts` passed 5 tests.
- `npx vitest run src/__tests__/group-transform-pass.test.ts` passed 3 tests.
- Full `npm test` passed 182 files and 2,363 tests in the final verification run.
- `npx tsc --noEmit`, `npx eslint src --ext .ts,.tsx`, `npm run build` and
  `node scripts/check-dist.mjs` passed.
- Chromium `verify-css-coverage.mjs`: 130 checks passed, including rotated 8 degrees, scaled
  1.5x and ancestor clip probes with shape pixels and outside pixels.
- Playwright WebKit through the same verify function: 128 checks passed with zero console
  errors; rotated, scaled and clipped probes passed.

## Fallback boundaries kept

- Perspective, preserve-3d, 3D transforms, singular matrices, non-2D ancestor transforms and
  scaled ancestors stay native. Blur plus transform, blend plus transform, masks, glass, media,
  protected controls, shadow boundaries, over-budget bounds and non-positioned layout chains
  fall back without partial group pixels.
