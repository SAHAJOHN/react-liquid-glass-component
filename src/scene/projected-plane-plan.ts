import {
  applyPoint4Raw,
  clipPlaneQuad,
  MAT4_EPSILON,
  signedPolygonArea,
  type Point2,
  determinantMat4,
  invertMat3,
  isFiniteMat3,
  isFiniteMat4,
  isSingularMat4,
  multiplyMat4,
  planeFacingForPolygons,
  planeHomography,
  perspectiveMat4,
  projectedBoundsFromPolygons,
  translationMat4,
  type Mat3,
  type Mat4,
  type NearClipPolygon,
  type PlaneFacing,
} from './matrix4'
import type { Transform3DPlan } from './transform3d'
import type { SceneRect } from './types'

export type ProjectedPlaneUnsupportedReason =
  | 'invalid-input'
  | 'invalid-bounds'
  | 'invalid-transform'
  | 'invalid-perspective'
  | 'invalid-homography'
  | 'singular-transform'
  | 'near-plane'
  | 'over-budget'
  | 'non-finite'

export interface PerspectiveContext {
  /** Perspective distance in CSS pixels, strictly positive. */
  distance: number
  /** Perspective origin in the same coordinate space as `elementBounds`. */
  originX: number
  originY: number
}

export interface ProjectedPlanePlanInput {
  /** Untransformed element border box in the scene coordinate space. */
  elementBounds: SceneRect
  /** Local rect (element-local CSS px) projected by the plane and covered by the texture. */
  localBounds: SceneRect
  /** Texture source rect in scene space; defaults to `elementBounds`. */
  sourceRect?: SceneRect
  transform: Transform3DPlan
  perspectiveContext?: PerspectiveContext
  /** Optional preserve-3d ancestor transform in scene homogeneous coordinates. */
  parentMatrix?: Mat4
  /** Optional scene-space clip rect applied when a quad crosses the near plane. */
  clipRect?: SceneRect
  rasterScale: number
  backfaceVisibility?: 'visible' | 'hidden'
  /** Pixels already committed to other passes (blur, blend, groups). */
  extraTargetPixels?: number
  maxTextureSize?: number
  maxPixels?: number
}

export interface ProjectedPlaneBudgets {
  textureWidth: number
  textureHeight: number
  texturePixels: number
  projectedWidth: number
  projectedHeight: number
  projectedPixels: number
  extraTargetPixels: number
}

export interface ProjectedPlaneReadyPlan {
  status: 'ready'
  sourceRect: SceneRect
  localBounds: SceneRect
  matrix: Mat4
  homography: Mat3
  inverseHomography: Mat3
  clippedPolygons: readonly NearClipPolygon[]
  projectedBounds: SceneRect
  rasterScale: number
  textureWidth: number
  textureHeight: number
  facing: PlaneFacing
  visibleForBackface: boolean
  nearClipped: boolean
  budgets: ProjectedPlaneBudgets
  usedPerspective: boolean
}

export interface ProjectedPlaneUnsupportedPlan {
  status: 'unsupported'
  reason: ProjectedPlaneUnsupportedReason
  sourceRect: SceneRect
}

export type ProjectedPlanePlan = ProjectedPlaneReadyPlan | ProjectedPlaneUnsupportedPlan

const DEFAULT_MAX_TEXTURE_SIZE = 4096
const DEFAULT_MAX_PIXELS = 2_000_000

function validRect(rect: SceneRect | undefined | null): rect is SceneRect {
  return (
    !!rect &&
    [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) &&
    rect.width > 0 &&
    rect.height > 0
  )
}

function validLimit(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0
}

function copyRect(rect: SceneRect): SceneRect {
  return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
}

function unsupported(
  reason: ProjectedPlaneUnsupportedReason,
  sourceRect: SceneRect
): ProjectedPlaneUnsupportedPlan {
  return { status: 'unsupported', reason, sourceRect: copyRect(sourceRect) }
}

function composePlaneMatrix(
  transform: Mat4,
  elementBounds: SceneRect,
  perspective: PerspectiveContext | undefined,
  parentMatrix: Mat4 | undefined
): Mat4 | null {
  const placement = translationMat4(elementBounds.x, elementBounds.y, 0)
  if (!placement) return null
  let matrix = multiplyMat4(placement, transform)
  if (!matrix) return null
  if (parentMatrix) {
    const parented = multiplyMat4(parentMatrix, matrix)
    if (!parented) return null
    matrix = parented
  }
  if (!perspective) return matrix
  if (
    !Number.isFinite(perspective.distance) ||
    perspective.distance <= 0 ||
    !Number.isFinite(perspective.originX) ||
    !Number.isFinite(perspective.originY)
  )
    return null
  const projection = perspectiveMat4(perspective.distance)
  const toOrigin = translationMat4(-perspective.originX, -perspective.originY, 0)
  const fromOrigin = translationMat4(perspective.originX, perspective.originY, 0)
  if (!projection || !toOrigin || !fromOrigin) return null
  const shifted = multiplyMat4(projection, toOrigin)
  const local = shifted ? multiplyMat4(shifted, matrix) : null
  matrix = local ? multiplyMat4(fromOrigin, local) : null
  return matrix
}

/**
 * Plans one bounded leaf or group plane. The effective matrix maps local
 * element coordinates (origin at the border box top-left) into the scene
 * coordinate space holding `elementBounds`, including any ancestor perspective
 * context. Any failed proof returns `unsupported` and never a partial plan.
 */
function clipPolygonToRect(vertices: readonly Point2[], rect: SceneRect): Point2[] {
  let output = vertices.map((vertex) => ({ x: vertex.x, y: vertex.y }))
  const edges: Array<(point: Point2) => number> = [
    (point) => point.x - rect.x,
    (point) => rect.x + rect.width - point.x,
    (point) => point.y - rect.y,
    (point) => rect.y + rect.height - point.y,
  ]
  const intersect = (a: Point2, b: Point2, inside: (p: Point2) => number): Point2 | null => {
    const va = inside(a)
    const vb = inside(b)
    const denominator = va - vb
    if (!Number.isFinite(denominator) || Math.abs(denominator) < 1e-12) return null
    const t = va / denominator
    if (!Number.isFinite(t)) return null
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
  }
  for (const inside of edges) {
    if (!output.length) return []
    const next: Point2[] = []
    for (let i = 0; i < output.length; i += 1) {
      const current = output[i]
      const previous = output[(i + output.length - 1) % output.length]
      if (!current || !previous) return []
      const currentInside = inside(current) >= 0
      const previousInside = inside(previous) >= 0
      if (currentInside) {
        if (!previousInside) {
          const crossing = intersect(previous, current, inside)
          if (crossing) next.push(crossing)
        }
        next.push(current)
      } else if (previousInside) {
        const crossing = intersect(previous, current, inside)
        if (crossing) next.push(crossing)
      }
    }
    output = next
  }
  return output
}

export function planProjectedPlane(input: ProjectedPlanePlanInput): ProjectedPlanePlan {
  const raw: unknown = input
  if (!raw || typeof raw !== 'object') {
    return unsupported('invalid-input', { x: 0, y: 0, width: 0, height: 0 })
  }
  const candidate = raw as Partial<ProjectedPlanePlanInput>
  const sourceCandidate = candidate.sourceRect ?? candidate.elementBounds
  const sourceRect =
    sourceCandidate &&
    [sourceCandidate.x, sourceCandidate.y, sourceCandidate.width, sourceCandidate.height].every(
      Number.isFinite
    )
      ? copyRect(sourceCandidate)
      : { x: 0, y: 0, width: 0, height: 0 }
  if (!validRect(candidate.elementBounds) || !validRect(candidate.localBounds))
    return unsupported('invalid-bounds', sourceRect)
  if (!validRect(sourceCandidate)) return unsupported('invalid-bounds', sourceRect)
  const transform = candidate.transform
  if (!transform || transform.status !== 'ready')
    return unsupported('invalid-transform', sourceRect)
  if (
    !isFiniteMat4(transform.matrix) ||
    isSingularMat4(transform.matrix) ||
    !Number.isFinite(determinantMat4(transform.matrix))
  )
    return unsupported('singular-transform', sourceRect)
  const rasterScale = candidate.rasterScale
  if (typeof rasterScale !== 'number' || !Number.isFinite(rasterScale) || rasterScale <= 0)
    return unsupported('invalid-input', sourceRect)
  const maxTextureSize = candidate.maxTextureSize ?? DEFAULT_MAX_TEXTURE_SIZE
  const maxPixels = candidate.maxPixels ?? DEFAULT_MAX_PIXELS
  if (!validLimit(maxTextureSize) || !validLimit(maxPixels))
    return unsupported('invalid-input', sourceRect)
  const extraTargetPixels = candidate.extraTargetPixels ?? 0
  if (
    typeof extraTargetPixels !== 'number' ||
    !Number.isFinite(extraTargetPixels) ||
    extraTargetPixels < 0
  )
    return unsupported('invalid-input', sourceRect)
  const clipRect = candidate.clipRect
  if (clipRect !== undefined && !validRect(clipRect))
    return unsupported('invalid-input', sourceRect)
  const parentMatrix = candidate.parentMatrix
  if (parentMatrix !== undefined && (parentMatrix.length !== 16 || !isFiniteMat4(parentMatrix)))
    return unsupported('invalid-input', sourceRect)
  const perspective = candidate.perspectiveContext
  if (perspective !== undefined) {
    if (
      !perspective ||
      typeof perspective !== 'object' ||
      !Number.isFinite(perspective.distance) ||
      perspective.distance <= 0 ||
      !Number.isFinite(perspective.originX) ||
      !Number.isFinite(perspective.originY)
    )
      return unsupported('invalid-perspective', sourceRect)
  }

  const matrix = composePlaneMatrix(
    transform.matrix,
    candidate.elementBounds,
    perspective,
    parentMatrix
  )
  if (!matrix || !isFiniteMat4(matrix)) return unsupported('non-finite', sourceRect)
  if (isSingularMat4(matrix)) return unsupported('singular-transform', sourceRect)

  const homography = planeHomography(matrix)
  if (!homography || !isFiniteMat3(homography)) return unsupported('invalid-homography', sourceRect)
  const inverseHomography = invertMat3(homography)
  if (!inverseHomography || !isFiniteMat3(inverseHomography))
    return unsupported('singular-transform', sourceRect)

  const clipped = clipPlaneQuad(matrix, candidate.localBounds)
  if (!clipped) return unsupported('near-plane', sourceRect)
  let polygons: readonly NearClipPolygon[] = [clipped]
  const rawCorners: Array<[number, number]> = [
    [candidate.localBounds.x, candidate.localBounds.y],
    [candidate.localBounds.x + candidate.localBounds.width, candidate.localBounds.y],
    [
      candidate.localBounds.x + candidate.localBounds.width,
      candidate.localBounds.y + candidate.localBounds.height,
    ],
    [candidate.localBounds.x, candidate.localBounds.y + candidate.localBounds.height],
  ]
  const nearClipped = rawCorners.some(([x, y]) => {
    const point = applyPoint4Raw(matrix, x, y, 0)
    return !point || point.w < MAT4_EPSILON
  })
  if (nearClipped && clipRect) {
    const vertices = clipPolygonToRect(clipped.vertices, clipRect)
    if (vertices.length < 3) return unsupported('near-plane', sourceRect)
    const signedArea = signedPolygonArea(vertices)
    if (!Number.isFinite(signedArea) || Math.abs(signedArea) <= 1e-9)
      return unsupported('near-plane', sourceRect)
    polygons = [
      {
        vertices,
        winding: signedArea > 0 ? 'positive' : 'negative',
        area: Math.abs(signedArea),
      },
    ]
  }
  const projectedBounds = projectedBoundsFromPolygons(polygons)
  if (!projectedBounds) return unsupported('non-finite', sourceRect)
  const facing = planeFacingForPolygons(polygons)
  const backface = candidate.backfaceVisibility ?? transform.backfaceVisibility
  const visibleForBackface = !(backface === 'hidden' && facing === 'back')

  const textureWidth = Math.ceil(sourceRect.width * rasterScale)
  const textureHeight = Math.ceil(sourceRect.height * rasterScale)
  const projectedWidth = Math.ceil(projectedBounds.width * rasterScale)
  const projectedHeight = Math.ceil(projectedBounds.height * rasterScale)
  const texturePixels = textureWidth * textureHeight
  const projectedPixels = projectedWidth * projectedHeight
  if (
    ![textureWidth, textureHeight, projectedWidth, projectedHeight].every(
      (value) => Number.isSafeInteger(value) && value > 0
    ) ||
    textureWidth > maxTextureSize ||
    textureHeight > maxTextureSize ||
    projectedWidth > maxTextureSize ||
    projectedHeight > maxTextureSize ||
    texturePixels + extraTargetPixels > maxPixels ||
    projectedPixels + extraTargetPixels > maxPixels
  )
    return unsupported('over-budget', sourceRect)

  return {
    status: 'ready',
    sourceRect,
    localBounds: copyRect(candidate.localBounds),
    matrix,
    homography,
    inverseHomography,
    clippedPolygons: polygons,
    projectedBounds,
    rasterScale,
    textureWidth,
    textureHeight,
    facing,
    visibleForBackface,
    nearClipped,
    usedPerspective:
      perspective !== undefined ||
      Math.abs(transform.matrix[12] ?? 0) > 1e-9 ||
      Math.abs(transform.matrix[13] ?? 0) > 1e-9 ||
      Math.abs(transform.matrix[14] ?? 0) > 1e-9 ||
      Math.abs((transform.matrix[15] ?? 1) - 1) > 1e-9,
    budgets: {
      textureWidth,
      textureHeight,
      texturePixels,
      projectedWidth,
      projectedHeight,
      projectedPixels,
      extraTargetPixels,
    },
  }
}

export interface TranslatableProjectedPlane {
  matrix: Mat4
  homography: Mat3
  inverseHomography: Mat3
  clippedPolygons: readonly NearClipPolygon[]
  projectedBounds: SceneRect
  sourceRect: SceneRect
}

/** Shift a ready plan's scene-space geometry and homographies by a delta. */
export function translateProjectedPlanePlan<T extends TranslatableProjectedPlane>(
  plan: T,
  dx: number,
  dy: number
): T | null {
  if (!plan || !Number.isFinite(dx) || !Number.isFinite(dy)) return null
  const translation = translationMat4(dx, dy, 0)
  if (!translation) return null
  const matrix = multiplyMat4(translation, plan.matrix)
  if (!matrix || !isFiniteMat4(matrix)) return null
  const homography = planeHomography(matrix)
  const inverseHomography = homography ? invertMat3(homography) : null
  if (!homography || !inverseHomography) return null
  const polygons = plan.clippedPolygons.map((polygon) => ({
    winding: polygon.winding,
    area: polygon.area,
    vertices: polygon.vertices.map((vertex) => ({ x: vertex.x + dx, y: vertex.y + dy })),
  }))
  const projectedBounds = projectedBoundsFromPolygons(polygons)
  if (!projectedBounds) return null
  return {
    ...plan,
    matrix,
    homography,
    inverseHomography,
    clippedPolygons: polygons,
    projectedBounds,
    sourceRect: {
      ...plan.sourceRect,
      x: plan.sourceRect.x + dx,
      y: plan.sourceRect.y + dy,
    },
  } as T
}
