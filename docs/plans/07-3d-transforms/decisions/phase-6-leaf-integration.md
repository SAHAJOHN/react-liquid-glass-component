# Phase 6 leaf integration

3D leaf, image, icon and pseudo paths use the existing isolated capture plus the
projected plane pass.

- HTML leaves and groups with a finite 3D matrix, perspective ancestor, 3D
  origin, or backface visibility are captured untransformed through the existing
  isolated compiler and emitted as `filtered-group` items with `transform3d`
  metadata. The projected plane pass samples the group texture through the
  inverse homography.
- Pseudo boxes with a 3D transform paint their neutral box and attach projected
  metadata directly to the pseudo sprite.
- Leaf images wait for asset loading instead of reporting a transform fallback,
  and then capture through the same projected group path.
- The container capture now treats transform, perspective and preserve-3d styles
  as complex enough to attempt the snapshot route.

Fallback remains for active controls, live media, closed shadow DOM, protected
markers, URL or complex masks, rich inline text, unsupported SVG serialization,
transformed or scaled ancestors whose matrix cannot be proved, and projected
AABB or texture budget failures.

Verified in Chromium and Playwright WebKit through
`web/scripts/verify-3d-coverage.mjs` (50 checks in both engines, zero console
errors), including leaf rotateY, matrix3d, perspective ancestor, image, lucide
icon, pseudo box and negative cases. Root tests, typecheck, lint, build and
dist checks pass. No commit, push, publish or deploy was performed.
