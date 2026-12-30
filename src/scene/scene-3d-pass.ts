import { MAX_SCENE_CLIPS } from './clip-stack'
import { createProjectedPlanePass } from './projected-plane-pass'
import type {
  ProjectedPlaneClip,
  ProjectedPlaneMask,
  ProjectedPlanePass,
} from './projected-plane-pass'
import type { SceneRect } from './types'

export interface Scene3DPassPlane {
  texture: WebGLTexture
  sourceRect: SceneRect
  textureWidth: number
  textureHeight: number
  polygons: readonly (readonly { x: number; y: number }[])[]
  inverseHomography: readonly number[]
  opacity: number
  clips?: readonly ProjectedPlaneClip[]
  localClips?: readonly ProjectedPlaneClip[]
  mask?: ProjectedPlaneMask
  backfaceVisible?: boolean
}

export interface Scene3DPassInput {
  planes: readonly Scene3DPassPlane[]
  destinationFramebuffer: WebGLFramebuffer | null
  destinationWidth: number
  destinationHeight: number
  viewportWidth: number
  viewportHeight: number
  maxTextureSize?: number
  /** Shared pixel budget. Default 2,000,000. See the budget formula below. */
  maxPixels?: number
}

export interface Scene3DPass {
  render(input: Scene3DPassInput): boolean
  dispose(): void
}

const DEFAULT_MAX_TEXTURE_SIZE = 4096
const DEFAULT_MAX_PIXELS = 2_000_000
const MAX_PLANES = 64
// Per-plane allocation bounds mirror the wrapped projected-plane pass.
const MAX_POLYGONS_PER_PLANE = 1024
const MAX_POLYGON_POINTS_PER_PLANE = 16384
const AREA_EPSILON = 1e-9
const CROSS_EPSILON = 1e-9
const HOMOGRAPHY_DET_EPSILON = 1e-12

function validRect(rect: SceneRect | undefined | null): rect is SceneRect {
  return (
    !!rect &&
    [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) &&
    rect.width > 0 &&
    rect.height > 0
  )
}

function validClipList(
  clips: readonly ProjectedPlaneClip[] | undefined
): clips is readonly ProjectedPlaneClip[] {
  if (clips === undefined) return true
  if (!Array.isArray(clips) || clips.length > MAX_SCENE_CLIPS) return false
  return clips.every(
    (clip) =>
      !!clip &&
      !!clip.rect &&
      [clip.rect.x, clip.rect.y, clip.rect.width, clip.rect.height, clip.radius].every(
        Number.isFinite
      ) &&
      clip.rect.width >= 0 &&
      clip.rect.height >= 0 &&
      clip.radius >= 0 &&
      (clip.roundness === undefined || (Number.isFinite(clip.roundness) && clip.roundness > 0))
  )
}

function homographyDeterminant(h: readonly number[]): number {
  const a = h[0] as number
  const b = h[1] as number
  const c = h[2] as number
  const d = h[3] as number
  const e = h[4] as number
  const f = h[5] as number
  const g = h[6] as number
  const i = h[7] as number
  const j = h[8] as number
  return a * (e * j - f * i) - b * (d * j - f * g) + c * (d * i - e * g)
}

function isInvertibleHomography(h: readonly number[] | undefined | null): h is readonly number[] {
  if (!h || h.length !== 9) return false
  for (let index = 0; index < 9; index += 1) {
    if (!Number.isFinite(h[index])) return false
  }
  const determinant = homographyDeterminant(h)
  if (!Number.isFinite(determinant)) return false
  const row0 = Math.hypot(h[0] as number, h[1] as number, h[2] as number)
  const row1 = Math.hypot(h[3] as number, h[4] as number, h[5] as number)
  const row2 = Math.hypot(h[6] as number, h[7] as number, h[8] as number)
  const scale = row0 * row1 * row2
  if (!Number.isFinite(scale) || scale <= 0) return false
  return Math.abs(determinant) > HOMOGRAPHY_DET_EPSILON * scale
}

function isConvexPolygon(polygon: readonly { x: number; y: number }[]): boolean {
  if (!Array.isArray(polygon) || polygon.length < 3) return false
  let area2 = 0
  for (let index = 0; index < polygon.length; index += 1) {
    const point = polygon[index]
    const next = polygon[(index + 1) % polygon.length]
    if (!point || !next || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return false
    area2 += point.x * next.y - next.x * point.y
  }
  if (!Number.isFinite(area2) || Math.abs(area2) <= AREA_EPSILON) return false
  let sign = 0
  for (let index = 0; index < polygon.length; index += 1) {
    const current = polygon[index] as { x: number; y: number }
    const next = polygon[(index + 1) % polygon.length] as { x: number; y: number }
    const following = polygon[(index + 2) % polygon.length] as { x: number; y: number }
    const edgeX = next.x - current.x
    const edgeY = next.y - current.y
    const cross = edgeX * (following.y - next.y) - edgeY * (following.x - next.x)
    if (!Number.isFinite(cross)) return false
    if (cross > CROSS_EPSILON) {
      if (sign < 0) return false
      sign = 1
    } else if (cross < -CROSS_EPSILON) {
      if (sign > 0) return false
      sign = -1
    }
  }
  return sign !== 0
}

/**
 * Validate one plane before any plane is drawn and return its pixel work,
 * or null when the plane is invalid.
 *
 * Pixel-work budget (conservative, shared across the whole render):
 *
 *   work(plane) = ceil(textureWidth) * ceil(textureHeight)
 *               + ceil(aabbWidth * destinationWidth / viewportWidth)
 *               * ceil(aabbHeight * destinationHeight / viewportHeight)
 *
 * where the AABB is the union of the plane's viewport-coordinate polygons.
 * The AABB is not clipped to the destination, so off-screen area still
 * counts. Every validated plane counts, including backface-hidden planes
 * that are later skipped. The sum of work over all planes must be
 * `<= maxPixels`, and independently the destination itself must satisfy
 * `destinationWidth * destinationHeight <= maxPixels`.
 */
function planePixelWork(
  plane: Scene3DPassPlane,
  maxTextureSize: number,
  scaleX: number,
  scaleY: number
): number | null {
  const candidate = plane as Scene3DPassPlane | null | undefined
  if (!candidate || typeof candidate !== 'object') return null
  if (
    !candidate.texture ||
    !validRect(candidate.sourceRect) ||
    !Number.isFinite(candidate.textureWidth) ||
    !Number.isFinite(candidate.textureHeight) ||
    candidate.textureWidth <= 0 ||
    candidate.textureHeight <= 0 ||
    candidate.textureWidth > maxTextureSize ||
    candidate.textureHeight > maxTextureSize ||
    !Number.isFinite(candidate.opacity) ||
    candidate.opacity < 0 ||
    candidate.opacity > 1 ||
    (candidate.backfaceVisible !== undefined && typeof candidate.backfaceVisible !== 'boolean') ||
    !validClipList(candidate.clips) ||
    !validClipList(candidate.localClips) ||
    (candidate.mask !== undefined &&
      (!candidate.mask || !candidate.mask.texture || !validRect(candidate.mask.rect)))
  )
    return null
  if (!isInvertibleHomography(candidate.inverseHomography)) return null
  const polygons = candidate.polygons
  if (!Array.isArray(polygons) || polygons.length === 0 || polygons.length > MAX_POLYGONS_PER_PLANE)
    return null
  let pointCount = 0
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  for (const polygon of polygons) {
    if (!isConvexPolygon(polygon)) return null
    pointCount += polygon.length
    if (pointCount > MAX_POLYGON_POINTS_PER_PLANE) return null
    for (const point of polygon) {
      if (point.x < minX) minX = point.x
      if (point.y < minY) minY = point.y
      if (point.x > maxX) maxX = point.x
      if (point.y > maxY) maxY = point.y
    }
  }
  const texturePixels = Math.ceil(candidate.textureWidth) * Math.ceil(candidate.textureHeight)
  const destinationAabbPixels =
    Math.ceil((maxX - minX) * scaleX) * Math.ceil((maxY - minY) * scaleY)
  const work = texturePixels + destinationAabbPixels
  if (!Number.isFinite(work) || work < 0) return null
  return work
}

/**
 * Bounded multi-plane compositor for one `preserve-3d`-style context.
 *
 * Planes are drawn strictly in the order supplied by the caller (the
 * planner's far-to-near painter order); this pass never reorders them.
 * Each visible plane is delegated to a single wrapped projected-plane
 * pass, so homography sampling, clips, masks and blending are not
 * duplicated here. All planes are validated, and the shared pixel budget
 * above is checked, before the first draw: a validation or budget
 * failure draws nothing. A mid-sequence GL failure returned by the inner
 * pass stops the sequence and returns false; the destination may then
 * hold earlier planes and the caller must treat the whole render as
 * failed rather than presenting partial pixels.
 */
export function createScene3DPass(gl: WebGLRenderingContext): Scene3DPass {
  let inner: ProjectedPlanePass | null = null
  try {
    inner = createProjectedPlanePass(gl)
  } catch {
    inner = null
  }
  let disposed = false
  return {
    dispose() {
      if (disposed) return
      disposed = true
      try {
        inner?.dispose()
      } catch {
        // Disposal is best-effort during context teardown; stay idempotent.
      }
    },
    render(input: Scene3DPassInput): boolean {
      if (disposed || !inner) return false
      try {
        if (gl.isContextLost?.()) return false
      } catch {
        return false
      }
      const candidate = (input ?? {}) as Scene3DPassInput
      const {
        planes,
        destinationFramebuffer,
        destinationWidth,
        destinationHeight,
        viewportWidth,
        viewportHeight,
      } = candidate
      const maxTextureSize =
        candidate.maxTextureSize === undefined ? DEFAULT_MAX_TEXTURE_SIZE : candidate.maxTextureSize
      const maxPixels = candidate.maxPixels === undefined ? DEFAULT_MAX_PIXELS : candidate.maxPixels
      if (!Array.isArray(planes) || planes.length > MAX_PLANES) return false
      if (
        ![destinationWidth, destinationHeight, viewportWidth, viewportHeight].every(
          Number.isFinite
        ) ||
        destinationWidth <= 0 ||
        destinationHeight <= 0 ||
        viewportWidth <= 0 ||
        viewportHeight <= 0 ||
        !Number.isSafeInteger(maxTextureSize) ||
        maxTextureSize <= 0 ||
        !Number.isFinite(maxPixels) ||
        maxPixels <= 0 ||
        destinationWidth * destinationHeight > maxPixels
      )
        return false
      const scaleX = destinationWidth / viewportWidth
      const scaleY = destinationHeight / viewportHeight
      let totalWork = 0
      for (const plane of planes) {
        const work = planePixelWork(plane, maxTextureSize, scaleX, scaleY)
        if (work === null) return false
        totalWork += work
        if (!Number.isFinite(totalWork) || totalWork > maxPixels) return false
      }
      try {
        for (const plane of planes) {
          if (plane.backfaceVisible === false) continue
          const rendered = inner.render({
            texture: plane.texture,
            sourceRect: plane.sourceRect,
            textureWidth: plane.textureWidth,
            textureHeight: plane.textureHeight,
            inverseHomography: plane.inverseHomography,
            polygons: plane.polygons,
            viewportWidth,
            viewportHeight,
            destinationFramebuffer,
            destinationWidth,
            destinationHeight,
            opacity: plane.opacity,
            clips: plane.clips,
            localClips: plane.localClips,
            mask: plane.mask,
            backfaceVisible: plane.backfaceVisible,
            maxTextureSize,
            maxDestinationPixels: maxPixels,
          })
          if (!rendered) return false
        }
        return true
      } catch {
        return false
      }
    },
  }
}
