import {
  invertTransform2D,
  planLeafTransform,
  type LeafTransformStyleInput,
  type LeafTransformUnsupportedReason,
  type SceneTransform2D,
  type TransformPoint,
} from './transform2d'
import type { SceneRect } from './types'

export interface GroupTransformPlanInput {
  style: {
    transform?: string
    translate?: string
    rotate?: string
    scale?: string
    transformOrigin?: string
    perspective?: string
    transformStyle?: string
  }
  /** Untransformed local border box; x/y are usually 0,0. */
  localBounds: SceneRect
  /** Untransformed box in scene space (document or viewport coordinates). */
  sourceRect: SceneRect
  rasterScale: number
  /** Default 4096. */
  maxTextureSize?: number
  /** Default 2,000,000. */
  maxPixels?: number
}

export type GroupTransformUnsupportedReason =
  | 'invalid-input'
  | 'perspective'
  | 'preserve-3d'
  | 'invalid-origin'
  | 'invalid-individual-transform'
  | 'invalid-transform'
  | 'singular-transform'
  | 'invalid-bounds'
  | 'over-budget'

export interface GroupTransformReadyPlan {
  status: 'ready'
  /** Effective matrix (origin wrapped), in local coordinates. */
  matrix: SceneTransform2D
  /** Local transform-origin, relative to the local bounds' top-left corner. */
  origin: TransformPoint
  /** Untransformed output rect in scene space. */
  sourceRect: SceneRect
  /** Transformed axis-aligned bounding box in scene space. */
  transformedRect: SceneRect
  rasterScale: number
  /** Ceil of sourceRect.width * rasterScale. */
  textureWidth: number
  /** Ceil of sourceRect.height * rasterScale. */
  textureHeight: number
}

export interface GroupTransformUnsupportedPlan {
  status: 'unsupported'
  reason: GroupTransformUnsupportedReason
  sourceRect: SceneRect
}

export type GroupTransformPlan = GroupTransformReadyPlan | GroupTransformUnsupportedPlan

export interface GroupTransformSample {
  sourceRect: SceneRect
  targetRect: SceneRect
  inverseMatrix: SceneTransform2D
  rasterScale: number
  clipSpace?: readonly number[]
}

const DEFAULT_MAX_TEXTURE_SIZE = 4096
const DEFAULT_MAX_PIXELS = 2_000_000

const STYLE_FIELDS = [
  'transform',
  'translate',
  'rotate',
  'scale',
  'transformOrigin',
  'perspective',
  'transformStyle',
] as const

const LEAF_REASON_MAP: Record<LeafTransformUnsupportedReason, GroupTransformUnsupportedReason> = {
  'invalid-bounds': 'invalid-bounds',
  perspective: 'perspective',
  'preserve-3d': 'preserve-3d',
  'invalid-origin': 'invalid-origin',
  'invalid-individual-transform': 'invalid-individual-transform',
  'invalid-transform': 'invalid-transform',
  'singular-transform': 'singular-transform',
}

function cleanZero(value: number): number {
  return value === 0 ? 0 : value
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function numberField(record: Record<string, unknown>, field: string): number {
  const value = record[field]
  return typeof value === 'number' ? value : Number.NaN
}

/** Copies a rect found at runtime; missing/non-number fields become NaN. */
function copyRect(value: unknown): SceneRect {
  if (!isRecord(value))
    return { x: Number.NaN, y: Number.NaN, width: Number.NaN, height: Number.NaN }
  return {
    x: numberField(value, 'x'),
    y: numberField(value, 'y'),
    width: numberField(value, 'width'),
    height: numberField(value, 'height'),
  }
}

function isValidRect(rect: SceneRect): boolean {
  return (
    [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) &&
    rect.width > 0 &&
    rect.height > 0
  )
}

function isValidLimit(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

/**
 * Plans one bounded group's own 2D transform.
 *
 * Coordinate convention: the ready `matrix` is the leaf effective matrix
 * (origin wrapped) acting on local points whose origin is the local bounds'
 * top-left corner. The scene painted point is
 * `sourceRect.x/y + matrix * localPoint`, so the transformed rect is the
 * leaf painted bounds re-based from local-bounds space onto `sourceRect`:
 * `sourceRect.x + painted.x - localBounds.x` (likewise for y). When
 * `localBounds` is at 0,0 this is simply `sourceRect.x + painted.x`.
 *
 * Parsing and validation are delegated to `planLeafTransform`; this helper
 * only re-bases the painted bounds into scene space and applies the
 * texture budget to both the source texture and the transformed footprint.
 * Unsupported input never yields a partial plan.
 */
export function planGroupTransform(input: GroupTransformPlanInput): GroupTransformPlan {
  const rawInput: unknown = input
  const sourceRect = copyRect(isRecord(rawInput) ? rawInput.sourceRect : undefined)
  const unsupported = (reason: GroupTransformUnsupportedReason): GroupTransformPlan => ({
    status: 'unsupported',
    reason,
    sourceRect: { ...sourceRect },
  })

  if (!isRecord(rawInput) || !isRecord(rawInput.style)) return unsupported('invalid-input')
  const styleRecord = rawInput.style
  for (const field of STYLE_FIELDS) {
    const value = styleRecord[field]
    if (value !== undefined && typeof value !== 'string') return unsupported('invalid-input')
  }
  const style: LeafTransformStyleInput = {
    transform: styleRecord.transform as string | undefined,
    translate: styleRecord.translate as string | undefined,
    rotate: styleRecord.rotate as string | undefined,
    scale: styleRecord.scale as string | undefined,
    transformOrigin: styleRecord.transformOrigin as string | undefined,
    perspective: styleRecord.perspective as string | undefined,
    transformStyle: styleRecord.transformStyle as string | undefined,
  }

  if (!isValidRect(sourceRect)) return unsupported('invalid-input')

  const rasterScale = rawInput.rasterScale
  if (typeof rasterScale !== 'number' || !Number.isFinite(rasterScale) || rasterScale <= 0)
    return unsupported('invalid-input')

  const maxTextureSize =
    rawInput.maxTextureSize === undefined ? DEFAULT_MAX_TEXTURE_SIZE : rawInput.maxTextureSize
  if (!isValidLimit(maxTextureSize)) return unsupported('invalid-input')
  const maxPixels = rawInput.maxPixels === undefined ? DEFAULT_MAX_PIXELS : rawInput.maxPixels
  if (!isValidLimit(maxPixels)) return unsupported('invalid-input')

  const localBounds = copyRect(rawInput.localBounds)
  if (!isValidRect(localBounds)) return unsupported('invalid-bounds')

  const leaf = planLeafTransform({ style, localBounds: { ...localBounds } })
  if (leaf.status !== 'ready') return unsupported(LEAF_REASON_MAP[leaf.reason])

  const painted = leaf.paintedBounds
  const transformedRect: SceneRect = {
    x: cleanZero(sourceRect.x + painted.x - localBounds.x),
    y: cleanZero(sourceRect.y + painted.y - localBounds.y),
    width: painted.width,
    height: painted.height,
  }
  if (!isValidRect(transformedRect)) return unsupported('invalid-transform')

  const textureWidth = Math.ceil(sourceRect.width * rasterScale)
  const textureHeight = Math.ceil(sourceRect.height * rasterScale)
  const transformedPixelWidth = Math.ceil(transformedRect.width * rasterScale)
  const transformedPixelHeight = Math.ceil(transformedRect.height * rasterScale)
  if (
    ![textureWidth, textureHeight, transformedPixelWidth, transformedPixelHeight].every(
      Number.isSafeInteger
    ) ||
    textureWidth <= 0 ||
    textureHeight <= 0 ||
    transformedPixelWidth <= 0 ||
    transformedPixelHeight <= 0
  )
    return unsupported('over-budget')
  if (
    textureWidth > maxTextureSize ||
    textureHeight > maxTextureSize ||
    transformedPixelWidth > maxTextureSize ||
    transformedPixelHeight > maxTextureSize ||
    textureWidth * textureHeight > maxPixels ||
    transformedPixelWidth * transformedPixelHeight > maxPixels
  )
    return unsupported('over-budget')

  return {
    status: 'ready',
    matrix: { ...leaf.effectiveMatrix },
    origin: { x: leaf.origin.x, y: leaf.origin.y },
    sourceRect: { ...sourceRect },
    transformedRect,
    rasterScale,
    textureWidth,
    textureHeight,
  }
}

/**
 * Builds the inverse-matrix sample for a ready plan.
 *
 * `inverseMatrix` is `invertTransform2D(plan.matrix)`, so it maps a painted
 * local point (a scene point minus the source rect's top-left corner) back
 * to the corresponding local source point. Returns null when the plan is
 * not ready or its matrix cannot be inverted.
 */
export function sampleGroupTransform(plan: GroupTransformReadyPlan): GroupTransformSample | null {
  const rawPlan: unknown = plan
  if (!isRecord(rawPlan) || rawPlan.status !== 'ready' || !isRecord(rawPlan.matrix)) return null

  const matrix: SceneTransform2D = {
    a: numberField(rawPlan.matrix, 'a'),
    b: numberField(rawPlan.matrix, 'b'),
    c: numberField(rawPlan.matrix, 'c'),
    d: numberField(rawPlan.matrix, 'd'),
    e: numberField(rawPlan.matrix, 'e'),
    f: numberField(rawPlan.matrix, 'f'),
  }
  const inverseMatrix = invertTransform2D(matrix)
  if (!inverseMatrix) return null

  const sourceRect = copyRect(rawPlan.sourceRect)
  const targetRect = copyRect(rawPlan.transformedRect)
  if (!isValidRect(sourceRect) || !isValidRect(targetRect)) return null

  const rasterScale = rawPlan.rasterScale
  if (typeof rasterScale !== 'number' || !Number.isFinite(rasterScale) || rasterScale <= 0)
    return null

  return { sourceRect, targetRect, inverseMatrix, rasterScale }
}
