import {
  determinantTransform2D,
  isFiniteTransform2D,
  transformBounds,
  withTransformOrigin,
  type LeafTransformPlan,
  type SceneTransform2D,
  type TransformOrigin,
} from './transform2d'
import type { SceneRect } from './types'

export const LEAF_TRANSFORM_MAX_SIDE = 4096
export const LEAF_TRANSFORM_MAX_PIXELS = 2_000_000

/** A bounded leaf raster whose pixels already match the local box at the caller's ratio. */
export type LeafPaintSource = HTMLCanvasElement | ImageBitmap

export type PaintTransformedLeafUnsupportedReason =
  | 'invalid-source'
  | 'invalid-ratio'
  | 'invalid-transform'
  | 'invalid-size'
  | 'bounds-exceeded'
  | 'allocation-failed'
  | 'unsupported-plan'

export interface PaintTransformedLeafOptions {
  source: LeafPaintSource
  matrix: SceneTransform2D
  origin: TransformOrigin
  /** Untransformed local box size in CSS pixels. */
  width: number
  height: number
  /** Top-left of the untransformed local box, in painted-bounds space. */
  localX?: number | undefined
  localY?: number | undefined
  ratio: number
  /** CSS-pixel padding kept around the tight painted bounds. Defaults to 1. */
  padding?: number | undefined
}

export interface PaintLeafTransformPlanOptions {
  source: LeafPaintSource
  plan: LeafTransformPlan
  ratio: number
  padding?: number | undefined
}

export type PaintTransformedLeafResult =
  | {
      status: 'ready'
      bitmap: HTMLCanvasElement
      /** Tight bounds of the transformed local box, before padding. */
      paintedBounds: SceneRect
      /** Padded sprite rectangle in CSS pixels; place the bitmap here. */
      spriteBounds: SceneRect
      effectiveMatrix: SceneTransform2D
      origin: TransformOrigin
    }
  | {
      status: 'unsupported'
      reason: PaintTransformedLeafUnsupportedReason
      bitmap: null
      paintedBounds: null
      spriteBounds: null
    }

const EPSILON = 0.000001
const DEFAULT_PADDING = 1

function unsupported(
  reason: PaintTransformedLeafUnsupportedReason
): PaintTransformedLeafResult {
  return {
    status: 'unsupported',
    reason,
    bitmap: null,
    paintedBounds: null,
    spriteBounds: null,
  }
}

function isBoundedSource(source: LeafPaintSource): boolean {
  if (!source) return false
  const { width, height } = source
  return (
    Number.isSafeInteger(width) &&
    Number.isSafeInteger(height) &&
    width > 0 &&
    height > 0 &&
    width <= LEAF_TRANSFORM_MAX_SIDE &&
    height <= LEAF_TRANSFORM_MAX_SIDE &&
    width * height <= LEAF_TRANSFORM_MAX_PIXELS
  )
}

/**
 * Rasterizes one proven leaf source under a 2D matrix and origin into a padded
 * sprite. Bounds are checked before any canvas is allocated.
 */
export function paintTransformedLeafBitmap({
  source,
  matrix,
  origin,
  width,
  height,
  localX = 0,
  localY = 0,
  ratio,
  padding = DEFAULT_PADDING,
}: PaintTransformedLeafOptions): PaintTransformedLeafResult {
  if (!Number.isFinite(ratio) || ratio <= 0) return unsupported('invalid-ratio')
  if (
    ![width, height, localX, localY, padding].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0 ||
    padding < 0
  )
    return unsupported('invalid-size')
  if (!isBoundedSource(source)) return unsupported('invalid-source')
  if (
    !isFiniteTransform2D(matrix) ||
    !Number.isFinite(origin.x) ||
    !Number.isFinite(origin.y)
  )
    return unsupported('invalid-transform')
  const determinant = determinantTransform2D(matrix)
  if (!Number.isFinite(determinant) || Math.abs(determinant) <= EPSILON)
    return unsupported('invalid-transform')
  const effectiveMatrix = withTransformOrigin(matrix, origin)
  const tight = effectiveMatrix
    ? transformBounds(effectiveMatrix, { x: 0, y: 0, width, height })
    : null
  if (!effectiveMatrix || !tight || tight.width <= 0 || tight.height <= 0)
    return unsupported('invalid-transform')
  const paintedBounds: SceneRect = {
    x: localX + tight.x,
    y: localY + tight.y,
    width: tight.width,
    height: tight.height,
  }
  const pixelWidth = Math.ceil((paintedBounds.width + padding * 2) * ratio)
  const pixelHeight = Math.ceil((paintedBounds.height + padding * 2) * ratio)
  if (
    !Number.isSafeInteger(pixelWidth) ||
    !Number.isSafeInteger(pixelHeight) ||
    pixelWidth <= 0 ||
    pixelHeight <= 0 ||
    pixelWidth > LEAF_TRANSFORM_MAX_SIDE ||
    pixelHeight > LEAF_TRANSFORM_MAX_SIDE ||
    pixelWidth * pixelHeight > LEAF_TRANSFORM_MAX_PIXELS
  )
    return unsupported('bounds-exceeded')
  try {
    const bitmap = document.createElement('canvas')
    bitmap.width = pixelWidth
    bitmap.height = pixelHeight
    const context = bitmap.getContext('2d')
    if (!context) return unsupported('allocation-failed')
    context.setTransform(
      effectiveMatrix.a * ratio,
      effectiveMatrix.b * ratio,
      effectiveMatrix.c * ratio,
      effectiveMatrix.d * ratio,
      (localX + effectiveMatrix.e - paintedBounds.x + padding) * ratio,
      (localY + effectiveMatrix.f - paintedBounds.y + padding) * ratio
    )
    context.drawImage(source, 0, 0, width, height)
    return {
      status: 'ready',
      bitmap,
      paintedBounds,
      spriteBounds: {
        x: paintedBounds.x - padding,
        y: paintedBounds.y - padding,
        width: paintedBounds.width + padding * 2,
        height: paintedBounds.height + padding * 2,
      },
      effectiveMatrix,
      origin: { x: origin.x, y: origin.y },
    }
  } catch {
    return unsupported('allocation-failed')
  }
}

/** Paints a ready `LeafTransformPlan`; unsupported plans never allocate. */
export function paintLeafTransformPlan({
  source,
  plan,
  ratio,
  padding,
}: PaintLeafTransformPlanOptions): PaintTransformedLeafResult {
  if (plan.status !== 'ready') return unsupported('unsupported-plan')
  return paintTransformedLeafBitmap({
    source,
    matrix: plan.matrix,
    origin: plan.origin,
    width: plan.localBounds.width,
    height: plan.localBounds.height,
    localX: plan.localBounds.x,
    localY: plan.localBounds.y,
    ratio,
    padding,
  })
}
