# Phase 1 decision: true 3D finite plane intersection

Date: 2026-12-29
Status: implemented (pure helper only; not yet wired into the compiler)

## Scope

`src/scene/plane-intersection.ts` answers, for two bounded local planes in
scene space, whether their finite quads intersect in 3D. It distinguishes
`'none' | 'intersect' | 'coplanar' | 'invalid'`. It is a proof helper for
preserve-3d rejection: the caller still decides what each result means.

## API

```ts
export interface Vec3 { x: number; y: number; z: number }
export interface PlaneQuad3D { origin: Vec3; u: Vec3; v: Vec3; bounds: SceneRect }
export type PlaneIntersectionResult = 'none' | 'intersect' | 'coplanar' | 'invalid'
export interface PlaneIntersectionInput { matrix: Mat4; localBounds: SceneRect }
export function planeQuad3D(matrix: Mat4, localBounds: SceneRect): PlaneQuad3D | null
export function planeIntersection3D(a: PlaneIntersectionInput, b: PlaneIntersectionInput): PlaneIntersectionResult
```

## Quad derivation

Local plane is `z = 0` with `x in [bounds.x, bounds.x + bounds.width]` and
`y in [bounds.y, bounds.y + bounds.height]`. From row-major rows 0..2 of the
matrix (row 3, the homogeneous perspective row, is validated finite but
otherwise ignored):

- `origin = (m[3], m[7], m[11])` — image of local `(0, 0, 0)`
- `u = (m[0], m[4], m[8])` — direction of local `+x`
- `v = (m[1], m[5], m[9])` — direction of local `+y`

A scene point is `origin + u*s + v*t` for local `(s, t)` inside `bounds`.
`bounds` is copied, not aliased.

Validation (`planeQuad3D` -> `null`, `planeIntersection3D` -> `'invalid'`):
matrix must be an array of exactly 16 finite numbers; bounds must be finite
with `width > 0`, `height > 0` (and finite `x + width`, `y + height`); axes
must be non-degenerate (see tolerances). Both functions are total and never
throw, including on nullish runtime input.

## Algorithm

Let `n1 = cross(uA, vA)`, `n2 = cross(uB, vB)` and
`scale = max(1, largest |coordinate| over both origins and all 8 corners)`.

1. **Degenerate normal**: a quad whose `|cross(u, v)|` is zero (or non-finite
   overflow) is rejected by `planeQuad3D`, so the intersection is `'invalid'`.
2. **Parallel normals**: when
   `|cross(n1, n2)| <= 1e-9 * max(1, |n1| * |n2|)` the planes are parallel.
   Plane distance is `|dot(n2, oB - oA)| / |n2|`.
   - Distance `> 1e-6 * scale` -> `'none'`.
   - Otherwise the planes are coplanar as infinite planes. Both quads are
     projected to 2D by dropping the axis of the normal's largest absolute
     component (projection area factor at least `1/sqrt(3)`), one polygon is
     Sutherland-Hodgman clipped against the other (either winding), and the
     result is `'coplanar'` only when the clipped area exceeds
     `(1e-6 * scale)^2`. Edge-only and corner-only touches therefore return
     `'none'`.
3. **Non-parallel normals**: points on the planes' line of intersection obey,
   in A-local coordinates, `a*s + b*t = c` with `a = dot(n2, uA)`,
   `b = dot(n2, vA)`, `c = dot(n2, oB - oA)`.
   - If `hypot(a, b)` is near zero relative to `|n2| * max(|uA|, |vA|)`, the
     direction is degenerate and the result is `'none'`.
   - Base point `(s0, t0) = (a*c, b*c) / (a^2 + b^2)`; direction
     `(b, -a)` rescaled so the world direction is a unit vector (parameter
     `k` then measures scene length). The `k` interval is slab-clipped to
     A's local rectangle; empty -> `'none'`.
   - The same line is re-expressed in B-local coordinates by solving
     `P - oB = uB*s + vB*t` with the 2x2 normal equations
     (`det = (uB.uB)(vB.vB) - (uB.vB)^2 = |n2|^2`) at `k = 0` and `k = 1`, and
     slab-clipped to B's local rectangle; empty -> `'none'`.
   - `'intersect'` requires the overlap of the two `k` intervals to exceed
     `1e-6 * scale`. Touching at a point (zero-length overlap) -> `'none'`.

## Tolerances

| Constant | Value | Meaning |
| --- | --- | --- |
| Parallel normals | `1e-9 * max(1, |n1|*|n2|)` on `|cross(n1, n2)|` | Relative angle test |
| Degenerate axes | `1e-12 * |u| * |v|` on `|cross(u, v)|` | Scale-invariant shape test; near-parallel axes rejected |
| Length | `1e-6 * scale` (`scale >= 1`) | Plane distance, line-overlap length, clip edge allowance |
| Coplanar area | `(1e-6 * scale)^2` | Minimum positive overlap area in projection |

## Limitations

- Finite quads only: both rectangles are tested as bounded; an infinite-plane
  crossing outside either rectangle is `'none'`.
- Row 3 is ignored, so the test runs in pre-divide 3D space. Two matrices
  differing only in row 3 always give the same result (covered by tests).
- Touches are not intersections: edge contact, corner contact, and overlaps
  at or below the length/area tolerances return `'none'` (coplanar touches
  also return `'none'`, not `'coplanar'`).
- Genuine overlaps smaller than `1e-6 * scale` are reported as `'none'`; at
  very large coordinates (scale `1e6`) the length tolerance grows to about
  `1` scene unit. This is intentional headroom for rotation/translation
  rounding at those magnitudes.
- Near-parallel (within `1e-9` relative) but not exactly parallel planes are
  treated by the parallel branch; their plane distance is judged with the
  length tolerance.
- Overflow to non-finite intermediates (e.g. opposite `1e308` entries) is
  reported as `'invalid'` rather than guessed.
- Results are symmetric for the tested constructions
  (`planeIntersection3D(a, b) === planeIntersection3D(b, a)`), but the
  parallel-branch distance is computed against `n2`; at tolerance boundaries
  the two directions could in principle disagree by rounding.

## Tests

`src/__tests__/plane-intersection.test.ts` (fixtures built with the existing
`matrix4.ts` constructors) covers: `planeQuad3D` derivation, scaling, quarter
turns, row-3 invariance and invalid inputs; parallel separated; coplanar
overlap (same/opposite normals, in-plane rotation), disjoint, edge touch and
corner touch; perpendicular crossing inside both, non-zero bounds origin,
line through A missing B, line missing both, corner-point touch, arbitrary
axis/tilt centered crossings, far-translated tilt; non-finite, singular,
wrong-length, zero/negative/non-finite bounds, and nullish runtime input;
large coordinates at a `1e6` offset.

## Verification (run from repo root, 2026-12-29)

```text
npx vitest run src/__tests__/plane-intersection.test.ts
  ✓ src/__tests__/plane-intersection.test.ts (26 tests) 4ms
  Test Files  1 passed (1)   Tests  26 passed (26)

npm run typecheck        # tsc --noEmit, exit 0, no errors

npx eslint src/scene/plane-intersection.ts src/__tests__/plane-intersection.test.ts
  # no output, exit 0
```

Formatting was normalized with
`npx prettier --write src/scene/plane-intersection.ts src/__tests__/plane-intersection.test.ts`
and all three verification commands were re-run afterwards with the same
results. No existing files were modified.
