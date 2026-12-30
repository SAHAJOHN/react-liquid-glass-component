import type { SceneRect } from './types'

/**
 * Pure 4x4 homogeneous matrix core for CSS 3D transforms.
 *
 * Layout: row-major. A point is a column vector `[x, y, z, 1]`, so index
 * `row * 4 + column` holds the entry at that row/column:
 *
 * ```text
 * [ m0  m1  m2  m3  ]
 * [ m4  m5  m6  m7  ]
 * [ m8  m9  m10 m11 ]
 * [ m12 m13 m14 m15 ]
 * ```
 *
 * CSS `matrix()` / `matrix3d()` values arrive in column-major order and are
 * converted to this layout by the parser in `transform3d.ts`.
 *
 * Every helper is total: invalid lengths, non-finite entries and non-finite
 * arguments return `null` (or the documented `0` / `false` / `[]` fallback)
 * instead of throwing.
 *
 * `multiplyMat4(a, b)` is `a * b`: points are mapped by `b` first, then `a`.
 */

export type Mat4 = readonly number[]
export type Mat3 = readonly number[]

export interface Point2 {
  x: number
  y: number
}

export interface Point4 {
  x: number
  y: number
  z: number
  w: number
}

/** Homogeneous 2D coordinate before the perspective divide. */
export interface HomogeneousPoint2 {
  x: number
  y: number
  w: number
}

export type PolygonWinding = 'positive' | 'negative' | 'degenerate'

export interface NearClipPolygon {
  vertices: readonly Point2[]
  winding: PolygonWinding
  area: number
}

export type PlaneFacing = 'front' | 'back' | 'edge'

/**
 * Near-plane epsilon in homogeneous `w` units. `clipPlaneQuad` keeps the part
 * of a plane where `w >= MAT4_EPSILON` (before the perspective divide), which
 * drops geometry on or behind the camera plane. It is deliberately small so
 * ordinary close-up planes survive clipping, while the divide at the clip
 * boundary stays finite.
 */
export const MAT4_EPSILON = 1e-4

/** Absolute determinant floor used by `isSingularMat4` / `invertMat4`. */
export const MAT4_SINGULAR_EPSILON = 1e-9

const DIVIDE_EPSILON = 1e-12
const MAT3_SINGULAR_EPSILON = 1e-12
const AFFINE_2D_TOLERANCE = 1e-6
const MIN_AXIS_LENGTH = 1e-12
const MIN_POLYGON_AREA = 1e-9
const SKEW_MIN_COSINE = 1e-6
const POINT_TOLERANCE = 1e-9

function cleanZero(value: number): number {
  return value === 0 ? 0 : value
}

function entry(m: readonly number[] | null | undefined, index: number): number {
  return m?.[index] ?? 0
}

function isFiniteComponents(values: readonly number[]): boolean {
  return values.every(Number.isFinite)
}

function isFiniteRect(bounds: SceneRect): boolean {
  return isFiniteComponents([bounds.x, bounds.y, bounds.width, bounds.height])
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export function isFiniteMat4(m: readonly number[] | null | undefined): m is readonly number[] {
  return !!m && m.length === 16 && isFiniteComponents(m)
}

export function isFiniteMat3(m: readonly number[] | null | undefined): m is readonly number[] {
  return !!m && m.length === 9 && isFiniteComponents(m)
}

// ---------------------------------------------------------------------------
// Constructors. Each returns `null` for non-finite input (or a mathematically
// undefined result such as a zero-length rotation axis).
// ---------------------------------------------------------------------------

export function identityMat4(): Mat4 {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
}

export function translationMat4(x: number, y: number, z: number): Mat4 | null {
  if (!isFiniteComponents([x, y, z])) return null
  return [1, 0, 0, cleanZero(x), 0, 1, 0, cleanZero(y), 0, 0, 1, cleanZero(z), 0, 0, 0, 1]
}

export function scalingMat4(x: number, y: number, z: number): Mat4 | null {
  if (!isFiniteComponents([x, y, z])) return null
  return [cleanZero(x), 0, 0, 0, 0, cleanZero(y), 0, 0, 0, 0, cleanZero(z), 0, 0, 0, 0, 1]
}

/** Row-major rows `[1,0,0,0] [0,cos,-sin,0] [0,sin,cos,0] [0,0,0,1]`. */
export function rotationXMat4(radians: number): Mat4 | null {
  if (!Number.isFinite(radians)) return null
  const cos = cleanZero(Math.cos(radians))
  const sin = cleanZero(Math.sin(radians))
  return [1, 0, 0, 0, 0, cos, cleanZero(-sin), 0, 0, sin, cos, 0, 0, 0, 0, 1]
}

/** Row-major rows `[cos,0,sin,0] [0,1,0,0] [-sin,0,cos,0] [0,0,0,1]`. */
export function rotationYMat4(radians: number): Mat4 | null {
  if (!Number.isFinite(radians)) return null
  const cos = cleanZero(Math.cos(radians))
  const sin = cleanZero(Math.sin(radians))
  return [cos, 0, sin, 0, 0, 1, 0, 0, cleanZero(-sin), 0, cos, 0, 0, 0, 0, 1]
}

/** Row-major rows `[cos,-sin,0,0] [sin,cos,0,0] [0,0,1,0] [0,0,0,1]`. */
export function rotationZMat4(radians: number): Mat4 | null {
  if (!Number.isFinite(radians)) return null
  const cos = cleanZero(Math.cos(radians))
  const sin = cleanZero(Math.sin(radians))
  return [cos, cleanZero(-sin), 0, 0, sin, cos, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
}

/** Rodrigues rotation around a normalized axis; `null` for a zero axis. */
export function rotationAxisMat4(x: number, y: number, z: number, radians: number): Mat4 | null {
  if (!isFiniteComponents([x, y, z, radians])) return null
  const length = Math.hypot(x, y, z)
  if (!Number.isFinite(length) || length <= MIN_AXIS_LENGTH) return null
  const ux = x / length
  const uy = y / length
  const uz = z / length
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const t = 1 - cos
  const result = [
    t * ux * ux + cos,
    t * ux * uy - sin * uz,
    t * ux * uz + sin * uy,
    0,
    t * ux * uy + sin * uz,
    t * uy * uy + cos,
    t * uy * uz - sin * ux,
    0,
    t * ux * uz - sin * uy,
    t * uy * uz + sin * ux,
    t * uz * uz + cos,
    0,
    0,
    0,
    0,
    1,
  ]
  return isFiniteComponents(result) ? result.map(cleanZero) : null
}

function tangentForSkew(radians: number): number | null {
  if (!Number.isFinite(radians)) return null
  // Tangent is undefined at odd quarter turns.
  if (Math.abs(Math.cos(radians)) <= SKEW_MIN_COSINE) return null
  const tangent = Math.tan(radians)
  return Number.isFinite(tangent) ? cleanZero(tangent) : null
}

export function skewXMat4(radians: number): Mat4 | null {
  const tangent = tangentForSkew(radians)
  if (tangent === null) return null
  return [1, tangent, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
}

export function skewYMat4(radians: number): Mat4 | null {
  const tangent = tangentForSkew(radians)
  if (tangent === null) return null
  return [1, 0, 0, 0, tangent, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
}

/**
 * CSS `perspective(distance)` matrix: identity with the last row
 * `[0, 0, -1 / distance, 1]`, so `w = 1 - z / distance` for a point at depth
 * `z`. Returns `null` unless `distance` is a positive finite number.
 */
export function perspectiveMat4(distance: number): Mat4 | null {
  if (!Number.isFinite(distance) || distance <= 0) return null
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, cleanZero(-1 / distance), 1]
}

// ---------------------------------------------------------------------------
// Algebra
// ---------------------------------------------------------------------------

/** Returns `a * b`: points are mapped by `b` first, then by `a`. */
export function multiplyMat4(a: Mat4, b: Mat4): Mat4 | null {
  if (!isFiniteMat4(a) || !isFiniteMat4(b)) return null
  const result = new Array<number>(16)
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 4; col += 1) {
      let sum = 0
      for (let k = 0; k < 4; k += 1) sum += entry(a, row * 4 + k) * entry(b, k * 4 + col)
      result[row * 4 + col] = sum
    }
  }
  if (!isFiniteComponents(result)) return null
  return result.map(cleanZero)
}

/** Determinant via Gaussian elimination; `0` for invalid or singular input. */
export function determinantMat4(m: readonly number[] | null | undefined): number {
  if (!isFiniteMat4(m)) return 0
  const rows: number[][] = []
  for (let row = 0; row < 4; row += 1) {
    rows.push([
      entry(m, row * 4),
      entry(m, row * 4 + 1),
      entry(m, row * 4 + 2),
      entry(m, row * 4 + 3),
    ])
  }
  let determinant = 1
  for (let col = 0; col < 4; col += 1) {
    let pivotRow = col
    let pivotAbs = Math.abs(rows[col]?.[col] ?? 0)
    for (let row = col + 1; row < 4; row += 1) {
      const candidate = Math.abs(rows[row]?.[col] ?? 0)
      if (candidate > pivotAbs) {
        pivotAbs = candidate
        pivotRow = row
      }
    }
    if (pivotAbs === 0) return 0
    if (pivotRow !== col) {
      const pivot = rows[col] as number[]
      rows[col] = rows[pivotRow] as number[]
      rows[pivotRow] = pivot
      determinant = -determinant
    }
    const pivot = rows[col]?.[col] ?? 0
    determinant *= pivot
    for (let row = col + 1; row < 4; row += 1) {
      const factor = (rows[row]?.[col] ?? 0) / pivot
      if (factor === 0) continue
      for (let k = col; k < 4; k += 1) {
        const target = rows[row] as number[]
        target[k] = (target[k] ?? 0) - factor * (rows[col]?.[k] ?? 0)
      }
    }
  }
  return cleanZero(determinant)
}

/** True when the matrix is invalid, non-finite, or `|det| <= 1e-9`. */
export function isSingularMat4(m: readonly number[] | null | undefined): boolean {
  if (!isFiniteMat4(m)) return true
  return Math.abs(determinantMat4(m)) <= MAT4_SINGULAR_EPSILON
}

/** General inverse via Gauss-Jordan with partial pivoting; `null` if singular. */
export function invertMat4(m: Mat4): Mat4 | null {
  if (!isFiniteMat4(m)) return null
  if (Math.abs(determinantMat4(m)) <= MAT4_SINGULAR_EPSILON) return null
  const rows: number[][] = []
  for (let row = 0; row < 4; row += 1) {
    rows.push([
      entry(m, row * 4),
      entry(m, row * 4 + 1),
      entry(m, row * 4 + 2),
      entry(m, row * 4 + 3),
      row === 0 ? 1 : 0,
      row === 1 ? 1 : 0,
      row === 2 ? 1 : 0,
      row === 3 ? 1 : 0,
    ])
  }
  for (let col = 0; col < 4; col += 1) {
    let pivotRow = col
    let pivotAbs = Math.abs(rows[col]?.[col] ?? 0)
    for (let row = col + 1; row < 4; row += 1) {
      const candidate = Math.abs(rows[row]?.[col] ?? 0)
      if (candidate > pivotAbs) {
        pivotAbs = candidate
        pivotRow = row
      }
    }
    if (pivotAbs <= DIVIDE_EPSILON) return null
    if (pivotRow !== col) {
      const pivot = rows[col] as number[]
      rows[col] = rows[pivotRow] as number[]
      rows[pivotRow] = pivot
    }
    const pivot = rows[col]?.[col] ?? 0
    const pivotRowValues = rows[col] as number[]
    for (let k = 0; k < 8; k += 1) pivotRowValues[k] = (pivotRowValues[k] ?? 0) / pivot
    for (let row = 0; row < 4; row += 1) {
      if (row === col) continue
      const factor = rows[row]?.[col] ?? 0
      if (factor === 0) continue
      const target = rows[row] as number[]
      for (let k = 0; k < 8; k += 1) {
        target[k] = (target[k] ?? 0) - factor * (pivotRowValues[k] ?? 0)
      }
    }
  }
  const result = rows.flatMap((row) => row.slice(4))
  return result.length === 16 && isFiniteComponents(result) ? result.map(cleanZero) : null
}

// ---------------------------------------------------------------------------
// Point application
// ---------------------------------------------------------------------------

/**
 * Homogeneous product `m * [x, y, z, 1]` with no perspective divide. Use this
 * when the homogeneous `w` must be inspected or clipped directly, including
 * matrices whose last row is the filler `[0, 0, 0, 1]` (divided and raw
 * results agree there because `w` is always 1).
 */
export function applyPoint4Raw(m: Mat4, x: number, y: number, z = 0): Point4 | null {
  if (!isFiniteMat4(m) || !isFiniteComponents([x, y, z])) return null
  const result = {
    x: entry(m, 0) * x + entry(m, 1) * y + entry(m, 2) * z + entry(m, 3),
    y: entry(m, 4) * x + entry(m, 5) * y + entry(m, 6) * z + entry(m, 7),
    z: entry(m, 8) * x + entry(m, 9) * y + entry(m, 10) * z + entry(m, 11),
    w: entry(m, 12) * x + entry(m, 13) * y + entry(m, 14) * z + entry(m, 15),
  }
  if (!isFiniteComponents([result.x, result.y, result.z, result.w])) return null
  return {
    x: cleanZero(result.x),
    y: cleanZero(result.y),
    z: cleanZero(result.z),
    w: cleanZero(result.w),
  }
}

/**
 * Perspective-divided image of a point: `x`, `y` and `z` are divided by the
 * homogeneous `w`, which is preserved in the returned `w` field. Returns
 * `null` for invalid input or when `w` is near zero (`|w| <= 1e-12`).
 */
export function applyPoint4(m: Mat4, x: number, y: number, z = 0): Point4 | null {
  const raw = applyPoint4Raw(m, x, y, z)
  if (!raw || Math.abs(raw.w) <= DIVIDE_EPSILON) return null
  return {
    x: cleanZero(raw.x / raw.w),
    y: cleanZero(raw.y / raw.w),
    z: cleanZero(raw.z / raw.w),
    w: raw.w,
  }
}

/** Perspective divide of an already-computed homogeneous point. */
export function projectPoint4(point: Point4): Point2 | null {
  if (!isFiniteComponents([point.x, point.y, point.z, point.w])) return null
  if (Math.abs(point.w) <= DIVIDE_EPSILON) return null
  return { x: cleanZero(point.x / point.w), y: cleanZero(point.y / point.w) }
}

// ---------------------------------------------------------------------------
// Plane homographies (3x3 row-major)
// ---------------------------------------------------------------------------

/**
 * Extracts the homography of the constant-`z` plane from a 4x4 matrix. The
 * result maps a local `(x, y, 1)` to the clipped `(X, Y, W)` of
 * `m * [x, y, z, 1]`: columns 0 and 1 of the row-major matrix form the first
 * two columns, and the translation column is column 3 plus `column2 * z`.
 */
export function planeHomography(m: Mat4, z = 0): Mat3 | null {
  if (!isFiniteMat4(m) || !Number.isFinite(z)) return null
  const result = [
    entry(m, 0),
    entry(m, 1),
    entry(m, 3) + entry(m, 2) * z,
    entry(m, 4),
    entry(m, 5),
    entry(m, 7) + entry(m, 6) * z,
    entry(m, 12),
    entry(m, 13),
    entry(m, 15) + entry(m, 14) * z,
  ]
  return isFiniteComponents(result) ? result.map(cleanZero) : null
}

/** Homogeneous `h * [x, y, 1]` without the divide. */
export function applyMat3Raw(m: Mat3, x: number, y: number): HomogeneousPoint2 | null {
  if (!isFiniteMat3(m) || !isFiniteComponents([x, y])) return null
  const result = {
    x: entry(m, 0) * x + entry(m, 1) * y + entry(m, 2),
    y: entry(m, 3) * x + entry(m, 4) * y + entry(m, 5),
    w: entry(m, 6) * x + entry(m, 7) * y + entry(m, 8),
  }
  if (!isFiniteComponents([result.x, result.y, result.w])) return null
  return { x: cleanZero(result.x), y: cleanZero(result.y), w: cleanZero(result.w) }
}

/**
 * Applies a homography with the perspective divide. Returns `null` for
 * invalid input or when the resulting `w` is near zero (`|w| <= 1e-12`). A
 * negative `w` still divides; callers that must reject geometry behind the
 * camera should clip with `clipPlaneQuad` instead.
 */
export function applyMat3(m: Mat3, x: number, y: number): Point2 | null {
  const raw = applyMat3Raw(m, x, y)
  if (!raw || Math.abs(raw.w) <= DIVIDE_EPSILON) return null
  return { x: cleanZero(raw.x / raw.w), y: cleanZero(raw.y / raw.w) }
}

/** Projects a local plane point through a homography; alias of `applyMat3`. */
export function projectLocalPoint(h: Mat3, x: number, y: number): Point2 | null {
  return applyMat3(h, x, y)
}

/** 3x3 inverse (adjugate); `null` for invalid input or `|det| <= 1e-12`. */
export function invertMat3(m: Mat3): Mat3 | null {
  if (!isFiniteMat3(m)) return null
  const [a, b, c, d, e, f, g, h, i] = [
    entry(m, 0),
    entry(m, 1),
    entry(m, 2),
    entry(m, 3),
    entry(m, 4),
    entry(m, 5),
    entry(m, 6),
    entry(m, 7),
    entry(m, 8),
  ]
  const determinant = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)
  if (!Number.isFinite(determinant) || Math.abs(determinant) <= MAT3_SINGULAR_EPSILON) return null
  const result = [
    (e * i - f * h) / determinant,
    (c * h - b * i) / determinant,
    (b * f - c * e) / determinant,
    (f * g - d * i) / determinant,
    (a * i - c * g) / determinant,
    (c * d - a * f) / determinant,
    (d * h - e * g) / determinant,
    (b * g - a * h) / determinant,
    (a * e - b * d) / determinant,
  ]
  return isFiniteComponents(result) ? result.map(cleanZero) : null
}

// ---------------------------------------------------------------------------
// Polygons: signed area, near-plane clipping, triangulation, bounds, facing
// ---------------------------------------------------------------------------

/**
 * Signed shoelace area. Positive means the vertices wind counter-clockwise in
 * y-up math coordinates, which for points in CSS y-down screen coordinates is
 * the order top-left, top-right, bottom-right, bottom-left (front-facing for
 * an unmirrored local plane). Returns `0` for fewer than 3 vertices or any
 * non-finite coordinate.
 */
export function signedPolygonArea(vertices: readonly Point2[]): number {
  if (!Array.isArray(vertices) || vertices.length < 3) return 0
  let sum = 0
  for (let index = 0; index < vertices.length; index += 1) {
    const current = vertices[index]
    const next = vertices[(index + 1) % vertices.length]
    if (!current || !next) return 0
    if (!isFiniteComponents([current.x, current.y, next.x, next.y])) return 0
    sum += current.x * next.y - next.x * current.y
  }
  const area = sum / 2
  return Number.isFinite(area) ? cleanZero(area) : 0
}

function removeDuplicateAndCollinearPoints(points: readonly Point2[]): Point2[] {
  const deduped: Point2[] = []
  for (const point of points) {
    const last = deduped[deduped.length - 1]
    if (
      last &&
      Math.abs(last.x - point.x) <= POINT_TOLERANCE &&
      Math.abs(last.y - point.y) <= POINT_TOLERANCE
    )
      continue
    deduped.push(point)
  }
  if (
    deduped.length > 1 &&
    Math.abs((deduped[0]?.x ?? 0) - (deduped[deduped.length - 1]?.x ?? 0)) <= POINT_TOLERANCE &&
    Math.abs((deduped[0]?.y ?? 0) - (deduped[deduped.length - 1]?.y ?? 0)) <= POINT_TOLERANCE
  )
    deduped.pop()

  let changed = true
  while (changed && deduped.length >= 3) {
    changed = false
    for (let index = 0; index < deduped.length; index += 1) {
      const prev = deduped[(index + deduped.length - 1) % deduped.length] as Point2
      const current = deduped[index] as Point2
      const next = deduped[(index + 1) % deduped.length] as Point2
      const inX = current.x - prev.x
      const inY = current.y - prev.y
      const outX = next.x - current.x
      const outY = next.y - current.y
      const cross = inX * outY - inY * outX
      const scale = Math.max(1, Math.hypot(inX, inY) * Math.hypot(outX, outY))
      const dot = inX * outX + inY * outY
      // Drop only points lying between their neighbours, not spikes.
      if (Math.abs(cross) <= POINT_TOLERANCE * scale && dot >= 0) {
        deduped.splice(index, 1)
        changed = true
        break
      }
    }
  }
  return deduped
}

function interpolateHomogeneous(a: Point4, b: Point4, epsilon: number): Point4 {
  const denominator = b.w - a.w
  const t = denominator === 0 ? 0 : (epsilon - a.w) / denominator
  return {
    x: cleanZero(a.x + (b.x - a.x) * t),
    y: cleanZero(a.y + (b.y - a.y) * t),
    z: cleanZero(a.z + (b.z - a.z) * t),
    w: cleanZero(a.w + (b.w - a.w) * t),
  }
}

/**
 * Projects a convex local polygon at `z = 0` and clips it in homogeneous space
 * against `w - epsilon >= 0` with Sutherland-Hodgman interpolation of all four
 * components, then perspective-divides. Duplicate and collinear points are
 * removed. Returns `null` when fewer than 3 vertices survive, any value is
 * non-finite, or the signed area is effectively zero.
 */
export function clipPlanePolygon(
  m: Mat4,
  vertices: readonly Point2[],
  epsilon: number = MAT4_EPSILON
): NearClipPolygon | null {
  if (!isFiniteMat4(m) || !Array.isArray(vertices) || vertices.length < 3) return null
  if (!Number.isFinite(epsilon) || epsilon < 0) return null

  const polygon: Point4[] = []
  for (const vertex of vertices) {
    if (!vertex || !isFiniteComponents([vertex.x, vertex.y])) return null
    const point = applyPoint4Raw(m, vertex.x, vertex.y, 0)
    if (!point) return null
    polygon.push(point)
  }

  let clipped = polygon
  {
    const output: Point4[] = []
    for (let index = 0; index < clipped.length; index += 1) {
      const current = clipped[index] as Point4
      const previous = clipped[(index + clipped.length - 1) % clipped.length] as Point4
      const currentInside = current.w >= epsilon
      const previousInside = previous.w >= epsilon
      if (currentInside) {
        if (!previousInside) output.push(interpolateHomogeneous(previous, current, epsilon))
        output.push(current)
      } else if (previousInside) {
        output.push(interpolateHomogeneous(previous, current, epsilon))
      }
    }
    clipped = output
  }
  if (clipped.length < 3) return null

  const divided: Point2[] = []
  for (const point of clipped) {
    const projected = projectPoint4(point)
    if (!projected) return null
    divided.push(projected)
  }

  const cleaned = removeDuplicateAndCollinearPoints(divided)
  if (cleaned.length < 3) return null
  const signedArea = signedPolygonArea(cleaned)
  if (!Number.isFinite(signedArea) || Math.abs(signedArea) <= MIN_POLYGON_AREA) return null
  return {
    vertices: cleaned,
    winding: signedArea > 0 ? 'positive' : 'negative',
    area: Math.abs(signedArea),
  }
}

/**
 * Projects the local quad (top-left, top-right, bottom-right, bottom-left at
 * `z = 0`) and clips it through `clipPlanePolygon`.
 */
export function clipPlaneQuad(
  m: Mat4,
  localBounds: SceneRect,
  epsilon: number = MAT4_EPSILON
): NearClipPolygon | null {
  if (!isFiniteMat4(m) || !localBounds || !isFiniteRect(localBounds)) return null
  if (!Number.isFinite(epsilon) || epsilon < 0) return null
  if (localBounds.width <= 0 || localBounds.height <= 0) return null

  return clipPlanePolygon(
    m,
    [
      { x: localBounds.x, y: localBounds.y },
      { x: localBounds.x + localBounds.width, y: localBounds.y },
      { x: localBounds.x + localBounds.width, y: localBounds.y + localBounds.height },
      { x: localBounds.x, y: localBounds.y + localBounds.height },
    ],
    epsilon
  )
}

/**
 * Fan-triangulates a convex polygon into a flat point list
 * (`v0, vi, vi+1` per triangle). Returns `[]` for fewer than 3 vertices,
 * non-finite coordinates, zero area, or a non-convex winding.
 */
export function triangulateConvexPolygon(vertices: readonly Point2[]): Point2[] {
  if (!Array.isArray(vertices) || vertices.length < 3) return []
  const points: Point2[] = []
  for (const vertex of vertices) {
    if (!vertex || !isFiniteComponents([vertex.x, vertex.y])) return []
    points.push({ x: cleanZero(vertex.x), y: cleanZero(vertex.y) })
  }
  if (Math.abs(signedPolygonArea(points)) <= MIN_POLYGON_AREA) return []

  let sign = 0
  for (let index = 0; index < points.length; index += 1) {
    const a = points[index] as Point2
    const b = points[(index + 1) % points.length] as Point2
    const c = points[(index + 2) % points.length] as Point2
    const inX = b.x - a.x
    const inY = b.y - a.y
    const outX = c.x - b.x
    const outY = c.y - b.y
    const cross = inX * outY - inY * outX
    const tolerance = POINT_TOLERANCE * Math.max(1, Math.hypot(inX, inY) * Math.hypot(outX, outY))
    if (cross > tolerance) {
      if (sign < 0) return []
      sign = 1
    } else if (cross < -tolerance) {
      if (sign > 0) return []
      sign = -1
    }
  }

  const triangles: Point2[] = []
  const first = points[0] as Point2
  for (let index = 1; index + 1 < points.length; index += 1) {
    triangles.push(
      { ...first },
      { ...(points[index] as Point2) },
      { ...(points[index + 1] as Point2) }
    )
  }
  return triangles
}

function collectPolygonVertices(
  polygons: readonly (NearClipPolygon | readonly Point2[])[]
): Point2[][] | null {
  if (!Array.isArray(polygons)) return null
  const collected: Point2[][] = []
  for (const polygon of polygons) {
    const candidate: unknown = polygon
    const vertices: unknown = Array.isArray(candidate)
      ? candidate
      : candidate && typeof candidate === 'object'
        ? (candidate as NearClipPolygon).vertices
        : null
    if (!Array.isArray(vertices)) return null
    const points: Point2[] = []
    for (const vertex of vertices as readonly Point2[]) {
      if (!vertex || !isFiniteComponents([vertex.x, vertex.y])) return null
      points.push({ x: vertex.x, y: vertex.y })
    }
    collected.push(points)
  }
  return collected
}

/** Axis-aligned bounds covering every polygon vertex; `null` when empty/invalid. */
export function projectedBoundsFromPolygons(
  polygons: readonly (NearClipPolygon | readonly Point2[])[]
): SceneRect | null {
  const collected = collectPolygonVertices(polygons)
  if (!collected) return null
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  let found = false
  for (const points of collected) {
    for (const point of points) {
      found = true
      minX = Math.min(minX, point.x)
      minY = Math.min(minY, point.y)
      maxX = Math.max(maxX, point.x)
      maxY = Math.max(maxY, point.y)
    }
  }
  if (!found) return null
  const rect = {
    x: cleanZero(minX),
    y: cleanZero(minY),
    width: cleanZero(maxX - minX),
    height: cleanZero(maxY - minY),
  }
  return isFiniteRect(rect) ? rect : null
}

/**
 * Facing from the total signed area: positive is `'front'` (the CSS y-down
 * winding of an unmirrored TL, TR, BR, BL plane), negative is `'back'`.
 * Empty, degenerate, or invalid input is `'edge'`.
 */
export function planeFacingForPolygons(
  polygons: readonly (NearClipPolygon | readonly Point2[])[]
): PlaneFacing {
  const collected = collectPolygonVertices(polygons)
  if (!collected) return 'edge'
  let total = 0
  for (const points of collected) total += signedPolygonArea(points)
  if (!Number.isFinite(total) || Math.abs(total) <= MIN_POLYGON_AREA) return 'edge'
  return total > 0 ? 'front' : 'back'
}

// ---------------------------------------------------------------------------
// 2D classification
// ---------------------------------------------------------------------------

/**
 * True when the matrix is effectively an affine 2D transform: the z-output row
 * is `[0, 0, 1, 0]` and the w-output row is `[0, 0, 0, 1]` (within `1e-6`).
 * Callers keep such matrices on the 2D path.
 */
export function classifyTransform2D(m: Mat4): boolean {
  if (!isFiniteMat4(m)) return false
  const near = (value: number, expected: number): boolean =>
    Math.abs(value - expected) <= AFFINE_2D_TOLERANCE
  return (
    near(entry(m, 8), 0) &&
    near(entry(m, 9), 0) &&
    near(entry(m, 10), 1) &&
    near(entry(m, 11), 0) &&
    near(entry(m, 12), 0) &&
    near(entry(m, 13), 0) &&
    near(entry(m, 14), 0) &&
    near(entry(m, 15), 1)
  )
}
