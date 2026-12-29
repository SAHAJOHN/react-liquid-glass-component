# Phase 9 decision: WebGL shader route for blend and backdrop chains

Date: 2026-12-29
Status: decided for Phase 10; pure plan helpers landed, renderer wiring not started

## Context

Phase 9 covers `mix-blend-mode`, extended `backdrop-filter` chains and group
color filters. Phase 10 may only wire the renderer after this comparison. The
current renderer already proves two relevant paths: the WebGL backdrop pass
applies blur, then saturate and brightness in its composite shader
(`src/scene/backdrop-pass.ts`), and filtered groups rasterize into bounded
offscreen WebGL targets (`src/scene/filtered-group-plan.ts`,
`src/scene/renderer.ts`). Leaf color filters already paint through Canvas 2D
behind a pixel-change probe because accepting the `filter` property does not
guarantee changed pixels (`src/scene/image-filter.ts`).

## Options compared

### Isolated Canvas 2D target with `globalCompositeOperation`

Paint the leaf or group on a Canvas 2D target, blend it over a backdrop copy
with `globalCompositeOperation`, then upload the result as a sprite.

- A headless Chromium probe on `about:blank` (HeadlessChrome 158, session
  closed after use) accepted all fifteen non-`normal` blend operations and
  every one changed the sampled pixel.
- Leaf output fits the existing bounded sprite model, but a proven blend also
  needs the backdrop pixels under the leaf, so the target must copy that
  region before drawing. Groups would round-trip Canvas 2D bitmaps into WebGL
  textures that the renderer otherwise never needs.
- Color operations through the Canvas 2D `filter` property changed pixels in
  the same Chromium probe. That does not prove WebKit, where the property can
  be accepted without applying the filter; the existing canvas-filter pixel
  probe in `image-filter.ts` exists for exactly this risk. No WebKit probe was
  run in this phase.

### WebGL shader path

Extend the existing backdrop composite shader with the bounded color
operations, and composite proven groups from their offscreen targets with a
blend shader that reads the already painted scene as its backdrop.

- Reuses the backdrop pass and nested offscreen targets instead of adding a
  second rasterization model, and keeps glass, backdrop sampling and clip
  isolation in the one place that already proves them.
- Costs per-mode shader code for the fifteen blend operations and a chain
  loop for backdrop color operations, plus the existing isolation and pixel
  budget proofs before any new scene item is emitted.
- Does not depend on Canvas 2D `filter` behavior in any engine.

## Decision

Choose the WebGL shader path for Phase 10 group blend modes, group filters
and extended backdrop chains. Keep the Canvas 2D blend operations as a
documented fallback for leaf sprites only, and only after a WebKit pixel
probe proves the same operations there. Do not route backdrop color chains
through the Canvas 2D `filter` property.

The pure helpers land regardless of renderer wiring:

- `src/scene/mix-blend-plan.ts` validates the sixteen computed blend modes
  against exact Canvas operations, requires a caller-proven isolated backdrop
  for every non-`normal` mode and proven bounds for groups, and returns an
  explicit unsupported reason otherwise. `normal` is always ready.
- `src/scene/backdrop-filter.ts` keeps `parseBackdropFilter` unchanged and
  adds `parseBackdropFilterChain` for one leading blur plus up to eight
  ordered color operations with the finite bounds recorded in the tests.

## Consequences

- Phase 10 wires blend and backdrop chains only for proven isolated,
  bounded targets inside the existing depth and pixel budgets. Ambiguous
  stacking, glass panes, nested backdrop roots and unproven isolation keep
  native fallback.
- A Playwright WebKit pixel probe for blend operations and for any future
  Canvas 2D leaf route is a Phase 10 gate, not a Phase 9 result.
- No public exports, fallback classes or renderer behavior change in this
  phase.

## Verification recorded for this phase

- Targeted Vitest: `backdrop-filter.test.ts` and `scene-mix-blend-plan.test.ts`
  pass (93 tests), covering chain order, bounds, negative cases and legacy
  parser compatibility.
- Capability probe: headless Chromium on `about:blank` only. All fifteen
  blend operations were accepted and changed pixels; Canvas 2D grayscale
  filtering changed pixels; WebGL and WebGL2 contexts were available. The
  probe session was closed after use. WebKit and Firefox were not run.
- Full static checks (`typecheck`, `lint`, `npm test`, build) were not run in
  this helper phase by assignment; the integrator owns that gate.
