import {
  classifyTransform2D,
  identityMat4,
  isFiniteMat4,
  isSingularMat4,
  multiplyMat4,
  perspectiveMat4,
  rotationAxisMat4,
  rotationXMat4,
  rotationYMat4,
  rotationZMat4,
  scalingMat4,
  skewXMat4,
  skewYMat4,
  translationMat4,
  type Mat4,
} from './matrix4'
import type { SceneRect } from './types'

/**
 * CSS 3D transform parser producing a row-major `Mat4` plan.
 *
 * Conventions (see the Phase 1 decision note):
 * - `matrix` in a ready plan is the *effective* matrix, already wrapped by
 *   the transform origin: `T(origin) * total * T(-origin)`. It maps points in
 *   local, bounds-relative coordinates (origin offsets are measured from the
 *   local bounds' top-left corner, matching the existing 2D planner).
 * - A `transform` function list composes left to right:
 *   `total = F1 * F2 * ... * Fn`.
 * - Individual properties compose outside the list in the order
 *   `translate * rotate * scale * transformList`.
 * - CSS `matrix()` / `matrix3d()` arguments are column-major and are
 *   converted to row-major here.
 *
 * The parser is total: malformed or unsupported values return an
 * `unsupported` plan with an explicit reason instead of throwing.
 */

export interface Transform3DOrigin {
  x: number
  y: number
  z: number
}

export interface PerspectiveOrigin {
  x: number
  y: number
}

export interface Transform3DStyleInput {
  transform?: string | undefined
  translate?: string | undefined
  rotate?: string | undefined
  scale?: string | undefined
  transformOrigin?: string | undefined
  perspective?: string | undefined
  perspectiveOrigin?: string | undefined
  transformStyle?: string | undefined
  backfaceVisibility?: string | undefined
}

export type Transform3DUnsupportedReason =
  | 'invalid-bounds'
  | 'invalid-transform'
  | 'invalid-individual-transform'
  | 'invalid-origin'
  | 'invalid-perspective'
  | 'invalid-perspective-origin'
  | 'singular-transform'
  | 'non-finite'
  | 'unsupported-value'

export type Transform3DPlan =
  | {
      status: 'ready'
      /** Effective matrix, already wrapped by `origin`. */
      matrix: Mat4
      origin: Transform3DOrigin
      perspective: number | null
      perspectiveOrigin: PerspectiveOrigin
      transformStyle: 'flat' | 'preserve-3d'
      backfaceVisibility: 'visible' | 'hidden'
      uses3d: boolean
    }
  | { status: 'unsupported'; reason: Transform3DUnsupportedReason }

const numberToken = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i
const angleToken = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(deg|rad|grad|turn)?$/i
const lengthToken = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(px|%)?$/i
const scaleToken = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(%?)$/i

function cleanZero(value: number): number {
  return value === 0 ? 0 : value
}

function isNoneValue(value: string | undefined): boolean {
  return !value || value.trim().toLowerCase() === 'none'
}

function isFiniteComponents(values: readonly number[]): boolean {
  return values.every(Number.isFinite)
}

function parseNumberToken(token: string): number | null {
  const trimmed = token.trim()
  if (!numberToken.test(trimmed)) return null
  const value = Number(trimmed)
  return Number.isFinite(value) ? cleanZero(value) : null
}

function parseAngleToken(token: string): number | null {
  const match = angleToken.exec(token.trim())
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
  return Number.isFinite(radians) ? cleanZero(radians) : null
}

function parseLengthToken(token: string, reference: number, allowPercent: boolean): number | null {
  const match = lengthToken.exec(token.trim())
  if (!match?.[1]) return null
  const amount = Number(match[1])
  if (!Number.isFinite(amount)) return null
  const unit = match[2]?.toLowerCase()
  if (unit === '%') {
    if (!allowPercent || !Number.isFinite(reference)) return null
    const resolved = (amount / 100) * reference
    return Number.isFinite(resolved) ? cleanZero(resolved) : null
  }
  if (unit === 'px') return cleanZero(amount)
  return amount === 0 ? 0 : null
}

function parseScaleToken(token: string): number | null {
  const match = scaleToken.exec(token.trim())
  if (!match?.[1]) return null
  const amount = Number(match[1])
  if (!Number.isFinite(amount)) return null
  return cleanZero(match[2] ? amount / 100 : amount)
}

function functionArgumentTokens(args: string): string[] {
  const input = args.trim()
  return input ? input.split(/[\s,]+/).filter(Boolean) : []
}

function whitespaceTokens(value: string): string[] {
  const input = value.trim()
  return input ? input.split(/\s+/).filter(Boolean) : []
}

function parseNumberList(args: string): number[] | null {
  const tokens = functionArgumentTokens(args)
  if (!tokens.length) return null
  const values: number[] = []
  for (const token of tokens) {
    const value = parseNumberToken(token)
    if (value === null) return null
    values.push(value)
  }
  return values
}

function isFiniteBounds(bounds: SceneRect): boolean {
  return isFiniteComponents([bounds.x, bounds.y, bounds.width, bounds.height])
}

// ---------------------------------------------------------------------------
// Transform function list
// ---------------------------------------------------------------------------

interface ParsedFunction {
  matrix: Mat4
  /** True for genuinely 3D functions (not `matrix3d`, `rotate` or `rotateZ`). */
  is3dFunction: boolean
}

function matrixFunction(values: readonly number[]): Mat4 | null {
  if (values.length !== 6 || !isFiniteComponents(values)) return null
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = values
  // CSS matrix(a,b,c,d,e,f) is column-major: [a c e] / [b d f] as rows.
  return [
    cleanZero(a),
    cleanZero(c),
    0,
    cleanZero(e),
    cleanZero(b),
    cleanZero(d),
    0,
    cleanZero(f),
    0,
    0,
    1,
    0,
    0,
    0,
    0,
    1,
  ]
}

function matrix3dFunction(values: readonly number[]): Mat4 | null {
  if (values.length !== 16 || !isFiniteComponents(values)) return null
  // CSS matrix3d(...) lists columns in order; transpose to row-major.
  const order = [0, 4, 8, 12, 1, 5, 9, 13, 2, 6, 10, 14, 3, 7, 11, 15]
  return order.map((index) => cleanZero(values[index] ?? 0))
}

function skewMatrix(tanX: number, tanY: number): Mat4 {
  return [1, cleanZero(tanX), 0, 0, cleanZero(tanY), 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
}

function transformFunctionMatrix(
  name: string,
  args: string,
  reference: { width: number; height: number }
): ParsedFunction | null {
  const wrap = (matrix: Mat4 | null, is3dFunction: boolean): ParsedFunction | null =>
    matrix ? { matrix, is3dFunction } : null
  const tokens = functionArgumentTokens(args)

  switch (name) {
    case 'matrix': {
      const values = parseNumberList(args)
      return values ? wrap(matrixFunction(values), false) : null
    }
    case 'matrix3d': {
      const values = parseNumberList(args)
      // A matrix3d does not by itself make the plan 3D: computed styles use
      // matrix3d for every 3D transform, including purely 2D results. The
      // effective matrix decides, via `classifyTransform2D`.
      return values ? wrap(matrix3dFunction(values), false) : null
    }
    case 'translate': {
      if (tokens.length < 1 || tokens.length > 2) return null
      const x = parseLengthToken(tokens[0] ?? '', reference.width, true)
      const y = tokens.length === 2 ? parseLengthToken(tokens[1] ?? '', reference.height, true) : 0
      return x === null || y === null ? null : wrap(translationMat4(x, y, 0), false)
    }
    case 'translatex': {
      if (tokens.length !== 1) return null
      const x = parseLengthToken(tokens[0] ?? '', reference.width, true)
      return x === null ? null : wrap(translationMat4(x, 0, 0), false)
    }
    case 'translatey': {
      if (tokens.length !== 1) return null
      const y = parseLengthToken(tokens[0] ?? '', reference.height, true)
      return y === null ? null : wrap(translationMat4(0, y, 0), false)
    }
    case 'translatez': {
      if (tokens.length !== 1) return null
      const z = parseLengthToken(tokens[0] ?? '', Number.NaN, false)
      return z === null ? null : wrap(translationMat4(0, 0, z), true)
    }
    case 'translate3d': {
      if (tokens.length !== 3) return null
      const x = parseLengthToken(tokens[0] ?? '', reference.width, true)
      const y = parseLengthToken(tokens[1] ?? '', reference.height, true)
      const z = parseLengthToken(tokens[2] ?? '', Number.NaN, false)
      return x === null || y === null || z === null ? null : wrap(translationMat4(x, y, z), true)
    }
    case 'scale': {
      if (tokens.length < 1 || tokens.length > 2) return null
      const sx = parseScaleToken(tokens[0] ?? '')
      const sy = tokens.length === 2 ? parseScaleToken(tokens[1] ?? '') : sx
      return sx === null || sy === null ? null : wrap(scalingMat4(sx, sy, 1), false)
    }
    case 'scalex': {
      if (tokens.length !== 1) return null
      const sx = parseScaleToken(tokens[0] ?? '')
      return sx === null ? null : wrap(scalingMat4(sx, 1, 1), false)
    }
    case 'scaley': {
      if (tokens.length !== 1) return null
      const sy = parseScaleToken(tokens[0] ?? '')
      return sy === null ? null : wrap(scalingMat4(1, sy, 1), false)
    }
    case 'scalez': {
      if (tokens.length !== 1) return null
      const sz = parseScaleToken(tokens[0] ?? '')
      return sz === null ? null : wrap(scalingMat4(1, 1, sz), true)
    }
    case 'scale3d': {
      if (tokens.length !== 3) return null
      const sx = parseScaleToken(tokens[0] ?? '')
      const sy = parseScaleToken(tokens[1] ?? '')
      const sz = parseScaleToken(tokens[2] ?? '')
      return sx === null || sy === null || sz === null ? null : wrap(scalingMat4(sx, sy, sz), true)
    }
    case 'rotate': {
      if (tokens.length !== 1) return null
      const angle = parseAngleToken(tokens[0] ?? '')
      return angle === null ? null : wrap(rotationZMat4(angle), false)
    }
    case 'rotatex': {
      if (tokens.length !== 1) return null
      const angle = parseAngleToken(tokens[0] ?? '')
      return angle === null ? null : wrap(rotationXMat4(angle), true)
    }
    case 'rotatey': {
      if (tokens.length !== 1) return null
      const angle = parseAngleToken(tokens[0] ?? '')
      return angle === null ? null : wrap(rotationYMat4(angle), true)
    }
    case 'rotatez': {
      if (tokens.length !== 1) return null
      const angle = parseAngleToken(tokens[0] ?? '')
      return angle === null ? null : wrap(rotationZMat4(angle), false)
    }
    case 'rotate3d': {
      if (tokens.length !== 4) return null
      const axisX = parseNumberToken(tokens[0] ?? '')
      const axisY = parseNumberToken(tokens[1] ?? '')
      const axisZ = parseNumberToken(tokens[2] ?? '')
      const angle = parseAngleToken(tokens[3] ?? '')
      if (axisX === null || axisY === null || axisZ === null || angle === null) return null
      return wrap(rotationAxisMat4(axisX, axisY, axisZ, angle), true)
    }
    case 'skew': {
      if (tokens.length < 1 || tokens.length > 2) return null
      const angleX = parseAngleToken(tokens[0] ?? '')
      const angleY = tokens.length === 2 ? parseAngleToken(tokens[1] ?? '') : 0
      if (angleX === null || angleY === null) return null
      const xSkew = skewXMat4(angleX)
      const ySkew = skewYMat4(angleY)
      if (!xSkew || !ySkew) return null
      // CSS skew(ax, ay) is the combined matrix [[1, tan(ax)], [tan(ay), 1]],
      // not skewX * skewY (which would add a tan(ax) * tan(ay) term).
      const tanX = xSkew[1] ?? Number.NaN
      const tanY = ySkew[4] ?? Number.NaN
      return wrap(skewMatrix(tanX, tanY), false)
    }
    case 'skewx': {
      if (tokens.length !== 1) return null
      const angle = parseAngleToken(tokens[0] ?? '')
      return angle === null ? null : wrap(skewXMat4(angle), false)
    }
    case 'skewy': {
      if (tokens.length !== 1) return null
      const angle = parseAngleToken(tokens[0] ?? '')
      return angle === null ? null : wrap(skewYMat4(angle), false)
    }
    case 'perspective': {
      if (tokens.length !== 1) return null
      const distance = parseLengthToken(tokens[0] ?? '', Number.NaN, false)
      if (distance === null || distance <= 0) return null
      return wrap(perspectiveMat4(distance), true)
    }
    default:
      return null
  }
}

type TransformListParse =
  | { status: 'ready'; matrix: Mat4; has3dFunction: boolean }
  | { status: 'error'; reason: 'invalid-transform' | 'non-finite' }

function parseTransformList(
  value: string | undefined,
  reference: { width: number; height: number }
): TransformListParse {
  if (isNoneValue(value)) return { status: 'ready', matrix: identityMat4(), has3dFunction: false }
  let result: Mat4 = identityMat4()
  let has3dFunction = false
  let rest = value?.trim() ?? ''
  while (rest) {
    const match = /^([a-zA-Z][a-zA-Z0-9]*)\(([^()]*)\)/.exec(rest)
    const name = match?.[1]
    const args = match?.[2]
    if (!match || !name || args === undefined)
      return { status: 'error', reason: 'invalid-transform' }
    const fn = transformFunctionMatrix(name.toLowerCase(), args, reference)
    if (!fn) return { status: 'error', reason: 'invalid-transform' }
    const composed = multiplyMat4(result, fn.matrix)
    // Both operands are finite here, so a null product means overflow.
    if (!composed) return { status: 'error', reason: 'non-finite' }
    result = composed
    has3dFunction = has3dFunction || fn.is3dFunction
    rest = rest.slice(match[0].length).trimStart()
  }
  return { status: 'ready', matrix: result, has3dFunction }
}

// ---------------------------------------------------------------------------
// Individual transform properties
// ---------------------------------------------------------------------------

interface ParsedIndividual {
  matrix: Mat4
  has3dForm: boolean
}

function parseIndividualTranslate(
  value: string | undefined,
  reference: { width: number; height: number }
): ParsedIndividual | null {
  if (isNoneValue(value)) return { matrix: identityMat4(), has3dForm: false }
  const tokens = whitespaceTokens(value ?? '')
  if (tokens.length < 1 || tokens.length > 3) return null
  const x = parseLengthToken(tokens[0] ?? '', reference.width, true)
  const y = tokens.length >= 2 ? parseLengthToken(tokens[1] ?? '', reference.height, true) : 0
  const z = tokens.length === 3 ? parseLengthToken(tokens[2] ?? '', Number.NaN, false) : 0
  if (x === null || y === null || z === null) return null
  const matrix = translationMat4(x, y, z)
  return matrix ? { matrix, has3dForm: tokens.length === 3 } : null
}

function parseIndividualRotate(value: string | undefined): ParsedIndividual | null {
  if (isNoneValue(value)) return { matrix: identityMat4(), has3dForm: false }
  const tokens = whitespaceTokens(value ?? '')
  if (tokens.length === 1) {
    const angle = parseAngleToken(tokens[0] ?? '')
    if (angle === null) return null
    const matrix = rotationZMat4(angle)
    return matrix ? { matrix, has3dForm: false } : null
  }
  if (tokens.length === 2) {
    const axis = (tokens[0] ?? '').toLowerCase()
    const angle = parseAngleToken(tokens[1] ?? '')
    if (angle === null) return null
    if (axis === 'x') {
      const matrix = rotationXMat4(angle)
      return matrix ? { matrix, has3dForm: true } : null
    }
    if (axis === 'y') {
      const matrix = rotationYMat4(angle)
      return matrix ? { matrix, has3dForm: true } : null
    }
    if (axis === 'z') {
      const matrix = rotationZMat4(angle)
      return matrix ? { matrix, has3dForm: false } : null
    }
    return null
  }
  if (tokens.length === 4) {
    const axisX = parseNumberToken(tokens[0] ?? '')
    const axisY = parseNumberToken(tokens[1] ?? '')
    const axisZ = parseNumberToken(tokens[2] ?? '')
    const angle = parseAngleToken(tokens[3] ?? '')
    if (axisX === null || axisY === null || axisZ === null || angle === null) return null
    const matrix = rotationAxisMat4(axisX, axisY, axisZ, angle)
    if (!matrix) return null
    return { matrix, has3dForm: axisX !== 0 || axisY !== 0 }
  }
  return null
}

function parseIndividualScale(value: string | undefined): ParsedIndividual | null {
  if (isNoneValue(value)) return { matrix: identityMat4(), has3dForm: false }
  const tokens = whitespaceTokens(value ?? '')
  if (tokens.length < 1 || tokens.length > 3) return null
  const values: number[] = []
  for (const token of tokens) {
    const scale = parseScaleToken(token)
    if (scale === null) return null
    values.push(scale)
  }
  const sx = values[0] ?? 1
  const sy = values.length >= 2 ? (values[1] ?? sx) : sx
  const sz = values.length === 3 ? (values[2] ?? 1) : values.length === 1 ? sx : 1
  const matrix = scalingMat4(sx, sy, sz)
  return matrix ? { matrix, has3dForm: tokens.length === 3 } : null
}

// ---------------------------------------------------------------------------
// Origins and the perspective property
// ---------------------------------------------------------------------------

function parseOriginPair(
  tokens: readonly string[],
  width: number,
  height: number
): { x: number; y: number } | null {
  if (tokens.length < 1 || tokens.length > 2) return null
  const keywordX = (token: string): number | null =>
    token === 'left' ? 0 : token === 'right' ? width : token === 'center' ? width / 2 : null
  const keywordY = (token: string): number | null =>
    token === 'top' ? 0 : token === 'bottom' ? height : token === 'center' ? height / 2 : null
  const resolveX = (token: string): number | null =>
    keywordX(token) ?? parseLengthToken(token, width, true)
  const resolveY = (token: string): number | null =>
    keywordY(token) ?? parseLengthToken(token, height, true)

  if (tokens.length === 1) {
    const token = tokens[0] ?? ''
    if (token === 'center') return { x: width / 2, y: height / 2 }
    if (token === 'left' || token === 'right') {
      const x = keywordX(token)
      return x === null ? null : { x: cleanZero(x), y: height / 2 }
    }
    if (token === 'top' || token === 'bottom') {
      const y = keywordY(token)
      return y === null ? null : { x: width / 2, y: cleanZero(y) }
    }
    const x = parseLengthToken(token, width, true)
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

function parseTransformOrigin3D(
  value: string | undefined,
  width: number,
  height: number
): Transform3DOrigin | null {
  if (!value || !value.trim()) return { x: width / 2, y: height / 2, z: 0 }
  const tokens = whitespaceTokens(value.toLowerCase())
  if (tokens.length < 1 || tokens.length > 3) return null
  const pair = parseOriginPair(tokens.slice(0, 2), width, height)
  if (!pair) return null
  let z = 0
  if (tokens.length === 3) {
    const parsed = parseLengthToken(tokens[2] ?? '', Number.NaN, false)
    if (parsed === null) return null
    z = parsed
  }
  return { x: pair.x, y: pair.y, z: cleanZero(z) }
}

function parsePerspectiveOrigin(
  value: string | undefined,
  width: number,
  height: number
): PerspectiveOrigin | null {
  if (!value || !value.trim()) return { x: width / 2, y: height / 2 }
  const tokens = whitespaceTokens(value.toLowerCase())
  return parseOriginPair(tokens, width, height)
}

type PerspectiveParse = { ok: true; value: number | null } | { ok: false }

function parsePerspectiveProperty(value: string | undefined): PerspectiveParse {
  if (isNoneValue(value)) return { ok: true, value: null }
  const tokens = whitespaceTokens(value ?? '')
  if (tokens.length !== 1) return { ok: false }
  const distance = parseLengthToken(tokens[0] ?? '', Number.NaN, false)
  if (distance === null || distance <= 0) return { ok: false }
  return { ok: true, value: distance }
}

// ---------------------------------------------------------------------------
// Classification
// ---------------------------------------------------------------------------

/**
 * True when a matrix is not an affine 2D transform, i.e. callers should use
 * the 3D path. Truly 2D matrices (including 2D-only `matrix3d` values) return
 * false so callers keep the 2D path. This is purely a function of the matrix;
 * `planTransform3D` additionally raises `uses3d` for 3D functions and a
 * non-zero origin z, which a bare matrix cannot express.
 */
export function classifyVisibleTransform3D(m: Mat4): boolean {
  return !classifyTransform2D(m)
}

/** Alias of `classifyVisibleTransform3D`. */
export function visibleTransform3D(m: Mat4): boolean {
  return classifyVisibleTransform3D(m)
}

// ---------------------------------------------------------------------------
// Planner
// ---------------------------------------------------------------------------

export interface PlanTransform3DOptions {
  style: Transform3DStyleInput
  localBounds: SceneRect
}

function unsupported(reason: Transform3DUnsupportedReason): Transform3DPlan {
  return { status: 'unsupported', reason }
}

/**
 * Plans one element's own 3D-capable transform. Composition order is
 * `T(origin) * (translate * rotate * scale * transformList) * T(-origin)`.
 * The `perspective` property is reported for ancestor composition by later
 * phases; it does not transform this element itself and therefore does not
 * by itself set `uses3d`.
 */
export function planTransform3D({ style, localBounds }: PlanTransform3DOptions): Transform3DPlan {
  if (
    !localBounds ||
    !isFiniteBounds(localBounds) ||
    localBounds.width <= 0 ||
    localBounds.height <= 0
  )
    return unsupported('invalid-bounds')

  const reference = { width: localBounds.width, height: localBounds.height }

  const origin = parseTransformOrigin3D(style.transformOrigin, reference.width, reference.height)
  if (!origin) return unsupported('invalid-origin')

  const perspective = parsePerspectiveProperty(style.perspective)
  if (!perspective.ok) return unsupported('invalid-perspective')

  const perspectiveOrigin = parsePerspectiveOrigin(
    style.perspectiveOrigin,
    reference.width,
    reference.height
  )
  if (!perspectiveOrigin) return unsupported('invalid-perspective-origin')

  let transformStyle: 'flat' | 'preserve-3d' = 'flat'
  if (style.transformStyle && style.transformStyle.trim()) {
    const normalized = style.transformStyle.trim().toLowerCase()
    if (normalized === 'flat') transformStyle = 'flat'
    else if (normalized === 'preserve-3d') transformStyle = 'preserve-3d'
    else return unsupported('unsupported-value')
  }

  let backfaceVisibility: 'visible' | 'hidden' = 'visible'
  if (style.backfaceVisibility && style.backfaceVisibility.trim()) {
    const normalized = style.backfaceVisibility.trim().toLowerCase()
    if (normalized === 'visible') backfaceVisibility = 'visible'
    else if (normalized === 'hidden') backfaceVisibility = 'hidden'
    else return unsupported('unsupported-value')
  }

  const individualTranslate = parseIndividualTranslate(style.translate, reference)
  const individualRotate = parseIndividualRotate(style.rotate)
  const individualScale = parseIndividualScale(style.scale)
  if (!individualTranslate || !individualRotate || !individualScale)
    return unsupported('invalid-individual-transform')

  const list = parseTransformList(style.transform, reference)
  if (list.status === 'error') return unsupported(list.reason)

  const scaleStep = multiplyMat4(individualScale.matrix, list.matrix)
  const rotateStep = scaleStep ? multiplyMat4(individualRotate.matrix, scaleStep) : null
  const total = rotateStep ? multiplyMat4(individualTranslate.matrix, rotateStep) : null
  if (!total) return unsupported('non-finite')
  if (!isFiniteMat4(total)) return unsupported('non-finite')
  if (isSingularMat4(total)) return unsupported('singular-transform')

  const shiftBack = translationMat4(-origin.x, -origin.y, -origin.z)
  const shift = translationMat4(origin.x, origin.y, origin.z)
  const beforeOrigin = shiftBack ? multiplyMat4(total, shiftBack) : null
  const effective = beforeOrigin && shift ? multiplyMat4(shift, beforeOrigin) : null
  if (!effective) return unsupported('non-finite')
  if (!isFiniteMat4(effective)) return unsupported('non-finite')

  const uses3d =
    !classifyTransform2D(effective) ||
    list.has3dFunction ||
    individualTranslate.has3dForm ||
    individualRotate.has3dForm ||
    individualScale.has3dForm ||
    origin.z !== 0

  return {
    status: 'ready',
    matrix: effective,
    origin,
    perspective: perspective.value,
    perspectiveOrigin,
    transformStyle,
    backfaceVisibility,
    uses3d,
  }
}
