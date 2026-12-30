# Phase 7 bounded 3D group compositing

Bounded group compositing now accepts 3D transforms and combined effects:

- `planGroupTransform` / isolated group capture feeds the projected plane plan.
  The group target paints children, applies blur and ordered color operations,
  then projects through the inverse homography.
- Blur plus 3D projects the blur-expanded texture with local bounds expanded by
  the same blur inset. Blend plus 3D projects into a bounded full-destination
  transparent target first and then runs the existing blend pass over it, so
  the blend mode applies to the projected alpha rather than the pre-projection
  quad.
- Root masks paint a local alpha mask and sample it in local plane coordinates
  through the projected plane pass. Ancestor rounded clips are applied in
  destination space by the same pass.
- Group blur, color filter, blend, opacity, clip and mask combinations share the
  existing 4096 pixel side limits and 2,000,000 nested pixel budget and restore renderer state in the
  existing `finally` blocks.

Fallback remains for fixed descendants,
nested blend modes, unsupported masks, live media, glass and over-budget
groups.

Verified: `verify-3d-coverage.mjs` 50 checks in Chromium and 50 in Playwright
WebKit with zero console errors; `verify-css-coverage.mjs` 131 checks in
Chromium and 129 in WebKit; container backdrop 32 checks in both engines; root
188 files / 2,472 tests; typecheck, lint, build, dist check, web lint and web
build pass. No commit, push, publish or deploy was performed.
