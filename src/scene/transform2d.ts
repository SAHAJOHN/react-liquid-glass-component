import { isSupportedIndividualTranslate } from './translate'
import type { SceneRect } from './types'

export interface SceneTransform2D {
  a: number
  b: number
  c: number
  d: number
  e: number
  f: number
}

/** CSS-pixel offset from the local bounds' top-left corner. */
export interface TransformOrigin {
  x: number
  y: number
}

export type SceneTransformOrigin = TransformOrigin

export interface TransformPoint {
  x: number
  y: number
}

export type LeafTransformUnsupportedReason =
  | 'invalid-bounds'
  | 'perspective'
  | 'preserve-3d'
  | 'invalid-origin'
  | 'invalid-individual-transform'
  | 'invalid-transform'
  | 'singular-transform'

export type LeafTransformPlan =
  | {
      status: 'ready'
      /** Composed CSS matrix before the transform-origin wrap. */
      matrix: SceneTransform2D
      origin: TransformOrigin
      /** `matrix` wrapped by the origin, ready to map local points. */
      effectiveMatrix: SceneTransform2D
      localBounds: SceneRect
      /** Transformed corners of `localBounds`, in the same space as `localBounds`. */
      paintedBounds: SceneRect
    }
  | {
      status: 'unsupported'
      reason: LeafTransformUnsupportedReason
      localBounds: SceneRect
    }

export interface LeafTransformStyleInput {
  transform?: string | undefined
  translate?: string | undefined
  rotate?: string | undefined
  scale?: string | undefined
  transformOrigin?: string | undefined
  perspective?: string | undefined
  transformStyle?: string | undefined
}

export interface PlanLeafTransformOptions {
  style: LeafTransformStyleInput
  localBounds: SceneRect
}

const EPSILON = 0.000001
const numberToken = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i
const angleToken = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(deg|rad|grad|turn)?$/i
const lengthToken = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(px|%)?$/i
const scaleToken = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(%?)$/i

function cleanZero(value: number): number {
  return value === 0 ? 0 : value
}

function isNone(value: string | undefined): boolean {
  return !value || value.trim().toLowerCase() === 'none'
}

function finiteComponents(values: readonly number[]): boolean {
  return values.every(Number.isFinite)
}

function toMatrix(values: readonly number[]): SceneTransform2D | null {
  if (values.length !== 6 || !finiteComponents(values)) return null
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = values
  return {
    a: cleanZero(a),
    b: cleanZero(b),
    c: cleanZero(c),
    d: cleanZero(d),
    e: cleanZero(e),
    f: cleanZero(f),
  }
}

function isFiniteBounds(bounds: SceneRect): boolean {
  return finiteComponents([bounds.x, bounds.y, bounds.width, bounds.height])
}

export function isFiniteTransform2D(matrix: SceneTransform2D): boolean {
  return finiteComponents([matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f])
}

export function determinantTransform2D(matrix: SceneTransform2D): number {
  return matrix.a * matrix.d - matrix.b * matrix.c
}

// Degenerate matrices collapse area; keep the same determinant floor as the affine proofs.
export function isSingularTransform2D(matrix: SceneTransform2D): boolean {
  const determinant = determinantTransform2D(matrix)
  return !Number.isFinite(determinant) || Math.abs(determinant) <= EPSILON
}

export function identityTransform2D(): SceneTransform2D {
  return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }
}

export function translationTransform2D(x: number, y: number): SceneTransform2D {
  return { a: 1, b: 0, c: 0, d: 1, e: x, f: y }
}

export function rotationTransform2D(radians: number): SceneTransform2D {
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  return { a: cos, b: sin, c: cleanZero(-sin), d: cos, e: 0, f: 0 }
}

export function scaleTransform2D(sx: number, sy: number = sx): SceneTransform2D {
  return { a: sx, b: 0, c: 0, d: sy, e: 0, f: 0 }
}

/** Returns `first ∘ second`: points are mapped by `second` first, then by `first`. */
export function multiplyTransform2D(
  first: SceneTransform2D,
  second: SceneTransform2D
): SceneTransform2D | null {
  if (!isFiniteTransform2D(first) || !isFiniteTransform2D(second)) return null
  return toMatrix([
    first.a * second.a + first.c * second.b,
    first.b * second.a + first.d * second.b,
    first.a * second.c + first.c * second.d,
    first.b * second.c + first.d * second.d,
    first.a * second.e + first.c * second.f + first.e,
    first.b * second.e + first.d * second.f + first.f,
  ])
}

export function invertTransform2D(matrix: SceneTransform2D): SceneTransform2D | null {
  if (!isFiniteTransform2D(matrix) || isSingularTransform2D(matrix)) return null
  const determinant = determinantTransform2D(matrix)
  return toMatrix([
    matrix.d / determinant,
    -matrix.b / determinant,
    -matrix.c / determinant,
    matrix.a / determinant,
    (matrix.c * matrix.f - matrix.d * matrix.e) / determinant,
    (matrix.b * matrix.e - matrix.a * matrix.f) / determinant,
  ])
}

export function transformPoint(
  matrix: SceneTransform2D,
  point: TransformPoint
): TransformPoint | null {
  if (
    !isFiniteTransform2D(matrix) ||
    !Number.isFinite(point.x) ||
    !Number.isFinite(point.y)
  )
    return null
  const x = matrix.a * point.x + matrix.c * point.y + matrix.e
  const y = matrix.b * point.x + matrix.d * point.y + matrix.f
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  return { x: cleanZero(x), y: cleanZero(y) }
}

export function transformCorners(
  matrix: SceneTransform2D,
  bounds: SceneRect
): TransformPoint[] | null {
  if (!isFiniteBounds(bounds)) return null
  const corners: TransformPoint[] = []
  const points: TransformPoint[] = [
    { x: bounds.x, y: bounds.y },
    { x: bounds.x + bounds.width, y: bounds.y },
    { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
    { x: bounds.x, y: bounds.y + bounds.height },
  ]
  for (const point of points) {
    const transformed = transformPoint(matrix, point)
    if (!transformed) return null
    corners.push(transformed)
  }
  return corners
}

export function transformBounds(matrix: SceneTransform2D, bounds: SceneRect): SceneRect | null {
  const corners = transformCorners(matrix, bounds)
  if (!corners) return null
  const xs = corners.map((corner) => corner.x)
  const ys = corners.map((corner) => corner.y)
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  const width = Math.max(...xs) - minX
  const height = Math.max(...ys) - minY
  if (!finiteComponents([minX, minY, width, height])) return null
  return { x: cleanZero(minX), y: cleanZero(minY), width, height }
}

/** Wraps `matrix` so it acts about `origin` instead of the local top-left corner. */
export function withTransformOrigin(
  matrix: SceneTransform2D,
  origin: TransformOrigin
): SceneTransform2D | null {
  if (!Number.isFinite(origin.x) || !Number.isFinite(origin.y)) return null
  const shifted = multiplyTransform2D(matrix, translationTransform2D(-origin.x, -origin.y))
  if (!shifted) return null
  return multiplyTransform2D(translationTransform2D(origin.x, origin.y), shifted)
}

function parseAngleRadians(value: string): number | null {
  const match = angleToken.exec(value.trim())
  if (!match?.[1]) return null
  const amount = Number(match[1])
  if (!Number.isFinite(amount)) return null
  if (!match[2]) return amount === 0 ? 0 : null
  const unit = match[2].toLowerCase()
  const radians =
    amount *
    (unit === 'deg'
      ? Math.PI / 180
      : unit === 'grad'
        ? Math.PI / 200
        : unit === 'turn'
          ? 2 * Math.PI
          : 1)
  return Number.isFinite(radians) ? radians : null
}

function parseLengthToken(value: string, reference: number): number | null {
  const match = lengthToken.exec(value.trim())
  if (!match?.[1]) return null
  const amount = Number(match[1])
  if (!Number.isFinite(amount)) return null
  const unit = match[2]?.toLowerCase()
  if (unit === '%') {
    const resolved = (amount / 100) * reference
    return Number.isFinite(resolved) ? resolved : null
  }
  if (unit === 'px') return amount
  return amount === 0 ? 0 : null
}

function parseScaleToken(value: string): number | null {
  const match = scaleToken.exec(value.trim())
  if (!match?.[1]) return null
  const amount = Number(match[1])
  if (!Number.isFinite(amount)) return null
  return match[2] ? amount / 100 : amount
}

function tokenList(value: string): string[] {
  const input = value.trim()
  return input ? input.split(/[\s,]+/).filter(Boolean) : []
}

function parseNumberList(value: string): number[] | null {
  const tokens = tokenList(value)
  if (!tokens.length || tokens.some((token) => !numberToken.test(token))) return null
  const values = tokens.map(Number)
  return values.every(Number.isFinite) ? values : null
}

function nearZero(value: number): boolean {
  return Math.abs(value) <= EPSILON
}

function matrix3dTo2d(values: number[]): SceneTransform2D | null {
  if (values.length !== 16) return null
  const [
    a = 0,
    b = 0,
    m13 = 0,
    m14 = 0,
    c = 0,
    d = 0,
    m23 = 0,
    m24 = 0,
    m31 = 0,
    m32 = 0,
    m33 = 0,
    m34 = 0,
    e = 0,
    f = 0,
    m43 = 0,
    m44 = 0,
  ] = values
  if (
    !nearZero(m13) ||
    !nearZero(m14) ||
    !nearZero(m23) ||
    !nearZero(m24) ||
    !nearZero(m31) ||
    !nearZero(m32) ||
    !nearZero(m34) ||
    !nearZero(m43) ||
    Math.abs(m33 - 1) > EPSILON ||
    Math.abs(m44 - 1) > EPSILON
  )
    return null
  return toMatrix([a, b, c, d, e, f])
}

function transformFunctionMatrix(
  name: string,
  args: string,
  reference: { width: number; height: number } | undefined
): SceneTransform2D | null {
  switch (name) {
    case 'matrix': {
      const values = parseNumberList(args)
      return values ? toMatrix(values) : null
    }
    case 'matrix3d': {
      const values = parseNumberList(args)
      return values ? matrix3dTo2d(values) : null
    }
    case 'translate': {
      const tokens = tokenList(args)
      if (tokens.length < 1 || tokens.length > 2) return null
      const x = parseLengthToken(tokens[0] ?? '', reference?.width ?? Number.NaN)
      const y =
        tokens.length === 2
          ? parseLengthToken(tokens[1] ?? '', reference?.height ?? Number.NaN)
          : 0
      return x === null || y === null ? null : translationTransform2D(x, y)
    }
    case 'translatex': {
      const tokens = tokenList(args)
      if (tokens.length !== 1) return null
      const x = parseLengthToken(tokens[0] ?? '', reference?.width ?? Number.NaN)
      return x === null ? null : translationTransform2D(x, 0)
    }
    case 'translatey': {
      const tokens = tokenList(args)
      if (tokens.length !== 1) return null
      const y = parseLengthToken(tokens[0] ?? '', reference?.height ?? Number.NaN)
      return y === null ? null : translationTransform2D(0, y)
    }
    case 'scale': {
      const tokens = tokenList(args)
      if (tokens.length < 1 || tokens.length > 2) return null
      const sx = parseScaleToken(tokens[0] ?? '')
      const sy = tokens.length === 2 ? parseScaleToken(tokens[1] ?? '') : sx
      return sx === null || sy === null ? null : scaleTransform2D(sx, sy)
    }
    case 'scalex': {
      const tokens = tokenList(args)
      if (tokens.length !== 1) return null
      const sx = parseScaleToken(tokens[0] ?? '')
      return sx === null ? null : scaleTransform2D(sx, 1)
    }
    case 'scaley': {
      const tokens = tokenList(args)
      if (tokens.length !== 1) return null
      const sy = parseScaleToken(tokens[0] ?? '')
      return sy === null ? null : scaleTransform2D(1, sy)
    }
    case 'rotate': {
      const angle = parseAngleRadians(args.trim())
      return angle === null ? null : rotationTransform2D(angle)
    }
    case 'skewx':
    case 'skewy': {
      const angle = parseAngleRadians(args.trim())
      // Tangent is undefined at odd quarter turns; float residue stays finite but huge.
      if (angle === null || Math.abs(Math.cos(angle)) <= EPSILON) return null
      const tangent = Math.tan(angle)
      if (!Number.isFinite(tangent)) return null
      return name === 'skewx'
        ? { a: 1, b: 0, c: tangent, d: 1, e: 0, f: 0 }
        : { a: 1, b: tangent, c: 0, d: 1, e: 0, f: 0 }
    }
    default:
      return null
  }
}

/**
 * Parses a computed `transform` value. Percentage lengths in function forms
 * need `reference`; any 3D, perspective or unsupported function is rejected.
 */
export function parseTransform(
  value: string | undefined,
  reference?: { width: number; height: number }
): SceneTransform2D | null {
  if (isNone(value)) return identityTransform2D()
  let result = identityTransform2D()
  let rest = value?.trim() ?? ''
  while (rest) {
    const match = /^([a-zA-Z][a-zA-Z0-9]*)\(([^()]*)\)/.exec(rest)
    const name = match?.[1]
    const args = match?.[2]
    if (!match || !name || args === undefined) return null
    const fn = transformFunctionMatrix(name.toLowerCase(), args, reference)
    if (!fn) return null
    const composed = multiplyTransform2D(result, fn)
    if (!composed) return null
    result = composed
    rest = rest.slice(match[0].length).trimStart()
  }
  return result
}

export function parseIndividualTranslate(
  value: string | undefined,
  reference: { width: number; height: number }
): TransformPoint | null {
  if (!isSupportedIndividualTranslate(value)) return null
  if (isNone(value)) return { x: 0, y: 0 }
  const tokens = (value ?? '').trim().split(/\s+/)
  if (tokens.length < 1 || tokens.length > 2) return null
  const x = parseLengthToken(tokens[0] ?? '', reference.width)
  const y =
    tokens.length === 2 ? parseLengthToken(tokens[1] ?? '', reference.height) : 0
  if (x === null || y === null) return null
  return { x: cleanZero(x), y: cleanZero(y) }
}

export function parseIndividualRotate(value: string | undefined): SceneTransform2D | null {
  if (isNone(value)) return identityTransform2D()
  const angle = parseAngleRadians(value ?? '')
  return angle === null ? null : rotationTransform2D(angle)
}

export function parseIndividualScale(value: string | undefined): TransformPoint | null {
  if (isNone(value)) return { x: 1, y: 1 }
  const tokens = (value ?? '').trim().split(/\s+/)
  if (tokens.length < 1 || tokens.length > 2) return null
  const sx = parseScaleToken(tokens[0] ?? '')
  const sy = tokens.length === 2 ? parseScaleToken(tokens[1] ?? '') : sx
  if (sx === null || sy === null) return null
  return { x: sx, y: sy }
}

/** Empty values use the CSS initial value, which behaves as `50% 50%` for a box. */
export function parseTransformOrigin(
  value: string | undefined,
  width: number,
  height: number
): TransformOrigin | null {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 0 || height < 0)
    return null
  if (!value || !value.trim()) return { x: width / 2, y: height / 2 }
  const tokens = value.trim().toLowerCase().split(/\s+/)
  if (tokens.length < 1 || tokens.length > 2) return null
  const keywordX = (token: string): number | null =>
    token === 'left' ? 0 : token === 'right' ? width : token === 'center' ? width / 2 : null
  const keywordY = (token: string): number | null =>
    token === 'top' ? 0 : token === 'bottom' ? height : token === 'center' ? height / 2 : null
  const resolveX = (token: string): number | null =>
    keywordX(token) ?? parseLengthToken(token, width)
  const resolveY = (token: string): number | null =>
    keywordY(token) ?? parseLengthToken(token, height)
  if (tokens.length === 1) {
    const token = tokens[0] ?? ''
    if (token === 'center') return { x: width / 2, y: height / 2 }
    if (token === 'left' || token === 'right') {
      const x = keywordX(token)
      return x === null ? null : { x, y: height / 2 }
    }
    if (token === 'top' || token === 'bottom') {
      const y = keywordY(token)
      return y === null ? null : { x: width / 2, y }
    }
    const x = parseLengthToken(token, width)
    return x === null ? null : { x: cleanZero(x), y: height / 2 }
  }
  const first = tokens[0] ?? ''
  const second = tokens[1] ?? ''
  const swapped =
    (first === 'top' || first === 'bottom') &&
    (second === 'left' || second === 'right' || second === 'center')
  const x = swapped ? resolveX(second) : resolveX(first)
  const y = swapped ? resolveY(first) : resolveY(second)
  if (x === null || y === null) return null
  return { x: cleanZero(x), y: cleanZero(y) }
}

export function isReadyLeafTransformPlan(
  plan: LeafTransformPlan
): plan is Extract<LeafTransformPlan, { status: 'ready' }> {
  return plan.status === 'ready'
}

/**
 * Plans one leaf's own transform. Ancestor transforms, stacking and clipping
 * stay with the caller because this helper only sees the leaf's own style.
 */
export function planLeafTransform({
  style,
  localBounds,
}: PlanLeafTransformOptions): LeafTransformPlan {
  const unsupported = (reason: LeafTransformUnsupportedReason): LeafTransformPlan => ({
    status: 'unsupported',
    reason,
    localBounds: { ...localBounds },
  })
  if (!isFiniteBounds(localBounds) || localBounds.width <= 0 || localBounds.height <= 0)
    return unsupported('invalid-bounds')
  if (!isNone(style.perspective)) return unsupported('perspective')
  if (style.transformStyle?.trim().toLowerCase() === 'preserve-3d')
    return unsupported('preserve-3d')
  const reference = { width: localBounds.width, height: localBounds.height }
  const origin = parseTransformOrigin(style.transformOrigin, reference.width, reference.height)
  if (!origin) return unsupported('invalid-origin')
  const translate = parseIndividualTranslate(style.translate, reference)
  const rotate = parseIndividualRotate(style.rotate)
  const scale = parseIndividualScale(style.scale)
  if (!translate || !rotate || !scale) return unsupported('invalid-individual-transform')
  const base = parseTransform(style.transform, reference)
  if (!base) return unsupported('invalid-transform')
  // Individual properties compose outside the `transform` list, in spec order.
  const scaleBase = multiplyTransform2D(scaleTransform2D(scale.x, scale.y), base)
  const rotated = scaleBase ? multiplyTransform2D(rotate, scaleBase) : null
  const composed = rotated
    ? multiplyTransform2D(translationTransform2D(translate.x, translate.y), rotated)
    : null
  if (!composed) return unsupported('invalid-transform')
  if (isSingularTransform2D(composed)) return unsupported('singular-transform')
  const effectiveMatrix = withTransformOrigin(composed, origin)
  if (!effectiveMatrix) return unsupported('invalid-transform')
  const paintedLocal = transformBounds(effectiveMatrix, {
    x: 0,
    y: 0,
    width: reference.width,
    height: reference.height,
  })
  if (!paintedLocal) return unsupported('invalid-transform')
  return {
    status: 'ready',
    matrix: composed,
    origin,
    effectiveMatrix,
    localBounds: { ...localBounds },
    paintedBounds: {
      x: localBounds.x + paintedLocal.x,
      y: localBounds.y + paintedLocal.y,
      width: paintedLocal.width,
      height: paintedLocal.height,
    },
  }
}
