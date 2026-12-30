# Phase 2 decision: group filter pass and filtered-group data shape

Date: 2026-12-29
Status: pass and plan data shape implemented; renderer/compiler integration is a later phase

## Decision

Extend the existing offscreen filtered group instead of adding a second group
model. `SceneFilteredGroup` gains optional ordered `filterOps`, and `sigma`
may be `0` only when a non-empty color pass is present. A new bounded WebGL 1
fullscreen pass applies those operations to the premultiplied group target
with the same operation math, bounds, kind codes and written order already
used by the backdrop pass. No compiler or renderer wiring changes in this
phase, and no new public package export.

## Group filter pass (`src/scene/group-filter-pass.ts`)

Contract: `createGroupFilterPass(gl)` returns
`{ render(input): WebGLTexture | null, dispose() }` where input is
`{ texture, width, height, filterOps }` in texture pixels.

- Fragment shader unpremultiplies (`alpha > 0.0 ? rgb / alpha : vec3(0.0)`),
  applies each op in written order with `clamp(..., 0.0, 1.0)` after every
  op, then outputs premultiplied `vec4(rgb * alpha, alpha)`.
- Ops upload as two `vec4` arrays (kind codes `saturate 0, brightness 1,
  contrast 2, grayscale 3, sepia 4, invert 5, hue-rotate 6`, then amounts)
  plus `u_opCount`, capped at the existing 8-op limit.
- Validation runs before any allocation, binding or drawing: texture present
  and not the pass's own output, safe-integer positive width/height within
  `MAX_TEXTURE_SIZE` when available, and non-empty
  `isSupportedBackdropOps(filterOps)`. Invalid input returns `null` without
  poisoning later valid renders.
- Program, quad and one reusable RGBA8 output texture/framebuffer are created
  lazily on the first valid render and resized only on size change
  (`CLAMP_TO_EDGE`, `LINEAR`). Compile/link failure, incomplete framebuffer,
  GL errors during setup or after the draw, and context loss fail closed:
  `null` is returned, owned resources are released, and the failure is cached.
  `dispose()` is idempotent and safe before any render or after context loss.
- The input binds on texture unit 0 and unit 0 is left active. The pass does
  not restore the caller's program, buffer, framebuffer, viewport, blend or
  scissor state; the renderer must restore them in `finally` (documented in
  the module). The returned texture is pass-owned and valid only until the
  next render, dispose, failure or context loss.

## Filtered-group plan (`src/scene/filtered-group-plan.ts`, `src/scene/types.ts`)

- `FilteredGroupPlanInput` accepts optional `filterOps`. Provided ops must be
  non-empty and satisfy `isSupportedBackdropOps`; `sigma` must be finite and
  `>= 0`, and `sigma === 0` requires those ops. Top-level `sigma: 0` without
  ops stays unsupported, preserving existing callers. Nested filtered-group
  children carrying invalid ops, or a negative/non-finite sigma with ops, are
  rejected; nested sigma-0 groups without ops (internal clip groups) keep
  their existing acceptance.
- Color-only (`sigma: 0`): the sprite-blur plan is skipped, `rect` equals
  `sourceRect` (no halo), and `filterOps` is carried on the result. Source
  pixels over 2,000,000 return `capacity` so the existing scale-retry loop
  applies.
- Blur plus color: the existing blur halo plan is unchanged and `filterOps`
  is added. Its budget additionally counts one same-size color output
  (`3 * blurTarget + 2 * source + 32 > 2,000,000` returns `capacity`).
- Nested inspection: `planSpriteBlur` with sigma 0 returns identity, which
  the inspect path already accepts without blur work. A filtered group with
  ops now also records a per-depth color target of `width * height`, summed
  into the existing 2,000,000 nested budget alongside targets, extra work,
  blur work and inputs. Legacy trees keep the cut-clip-only inspection gate;
  a tree containing filter ops always inspects so nested color outputs are
  counted. Results without `filterOps` carry no `filterOps` property.

## Verification

- `npx vitest run src/__tests__/group-filter-pass.test.ts src/__tests__/scene-group-filter-plan.test.ts src/__tests__/scene-filtered-group-plan.test.ts`
  — 3 files, 67 tests passed (27 pass, 19 new plan, 21 legacy plan).
  Pass tests mock WebGL like the existing backdrop/sprite-blur pass tests and
  cover shader order/clamp/remultiply, every kind code, invalid input before
  allocation, resize/reuse, feedback rejection, dispose idempotence,
  context loss, compile/link failure, incomplete framebuffer and setup GL
  error. Plan tests cover color-only, blur-plus-color, legacy unchanged,
  invalid/empty/over-limit ops, scale retry, and nested within/over budget.
- `npx tsc --noEmit` — exit 0, no errors on the final run. (An earlier
  parallel-wave run briefly reported one unrelated error in the concurrently
  edited Phase 4 test file `src/__tests__/group-blend-pass.test.ts`; it was
  gone by the final run.)
- `npx eslint src/scene/group-filter-pass.ts src/scene/filtered-group-plan.ts src/scene/types.ts src/__tests__/group-filter-pass.test.ts src/__tests__/scene-group-filter-plan.test.ts`
  — clean, exit 0. Prettier was applied to the new files.

Not done here, explicitly unverified: no renderer/compiler integration, no
Chromium or WebKit pixel probe of the new pass, and no full `npm test` run
(other wave-1 work was in progress). Semi-transparent edge behavior follows
the shader's unpremultiply/clamp/remultiply semantics but still needs the
Phase 3 pixel proof.

## Files

- `src/scene/group-filter-pass.ts`
- `src/scene/filtered-group-plan.ts` (plan + nested budget only)
- `src/scene/types.ts` (`SceneFilteredGroup.filterOps` only)
- `src/__tests__/group-filter-pass.test.ts`
- `src/__tests__/scene-group-filter-plan.test.ts`
- `docs/plans/06-group-compositing/decisions/phase-2-group-filter-pass.md`
