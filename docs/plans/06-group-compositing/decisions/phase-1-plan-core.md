# Phase 1: Group compositing plan core and isolation proof

Date: 2026-12-29
Status: completed

## Scope

`src/scene/group-compositing.ts` is a pure planner. No paint, compiler or renderer
wiring changed in this phase, and no public export changed. The module proves
whether one element subtree can composite as a group with a filter, a blend
mode, a 2D transform, or a proven combination of those effects.

## Proof contract

`GroupIsolationProof` fields are pass flags. A ready plan requires all five
fields to be true.

- `stackingContext` passes when the element is not the capture root and the
  element establishes a stacking context through the supplied `createsContext`
  predicate or through its own effect. Own effects are a non-`none` filter, a
  non-`normal` blend mode, a transform family value (`transform`, `translate`,
  `rotate`, `scale`, `perspective`, or `preserve-3d`), or opacity below 1.
- `backdropRootFree` passes when `hasBackdropRootBetween(element, root)` does
  not report a backdrop root and no descendant carries a standard or
  `-webkit-backdrop-filter`.
- `shadowFree` passes when neither the element nor any descendant has a shadow
  root, is a `slot`, or is a custom element by tag name or `is` attribute.
- `escaping` passes when nothing escapes or endangers the group. The proof
  rejects glass panes reported by `containsGlass`, descendants reported by
  `shouldSkip`, an active element inside the element, nested
  `mix-blend-mode` values, fixed descendants, non-`visible`
  `content-visibility`, and descendant masks. Protected content also fails
  this flag. Protected content means canvas, video, audio, iframe, object,
  embed, input, textarea, select, option and button elements, any
  `contenteditable` element, textbox, combobox and searchbox roles, and the
  library ignore, foreground and scene markers. The protected check covers
  the element itself and every descendant. Clip paths on descendants stay
  allowed in this phase.
- `bounds` passes when the checked rect is finite and positive, its
  raster-scaled side lengths stay within `maxTextureSize` (default 4096), its
  scaled pixel count stays within `min(maxPixels, 2,000,000)`, and the subtree
  stays within `maxNodes` (default 600, including the element).
  `proveGroupIsolation` checks `input.bounds`. `planGroupCompositing` checks
  the final output bounds after filter halo and transform effects.

The proof `reason` names the first failed invariant in stacking, backdrop,
shadow, escaping, then bounds order. Style reads and caller predicates that
throw fail closed instead of throwing out of the planner.

Blend isolation is separate from the element stacking flag. An explicit
`isolatedBackdrop` input wins. When it is omitted, derivation walks ancestors
from the element parent up to and including the root, excluding the element
itself. A supplied `createsContext` predicate is authoritative for ancestors.
Without a predicate, an ancestor proves isolation through its own effect, and
the document root element proves isolation as the root stacking context.
Nothing proven returns the existing `planMixBlend` reason
`Blend requires an isolated backdrop`.

## Representations

- `parseGroupFilterChain` accepts a color-only chain, a blur-only chain, or
  one leading `blur(...)` followed by color operations. Tokenization and the
  ratio and hue parsing mirror `backdrop-filter.ts`, and the resulting
  operations are validated with `isSupportedBackdropOps`. Blur stays within
  0 to 200px, color operations stay within eight, saturate, brightness and
  contrast stay within 0 to 4, grayscale, sepia and invert stay within 0 to
  1, and hue rotation normalizes into `[0, 360)`. Blur after a color
  operation, duplicate blur, unknown functions, malformed tokens and
  out-of-range values return `null`. Empty and `none` values return `null`.
- Effects are collected in filter, blend, transform order. `planMixBlend`
  validates blend with group isolation. `planSpriteBlur` proves the blur
  halo. Sigma zero keeps the source bounds unchanged. `planLeafTransform`
  proves the transform with local bounds at the origin.
- `GroupCompositingPlan.sourceBounds` is the pre-effect element bounds.
  `plan.bounds` is the final output bounds. The transform effect carries the
  effective origin-wrapped matrix, the origin, its own `sourceBounds`, and
  `transformedBounds`. With a blur halo, the transform effect source is the
  halo-expanded rect and that rect is transformed through the effective
  matrix. Without a halo, `transformedBounds` follows the painted bounds
  offset from `planLeafTransform`.
- Transform local size resolves from explicit `localSize`, then computed
  style width and height in px, then the bounds size.
- An element with no group effect returns unsupported with reason
  `No group effect present on the element`. Every unsupported plan carries
  empty `effects` and null bounds. A present but unsupported effect therefore
  never produces a ready subset plan.
- The element computed style is read once per public call. The required
  override hooks keep the planner usable where computed style reads are
  unavailable or expensive.

## Fallback reasons

Unsupported plans keep explicit reasons for the native fallback path. Filter
failures report the unsupported filter value. Blur failures reuse the
`planSpriteBlur` reason. Transform failures wrap the leaf reason codes,
including `perspective`, `preserve-3d` and `singular-transform`. Blend
failures reuse the `planMixBlend` reasons. Isolation failures reuse the first
failed proof reason. Invalid input, invalid limits, invalid coordinate
space, empty bounds and unreadable styles each return unsupported without
throwing.

## Verification

Targeted Vitest run:

```text
npx vitest run src/__tests__/scene-group-compositing.test.ts

 ✓ src/__tests__/scene-group-compositing.test.ts (83 tests)

 Test Files  1 passed (1)
      Tests  83 passed (83)
```

Typecheck run:

```text
npx tsc --noEmit
```

The command printed no diagnostics and exited 0.

Lint run:

```text
npx eslint src/scene/group-compositing.ts src/__tests__/scene-group-compositing.test.ts
```

The command printed no warnings or errors and exited 0.

## Handoff notes

Integration callers must pass untransformed bounds and, when the bounds size
cannot describe the local box, an explicit `localSize`. The halo transform
path assumes the filtered rect and the local box share the same local space,
which holds under that caller contract. Integration should pass the compiler
`createsContext` predicate for blend derivation, because the no-predicate
ancestor fallback only recognizes own effects and the document root.
Descendant filter and transform values alone do not fail this proof. Child
paint proof and the shared nested pixel budget stay with the existing
filtered group planning at integration time.
