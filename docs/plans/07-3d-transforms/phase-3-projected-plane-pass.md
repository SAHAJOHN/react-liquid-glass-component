# Phase 3: Projected plane WebGL pass and prototype gate

[Back to overview](overview.md)

## Goal

Implement and prove the bounded WebGL1 pass that samples a source texture
through an inverse plane homography, with backface culling, clipped projected
polygons, local and ancestor clip coverage, masks, opacity and alpha-correct
output.

## Changes

- Add `src/scene/projected-plane-pass.ts` with a lazy WebGL1 program and a
  bounded input contract independent of compiler integration. Accept the
  source texture, source rect, texture dimensions, projected clipped polygons
  or target AABB, inverse homography, parent framebuffer, destination and
  viewport sizes, opacity, destination-space clips, optional local clips,
  optional mask texture/rect, backface state and budget inputs.
- Validate every input before allocation or draw: finite homography,
  invertibility, positive source and destination geometry, convex polygon
  winding and area, supported clip spaces, mask bounds, texture side limits,
  pixel budget and polygon count. Return `false` on invalid input, context
  loss, shader/GL errors or failed setup.
- Draw one triangulated fan per clipped convex polygon over the destination
  framebuffer. In the fragment shader recover the local point with the inverse
  homography, discard outside the local source rect, apply ancestor rounded
  clips in destination coordinates and local rounded clips in recovered local
  coordinates, sample the alpha mask, apply opacity and output premultiplied
  color with source-over blending. Respect backface visibility before sampling.
- Add a throwaway browser prototype and pixel probes in Chromium and Playwright
  WebKit for `rotateY`, `rotateX`, `matrix3d`, `perspective()`, translateZ,
  scale, semi-transparent edges, ancestor clip, local clip, mask, backface
  hidden and a near-plane clipped polygon. Compare against a baked sprite
  reference for sharpness and edge alpha. Save raw output outside the repo,
  close every session and record the keep or reject decision in
  `docs/plans/07-3d-transforms/decisions/phase-3-projected-plane-pass.md`.
- Add mocked GL unit tests in
  `src/__tests__/projected-plane-pass.test.ts` for validation, uniforms,
  polygon draw calls, texture binding, clips, masks, backface and dispose.

## Data structures

- `ProjectedPlanePassInput { texture; sourceRect; textureWidth; textureHeight; inverseHomography; polygons; viewportWidth; viewportHeight; destinationFramebuffer; destinationWidth; destinationHeight; opacity; clips?; localClips?; mask?; backfaceVisible?; maxTextureSize? }`.
- `ProjectedPlanePass { render(input): boolean; dispose(): void }`.

## Verification

Static checks: targeted Vitest, `npm run typecheck`, `npm run lint`, `npm test`,
`npm run build` and `node scripts/check-dist.mjs`.

Runtime checks: Chromium and Playwright WebKit prototype probes with positive,
negative and regression pixels. Save evidence in the session temp directory and
close every agent-browser session.

## Dependencies and owner

Starts wave 1 after phase 0 on a new disjoint module. Suggested owners are
@frontend-architect-nextjs for shader and projection review and @javascript for
implementation and probes.
