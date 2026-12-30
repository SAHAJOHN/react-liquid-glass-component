# Phase 9 3D clipping, stacking and containing blocks

- Ancestor rounded clips stay in destination space and are evaluated in the
  projected plane fragment shader alongside local mask coverage.
- Local element masks paint to an alpha bitmap and sample in recovered local
  plane coordinates, so mask boundaries follow the projected plane.
- Projected group output supersedes the untransformed source rect for culling
  and paint bounds, while source textures stay untransformed.
- Fixed descendants inside projected groups, escaping stacking, protected
  controls, active editing controls and closed shadow roots are rejected by the
  isolation proof and keep native fallback.
- Perspective and 3D transforms establish a stacking context; preserve-3d plane
  depth ordering composes with existing stacking helpers for flat siblings.

Probes cover ancestor clip and local mask edges on a projected group, fixed
descendant fallback, perspective-origin geometry and backface-hidden planes.
`verify-3d-coverage.mjs` passes 50 checks in Chromium and 50 in WebKit;
`verify-css-coverage.mjs` passes 131 in Chromium and 129 in WebKit. Full 2D
container and managed-scene regressions remain green. No commit, push, publish
or deploy was performed.
