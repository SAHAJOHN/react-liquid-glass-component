import type { Mat4 } from './matrix4'
import type { SceneRect } from './types'

/**
 * True 3D intersection test between two finite, bounded local planes.
 *
 * A plane is the local rectangle `z = 0`, `x in [bounds.x, bounds.x +
 * bounds.width]`, `y in [bounds.y, bounds.y + bounds.height]`, mapped into
 * scene space by rows 0..2 of a row-major `Mat4`. Row 3 (the homogeneous
 * perspective row) is validated for finiteness but otherwise ignored, so two
 * matrices that differ only in row 3 describe the same 3D plane here.
 *
 * Every export is total: invalid, non-finite or degenerate input yields
 * `null` from `planeQuad3D` and `'invalid'` from `planeIntersection3D`
 * instead of throwing.
 */

export interface Vec3 {
  x: number
  y: number
  z: number
}

export interface PlaneQuad3D {
  /** Scene-space image of local `(0, 0, 0)`: matrix column 3 of rows 0..2. */
  origin: Vec3
  /** Scene-space direction of local `+x`: matrix column 0 of rows 0..2. */
  u: Vec3
  /** Scene-space direction of local `+y`: matrix column 1 of rows 0..2. */
  v: Vec3
  /** Local bounds the `origin`/`u`/`v` parametrization ranges over. */
  bounds: SceneRect
}

export type PlaneIntersectionResult = 'none' | 'intersect' | 'coplanar' | 'invalid'

export interface PlaneIntersectionInput {
  matrix: Mat4
  localBounds: SceneRect
}

/**
 * Normals `n1`, `n2` are parallel when `|cross(n1, n2)| <=` this factor times
 * `max(1, |n1| * |n2|)`.
 */
const PARALLEL_NORMAL_TOLERANCE = 1e-9

/**
 * An axis pair is degenerate when `|cross(u, v)| <=` this factor times
 * `|u| * |v|` (scale invariant: it measures the angle between the axes, so
 * uniformly tiny or huge planes are judged by shape, not absolute size).
 */
const DEGENERATE_AXIS_TOLERANCE = 1e-12

/**
 * Length tolerance factor: distances and line-overlap lengths are compared
 * against `1e-6 * max(1, sceneScale)`, where `sceneScale` is the largest
 * absolute coordinate among both quads' origins and corners.
 */
const LENGTH_TOLERANCE_FACTOR = 1e-6

interface LocalPoint {
  s: number
  t: number
}

interface Point2D {
  x: number
  y: number
}

interface ParamInterval {
  min: number
  max: number
}

function entry(m: Mat4, index: number): number {
  return m[index] ?? 0
}

function isValidMatrix(matrix: Mat4): boolean {
  return (
    Array.isArray(matrix) &&
    matrix.length === 16 &&
    matrix.every((value) => typeof value === 'number' && Number.isFinite(value))
  )
}

function isValidLocalBounds(bounds: SceneRect): boolean {
  if (!bounds || typeof bounds !== 'object') return false
  const { x, y, width, height } = bounds
  if (
    ![x, y, width, height].every((value) => typeof value === 'number' && Number.isFinite(value))
  ) {
    return false
  }
  if (width <= 0 || height <= 0) return false
  return Number.isFinite(x + width) && Number.isFinite(y + height)
}

function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  }
}

function subtract(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }
}

function addScaled(origin: Vec3, u: Vec3, s: number, v: Vec3, t: number): Vec3 {
  return {
    x: cleanZero(origin.x + u.x * s + v.x * t),
    y: cleanZero(origin.y + u.y * s + v.y * t),
    z: cleanZero(origin.z + u.z * s + v.z * t),
  }
}

function vecLength(v: Vec3): number {
  return Math.hypot(v.x, v.y, v.z)
}

function isFiniteVec3(v: Vec3): boolean {
  return Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)
}

function cleanZero(value: number): number {
  return value === 0 ? 0 : value
}

/**
 * Derives the scene-space plane quad from rows 0..2 of `matrix` (row 3 is
 * ignored beyond the finiteness check): `origin = (m[3], m[7], m[11])`,
 * `u = (m[0], m[4], m[8])`, `v = (m[1], m[5], m[9])`.
 *
 * Returns `null` for a non-finite or wrong-length matrix, non-finite or
 * non-positive `localBounds`, or degenerate axes (a zero axis, or axes that
 * are parallel within `1e-12` relative to their lengths).
 */
export function planeQuad3D(matrix: Mat4, localBounds: SceneRect): PlaneQuad3D | null {
  if (!isValidMatrix(matrix) || !isValidLocalBounds(localBounds)) return null

  const origin: Vec3 = {
    x: cleanZero(entry(matrix, 3)),
    y: cleanZero(entry(matrix, 7)),
    z: cleanZero(entry(matrix, 11)),
  }
  const u: Vec3 = {
    x: cleanZero(entry(matrix, 0)),
    y: cleanZero(entry(matrix, 4)),
    z: cleanZero(entry(matrix, 8)),
  }
  const v: Vec3 = {
    x: cleanZero(entry(matrix, 1)),
    y: cleanZero(entry(matrix, 5)),
    z: cleanZero(entry(matrix, 9)),
  }

  const uLength = vecLength(u)
  const vLength = vecLength(v)
  const normalLength = vecLength(cross(u, v))
  if (!Number.isFinite(uLength) || !Number.isFinite(vLength) || !Number.isFinite(normalLength)) {
    return null
  }
  if (uLength <= 0 || vLength <= 0) return null
  if (normalLength <= DEGENERATE_AXIS_TOLERANCE * uLength * vLength) return null

  return {
    origin,
    u,
    v,
    bounds: {
      x: cleanZero(localBounds.x),
      y: cleanZero(localBounds.y),
      width: cleanZero(localBounds.width),
      height: cleanZero(localBounds.height),
    },
  }
}

function quadCorners3D(quad: PlaneQuad3D): Vec3[] {
  const { bounds } = quad
  const x0 = bounds.x
  const x1 = bounds.x + bounds.width
  const y0 = bounds.y
  const y1 = bounds.y + bounds.height
  const locals: readonly LocalPoint[] = [
    { s: x0, t: y0 },
    { s: x1, t: y0 },
    { s: x1, t: y1 },
    { s: x0, t: y1 },
  ]
  return locals.map((local) => addScaled(quad.origin, quad.u, local.s, quad.v, local.t))
}

/** Largest absolute coordinate over both origins and all corners; at least 1. */
function sceneScale(quads: readonly PlaneQuad3D[], corners: readonly (readonly Vec3[])[]): number {
  let scale = 1
  for (const quad of quads) {
    scale = Math.max(
      scale,
      Math.abs(quad.origin.x),
      Math.abs(quad.origin.y),
      Math.abs(quad.origin.z)
    )
  }
  for (const quadCorners of corners) {
    for (const corner of quadCorners) {
      scale = Math.max(scale, Math.abs(corner.x), Math.abs(corner.y), Math.abs(corner.z))
    }
  }
  return scale
}

/**
 * Slab-clips the parameter `k` of `p + k * d` (in 2D local `(s, t)` space) to
 * `rect`. Returns `null` when the line misses the rectangle entirely.
 */
function clipParamToRect(p: LocalPoint, d: LocalPoint, rect: SceneRect): ParamInterval | null {
  const axes = [
    { value: p.s, delta: d.s, min: rect.x, max: rect.x + rect.width },
    { value: p.t, delta: d.t, min: rect.y, max: rect.y + rect.height },
  ]
  let intervalMin = Number.NEGATIVE_INFINITY
  let intervalMax = Number.POSITIVE_INFINITY
  for (const axis of axes) {
    if (!Number.isFinite(axis.value) || !Number.isFinite(axis.delta)) return null
    if (axis.delta === 0) {
      if (axis.value < axis.min || axis.value > axis.max) return null
      continue
    }
    let t1 = (axis.min - axis.value) / axis.delta
    let t2 = (axis.max - axis.value) / axis.delta
    if (!Number.isFinite(t1) || !Number.isFinite(t2)) return null
    if (t1 > t2) {
      const swap = t1
      t1 = t2
      t2 = swap
    }
    intervalMin = Math.max(intervalMin, t1)
    intervalMax = Math.min(intervalMax, t2)
    if (intervalMin > intervalMax) return null
  }
  return { min: intervalMin, max: intervalMax }
}

function signedArea2D(points: readonly Point2D[]): number {
  if (points.length < 3) return 0
  let sum = 0
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index] as Point2D
    const next = points[(index + 1) % points.length] as Point2D
    sum += current.x * next.y - next.x * current.y
  }
  const area = sum / 2
  return Number.isFinite(area) ? area : 0
}

/**
 * Sutherland-Hodgman clip of a convex subject polygon against a convex clip
 * polygon (either winding). Points on an edge count as inside within the
 * length tolerance, so edge/corner touches survive as zero-area polygons and
 * are rejected by the caller's area test.
 */
function clipPolygon(
  subject: readonly Point2D[],
  clip: readonly Point2D[],
  scale: number
): Point2D[] {
  const clipArea = signedArea2D(clip)
  if (clipArea === 0) return []
  const orientation = clipArea > 0 ? 1 : -1
  let output: Point2D[] = subject.map((point) => ({ x: point.x, y: point.y }))

  for (let edgeIndex = 0; edgeIndex < clip.length; edgeIndex += 1) {
    const edgeStart = clip[edgeIndex] as Point2D
    const edgeEnd = clip[(edgeIndex + 1) % clip.length] as Point2D
    const edgeX = edgeEnd.x - edgeStart.x
    const edgeY = edgeEnd.y - edgeStart.y
    const crossTolerance = Math.hypot(edgeX, edgeY) * LENGTH_TOLERANCE_FACTOR * scale
    const signedDistance = (point: Point2D): number =>
      orientation * (edgeX * (point.y - edgeStart.y) - edgeY * (point.x - edgeStart.x))
    const isInside = (point: Point2D): boolean => signedDistance(point) >= -crossTolerance

    const input = output
    output = []
    for (let index = 0; index < input.length; index += 1) {
      const current = input[index] as Point2D
      const previous = input[(index + input.length - 1) % input.length] as Point2D
      const currentInside = isInside(current)
      const previousInside = isInside(previous)
      if (currentInside) {
        if (!previousInside) output.push(intersectEdge(previous, current, signedDistance))
        output.push(current)
      } else if (previousInside) {
        output.push(intersectEdge(previous, current, signedDistance))
      }
    }
    if (output.length === 0) break
  }
  return output
}

function intersectEdge(
  a: Point2D,
  b: Point2D,
  signedDistance: (point: Point2D) => number
): Point2D {
  const startValue = signedDistance(a)
  const endValue = signedDistance(b)
  const denominator = startValue - endValue
  const t = denominator === 0 ? 0 : startValue / denominator
  return {
    x: cleanZero(a.x + (b.x - a.x) * t),
    y: cleanZero(a.y + (b.y - a.y) * t),
  }
}

function projectQuadTo2D(quad: PlaneQuad3D, dropAxis: 0 | 1 | 2): Point2D[] {
  return quadCorners3D(quad).map((corner) => {
    if (dropAxis === 0) return { x: cleanZero(corner.y), y: cleanZero(corner.z) }
    if (dropAxis === 1) return { x: cleanZero(corner.x), y: cleanZero(corner.z) }
    return { x: cleanZero(corner.x), y: cleanZero(corner.y) }
  })
}

/**
 * Positive-area overlap test for two coplanar quads: both are projected onto
 * the two axes other than the normal's dominant component (where the
 * projection area factor is at least `1/sqrt(3)`), one is clipped against the
 * other, and the clipped area must exceed `(1e-6 * scale)^2`. Edge or corner
 * touches produce zero-area results and therefore return `false`.
 */
function quadsOverlapWithPositiveArea(
  quadA: PlaneQuad3D,
  quadB: PlaneQuad3D,
  normal: Vec3,
  scale: number
): boolean {
  const components = [Math.abs(normal.x), Math.abs(normal.y), Math.abs(normal.z)]
  let dropAxis: 0 | 1 | 2 = 0
  if (
    (components[1] ?? 0) >= (components[0] ?? 0) &&
    (components[1] ?? 0) >= (components[2] ?? 0)
  ) {
    dropAxis = 1
  } else if ((components[2] ?? 0) > (components[0] ?? 0)) {
    dropAxis = 2
  }
  const polygonA = projectQuadTo2D(quadA, dropAxis)
  const polygonB = projectQuadTo2D(quadB, dropAxis)
  const clipped = clipPolygon(polygonA, polygonB, scale)
  const areaTolerance = (LENGTH_TOLERANCE_FACTOR * scale) ** 2
  return Math.abs(signedArea2D(clipped)) > areaTolerance
}

/**
 * Least-squares solve for `point - origin = u * s + v * t` via the 2x2 normal
 * equations. `det` is `|cross(u, v)|^2`, positive for quads that passed
 * `planeQuad3D`; `null` is returned for non-finite results.
 */
function solveQuadLocal(
  quad: PlaneQuad3D,
  point: Vec3,
  uu: number,
  uv: number,
  vv: number,
  det: number
): LocalPoint | null {
  const delta = subtract(point, quad.origin)
  const ru = dot(quad.u, delta)
  const rv = dot(quad.v, delta)
  const s = (vv * ru - uv * rv) / det
  const t = (uu * rv - uv * ru) / det
  if (!Number.isFinite(s) || !Number.isFinite(t)) return null
  return { s, t }
}

/**
 * Tests whether the two finite 3D quads intersect.
 *
 * - `'invalid'`: either input fails `planeQuad3D` validation (non-finite or
 *   wrong-length matrix, non-finite/non-positive bounds, degenerate axes), or
 *   a necessary intermediate overflows to a non-finite value.
 * - Parallel normals (`|cross(n1, n2)| <= 1e-9 * max(1, |n1||n2|)`): `'none'`
 *   when the plane distance exceeds `1e-6 * max(1, scale)`; otherwise
 *   `'coplanar'` only when the quads overlap with positive area, else
 *   `'none'` (edge and corner touches count as `'none'`).
 * - Non-parallel normals: the planes' line of intersection is clipped, first
 *   in A's local rectangle, then (via a least-squares change of coordinates)
 *   in B's; `'intersect'` requires an overlap of positive length above the
 *   length tolerance, so touching at a point or along an edge endpoint counts
 *   as `'none'`.
 */
export function planeIntersection3D(
  a: PlaneIntersectionInput,
  b: PlaneIntersectionInput
): PlaneIntersectionResult {
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return 'invalid'
  const quadA = planeQuad3D(a.matrix, a.localBounds)
  const quadB = planeQuad3D(b.matrix, b.localBounds)
  if (!quadA || !quadB) return 'invalid'

  const cornersA = quadCorners3D(quadA)
  const cornersB = quadCorners3D(quadB)
  if (![...cornersA, ...cornersB].every(isFiniteVec3)) return 'invalid'
  const scale = sceneScale([quadA, quadB], [cornersA, cornersB])
  if (!Number.isFinite(scale)) return 'invalid'
  const lengthTolerance = LENGTH_TOLERANCE_FACTOR * scale

  const n1 = cross(quadA.u, quadA.v)
  const n2 = cross(quadB.u, quadB.v)
  const n1Length = vecLength(n1)
  const n2Length = vecLength(n2)
  if (!Number.isFinite(n1Length) || !Number.isFinite(n2Length) || n1Length <= 0 || n2Length <= 0) {
    return 'invalid'
  }

  const crossNormalsLength = vecLength(cross(n1, n2))
  if (!Number.isFinite(crossNormalsLength)) return 'invalid'
  const parallelThreshold = PARALLEL_NORMAL_TOLERANCE * Math.max(1, n1Length * n2Length)

  if (crossNormalsLength <= parallelThreshold) {
    const distance = Math.abs(dot(n2, subtract(quadB.origin, quadA.origin))) / n2Length
    if (!Number.isFinite(distance)) return 'invalid'
    if (distance > lengthTolerance) return 'none'
    return quadsOverlapWithPositiveArea(quadA, quadB, n1, scale) ? 'coplanar' : 'none'
  }

  // Non-parallel: points on the line of intersection satisfy, in A-local
  // coordinates, a*s + b*t = c with the coefficients below.
  const aCoef = dot(n2, quadA.u)
  const bCoef = dot(n2, quadA.v)
  const cCoef = dot(n2, subtract(quadB.origin, quadA.origin))
  if (!Number.isFinite(aCoef) || !Number.isFinite(bCoef) || !Number.isFinite(cCoef)) {
    return 'invalid'
  }
  const abLength = Math.hypot(aCoef, bCoef)
  const axisScale = Math.max(vecLength(quadA.u), vecLength(quadA.v))
  if (!Number.isFinite(abLength) || !Number.isFinite(axisScale)) return 'invalid'
  if (abLength <= DEGENERATE_AXIS_TOLERANCE * n2Length * axisScale) return 'none'

  const denominator = aCoef * aCoef + bCoef * bCoef
  if (!Number.isFinite(denominator) || denominator <= 0) return 'invalid'
  const s0 = (aCoef * cCoef) / denominator
  const t0 = (bCoef * cCoef) / denominator
  if (!Number.isFinite(s0) || !Number.isFinite(t0)) return 'invalid'

  // Line direction in A-local coordinates is (b, -a); rescale so the world
  // direction is a unit vector and the parameter k measures scene length.
  const worldDirectionRaw: Vec3 = {
    x: cleanZero(quadA.u.x * bCoef - quadA.v.x * aCoef),
    y: cleanZero(quadA.u.y * bCoef - quadA.v.y * aCoef),
    z: cleanZero(quadA.u.z * bCoef - quadA.v.z * aCoef),
  }
  const worldDirectionLength = vecLength(worldDirectionRaw)
  if (!Number.isFinite(worldDirectionLength)) return 'invalid'
  if (worldDirectionLength <= 0) return 'none'
  const ds = bCoef / worldDirectionLength
  const dt = -aCoef / worldDirectionLength
  const worldDirection: Vec3 = {
    x: cleanZero(worldDirectionRaw.x / worldDirectionLength),
    y: cleanZero(worldDirectionRaw.y / worldDirectionLength),
    z: cleanZero(worldDirectionRaw.z / worldDirectionLength),
  }
  if (!Number.isFinite(ds) || !Number.isFinite(dt) || !isFiniteVec3(worldDirection)) {
    return 'invalid'
  }

  const intervalA = clipParamToRect({ s: s0, t: t0 }, { s: ds, t: dt }, quadA.bounds)
  if (!intervalA) return 'none'

  const pointAt0 = addScaled(quadA.origin, quadA.u, s0, quadA.v, t0)
  const pointAt1: Vec3 = {
    x: cleanZero(pointAt0.x + worldDirection.x),
    y: cleanZero(pointAt0.y + worldDirection.y),
    z: cleanZero(pointAt0.z + worldDirection.z),
  }
  if (!isFiniteVec3(pointAt0) || !isFiniteVec3(pointAt1)) return 'invalid'

  // Re-express the same line in B-local coordinates and clip there too.
  const uu = dot(quadB.u, quadB.u)
  const uv = dot(quadB.u, quadB.v)
  const vv = dot(quadB.v, quadB.v)
  const det = uu * vv - uv * uv
  if (
    !Number.isFinite(uu) ||
    !Number.isFinite(uv) ||
    !Number.isFinite(vv) ||
    !Number.isFinite(det)
  ) {
    return 'invalid'
  }
  if (det <= 0) return 'invalid'
  const localAt0 = solveQuadLocal(quadB, pointAt0, uu, uv, vv, det)
  const localAt1 = solveQuadLocal(quadB, pointAt1, uu, uv, vv, det)
  if (!localAt0 || !localAt1) return 'invalid'
  const intervalB = clipParamToRect(
    localAt0,
    { s: localAt1.s - localAt0.s, t: localAt1.t - localAt0.t },
    quadB.bounds
  )
  if (!intervalB) return 'none'

  const overlapStart = Math.max(intervalA.min, intervalB.min)
  const overlapEnd = Math.min(intervalA.max, intervalB.max)
  return overlapEnd - overlapStart > lengthTolerance ? 'intersect' : 'none'
}
