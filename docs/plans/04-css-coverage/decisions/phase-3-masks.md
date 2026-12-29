# Phase 3 clipping and masks

Date: 2026-12-29

## Implementation

- `src/scene/clip-shapes.ts` parses basic `clip-path: inset(...)` with optional uniform round
  radius, `circle(...)` including position and closest/farthest side, `ellipse(...)` and
  `polygon(...)` as bounded alpha masks, and legacy `clip: rect(...)` on absolute or fixed boxes.
- `dom-scene.ts` adds parsed clip shapes to the inherited scene clip stack for the element and
  its descendants. Unsupported path syntax and complex clip expressions keep fallback.
- Single-layer mask gradients accept linear, radial, conic and repeating gradients through
  `paintSubtreeMask` and `paintBackdropMask`. The existing linear intersect-composite path and
  mask property safeguards remain.
- Leaf elements with visible overflow may use a supported gradient mask; masked subtrees with
  overflow visible still fall back.

## Verification

- `scene-clip-shapes.test.ts` covers inset, circle, legacy rect, auto edges and unsupported shapes.
- `scene-legacy-clip.test.ts` verifies visible legacy clips compile with the expected clip stack.
- `scene-backdrop-mask.test.ts` and `scene-subtree-mask.test.ts` cover negative and positive mask
  cases. Coverage script probes inset, circle, polygon fallback and radial mask pixels in
  Chromium and Playwright WebKit.
