# Phase 8 preserve-3d context integration

`transform-style: preserve-3d` contexts participate in 3D depth ordering:

- Descendants of a preserve-3d context resolve perspective through
  intermediate preserve-3d ancestors while intermediate transforms remain
  identity.
- Direct planes compile through the same isolated projected-plane capture as
  Phase 6 and are sorted far-to-near by the transformed local-bounds center
  depth (`z / w`), with DOM order as the stable tiebreaker.
- Backface-hidden planes remain in the plan with `visible: false` and the
  renderer skips them.
- Flat descendants and non-projected paints keep depth zero and DOM order.

Prototype gate decision: sorted painter planes were kept. Depth-buffer
accumulation was rejected as the default because transparent near-first planes
incorrectly occlude farther planes, and plane slicing was rejected for this
phase because the bounded contract has no 3D intersection/depth data. Actual
intersecting planes are not detected or sliced by the current painter sort and
remain outside the supported proof (use native fallback for that authoring
shape). Nested preserve-3d contexts with non-identity intermediate transforms,
escaped stacking, and over-budget contexts stay on native fallback.

Verified with the preserve-3d two-plane depth-order probe in Chromium and
Playwright WebKit (near plane paints over far plane even when it appears first
in DOM order), plus 50 checks in both engines with zero console errors. No
commit, push, publish or deploy was performed.
