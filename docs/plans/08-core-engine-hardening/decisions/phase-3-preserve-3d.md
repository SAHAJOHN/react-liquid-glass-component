# Phase 3 preserve-3d intersection and nested transforms

- Added pure `plane-intersection.ts` with 26 unit tests for finite quad
  intersection, coplanar overlap, parallel separation, invalid matrices and
  tolerance behavior.
- Wired `planeIntersection3D` into preserve-3d sorting with projected-AABB
  prefilter. Visible plane pairs returning `intersect` or `invalid` add the
  explicit issue `Intersecting 3D planes require native HTML rendering` so the
  context falls back instead of silently mis-sorting. Coplanar overlapping
  quads remain allowed in DOM order; slicing is not shipped.
- Added optional `parentMatrix` to `planProjectedPlane` and Geometry
  `preserve3dParent`. Preserve-3d context elements compute a conjugated world
  matrix for children and compose nested intermediate preserve transforms into
  each child plane. Intermediate preserve ancestors may carry finite transforms;
  perspective resolution still climbs to the perspective owner.
- Preserve context containers with their own box paint remain on fallback to
  avoid partial plane painting.

Verification: Vitest 189 files / 2,501 tests; typecheck, lint, build and
check-dist pass. 3D coverage passes 54 checks in Chromium and 54 in WebKit with
zero console errors, including intersecting-plane fallback and nested
preserve-3d projected child pixels.
