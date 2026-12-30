import {
  applyPoint4Raw,
  clipPlanePolygon,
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
  /** Optional convex local polygons for source texture fragments. Defaults to localBounds. */
  localPolygons?: readonly (readonly Point2[])[]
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
  let localPolygons: readonly (readonly Point2[])[] | undefined
  if (candidate.localPolygons !== undefined) {
    if (!Array.isArray(candidate.localPolygons) || candidate.localPolygons.length === 0)
      return unsupported('invalid-input', sourceRect)
    if (candidate.localPolygons.length > 64) return unsupported('invalid-input', sourceRect)
    const validated: (readonly Point2[])[] = []
    for (const polygon of candidate.localPolygons) {
      if (!Array.isArray(polygon) || polygon.length < 3 || polygon.length > 64)
        return unsupported('invalid-input', sourceRect)
      const points: Point2[] = []
      for (const point of polygon) {
        if (
          !point ||
          !Number.isFinite(point.x) ||
          !Number.isFinite(point.y) ||
          point.x < candidate.localBounds.x - 1e-6 ||
          point.x > candidate.localBounds.x + candidate.localBounds.width + 1e-6 ||
          point.y < candidate.localBounds.y - 1e-6 ||
          point.y > candidate.localBounds.y + candidate.localBounds.height + 1e-6
        )
          return unsupported('invalid-bounds', sourceRect)
        points.push({ x: point.x, y: point.y })
      }
      if (Math.abs(signedPolygonArea(points)) <= 1e-9)
        return unsupported('invalid-bounds', sourceRect)
      validated.push(points)
    }
    localPolygons = validated
  }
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

  let polygons: readonly NearClipPolygon[]
  let nearClipped: boolean
  if (localPolygons === undefined) {
    const clipped = clipPlaneQuad(matrix, candidate.localBounds)
    if (!clipped) return unsupported('near-plane', sourceRect)
    polygons = [clipped]
    const rawCorners: Array<[number, number]> = [
      [candidate.localBounds.x, candidate.localBounds.y],
      [candidate.localBounds.x + candidate.localBounds.width, candidate.localBounds.y],
      [
        candidate.localBounds.x + candidate.localBounds.width,
        candidate.localBounds.y + candidate.localBounds.height,
      ],
      [candidate.localBounds.x, candidate.localBounds.y + candidate.localBounds.height],
    ]
    nearClipped = rawCorners.some(([x, y]) => {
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
  } else {
    const clippedPolygons: NearClipPolygon[] = []
    nearClipped = false
    for (const polygon of localPolygons) {
      for (const vertex of polygon) {
        const point = applyPoint4Raw(matrix, vertex.x, vertex.y, 0)
        if (!point || !Number.isFinite(point.w)) return unsupported('non-finite', sourceRect)
        if (point.w < MAT4_EPSILON) nearClipped = true
      }
      const clipped = clipPlanePolygon(matrix, polygon)
      if (!clipped) continue
      if (nearClipped && clipRect) {
        const vertices = clipPolygonToRect(clipped.vertices, clipRect)
        if (vertices.length < 3) continue
        const signedArea = signedPolygonArea(vertices)
        if (!Number.isFinite(signedArea) || Math.abs(signedArea) <= 1e-9) continue
        clippedPolygons.push({
          vertices,
          winding: signedArea > 0 ? 'positive' : 'negative',
          area: Math.abs(signedArea),
        })
      } else {
        clippedPolygons.push(clipped)
      }
    }
    if (clippedPolygons.length === 0) return unsupported('near-plane', sourceRect)
    polygons = clippedPolygons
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

export interface ProjectedPlaneFragmentOptions {
  maxTextureSize?: number
  maxPixels?: number
  extraTargetPixels?: number
}

export interface ProjectedPlaneFragmentSource {
  sourceRect: SceneRect
  localBounds: SceneRect
  matrix: Mat4
  homography: Mat3
  inverseHomography: Mat3
  clippedPolygons: readonly NearClipPolygon[]
  projectedBounds: SceneRect
  facing: PlaneFacing
  visibleForBackface: boolean
  mask?: { bitmap: HTMLCanvasElement; rect: SceneRect }
  rasterScale?: number
  textureWidth?: number
  textureHeight?: number
  budgets?: ProjectedPlaneBudgets
  usedPerspective?: boolean
}

/**
 * Re-plans one local convex fragment from a ready projected plane while
 * keeping the source texture, local bounds, homography and matrix. Fails
 * closed for near-clipped, invalid or over-budget fragments.
 */
export function planProjectedPlaneFragment(
  source: ProjectedPlaneFragmentSource,
  polygon: readonly Point2[],
  options: ProjectedPlaneFragmentOptions = {}
): ProjectedPlaneReadyPlan | ProjectedPlaneUnsupportedPlan {
  const sourceRect = source?.sourceRect ?? { x: 0, y: 0, width: 0, height: 0 }
  if (
    !source ||
    typeof source !== 'object' ||
    !isFiniteMat4(source.matrix) ||
    !validRect(source.localBounds) ||
    !validRect(source.sourceRect) ||
    !Array.isArray(source.inverseHomography) ||
    source.inverseHomography.length !== 9 ||
    !source.inverseHomography.every(Number.isFinite) ||
    !Array.isArray(polygon) ||
    polygon.length < 3 ||
    polygon.length > 64
  )
    return unsupported('invalid-input', sourceRect)
  const cleaned: Point2[] = []
  for (const point of polygon) {
    if (
      !point ||
      !Number.isFinite(point.x) ||
      !Number.isFinite(point.y) ||
      point.x < source.localBounds.x - 1e-6 ||
      point.x > source.localBounds.x + source.localBounds.width + 1e-6 ||
      point.y < source.localBounds.y - 1e-6 ||
      point.y > source.localBounds.y + source.localBounds.height + 1e-6
    )
      return unsupported('invalid-bounds', sourceRect)
    cleaned.push({ x: point.x, y: point.y })
  }
  if (Math.abs(signedPolygonArea(cleaned)) <= 1e-9) return unsupported('invalid-bounds', sourceRect)
  let nearClipped = false
  for (const point of cleaned) {
    const raw = applyPoint4Raw(source.matrix, point.x, point.y, 0)
    if (!raw || !Number.isFinite(raw.w)) return unsupported('non-finite', sourceRect)
    if (raw.w < MAT4_EPSILON) nearClipped = true
  }
  if (nearClipped) return unsupported('near-plane', sourceRect)
  const clipped = clipPlanePolygon(source.matrix, cleaned)
  if (!clipped) return unsupported('near-plane', sourceRect)
  const polygons: readonly NearClipPolygon[] = [clipped]
  const projectedBounds = projectedBoundsFromPolygons(polygons)
  if (!projectedBounds) return unsupported('non-finite', sourceRect)
  const facing = planeFacingForPolygons(polygons)
  const rasterScale =
    typeof source.rasterScale === 'number' && source.rasterScale > 0 ? source.rasterScale : 1
  const maxTextureSize = options.maxTextureSize ?? 4096
  const maxPixels = options.maxPixels ?? 2_000_000
  const extraTargetPixels = options.extraTargetPixels ?? source.budgets?.extraTargetPixels ?? 0
  if (
    !Number.isFinite(rasterScale) ||
    rasterScale <= 0 ||
    !validLimit(maxTextureSize) ||
    !validLimit(maxPixels) ||
    !Number.isFinite(extraTargetPixels) ||
    extraTargetPixels < 0
  )
    return unsupported('invalid-input', sourceRect)
  const textureWidth =
    typeof source.textureWidth === 'number' && Number.isSafeInteger(source.textureWidth) && source.textureWidth > 0
      ? source.textureWidth
      : Math.ceil(source.sourceRect.width * rasterScale)
  const textureHeight =
    typeof source.textureHeight === 'number' && Number.isSafeInteger(source.textureHeight) && source.textureHeight > 0
      ? source.textureHeight
      : Math.ceil(source.sourceRect.height * rasterScale)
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
    sourceRect: source.sourceRect,
    localBounds: source.localBounds,
    matrix: source.matrix,
    homography: source.homography,
    inverseHomography: source.inverseHomography,
    clippedPolygons: polygons,
    projectedBounds,
    facing,
    visibleForBackface: source.visibleForBackface,
    ...(source.mask ? { mask: source.mask } : {}),
    rasterScale,
    textureWidth,
    textureHeight,
    nearClipped: false,
    usedPerspective: source.usedPerspective ?? true,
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
