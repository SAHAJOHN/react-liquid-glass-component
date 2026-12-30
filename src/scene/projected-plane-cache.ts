import {
  planProjectedPlane,
  type ProjectedPlanePlan,
  type ProjectedPlanePlanInput,
} from './projected-plane-plan'

type RectKey = readonly [number, number, number, number]
type Mat4Key = readonly number[]
type PerspectiveKey = readonly [number, number, number]

export type ProjectedPlaneCacheKey = readonly [
  elementBounds: RectKey,
  localBounds: RectKey,
  sourceRect: RectKey,
  matrix: Mat4Key,
  perspectiveContext: PerspectiveKey | null,
  parentMatrix: Mat4Key | null,
  clipRect: RectKey | null,
  rasterScale: number,
  backfaceVisibility: 'visible' | 'hidden',
  extraTargetPixels: number,
  maxTextureSize: number,
  maxPixels: number,
]

export interface ProjectedPlaneCacheStats {
  hits: number
  misses: number
  entries: number
}

export interface ProjectedPlaneCache {
  plan(input: ProjectedPlanePlanInput): ProjectedPlanePlan
  stats(): ProjectedPlaneCacheStats
  clear(): void
}

const DEFAULT_MAX_ENTRIES = 64
const DEFAULT_MAX_TEXTURE_SIZE = 4096
const DEFAULT_MAX_PIXELS = 2_000_000
const DEFAULT_EXTRA_TARGET_PIXELS = 0

function cleanZero(value: number): number {
  return value === 0 ? 0 : value
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function rectKey(value: unknown): RectKey | null {
  if (!isRecord(value)) return null
  const x = value.x
  const y = value.y
  const width = value.width
  const height = value.height
  if (typeof x !== 'number' || !Number.isFinite(x)) return null
  if (typeof y !== 'number' || !Number.isFinite(y)) return null
  if (typeof width !== 'number' || !Number.isFinite(width) || width <= 0) return null
  if (typeof height !== 'number' || !Number.isFinite(height) || height <= 0) return null
  return [cleanZero(x), cleanZero(y), cleanZero(width), cleanZero(height)]
}

function mat4Key(value: unknown): Mat4Key | null {
  if (typeof value !== 'object' || value === null) return null
  if ((value as { length?: unknown }).length !== 16) return null
  const values = value as readonly unknown[]
  const copy: number[] = []
  for (let index = 0; index < 16; index += 1) {
    const entry = values[index]
    if (typeof entry !== 'number' || !Number.isFinite(entry)) return null
    copy.push(cleanZero(entry))
  }
  return copy
}

function perspectiveKey(value: unknown): PerspectiveKey | null {
  if (!isRecord(value)) return null
  const distance = value.distance
  const originX = value.originX
  const originY = value.originY
  if (typeof distance !== 'number' || !Number.isFinite(distance) || distance <= 0) return null
  if (typeof originX !== 'number' || !Number.isFinite(originX)) return null
  if (typeof originY !== 'number' || !Number.isFinite(originY)) return null
  return [cleanZero(distance), cleanZero(originX), cleanZero(originY)]
}

/** Value tuple for a cacheable input, or null when the input is not cacheable. */
export function projectedPlaneCacheKey(
  input: ProjectedPlanePlanInput
): ProjectedPlaneCacheKey | null {
  try {
    const raw: unknown = input
    if (!isRecord(raw)) return null

    const transform: unknown = raw.transform
    if (!isRecord(transform)) return null
    if (transform.status !== 'ready') return null
    const matrix = mat4Key(transform.matrix)
    if (!matrix) return null

    const elementBounds = rectKey(raw.elementBounds)
    if (!elementBounds) return null
    const localBounds = rectKey(raw.localBounds)
    if (!localBounds) return null
    const sourceRect = rectKey(raw.sourceRect ?? raw.elementBounds)
    if (!sourceRect) return null

    let perspectiveContext: PerspectiveKey | null = null
    if (raw.perspectiveContext !== undefined) {
      perspectiveContext = perspectiveKey(raw.perspectiveContext)
      if (!perspectiveContext) return null
    }

    let parentMatrix: Mat4Key | null = null
    if (raw.parentMatrix !== undefined) {
      parentMatrix = mat4Key(raw.parentMatrix)
      if (!parentMatrix) return null
    }

    let clipRect: RectKey | null = null
    if (raw.clipRect !== undefined) {
      clipRect = rectKey(raw.clipRect)
      if (!clipRect) return null
    }

    const rasterScale = raw.rasterScale
    if (typeof rasterScale !== 'number' || !Number.isFinite(rasterScale) || rasterScale <= 0) {
      return null
    }

    const extraTargetPixels = raw.extraTargetPixels ?? DEFAULT_EXTRA_TARGET_PIXELS
    if (
      typeof extraTargetPixels !== 'number' ||
      !Number.isFinite(extraTargetPixels) ||
      extraTargetPixels < 0
    ) {
      return null
    }

    const maxTextureSize = raw.maxTextureSize ?? DEFAULT_MAX_TEXTURE_SIZE
    if (typeof maxTextureSize !== 'number' || !Number.isSafeInteger(maxTextureSize)) {
      return null
    }
    if (maxTextureSize <= 0) return null

    const maxPixels = raw.maxPixels ?? DEFAULT_MAX_PIXELS
    if (typeof maxPixels !== 'number' || !Number.isSafeInteger(maxPixels)) return null
    if (maxPixels <= 0) return null

    const backfaceVisibility: 'visible' | 'hidden' =
      (raw.backfaceVisibility ?? transform.backfaceVisibility ?? 'visible') === 'hidden'
        ? 'hidden'
        : 'visible'

    return [
      elementBounds,
      localBounds,
      sourceRect,
      matrix,
      perspectiveContext,
      parentMatrix,
      clipRect,
      cleanZero(rasterScale),
      backfaceVisibility,
      cleanZero(extraTargetPixels),
      cleanZero(maxTextureSize),
      cleanZero(maxPixels),
    ]
  } catch {
    return null
  }
}

/** Deterministic string identity for a value tuple. */
export function projectedPlaneCacheKeyString(key: ProjectedPlaneCacheKey): string {
  try {
    return JSON.stringify(key) ?? ''
  } catch {
    return ''
  }
}

/** Bounded LRU-ish cache. maxEntries defaults to 64; invalid maxEntries falls back to 64. */
export function createProjectedPlaneCache(maxEntries = DEFAULT_MAX_ENTRIES): ProjectedPlaneCache {
  const limit =
    Number.isSafeInteger(maxEntries) && maxEntries > 0 ? maxEntries : DEFAULT_MAX_ENTRIES
  const entries = new Map<string, ProjectedPlanePlan>()
  let hits = 0
  let misses = 0

  return {
    plan(input: ProjectedPlanePlanInput): ProjectedPlanePlan {
      const key = projectedPlaneCacheKey(input)
      if (!key) {
        misses += 1
        return planProjectedPlane(input)
      }
      const keyString = projectedPlaneCacheKeyString(key)
      const cached = entries.get(keyString)
      if (cached) {
        hits += 1
        entries.delete(keyString)
        entries.set(keyString, cached)
        return cached
      }
      misses += 1
      const plan = planProjectedPlane(input)
      entries.set(keyString, plan)
      while (entries.size > limit) {
        const oldest = entries.keys().next().value
        if (oldest === undefined) break
        entries.delete(oldest)
      }
      return plan
    },
    stats(): ProjectedPlaneCacheStats {
      return { hits, misses, entries: entries.size }
    },
    clear(): void {
      entries.clear()
      hits = 0
      misses = 0
    },
  }
}
