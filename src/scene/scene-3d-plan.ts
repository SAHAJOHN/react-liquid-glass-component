import { applyPoint4Raw, type PlaneFacing } from './matrix4'
import {
  planProjectedPlane,
  type PerspectiveContext,
  type ProjectedPlaneReadyPlan,
  type ProjectedPlaneUnsupportedReason,
} from './projected-plane-plan'
import type { Transform3DPlan } from './transform3d'
import type { SceneClip, SceneRect } from './types'

/**
 * Pure planner for one bounded multi-plane 3D rendering context.
 *
 * This phase plans only: it validates a caller-supplied candidate list (one
 * ready own-transform plan per plane), delegates each plane to
 * `planProjectedPlane`, computes a depth key per plane, rejects intersecting
 * or depth-ambiguous overlapping pairs, enforces one shared pixel budget, and
 * returns a conservative far-to-near paint order. It never throws, never
 * mutates its input, and never returns a partial ready plan: any failed proof
 * becomes an `unsupported` plan with an explicit reason (and the offending
 * plane key when one candidate or pair is responsible).
 *
 * Ordering semantics:
 * - Planes sort by `depthKey` ascending. CSS `z` grows toward the viewer, so
 *   the farthest plane (smallest depth key) paints first and the nearest
 *   plane paints last.
 * - Depth keys within `1e-6` of each other tie-break by `zIndex` ascending,
 *   then `order` ascending, then `key` (lexicographic) so the result is
 *   deterministic even when every supplied tie-breaker is equal.
 * - Hidden backface planes stay in the plan with `visible: false`; the
 *   renderer skips them. They still validate, still consume budget, and still
 *   count toward `depthRange`, but they never trigger intersection or
 *   ambiguity rejection.
 *
 * Depth key: the transformed local-bounds centre
 * `((localBounds.x + width / 2), (localBounds.y + height / 2), 0, 1)` is run
 * through the projected plane matrix with `applyPoint4Raw` and the key is
 * `z / w`. A centre on or behind the camera side (`w <= 1e-12`) or with a
 * non-finite component is rejected as `ambiguous-depth`.
 *
 * Conservative pair rules (visible planes only):
 * - `intersecting-planes`: any edge pair of the two projected convex polygons
 *   properly crosses (crossing point strictly inside both segments, beyond a
 *   `1e-7` parameter tolerance, so shared endpoints and collinear touching do
 *   not count).
 * - `ambiguous-depth`: the projected AABBs overlap with positive area, the
 *   depth keys differ by at most `1e-4 * max(1, |depthKey|)` (using the larger
 *   magnitude of the pair), and neither plane is clearly ordered by the
 *   tie-breakers (`zIndex` and `order` are both equal). Overlapping planes at
 *   near-coincident depth with distinct `zIndex`/`order` are ordered by those
 *   tie-breakers instead of being rejected.
 *
 * Shared budget: every plane contributes
 * `texturePixels + projectedPixels + extraTargetPixels`. The cumulative sum
 * over all candidates must stay within `maxPixels` (default `2_000_000`);
 * `totalPixels` in a ready plan is that sum. Each per-plane planner call also
 * enforces its own texture/projected limits, but only this cumulative check
 * bounds the whole context.
 */

export type Scene3DContextReason =
  | 'invalid-input'
  | 'invalid-transform'
  | 'invalid-perspective'
  | 'singular-transform'
  | 'near-plane'
  | 'over-budget'
  | 'ambiguous-depth'
  | 'intersecting-planes'
  | 'too-many-planes'
  | 'node-budget'
  | 'duplicate-key'

export interface Scene3DPlaneCandidate {
  key: string
  element?: Element
  /** Untransformed border box in scene space. */
  elementBounds: SceneRect
  /** Local texture rect. */
  localBounds: SceneRect
  sourceRect?: SceneRect
  /** Ready own-transform plan for this plane. */
  transform: Transform3DPlan
  perspectiveContext?: PerspectiveContext
  backfaceVisibility?: 'visible' | 'hidden'
  /** Opacity in `[0, 1]`. */
  opacity: number
  /** Stacking level inside the context; defaults to `0`. */
  zIndex?: number
  /** DOM/paint order tiebreaker. */
  order: number
  clips?: readonly SceneClip[]
  hasMask?: boolean
  extraTargetPixels?: number
}

export interface Scene3DPlanePlan {
  key: string
  element?: Element
  projected: ProjectedPlaneReadyPlan
  /** Transformed local-bounds centre `z / w`; larger is closer to the viewer. */
  depthKey: number
  facing: PlaneFacing
  /** `false` when backface visibility hides a back-facing plane. */
  visible: boolean
  zIndex: number
  order: number
  clips: readonly SceneClip[]
  hasMask: boolean
}

export interface Scene3DContextInput {
  root?: Element
  candidates: readonly Scene3DPlaneCandidate[]
  rasterScale: number
  perspectiveContext?: PerspectiveContext
  maxTextureSize?: number
  /** Shared nested pixel budget; defaults to `2_000_000`. */
  maxPixels?: number
  /** Defaults to `64`. */
  maxPlanes?: number
  /** Candidate/subtree budget; defaults to `600`. */
  maxNodes?: number
  nodeCount?: number
}

export interface Scene3DContextReadyPlan {
  status: 'ready'
  /** Ordered far -> near for painter compositing. */
  planes: readonly Scene3DPlanePlan[]
  /** Plane keys in paint order. */
  order: readonly string[]
  depthRange: { min: number; max: number }
  totalPixels: number
  intersections: 'none' | 'rejected'
}

export interface Scene3DContextUnsupportedPlan {
  status: 'unsupported'
  reason: Scene3DContextReason
  planeCount: number
  key?: string
}

export type Scene3DContextPlan = Scene3DContextReadyPlan | Scene3DContextUnsupportedPlan

const DEFAULT_MAX_TEXTURE_SIZE = 4096
const DEFAULT_MAX_PIXELS = 2_000_000
const DEFAULT_MAX_PLANES = 64
const DEFAULT_MAX_NODES = 600

const DEPTH_W_EPSILON = 1e-12
const DEPTH_TIE_TOLERANCE = 1e-6
const AMBIGUOUS_DEPTH_RELATIVE_TOLERANCE = 1e-4
const EDGE_TOLERANCE = 1e-7

function validLimit(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0
}

function unsupported(
  reason: Scene3DContextReason,
  planeCount: number,
  key?: string
): Scene3DContextUnsupportedPlan {
  return key !== undefined ? { status: 'unsupported', reason, planeCount, key } : { status: 'unsupported', reason, planeCount }
}

function mapPlannerReason(reason: ProjectedPlaneUnsupportedReason): Scene3DContextReason {
  switch (reason) {
    case 'invalid-input':
    case 'invalid-bounds':
      return 'invalid-input'
    case 'invalid-transform':
    case 'invalid-homography':
    case 'non-finite':
      return 'invalid-transform'
    case 'invalid-perspective':
      return 'invalid-perspective'
    case 'singular-transform':
      return 'singular-transform'
    case 'near-plane':
      return 'near-plane'
    case 'over-budget':
      return 'over-budget'
  }
}

type TransformUnsupportedReason = Extract<Transform3DPlan, { status: 'unsupported' }>['reason']

function mapTransformReason(reason: TransformUnsupportedReason): Scene3DContextReason {
  switch (reason) {
    case 'singular-transform':
      return 'singular-transform'
    case 'invalid-perspective':
    case 'invalid-perspective-origin':
      return 'invalid-perspective'
    default:
      return 'invalid-transform'
  }
}

/** Depth of the local-bounds centre after the perspective divide; `null` when ambiguous. */
function depthKeyFor(projected: ProjectedPlaneReadyPlan): number | null {
  const bounds = projected.localBounds
  const centerX = bounds.x + bounds.width / 2
  const centerY = bounds.y + bounds.height / 2
  const raw = applyPoint4Raw(projected.matrix, centerX, centerY, 0)
  if (!raw) return null
  if (!Number.isFinite(raw.z) || !Number.isFinite(raw.w) || raw.w <= DEPTH_W_EPSILON) return null
  const depth = raw.z / raw.w
  return Number.isFinite(depth) ? depth : null
}

function cross(ax: number, ay: number, bx: number, by: number): number {
  return ax * by - ay * bx
}

/**
 * True when segments `p1p2` and `p3p4` cross at a point strictly inside both
 * segments. The `1e-7` tolerance on the segment parameters excludes shared
 * endpoints and touching edges; parallel/collinear pairs never count.
 */
function segmentsProperlyIntersect(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  p3: { x: number; y: number },
  p4: { x: number; y: number }
): boolean {
  const rx = p2.x - p1.x
  const ry = p2.y - p1.y
  const sx = p4.x - p3.x
  const sy = p4.y - p3.y
  const denominator = cross(rx, ry, sx, sy)
  if (!Number.isFinite(denominator)) return false
  const scale = Math.max(1, Math.hypot(rx, ry) * Math.hypot(sx, sy))
  if (Math.abs(denominator) <= 1e-12 * scale) return false
  const dx = p3.x - p1.x
  const dy = p3.y - p1.y
  const t = cross(dx, dy, sx, sy) / denominator
  const u = cross(dx, dy, rx, ry) / denominator
  if (!Number.isFinite(t) || !Number.isFinite(u)) return false
  return t > EDGE_TOLERANCE && t < 1 - EDGE_TOLERANCE && u > EDGE_TOLERANCE && u < 1 - EDGE_TOLERANCE
}

function polygonsProperlyIntersect(a: Scene3DPlanePlan, b: Scene3DPlanePlan): boolean {
  for (const polyA of a.projected.clippedPolygons) {
    const verticesA = polyA.vertices
    for (let i = 0; i < verticesA.length; i += 1) {
      const a1 = verticesA[i]
      const a2 = verticesA[(i + 1) % verticesA.length]
      if (!a1 || !a2) continue
      for (const polyB of b.projected.clippedPolygons) {
        const verticesB = polyB.vertices
        for (let j = 0; j < verticesB.length; j += 1) {
          const b1 = verticesB[j]
          const b2 = verticesB[(j + 1) % verticesB.length]
          if (!b1 || !b2) continue
          if (segmentsProperlyIntersect(a1, a2, b1, b2)) return true
        }
      }
    }
  }
  return false
}

function aabbsOverlapWithArea(a: SceneRect, b: SceneRect): boolean {
  const overlapWidth = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const overlapHeight = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  return overlapWidth > 0 && overlapHeight > 0
}

function comparePlanes(a: Scene3DPlanePlan, b: Scene3DPlanePlan): number {
  const depthDifference = a.depthKey - b.depthKey
  if (Math.abs(depthDifference) > DEPTH_TIE_TOLERANCE) return depthDifference
  if (a.zIndex !== b.zIndex) return a.zIndex - b.zIndex
  if (a.order !== b.order) return a.order - b.order
  if (a.key < b.key) return -1
  if (a.key > b.key) return 1
  return 0
}

function planScene3DInner(input: Scene3DContextInput): Scene3DContextPlan {
  const raw: unknown = input
  if (!raw || typeof raw !== 'object') return unsupported('invalid-input', 0)
  const candidateInput = raw as Partial<Scene3DContextInput>
  const candidatesValue: unknown = candidateInput.candidates
  if (!Array.isArray(candidatesValue)) return unsupported('invalid-input', 0)
  const candidates = candidatesValue as readonly Scene3DPlaneCandidate[]
  const planeCount = candidates.length

  const rasterScale = candidateInput.rasterScale
  if (typeof rasterScale !== 'number' || !Number.isFinite(rasterScale) || rasterScale <= 0)
    return unsupported('invalid-input', planeCount)

  const maxTextureSize = candidateInput.maxTextureSize ?? DEFAULT_MAX_TEXTURE_SIZE
  const maxPixels = candidateInput.maxPixels ?? DEFAULT_MAX_PIXELS
  const maxPlanes = candidateInput.maxPlanes ?? DEFAULT_MAX_PLANES
  const maxNodes = candidateInput.maxNodes ?? DEFAULT_MAX_NODES
  if (!validLimit(maxTextureSize) || !validLimit(maxPixels) || !validLimit(maxPlanes) || !validLimit(maxNodes))
    return unsupported('invalid-input', planeCount)

  if (candidateInput.root !== undefined && (!candidateInput.root || typeof candidateInput.root !== 'object'))
    return unsupported('invalid-input', planeCount)

  if (planeCount > maxPlanes) return unsupported('too-many-planes', planeCount)

  const nodeCount = candidateInput.nodeCount
  if (nodeCount !== undefined && (!Number.isSafeInteger(nodeCount) || nodeCount < 0))
    return unsupported('invalid-input', planeCount)
  if ((nodeCount ?? 0) > maxNodes || planeCount > maxNodes) return unsupported('node-budget', planeCount)

  // First pass: keys must be non-empty strings and unique.
  const seenKeys = new Set<string>()
  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== 'object') return unsupported('invalid-input', planeCount)
    const key: unknown = candidate.key
    if (typeof key !== 'string' || key.length === 0) return unsupported('invalid-input', planeCount)
    if (seenKeys.has(key)) return unsupported('duplicate-key', planeCount, key)
    seenKeys.add(key)
  }

  const planes: Scene3DPlanePlan[] = []
  let totalPixels = 0

  for (const candidate of candidates) {
    const key = candidate.key

    if (
      typeof candidate.opacity !== 'number' ||
      !Number.isFinite(candidate.opacity) ||
      candidate.opacity < 0 ||
      candidate.opacity > 1
    )
      return unsupported('invalid-input', planeCount, key)
    if (typeof candidate.order !== 'number' || !Number.isFinite(candidate.order))
      return unsupported('invalid-input', planeCount, key)
    if (
      candidate.zIndex !== undefined &&
      (typeof candidate.zIndex !== 'number' || !Number.isFinite(candidate.zIndex))
    )
      return unsupported('invalid-input', planeCount, key)
    if (
      candidate.extraTargetPixels !== undefined &&
      (typeof candidate.extraTargetPixels !== 'number' ||
        !Number.isFinite(candidate.extraTargetPixels) ||
        candidate.extraTargetPixels < 0)
    )
      return unsupported('invalid-input', planeCount, key)
    if (
      candidate.backfaceVisibility !== undefined &&
      candidate.backfaceVisibility !== 'visible' &&
      candidate.backfaceVisibility !== 'hidden'
    )
      return unsupported('invalid-input', planeCount, key)
    if (candidate.hasMask !== undefined && typeof candidate.hasMask !== 'boolean')
      return unsupported('invalid-input', planeCount, key)
    if (candidate.clips !== undefined) {
      if (!Array.isArray(candidate.clips)) return unsupported('invalid-input', planeCount, key)
      for (const clip of candidate.clips) {
        if (!clip || typeof clip !== 'object') return unsupported('invalid-input', planeCount, key)
      }
    }

    const transform: unknown = candidate.transform
    if (!transform || typeof transform !== 'object') return unsupported('invalid-transform', planeCount, key)
    const transformPlan = transform as Transform3DPlan
    if (transformPlan.status !== 'ready') {
      const reason = (transform as { reason?: unknown }).reason
      const mapped =
        typeof reason === 'string'
          ? mapTransformReason(reason as TransformUnsupportedReason)
          : 'invalid-transform'
      return unsupported(mapped, planeCount, key)
    }

    const perspectiveContext = candidate.perspectiveContext ?? candidateInput.perspectiveContext
    const projected = planProjectedPlane({
      elementBounds: candidate.elementBounds,
      localBounds: candidate.localBounds,
      ...(candidate.sourceRect !== undefined ? { sourceRect: candidate.sourceRect } : {}),
      transform: transformPlan,
      ...(perspectiveContext !== undefined ? { perspectiveContext } : {}),
      rasterScale,
      ...(candidate.backfaceVisibility !== undefined
        ? { backfaceVisibility: candidate.backfaceVisibility }
        : {}),
      extraTargetPixels: candidate.extraTargetPixels ?? 0,
      maxTextureSize,
      maxPixels,
    })
    if (projected.status !== 'ready') return unsupported(mapPlannerReason(projected.reason), planeCount, key)

    const depthKey = depthKeyFor(projected)
    if (depthKey === null) return unsupported('ambiguous-depth', planeCount, key)

    totalPixels +=
      projected.budgets.texturePixels + projected.budgets.projectedPixels + projected.budgets.extraTargetPixels
    if (!Number.isFinite(totalPixels) || totalPixels > maxPixels) return unsupported('over-budget', planeCount, key)

    planes.push({
      key,
      ...(candidate.element !== undefined ? { element: candidate.element } : {}),
      projected,
      depthKey,
      facing: projected.facing,
      visible: projected.visibleForBackface,
      zIndex: candidate.zIndex ?? 0,
      order: candidate.order,
      clips: candidate.clips ? [...candidate.clips] : [],
      hasMask: candidate.hasMask ?? false,
    })
  }

  // Conservative pair rejection over visible planes, in candidate order so the
  // reported key is the later plane of the first offending pair.
  for (let i = 0; i < planes.length; i += 1) {
    const a = planes[i]
    if (!a || !a.visible) continue
    for (let j = i + 1; j < planes.length; j += 1) {
      const b = planes[j]
      if (!b || !b.visible) continue
      if (polygonsProperlyIntersect(a, b)) return unsupported('intersecting-planes', planeCount, b.key)
      const depthTolerance =
        AMBIGUOUS_DEPTH_RELATIVE_TOLERANCE * Math.max(1, Math.abs(a.depthKey), Math.abs(b.depthKey))
      if (
        Math.abs(a.depthKey - b.depthKey) <= depthTolerance &&
        a.zIndex === b.zIndex &&
        a.order === b.order &&
        aabbsOverlapWithArea(a.projected.projectedBounds, b.projected.projectedBounds)
      )
        return unsupported('ambiguous-depth', planeCount, b.key)
    }
  }

  const sorted = [...planes].sort(comparePlanes)
  let min = 0
  let max = 0
  if (planes.length > 0) {
    min = Number.POSITIVE_INFINITY
    max = Number.NEGATIVE_INFINITY
    for (const plane of planes) {
      min = Math.min(min, plane.depthKey)
      max = Math.max(max, plane.depthKey)
    }
  }

  return {
    status: 'ready',
    planes: sorted,
    order: sorted.map((plane) => plane.key),
    depthRange: { min, max },
    totalPixels,
    intersections: 'none',
  }
}

/**
 * Plans one bounded preserve-3d style rendering context from ready per-plane
 * candidates. Total: any failure (including unexpected throws from malformed
 * runtime input) returns an `unsupported` plan instead of throwing.
 */
export function planScene3D(input: Scene3DContextInput): Scene3DContextPlan {
  try {
    return planScene3DInner(input)
  } catch {
    let planeCount = 0
    try {
      const candidates = (input as Partial<Scene3DContextInput> | null | undefined)?.candidates
      if (Array.isArray(candidates)) planeCount = candidates.length
    } catch {
      planeCount = 0
    }
    return unsupported('invalid-input', planeCount)
  }
}
