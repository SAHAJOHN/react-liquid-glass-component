# Phase 8 decision record: compiler integration for text, filters and leaf transforms

Date: 2026-12-29

## What changed

- Text decorations ride the existing bounded text-effect bitmap. Combined
  gradient, shadow and stroke plans from phase 3 paint unchanged, except the
  fill pass now suppresses legacy approximate lines when decorations are
  painted as their own layer. Plain decorated single text leaves (including
  overline combinations) go through the same bounded effect path when the
  decoration is solid, non-skipping and pixel-explicit, the leaf is a single
  text node, and no ancestor carries a decoration. Rich inline text, wavy or
  dotted styles, skip-ink, and non-explicit thickness or offset keep the
  legacy paint or fallback.
- Pseudo-element generated content integrates in `dom-scene.ts`. When
  `measurePseudoBox` reports unsupported, `measurePseudoContent` and
  `paintPseudoContent` run with an asset-cache adapter for single URL
  backgrounds, and the generated-content issue is dropped only when the plan
  and paint both succeed. Counters, `attr()`, replaced content, unsupported
  layouts and overflowing generated text keep the original issue. The pseudo
  cache key now includes content, background source fields and font fields
  for the legacy, content and transformed paths, so text and image pseudos
  cannot collide with empty-box entries. Legacy `measurePseudoBox` and
  `paintPseudoBox` behavior is unchanged.
- Leaf element filters integrate for three bounded shapes: leaf boxes with
  their own background or border paint, inline SVG leaves, and single text
  leaves whose bounded bitmap is already produced. `filterError` is removed
  only when `inspectElementFilter` is ready and `paintElementFilter`
  succeeds; a failed paint re-adds the issue. Group filters, media, glass,
  opacity groups, unsupported functions, `drop-shadow`, blur chains and
  inert Canvas filters keep native fallback. The existing isolated image
  filter path is unchanged and takes precedence for image elements.
- `paint-box.ts` now resolves three and four value background positions
  (percentages against area minus tile, matching computed-style `calc()`
  serialization), `space` and `round` background repeats for gradients and
  URL images within the existing tiling budget, and bounded `calc()`
  gradient stop lengths with unit checking. Gradient interpolation method
  syntax (`in oklab`, `in hsl longer hue`, and equivalents) is rejected
  explicitly because Canvas gradients cannot express that color space.
- Video and canvas media normalize `object-fit: none` and `scale-down` on
  the static-canvas sprite path, which already rasterizes the fitted size.
  Pixel, keyword and edge-offset `object-position` values prove there
  through the shared background-position parser. Live media keeps keyword
  and percentage positions as renderer fractions and keeps `none`,
  `scale-down` and length positions on fallback, because live media items
  cannot express them.
- Leaf transforms integrate through bounded sprite rasterization. A proven
  leaf box (resolved px border-box size, no children or pseudo boxes, no
  clip, mask, backdrop, border image or marker paint, axis-aligned
  ancestors only, and a transformed AABB matching the plan) paints its box,
  outer shadow and inset shadow into one source bitmap and transforms it
  with `paintLeafTransformPlan`, using `spriteBounds` for the scene item.
  Transformed pseudo boxes whose only unsupported detail is the transform
  use the same sprite path on a transform-neutralized measurement. Existing
  quarter-turn image, affine image wrapper and affine icon proofs keep
  their paths. Perspective, 3D, singular matrices, group transforms and
  ambiguous stacking keep native fallback.

## Remaining fallback boundaries

- Decorated text in blurred groups, rich inline text, and any decoration
  the phase 3 inspector rejects.
- Pseudo content with masks, counters, `attr()`, replaced content,
  background images beyond one cached URL layer, or transformed boxes with
  masks.
- Leaf filters combined with transforms, box shadows on leaf boxes,
  outlines, clips, masks, backdrop filters, border images, or opacity
  groups; SVG leaves with their own box paint.
- Background repeats or positions beyond the bounded parser, calc stops
  with unit mismatches, and named gradient interpolation methods.
- Live video and canvas `object-fit: none` and `scale-down`, and live
  length `object-position` values.
- Leaf transforms needing px-resolved sizes, media or form leaves,
  interactive targets, list markers, or non-axis-aligned ancestors; group
  transforms remain a follow-up. Filtered transformed leaves fall back.

## Verification

- Targeted suites pass: `scene-compiler-text-filters-transform` (16 tests),
  `scene-paint-box-position-repeat` (9 tests), `scene-text-effects` (25
  tests), plus the pseudo, element-filter, image-filter, static-media,
  transform and gradient suites.
- Full suite: `npm test` passes 167 files and 2075 tests. `npm run
  typecheck` and `npm run lint` are clean.
- `cd web && node scripts/verify-css-coverage.mjs` passes with 85 checks.
  The leaf-transform and pseudo-content probes now assert snapshot routes
  and pixels, a leaf-filter probe respects the Canvas filter capability
  probe, and new probes cover four-value positions, space and round
  repeats, calc stops and interpolation-method fallback. Open Shadow DOM,
  mix-blend and extended backdrop-chain probes stay on fallback.
