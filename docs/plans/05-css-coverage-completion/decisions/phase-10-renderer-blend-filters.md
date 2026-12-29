# Phase 10 decision: extended backdrop chains shipped; group color filters and mix-blend stay on fallback

Date: 2026-12-29
Status: decided and implemented for extended backdrop chains; group color
filters and `mix-blend-mode` remain native fallback

## Context

Phase 9 chose the WebGL shader route for backdrop chains, group filters and
blend modes, and landed the pure helpers (`parseBackdropFilterChain`,
`planMixBlend`, `MAX_BACKDROP_FILTER_OPS`). Phase 10 wires only the paths
whose exact output, isolation and stacking can be proven against the existing
renderer in this slice.

## Implemented: extended backdrop filter chains

- `src/scene/types.ts`: `SceneBackdrop` gains an optional ordered
  `filterOps` field. The legacy `filterSaturation` / `filterBrightness`
  fields are still emitted, but only when the chain is exactly the legacy
  subset (`[]`, one of saturate/brightness, or saturate then brightness in
  that order), so their meaning never diverges from the ordered chain.
- `src/scene/dom-scene.ts`: the bounded backdrop site and the blurred-group
  descendant guard now use `parseBackdropFilterChain` instead of the legacy
  parser. Every previously supported value keeps its sigma, radius, mask
  handling and legacy fields; chains outside the parser bounds
  (`brightness(4.1)`, `url(...)`, more than eight operations, `drop-shadow`,
  missing or repeated blur) still produce the existing compiler issue and
  native fallback.
- `src/scene/backdrop-relevance.ts`: the relevance prepass parses the chain
  for its blur sigma, so an extended chain gets the same bounded halo as a
  legacy blur and an out-of-bounds chain reachable from a pane still fails
  closed (`regions: undefined`).
- `src/scene/backdrop-pass.ts`: `BackdropPassInput` gains optional
  `filterOps`. When present, the composite shader unpremultiplies the blurred
  color, applies saturate, brightness, contrast, grayscale, sepia, invert and
  hue-rotate in written order (clamping after each operation), then
  remultiplies. Unpremultiplied evaluation is required for the affine
  operations (contrast, invert); the linear operations commute with
  premultiplication, so legacy saturate/brightness output is unchanged. When
  `filterOps` is absent the shader keeps the exact legacy
  saturate-then-brightness code path. Invalid operations (unknown kind,
  out-of-bounds amount, more than eight operations) make `render` return
  `false` before any texture copy, which keeps the existing whole-scene
  fallback contract.
- `src/scene/renderer.ts`: all four backdrop call sites (top level, nested
  filtered group, clip group, opacity group) forward `filterOps` when the
  scene item carries it.
- `src/scene/filtered-group-plan.ts`: backdrop children are rejected when
  `filterOps` fails the shared bounds helper, when legacy saturation or
  brightness is outside `[0, 4]`, instead of reaching the GPU pass.
- `src/scene/backdrop-filter.ts`: adds `isSupportedBackdropOperation` /
  `isSupportedBackdropOps`, the single bounds check shared by the pass and
  the group plan. No parser behavior changed.

Browser proof: the phase 0 `Extended backdrop filter chain` probe in
`web/scripts/verify-css-coverage.mjs` is flipped to a positive snapshot test.
A transparent child over a red container with
`backdrop-filter: blur(4px) brightness(0.5) contrast(0.5)` must paint
`[128, 64, 64]` at the center (brightness then contrast, in written order;
the reverse order would paint `[96, 32, 32]`). An out-of-bounds chain
(`brightness(4.1)`) keeps the fallback assertion. The script passes with
87 checks in headless Chromium (agent-browser). WebKit and Firefox were not
run in this phase; the shader uses only WebGL 1 constructs (constant-indexed
uniform arrays, explicit per-operation branches) but that still needs a
WebKit pixel probe before claiming parity.

## Not implemented: group color filter chains

Status: existing fallback kept. No partial paint.

Exact boundary today:

- A pure blur on an element with children already compiles through the
  isolated capture in `buildElement` and `planFilteredGroup`, which require
  `sigma > 0` and a `blur` sprite-blur plan.
- A color-only chain on a non-leaf element still adds the existing
  `CSS filters outside LiquidGlass require native HTML rendering` issue:
  `readFilter` only proves `none`, identity blur and darkening brightness,
  and the leaf element-filter path requires a leaf or text-only element.
  Group color filters therefore keep native fallback even when every
  descendant is statically paintable.
- `SceneFilteredGroup` has no color-operation field, and the renderer paints
  children into a **premultiplied** offscreen target, blurs it through
  `sprite-blur-pass`, and composites it with source-over. Color operations
  would need an unpremultiply/apply/remultiply pass plus a second bounded
  target inside the shared 2,000,000-pixel nested budget, and the color-only
  capture would need the full blurred-group safety proof (glass panes,
  active elements, masks, blends, nested backdrop roots, clip provenance)
  for a `sigma === 0` plan that the current planners reject.

Why this slice does not ship it: the shader half is the same technique the
backdrop pass now proves, but the compiler half is a new capture branch
interacting with nested backdrop/clip groups and opacity, and there is no
WebKit pixel evidence for semi-transparent premultiplied edges. Shipping the
renderer half without that proof would risk silently wrong alpha edges.
The proven subset that already works is the phase 8 leaf/text element
filter path (Canvas 2D behind a pixel-change probe); group color filters
should reuse this decision's unpremultiplied operation definitions when a
follow-up implements them.

## Not implemented: `mix-blend-mode`

Status: existing fallback kept. The phase 0 `Mix blend mode` probe in
`web/scripts/verify-css-coverage.mjs` still asserts fallback.

Exact boundary today:

- `inspectUnsupported` adds `CSS blend modes require native HTML rendering`
  for every non-`normal` mode, and every leaf, image, mask, transform and
  filtered-group guard rejects non-`normal` modes before painting.
  `hasBackdropRootBetween` also treats a blended ancestor as a backdrop
  root, so blended subtrees inside supported paint stay native.
- `planMixBlend` (phase 9) requires the caller to prove
  `isolatedBackdrop`: the destination must hold exactly the backdrop the
  blend sees. No compiler site can currently prove that. The compiler does
  not prove that no glass pane, backdrop item, mask or nested blend sits
  between the blended element and its stacking-context backdrop, and paint
  order across escaping stacking contexts is the phase 11 problem.

Why this slice does not ship it: a blend shader needs a destination snapshot
read while the group texture composites over the parent framebuffer, plus
the isolation proof above. The phase 9 Chromium Canvas 2D probe proved
Canvas operations only; per the phase 9 decision the WebGL route still
needs its own probe, and without the compiler isolation proof any shipped
subset could blend against the wrong backdrop and paint incorrect pixels
instead of falling back.

## Verification recorded for this phase

- Targeted Vitest: backdrop parser/relevance/pass, compiler chain/card/
  integration, nested and clip backdrop renderer, filtered-group plan,
  opacity GPU, container capture/backdrop/snapshot, mix-blend plan and
  blurred-group compiler suites pass.
- New coverage: ordered reversed legacy operations, every extended kind in
  written order, out-of-bounds and over-length chains on fallback, pass
  uniform upload and invalid-operation rejection without drawing, relevance
  halo for extended chains, `filterOps` forwarding at all four renderer
  call sites, group plan acceptance/rejection, and compiler negative tests
  proving group color filters and mix-blend stay on fallback.
- Browser: `cd web && node scripts/verify-css-coverage.mjs` passes with
  87 checks in headless Chromium, including the flipped positive backdrop
  pixel and the negative out-of-bounds fallback. WebKit and Firefox were
  not run.
- Full static gates were run by the integrator session; see the phase
  report for exact outputs, including the pre-existing typecheck errors in
  the untracked phase 11 stacking-order work that are outside this slice.
