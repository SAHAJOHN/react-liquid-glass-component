# Phase 5: Mix-blend compiler and renderer integration

Date: 2026-12-29
Status: completed

## Changes

- `src/scene/types.ts` adds optional `blendMode` to `SceneFilteredGroup`.
- `src/scene/filtered-group-plan.ts` accepts a proven non-normal blend mode, allows zero-sigma
  blend groups (and combined filter plus blend groups), validates the mode and counts a
  destination snapshot budget (`pixels + 3200`) in the shared 2,000,000 pixel budget.
- `src/scene/dom-scene.ts` emits a bounded blend group when `planGroupCompositing` proves an
  isolated backdrop and the subtree passes the same child safety checks as blurred groups (no
  glass, media, protected controls, masks, backdrop root, nested blend, fixed descendant,
  shadow boundary or custom element). The isolated child compiler ignores the root's own
  `mix-blend-mode`, `filter` and `opacity`; the outer plan re-applies group opacity, ordered
  color ops and the blend mode. Unproven cases keep the blend issue and native fallback.
- `src/scene/renderer.ts` draws the group into the offscreen target, applies the optional color
  pass, then composites through `createGroupBlendPass` with the parent framebuffer as the
  destination snapshot. Clips are converted to viewport space and passed with opacity; the
  existing `finally` restores renderer state after the pass.
- `web/scripts/verify-css-coverage.mjs` flips the isolated blend probe to a split-backdrop
  multiply test (sky and yellow halves plus an untouched outside pixel), flips the blended child
  card probe to screen-over-blue with card/root unchanged pixels, keeps the unisolated blend
  probe as a fallback check, and adds an unsupported `plus-lighter` fallback probe.
- `src/__tests__/scene-group-blend-compiler.test.ts` covers a proven blend target, combined
  filter plus blend plus opacity, unisolated fallback and nested blend fallback.

## Data shapes

- `SceneFilteredGroup.blendMode?: MixBlendMode`.
- `GroupBlendPassInput` from Phase 4 consumes `groupTexture`, destination framebuffer geometry,
  viewport rect, clips, opacity and mode.

## Verification

- `npx vitest run src/__tests__/scene-group-blend-compiler.test.ts` passed 4 tests.
- `npx vitest run src/__tests__/group-blend-pass.test.ts` passed 19 pass tests; Phase 4's
  throwaway Chromium probe verified all 16 modes, alpha and clip at tolerance 4.
- `npx tsc --noEmit` and `npx eslint src --ext .ts,.tsx` passed.
- `cd web && node scripts/verify-css-coverage.mjs` passed 130 checks in Chromium including the
  blend probes. Playwright WebKit passed 128 checks with no console errors.
- Negative probes confirm unisolated and unsupported modes keep the CSS background and do not
  return a snapshot route.

## Fallback boundaries kept

- Unisolated blend, nested blend descendant, blend inside a card without an isolating ancestor,
  glass/media/protected/mask/backdrop-root inside the group, unsupported keyword, transform
  combined with blend (kept for the transform branch or fallback), and over-budget groups.
- `normal` stays on source-over without allocating a blend pass.
