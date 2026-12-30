# Phase 1 decision: 4x4 matrix core and CSS 3D parser

Date: 2026-12-29
Scope: `src/scene/matrix4.ts`, `src/scene/transform3d.ts` and their unit tests.
No paint path is wired in this phase; later phases consume these pure helpers.

## Matrix layout

- `Mat4` is a row-major 16-number array; `Mat3` is a row-major 9-number array.
  Index `row * 4 + column` for `Mat4`, `row * 3 + column` for `Mat3`.
- Points are column vectors `[x, y, z, 1]`. `multiplyMat4(a, b)` returns
  `a * b`, so points are mapped by `b` first, then by `a`.
- CSS `matrix()` (6 numbers) and `matrix3d()` (16 numbers) arrive in
  column-major order and are transposed to row-major at parse time:
  `matrix(a,b,c,d,e,f)` becomes rows `[a,c,0,e] [b,d,0,f] [0,0,1,0]
  [0,0,0,1]`; `matrix3d(v0..v15)` becomes
  `[v0,v4,v8,v12] [v1,v5,v9,v13] [v2,v6,v10,v14] [v3,v7,v11,v15]`.
- Canonical rotation rows (row-major):
  - rotateX: `[1,0,0,0] [0,cos,-sin,0] [0,sin,cos,0] [0,0,0,1]`
  - rotateY: `[cos,0,sin,0] [0,1,0,0] [-sin,0,cos,0] [0,0,0,1]`
  - rotateZ: `[cos,-sin,0,0] [sin,cos,0,0] [0,0,1,0] [0,0,0,1]`
- `perspectiveMat4(distance)` is the identity with last row
  `[0, 0, -1/distance, 1]`, so `w = 1 - z / distance` before the divide.

## Composition order

1. Transform function list, left to right: `M = F1 * F2 * ... * Fn`
   (the leftmost function is outermost).
2. Individual properties wrap the list, in `translate * rotate * scale`
   order: `total = T_individual * R_individual * S_individual * M`.
3. Transform origin wraps everything:
   `effective = T(origin) * total * T(-origin)`.
   `planTransform3D` returns this effective matrix as `matrix`, so it maps
   local points directly. Origin offsets are measured from the local
   bounds' top-left corner (percentages of `width` / `height`), matching the
   existing 2D planner; callers translate by the element's own position.
4. The `perspective` property is reported on the plan for ancestor
   composition in later phases. It does not transform the element itself and
   therefore does not by itself set `uses3d`.

## Homography and projection helpers

- `planeHomography(m, z)` extracts the constant-`z` plane homography from
  columns 0, 1 and 3 of the row-major matrix, with the translation column
  adjusted to `column3 + column2 * z`. The resulting `Mat3` maps local
  `(x, y, 1)` to clipped `(X, Y, W)`.
- `applyPoint4Raw` / `applyMat3Raw` return homogeneous coordinates without
  the divide; `applyPoint4` / `applyMat3` / `projectLocalPoint` divide and
  return `null` when `|w| <= 1e-12`. `applyPoint4` preserves the original
  `w` in its returned point. A negative `w` still divides in these helpers;
  geometry behind the camera is excluded by clipping, not by the divide.
- `clipPlaneQuad` projects the local corners (TL, TR, BR, BL at `z = 0`),
  clips in homogeneous space against `w - epsilon >= 0` (Sutherland-Hodgman,
  interpolating all four components), divides, and removes duplicate /
  collinear points. It returns `null` for fewer than 3 surviving vertices or
  effectively zero area, so degenerate polygons are never returned.
  `NearClipPolygon.winding` is the sign of the signed shoelace area of the
  *divided* polygon (`positive` = front-facing for the TL, TR, BR, BL order
  in CSS y-down coordinates). A quad that wraps around the camera plane can
  mirror its divided-space winding; budget and facing proofs in later
  phases must treat near-plane-crossing polygons accordingly.

## Near-plane epsilon

- `MAT4_EPSILON = 1e-4` is the homogeneous-`w` clip threshold used by
  `clipPlaneQuad` by default. Points are kept only where `w >= 1e-4` before
  the divide. This is intentionally small: ordinary close-ups survive, while
  the divide at the clip boundary stays finite. Clipped vertices can still
  land far outside the target bounds, so projected-AABB budget proofs stay
  mandatory in later phases.
- The `1e-12` divide guard in `applyPoint4` / `applyMat3` is a separate
  numerical guard against dividing by (near-)zero `w`; it is not a
  near-plane clip.

## Supported grammar

Transform list (`none` is identity; names and units are case-insensitive;
angles accept `deg`, `rad`, `grad`, `turn` and unitless zero only; lengths
accept `px`, percentages where noted, and unitless zero only; scientific
notation numbers are accepted):

| Form | Notes |
| --- | --- |
| `matrix(a,b,c,d,e,f)` | 2D, column-major converted to row-major |
| `matrix3d(16 numbers)` | column-major converted to row-major |
| `translate / translateX / translateY` | `%` of local width / height |
| `translateZ` | px only |
| `translate3d(x, y, z)` | x/y px or `%`, z px only |
| `scale / scaleX / scaleY` | numbers or `%` |
| `scaleZ`, `scale3d(x, y, z)` | numbers or `%` |
| `rotate`, `rotateZ` | planar rotation |
| `rotateX`, `rotateY` | 3D rotations |
| `rotate3d(x, y, z, angle)` | zero-length axis is invalid |
| `skew(ax[, ay])`, `skewX`, `skewY` | combined CSS skew matrix; undefined tangents rejected |
| `perspective(distance)` | positive px only; zero/negative/`%` invalid |

Individual properties (whitespace-separated; `none` is identity):

| Property | Grammar |
| --- | --- |
| `translate` | 1-3 lengths; `%` of width/height for x/y, px only for z |
| `rotate` | one angle; `x\|y\|z angle`; or `x y z angle` axis-angle |
| `scale` | 1-3 numbers/`%`; one value is uniform (x=y=z), two values set z=1 |

Origins and context properties:

| Property | Grammar |
| --- | --- |
| `transform-origin` | 1-3 tokens `x [y [z]]`; keywords `left/center/right` (x) and `top/center/bottom` (y), lengths/`%`; z is px only; default `50% 50% 0px`; swapped `top left` order accepted; four-value offset syntax is not supported |
| `perspective` | `none` (plan value `null`) or a positive px length |
| `perspective-origin` | 1-2 tokens like transform-origin x/y; default `50% 50%`; computed px accepted |
| `transform-style` | `flat` (default) or `preserve-3d` |
| `backface-visibility` | `visible` (default) or `hidden` |

Not supported (always an explicit unsupported plan): `calc()` and other
nested functions, unknown functions, malformed token lists, percentage
lengths where px is required, non-positive `perspective()` distances,
four-value transform-origin offsets.

## 2D classification and `uses3d`

- `classifyTransform2D(m)` is true when the z-output row is `[0,0,1,0]` and
  the w-output row is `[0,0,0,1]` within `1e-6`.
- `classifyVisibleTransform3D(m)` / `visibleTransform3D(m)` is the negation:
  a purely matrix-based test. A 2D-only `matrix3d` (for example the computed
  form of a plain `matrix(...)`) classifies as not visible 3D, so callers
  keep the 2D path.
- `Transform3DPlan.uses3d` is true when the effective matrix is not affine
  2D, or a genuinely 3D transform function / individual 3D form was present
  (including cases like `rotateX(0deg)` whose matrix is the identity), or
  the transform-origin z is non-zero. `matrix3d`, `rotate` and `rotateZ` do
  not by themselves raise `uses3d`; the `perspective` property,
  `transform-style: preserve-3d`, and `backface-visibility: hidden` do not
  raise it either.

## Fallback reasons

`planTransform3D` never throws. Validation order is bounds, transform-origin,
perspective property, perspective-origin, transform-style /
backface-visibility, individual properties, transform list, then numeric
proofs on the composed matrix.

| Reason | Trigger |
| --- | --- |
| `invalid-bounds` | non-finite bounds or non-positive width/height |
| `invalid-origin` | unparseable transform-origin (including `%` z) |
| `invalid-perspective` | perspective property is not `none` or a positive px length |
| `invalid-perspective-origin` | unparseable perspective-origin |
| `unsupported-value` | non-standard `transform-style` or `backface-visibility` |
| `invalid-individual-transform` | unparseable `translate` / `rotate` / `scale` |
| `invalid-transform` | unparseable or unsupported transform function list |
| `non-finite` | composition overflowed to non-finite values |
| `singular-transform` | composed matrix has `|det| <= 1e-9` (includes zero scales) |

## Verification

- `npx vitest run src/__tests__/matrix4.test.ts src/__tests__/transform3d.test.ts`
  — 61 tests passed (28 in `matrix4.test.ts`, 33 in `transform3d.test.ts`).
- `npm run typecheck` — exit 0, no errors.
- `npm run lint` — exit 0, no errors or warnings.
