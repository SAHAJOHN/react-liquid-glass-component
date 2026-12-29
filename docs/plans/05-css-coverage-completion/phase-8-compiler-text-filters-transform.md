# Phase 8: Compiler integration for text, filters and leaf transforms

[Back to overview](overview.md)

## Goal

Integrate text decoration, pseudo content, leaf filters, leaf transforms and bounded parser improvements into the scene compiler.

## Changes

- Update `src/scene/dom-scene.ts` to use the phase 3, phase 4 and phase 5 helpers for proven text leaves, pseudo boxes, isolated leaf sprites and leaf transforms. Accept individual rotate or scale and general 2D transforms only when the leaf plan is ready. Keep perspective, 3D, unproven transforms, animated group transforms and ambiguous clip or stacking cases on fallback.
- Extend `src/scene/paint-box.ts` for four-value background positions, `space` and `round` repeat, and bounded `calc()` gradient stop lengths for gradients and URL images. Explicitly reject color interpolation method syntax that is not painted faithfully instead of silently using the wrong space.
- Update video and canvas handling in `src/scene/dom-scene.ts` to normalize `object-fit: none` and `scale-down` and to parse pixel and keyword `object-position` values where proof is possible.
- Extend compiler integration tests, flip phase 0 coverage cases for text, pseudo, leaf filters and transforms, and add negative fallback cases for 3D, unproven transform geometry, unsupported decoration styles and complex pseudo content.

## Data structures

- Reuse `TextDecorationPlan`, `PseudoContentPlan`, `ElementFilterPlan` and `LeafTransformPlan`.
- `MediaFitPlan { fit: 'cover' | 'contain' | 'fill' | 'none' | 'scale-down'; position: readonly [number, number] }`.

## Verification

Static checks: targeted compiler tests, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `node scripts/check-dist.mjs`.

Runtime checks: run `cd web && node scripts/verify-css-coverage.mjs` in Chromium and Playwright WebKit for combined decoration, pseudo text, leaf filter and transformed leaf cases. Confirm WebKit filter fallback and 3D fallback are still reported. Close every agent-browser session and save evidence in the session temp directory.

## Dependencies and owner

Starts wave 3 after phases 3, 4, 5 and 6. Phase 9 may run in parallel because it owns disjoint helper files. Suggested owners are @javascript for compiler and paint integration and @typescript for plan typing and compiler tests.
