# Phase 3 decision: projected plane WebGL pass

## Decision

Keep. `src/scene/projected-plane-pass.ts` implements the bounded WebGL1
projected-plane pass from the Phase 3 contract, and the runtime probe passed
in both Chromium (agent-browser) and Playwright WebKit with the same
computed-reference pixels.

## Contract implemented

- `createProjectedPlanePass(gl)` returns `{ render(input), dispose() }`.
  Inputs are plain number arrays: a row-major 9-number
  `inverseHomography` mapping destination viewport CSS `(x, y)` to local
  homogeneous coordinates, convex clipped `polygons` in destination viewport
  CSS coordinates, viewport and destination sizes, destination framebuffer,
  opacity, destination-space `clips`, local-space `localClips`, an optional
  alpha `mask`, and budget inputs.
- Validation runs before any program allocation or draw and returns `false`
  (never throws for GL setup failures) on: missing texture, non-positive or
  non-finite source rect, texture dimensions outside `(0, maxTextureSize]`
  (default 4096, must be a positive safe integer when provided), a
  non-finite or singular homography, non-convex / zero-area / fewer than
  3-vertex polygons, opacity outside `[0, 1]`, non-positive viewport or
  destination sizes, destination pixels over `maxDestinationPixels`
  (default 2,000,000), more than `MAX_SCENE_CLIPS` clips in either clip list,
  negative clip radius, non-positive clip roundness, negative clip rect
  sizes, an invalid mask texture/rect, a non-boolean `backfaceVisible`,
  context loss, shader/link errors, and a GL error reported after drawing.
  Invertibility uses a scale-invariant determinant test:
  `|det| > 1e-12 * (row0 norm * row1 norm * row2 norm)`.
- Allocation bounds internal to this module: at most 1024 polygons and
  16384 polygon points per render.
- No-op semantics, after full validation: `opacity === 0`, an empty polygon
  list, and `backfaceVisible === false` return `true` without allocating a
  program, binding textures, or drawing. For a hidden backface the caller has
  already decided visibility; this pass only validates and reports success.
- Drawing fans each convex polygon (`TRIANGLES`), uploads the fan each render
  to a reused buffer (`DYNAMIC_DRAW`), binds the destination framebuffer with
  `viewport(0, 0, destinationWidth, destinationHeight)`, disables the scissor
  test, enables `BLEND` with `FUNC_ADD` and `(ONE, ONE_MINUS_SRC_ALPHA)`, and
  never clears the destination.
- The fragment shader recovers `local = (H * (v_screen.x, v_screen.y, 1)).xy / w`
  with a scale-relative guard on `w`, discards outside `sourceRect`, applies
  destination clips in viewport coordinates and local clips in recovered
  local coordinates through the shared rounded-rect SDF coverage
  (`aa = 0.75 / u_ratio`, `u_ratio = destinationWidth / viewportWidth`), then
  samples the optional mask alpha (outside the mask rect means coverage 0,
  matching the existing group blend pass convention; mask UV is flipped in Y
  like renderer uploads). Source UV is
  `(local - sourceRect.xy) / sourceRect.zw` sampled as
  `vec2(uv.x, 1.0 - uv.y)`, so the texture is assumed to cover `sourceRect`
  exactly; `textureWidth`/`textureHeight` are budget inputs, not a sub-rect
  mapping. Premultiplied output is `pixel * (opacity * coverages)`.
- The source texture binds to unit 0 and the mask to unit 1 when present;
  `TEXTURE0` is restored as the active texture after every draw, including
  after a reported GL error. `dispose()` deletes program, shaders and buffer
  and is idempotent; rendering after dispose returns `false`.
- Core uniforms (`u_source`, `u_sourceRect`, the three homography rows,
  `u_viewport`, `u_ratio`, `u_opacity`) are required at link time. Clip,
  local-clip and mask uniform locations are optional at link time because a
  compiler may optimize unused arrays out; if an input actually needs a
  missing clip/mask location the render fails closed with `false` instead of
  drawing unclipped.

## Runtime probe

Throwaway harness kept outside the repo under the session temp directory
`plan07/phase3/` (`probe-entry.ts`, `index.html`, `bundle.js`, raw JSON
outputs). It builds a 200x200 WebGL canvas, uploads a 64x64 four-quadrant
canvas texture (red/green/blue/yellow) with `UNPACK_FLIP_Y_WEBGL`, solves a
forward homography from the local square to the destination quad
`(28,42) (172,28) (156,158) (44,172)`, inverts it for the pass input, renders
each case over a cleared transparent destination, and reads pixels with
`readPixels`. Expected colors come from the computed forward homography
points, not from a baked sprite.

Homography round-trip error (forward then inverse at the four local corners):
`2.842170943040401e-14`.

Cases (8 cases, 17 probes, all passing in both engines):

| Case | Probes |
| --- | --- |
| perspective quad | local (16,16) red, (48,16) green, (16,48) blue, (48,48) yellow, (6,6) red, outside (8,8) background |
| destination clip (rect width 95) | (16,16) red kept, (48,16) clipped to background |
| local clip (local rect 0,0,32,64) | (16,16) red kept, (48,16) clipped to background |
| mask (left half opaque) | (16,16) red kept, (48,16) masked to background |
| backface hidden | returns true, (16,16) stays background |
| triangle polygon (near-plane clipped shape) | (16,16) red inside, (48,48) background outside the triangle |
| opacity 0.5 | (16,16) reads `[128, 0, 0, 128]` |
| non-convex polygon | render returns false, target untouched |

Exact commands run:

```text
/Users/johnnydev/developer/personal/react-liquid-glass-component/node_modules/.bin/esbuild \
  probe-entry.ts --bundle --platform=browser --format=iife --outfile=bundle.js
agent-browser --session plan07p3 open "file://<temp>/plan07/phase3/index.html"
agent-browser --session plan07p3 wait 800
agent-browser --session plan07p3 eval --stdin   # window.__probeDone + JSON results
agent-browser --session plan07p3 console
agent-browser --session plan07p3 close          # session closed, confirmed "Browser closed"
node webkit-probe.mjs                            # Playwright WebKit, browser closed in finally
```

Evidence files in the same temp directory: `chromium.json` and
`webkit-raw.json` (both `allPass: true`; the page payload carries a static
`engine: "chromium-webgl"` label string from the harness, so the wrapper
files are authoritative for which engine ran). Chromium was agent-browser's
Chrome 158 headless; WebKit was Playwright-core WebKit from the pre-existing
session temp install. No agent-browser session was left open. Firefox was
not attempted; headless evidence does not prove iPhone Safari behavior.

Not probed by this harness: exact edge-antialias pixel values (probes are
interior and near-corner points), a destination/viewport ratio other than 1
(ratio 2 is asserted at the mock-GL uniform level only), a non-zero-origin
`sourceRect`, and CSS-level `rotateX`/`rotateY`/`matrix3d`/`perspective()`
forms, which belong to the parser/planner phases that feed this pass. Local
clip antialiasing reuses the destination ratio term; a local Jacobian term
was not factored in.

## Static verification

```text
npx vitest run src/__tests__/projected-plane-pass.test.ts   # 10 passed
npm run typecheck                                           # see note below
npm run lint                                                # see note below
npx eslint src/scene/projected-plane-pass.ts src/__tests__/projected-plane-pass.test.ts  # exit 0
npm run build                                               # exit 0, ESM/CJS/DTS success
node scripts/check-dist.mjs                                 # OK 4 entries...
```

At verification time the whole-repo `npm run typecheck` (exit 2) and
`npm run lint` (exit 1) reported only diagnostics in
`src/scene/matrix4.ts`, a parallel Phase 1 file being edited in the same
workspace during this phase; no diagnostics referenced the files added here.
The lead should re-run both once the parallel work settles. The new module
is not yet reachable from the package entry, so `npm run build` succeeding
does not by itself prove dist inclusion; entry/tsup wiring is integrator
work outside this phase.

## Files

- `src/scene/projected-plane-pass.ts` (new)
- `src/__tests__/projected-plane-pass.test.ts` (new, mocked GL: validation,
  fan draw calls, homography/clip/mask uniforms, texture-unit restore,
  no-op and fail-closed paths, dispose)
- `docs/plans/07-3d-transforms/decisions/phase-3-projected-plane-pass.md` (this note)
