# Phase 5: Transform compiler coverage

[Back to overview](overview.md)

## Goal

Wire proven 2D transforms from computed CSS into compile plans for leaves, images, icons,
pseudo-elements and bounded groups.

## Changes

- Extend `src/scene/dom-scene.ts` geometry and transform inspection to accept finite 2D
  rotate, scale, skew, matrix and transform-origin values, plus individual `rotate`, `scale` and
  supported `translate` values. Preserve 3D perspective and unprovable transformed subtree
  fallbacks.
- Reuse `src/scene/affine-icon.ts`, `affine-image-wrapper.ts`, `quarter-turn-image.ts` and
  `image-outline.ts` where they already prove geometry; route other proven leaves through the
  phase 4 transform plan.
- Update paint bounds, clip propagation, stacking and grouping checks for transformed content.
  Transformed children that escape an unproven stacking or clip context must keep native fallback.
- Add compiler integration tests for static and pseudo-element transforms, rotated images and
  icons, bounded groups, overflow and stacking. Extend the coverage fixture and record decisions
  in `docs/plans/04-css-coverage/decisions/phase-5-transform-compiler.md`. Measure bundle delta.

## Data structures

- `TransformPlan { matrix: SceneTransform2D; localBounds; paintedBounds; origin; source: 'transform' | 'individual' | 'affine-path' }`
- Extend compiler geometry with a bounded transform stack for at most the supported depth.

## Verification

Static checks: targeted transform compiler and existing affine tests, `npm test`,
`npm run typecheck`, `npm run lint`, `npm run build` and `node scripts/check-dist.mjs`.

Runtime checks: render rotated, scaled, skewed and translated text, image, inline SVG and
pseudo-element cases in Chromium and Playwright WebKit. Probe transformed corners and clip edges,
check stacking over siblings, and verify unsupported 3D or escaping cases fall back. Run existing
scene and container scripts that touch transforms and shadows. Save evidence outside the
repository and close every agent-browser session.

## Dependencies and owner

Depends on phase 4. Suggested owners are @javascript for compiler transform integration and
@typescript for plan types and tests. Starts wave 4. Shared files are `dom-scene.ts`, existing
affine modules and the coverage fixture.
