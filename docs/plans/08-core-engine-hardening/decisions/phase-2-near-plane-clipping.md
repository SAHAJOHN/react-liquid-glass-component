# Phase 2 near-plane bounded clipping

`planProjectedPlane` accepts an optional scene-space `clipRect`. When a local
quad has any corner with `w < MAT4_EPSILON`, the near-clipped convex polygon is
clipped against `clipRect` with Sutherland-Hodgman before projected AABB and
pixel budget checks. Non-crossing planes keep the existing projected AABB proof
and over-budget rejection.

The compiler passes a bounded scene clip window centered on the element layout
box with side length `floor(sqrt(2_000_000) / rasterScale) - 4`. This keeps
near-plane clipped coordinates finite and inside the shared projected budget
while preserving a large visible neighborhood. The initial plan skips the
browser bounds comparison only when `nearClipped` is true; final plans still
require a ready finite projection and budget proof.

Verified with unit tests (`projected-plane-plan.test.ts` 12 tests) and a
Chromium/WebKit browser probe using `perspective(20px) rotateY(60deg)` that now
compiles to a ready projected snapshot instead of fallback. Non-crossing
over-budget `translateZ(-100px) scale(80, 80)` still falls back with no partial
pixels.
