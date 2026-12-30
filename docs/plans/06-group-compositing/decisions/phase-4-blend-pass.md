# Phase 4: Destination snapshot blend pass

Date: 2026-12-29
Status: implemented as a standalone helper; renderer integration belongs to Phase 5

## Decision

Keep the destination snapshot WebGL 1 pass in `src/scene/group-blend-pass.ts`.

The pass copies the parent framebuffer region covered by the group rect into a
pass-owned region-sized texture with `copyTexSubImage2D`, then draws one quad
into the parent framebuffer with blending disabled. The fragment shader
samples the premultiplied group texture and the destination snapshot,
unpremultiplies both, applies the CSS blend function, and writes the
alpha-correct premultiplied result directly.

No framebuffer is allocated for the snapshot. `copyTexSubImage2D` writes the
texture directly, and the snapshot is only ever sampled.

## Contract

- `createGroupBlendPass(gl)` returns `{ render(input): boolean, dispose(): void }`.
  The program compiles lazily on the first valid render. Compile, link,
  missing-uniform and quad-allocation failures latch the pass off and return
  `false` from `render` instead of throwing.
- `blendModeCode(mode)` maps the sixteen CSS keywords to shader codes 0 to 15
  (`normal` is 0). Unknown values, including inherited object property names,
  return `null`.
- `render` rejects, before any program, texture, copy or draw work:
  - a disposed pass, a lost context, a missing group texture, or an undefined
    destination framebuffer (`null` selects the default framebuffer)
  - non-finite or empty `rect`, non-positive viewport size, non-integer or
    non-positive destination and group pixel sizes
  - opacity outside `0..1`
  - an unsupported mode
  - a copy region outside the destination bounds, computed as
    `copyX = round(rect.x * scaleX)`, `top = round(rect.y * scaleY)`,
    `copyW = ceil(rect.width * scaleX)`, `copyH = ceil(rect.height * scaleY)`,
    `copyY = destinationHeight - top - copyH`
  - a snapshot over the shared 2,000,000 pixel scratch budget
  - a side over `maxTextureSize` when provided, otherwise over the queried
    `MAX_TEXTURE_SIZE` when that query returns a positive finite number.
    The side limit applies to the snapshot and to the group texture size.
  - more than four clips, a clip whose space is not `viewport`, or invalid
    clip geometry (`width`/`height`/`radius` below zero, roundness at or below
    zero, or non-finite values)
  - a mask whose texture is missing, whose space is not `viewport`, or whose
    rect is empty or non-finite
- Opacity `0` is valid input. After validation the pass returns `true` without
  copying or drawing, matching the backdrop pass skip for invisible layers.
- The caller restores its program, buffer, viewport and blend state after a
  render. The pass disables blend and scissor test for its own draw, leaves
  `TEXTURE0` active, and leaves the destination framebuffer bound.
- `dispose()` is idempotent. It deletes the program, quad buffer and snapshot
  texture at most once and makes later renders return `false`.

## Shader math

Blend functions follow CSS Compositing and Blending Level 1.

- Separable modes use per-channel functions for multiply, screen, overlay,
  darken, lighten, color-dodge, color-burn, hard-light, soft-light,
  difference and exclusion. Spec edge cases are kept: color-dodge returns 0
  for a zero backdrop channel and 1 for a unit source channel, color-burn
  returns 1 for a unit backdrop channel and 0 for a zero source channel, and
  soft-light uses the piecewise `D(cb)` curve.
- Non-separable modes use `Lum` weights `0.3/0.59/0.11`, `Sat`, `ClipColor`,
  `SetLum` and `SetSat` helpers. Hue and saturation swap saturation between
  backdrop and source, color takes the source color at backdrop luminance,
  and luminosity takes the backdrop color at source luminance.
- Effective source alpha is
  `As = group.a * opacity * clipCoverage * maskAlpha`.
  The premultiplied source sample is scaled by the same coverage before
  unpremultiplying, so partial clip coverage scales alpha and color together.
- With `Cs` and `Cb` unpremultiplied, the shader writes the premultiplied
  result `As(1-Ab)Cs + As*Ab*B(Cb,Cs) + (1-As)Ab*Cb` and alpha
  `As + Ab - As*Ab`. For `normal`, `B = Cs`, which reduces to source-over.
- A pixel with zero coverage is discarded. Because blending is disabled for
  the draw, discard leaves the destination pixel untouched.
- Clip coverage reuses the backdrop pass approach: `studioSdf` over
  viewport-space clip rects with radius and roundness, anti-aliased by
  `0.75 / min(scaleX, scaleY)`.
- Mask alpha is sampled from the mask texture at
  `vec2(maskLocal.x, 1.0 - maskLocal.y)`, matching the backdrop pass mask
  upload convention. A point outside the mask rect has zero coverage.

## Evidence

Unit coverage in `src/__tests__/group-blend-pass.test.ts` (19 tests) covers
mode mapping for all sixteen modes plus invalid and inherited names, copy
coordinate math for integer and fractional scales, texture unit binding,
sampler and mode uniforms, clip packing, mask binding, snapshot reuse and
resize, zero-opacity skip, shader compilation failure latch, fragment uniform
limit rejection, snapshot allocation error recovery, context loss, dispose
idempotence, and rejection of invalid mode, opacity, rect, viewport, pixel
sizes, out-of-bounds copy regions, over-budget snapshots, texture size limits,
clips and masks before any allocation, copy or draw. Shader source assertions
check the unpremultiply guards, every mode branch, and the premultiplied
output and alpha terms, since GLSL cannot execute under jsdom.

A throwaway Chromium probe bundled the real module with esbuild, drove it
through agent-browser, and read pixels back from a destination framebuffer.
It checked all sixteen modes at opaque alpha, normal and multiply with a
semi-transparent source, multiply with a semi-transparent destination,
multiply at half opacity, screen with both sides semi-transparent, and a
multiply clipped to the left half. Result: 67 checks passed, 0 failures,
within a 4-per-channel tolerance against a JavaScript reference
implementation of the same spec formulas. The probe script and its raw output
live in the session temp directory, outside the repository. Every
agent-browser session was closed after the run.

WebKit pixel evidence is deferred to the Phase 5 integration probes. The
cached playwright-core expects a `webkit-2248` build that is not installed,
and pointing it at the cached `webkit-2405` build instead hung launching a
page (`browser.newPage` protocol error after the mismatched process was
terminated). No honest WebKit result exists yet. Firefox is unverified:
agent-browser reported `Firefox not found. Install Firefox 150+ ... or pass
--executable-path` and its session was closed. Headless evidence never proves
real iPhone behavior.

## Verification run for this helper

- `npx vitest run src/__tests__/group-blend-pass.test.ts` passes 19 tests.
- `npx eslint src/scene/group-blend-pass.ts src/__tests__/group-blend-pass.test.ts`
  exits 0.
- `npx tsc --noEmit` reports no errors in the new files. Errors that remain
  belong to concurrently edited files from other agents (see the handoff to
  the integrator for the exact list at run time).
- The Chromium probe described above passes 67 checks with 0 failures.

## Open items for integration

- Phase 5 owns the Playwright WebKit pixel probes for separable and
  non-separable modes, plus alpha coverage over a split backdrop.
- The shader compiles as one program with an integer mode uniform. If a
  device rejects it under a tight fragment uniform limit, `render` returns
  `false` and the caller keeps the native fallback.
- Group textures must cover `rect` in the parent frame with the same
  orientation as an FBO texture sampled at `vec2(local.x, 1.0 - local.y)`.
  The caller owns that mapping, as it does for the backdrop pass mask upload.
- `normal` mode is supported by this pass for completeness. Whether the
  renderer routes normal blends through source-over instead stays a Phase 5
  integration choice.
- This helper adds no public export and no runtime dependency.
