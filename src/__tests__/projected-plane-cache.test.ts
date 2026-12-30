import { describe, expect, it } from 'vitest'
import { translationMat4 } from '../scene/matrix4'
import { planProjectedPlane, type ProjectedPlanePlanInput } from '../scene/projected-plane-plan'
import {
  createProjectedPlaneCache,
  projectedPlaneCacheKey,
  projectedPlaneCacheKeyString,
  type ProjectedPlaneCacheKey,
} from '../scene/projected-plane-cache'
import {
  planTransform3D,
  type Transform3DPlan,
  type Transform3DStyleInput,
} from '../scene/transform3d'
import type { SceneRect } from '../scene/types'

const elementBounds: SceneRect = { x: 100, y: 50, width: 80, height: 60 }
const localBounds: SceneRect = { x: 0, y: 0, width: 80, height: 60 }

type ReadyTransform = Extract<Transform3DPlan, { status: 'ready' }>

function readyTransform(
  style: Transform3DStyleInput = { transform: 'rotateY(20deg)' }
): ReadyTransform {
  const plan = planTransform3D({ style, localBounds })
  if (plan.status !== 'ready') throw new Error(`unexpected transform ${plan.reason}`)
  return plan
}

function makeInput(overrides: Partial<ProjectedPlanePlanInput> = {}): ProjectedPlanePlanInput {
  return {
    elementBounds: { ...elementBounds },
    localBounds: { ...localBounds },
    transform: readyTransform(),
    rasterScale: 2,
    ...overrides,
  }
}

function fullInput(overrides: Partial<ProjectedPlanePlanInput> = {}): ProjectedPlanePlanInput {
  const parentMatrix = translationMat4(10, 5, 0)
  if (!parentMatrix) throw new Error('unexpected parent matrix')
  return makeInput({
    sourceRect: { x: 100, y: 50, width: 40, height: 30 },
    perspectiveContext: { distance: 400, originX: 100, originY: 50 },
    parentMatrix,
    clipRect: { x: 0, y: 0, width: 500, height: 500 },
    extraTargetPixels: 10,
    maxTextureSize: 2048,
    maxPixels: 1_000_000,
    backfaceVisibility: 'visible',
    ...overrides,
  })
}

function keyOf(input: ProjectedPlanePlanInput): ProjectedPlaneCacheKey {
  const key = projectedPlaneCacheKey(input)
  if (!key) throw new Error('expected a cache key')
  return key
}

function tweakedMatrixTransform(delta: number): ReadyTransform {
  const ready = readyTransform()
  const matrix = [...ready.matrix]
  matrix[5] = (matrix[5] ?? 0) + delta
  return { ...ready, matrix }
}

describe('projected plane cache key', () => {
  it('normalizes omitted optionals and explicit defaults to the same key', () => {
    const omitted = makeInput()
    const explicit = makeInput({
      sourceRect: { ...elementBounds },
      extraTargetPixels: 0,
      maxTextureSize: 4096,
      maxPixels: 2_000_000,
      backfaceVisibility: 'visible',
    })
    expect(keyOf(explicit)).toEqual(keyOf(omitted))
    expect(projectedPlaneCacheKeyString(keyOf(explicit))).toBe(
      projectedPlaneCacheKeyString(keyOf(omitted))
    )

    const cache = createProjectedPlaneCache()
    const first = cache.plan(omitted)
    expect(cache.plan(explicit)).toBe(first)
    expect(cache.stats()).toEqual({ hits: 1, misses: 1, entries: 1 })
  })

  it('falls back to transform backfaceVisibility when input omits it', () => {
    const hiddenTransform = readyTransform({
      transform: 'rotateY(20deg)',
      backfaceVisibility: 'hidden',
    })
    const omittedInput = makeInput({ transform: hiddenTransform })
    const explicitHidden = makeInput({
      transform: hiddenTransform,
      backfaceVisibility: 'hidden',
    })
    const explicitVisible = makeInput({
      transform: hiddenTransform,
      backfaceVisibility: 'visible',
    })
    expect(keyOf(omittedInput)[8]).toBe('hidden')
    expect(keyOf(omittedInput)).toEqual(keyOf(explicitHidden))
    expect(keyOf(explicitVisible)).not.toEqual(keyOf(omittedInput))

    const cache = createProjectedPlaneCache()
    const first = cache.plan(omittedInput)
    expect(cache.plan(explicitHidden)).toBe(first)
    const visiblePlan = cache.plan(explicitVisible)
    expect(visiblePlan).not.toBe(first)
    expect(cache.stats()).toEqual({ hits: 1, misses: 2, entries: 2 })
  })

  it('snapshots arrays and rects so later mutation does not change a created key', () => {
    const ready = readyTransform()
    const matrix = [...ready.matrix]
    const element = { ...elementBounds }
    const local = { ...localBounds }
    const source = { ...elementBounds }
    const clip = { x: 0, y: 0, width: 500, height: 500 }
    const parent = [...(translationMat4(10, 5, 0) ?? [])]
    const input: ProjectedPlanePlanInput = {
      elementBounds: element,
      localBounds: local,
      sourceRect: source,
      transform: { ...ready, matrix },
      perspectiveContext: { distance: 400, originX: 100, originY: 50 },
      parentMatrix: parent,
      clipRect: clip,
      rasterScale: 2,
    }
    const matrixSnapshot = [...matrix]
    const key = keyOf(input)
    const keyString = projectedPlaneCacheKeyString(key)

    element.x = 999
    local.width = 999
    source.x = 999
    clip.x = 999
    parent[0] = 999
    matrix[0] = 999
    if (input.perspectiveContext) input.perspectiveContext.distance = 999

    expect(key[0]).toEqual([100, 50, 80, 60])
    expect(key[1]).toEqual([0, 0, 80, 60])
    expect(key[2]).toEqual([100, 50, 80, 60])
    expect(key[3]).toEqual(matrixSnapshot)
    expect(key[4]).toEqual([400, 100, 50])
    expect(key[5]).toEqual([1, 0, 0, 10, 0, 1, 0, 5, 0, 0, 1, 0, 0, 0, 0, 1])
    expect(key[6]).toEqual([0, 0, 500, 500])
    expect(projectedPlaneCacheKeyString(key)).toBe(keyString)
    expect(keyOf(input)).not.toEqual(key)
  })

  it('changes key and misses for every input field', () => {
    const cases: Array<{
      label: string
      base: ProjectedPlanePlanInput
      variant: ProjectedPlanePlanInput
    }> = [
      {
        label: 'elementBounds',
        base: makeInput(),
        variant: makeInput({ elementBounds: { ...elementBounds, x: 101 } }),
      },
      {
        label: 'localBounds',
        base: makeInput(),
        variant: makeInput({ localBounds: { ...localBounds, width: 81 } }),
      },
      {
        label: 'sourceRect',
        base: makeInput(),
        variant: makeInput({ sourceRect: { ...elementBounds, width: 40 } }),
      },
      {
        label: 'transform matrix from another style',
        base: makeInput(),
        variant: makeInput({ transform: readyTransform({ transform: 'rotateY(24deg)' }) }),
      },
      {
        label: 'transform matrix entry',
        base: makeInput(),
        variant: makeInput({ transform: tweakedMatrixTransform(0.25) }),
      },
      {
        label: 'perspectiveContext presence',
        base: makeInput(),
        variant: makeInput({
          perspectiveContext: { distance: 400, originX: 100, originY: 50 },
        }),
      },
      {
        label: 'perspective distance',
        base: fullInput(),
        variant: fullInput({
          perspectiveContext: { distance: 401, originX: 100, originY: 50 },
        }),
      },
      {
        label: 'perspective originX',
        base: fullInput(),
        variant: fullInput({
          perspectiveContext: { distance: 400, originX: 101, originY: 50 },
        }),
      },
      {
        label: 'perspective originY',
        base: fullInput(),
        variant: fullInput({
          perspectiveContext: { distance: 400, originX: 100, originY: 51 },
        }),
      },
      {
        label: 'parentMatrix presence',
        base: makeInput(),
        variant: fullInput(),
      },
      {
        label: 'parentMatrix value',
        base: fullInput(),
        variant: fullInput({ parentMatrix: translationMat4(20, 5, 0) ?? [] }),
      },
      {
        label: 'clipRect presence',
        base: makeInput(),
        variant: makeInput({ clipRect: { x: 0, y: 0, width: 500, height: 500 } }),
      },
      {
        label: 'clipRect value',
        base: fullInput(),
        variant: fullInput({ clipRect: { x: 1, y: 0, width: 500, height: 500 } }),
      },
      { label: 'rasterScale', base: makeInput(), variant: makeInput({ rasterScale: 3 }) },
      {
        label: 'backfaceVisibility',
        base: makeInput(),
        variant: makeInput({ backfaceVisibility: 'hidden' }),
      },
      {
        label: 'extraTargetPixels',
        base: fullInput(),
        variant: fullInput({ extraTargetPixels: 11 }),
      },
      {
        label: 'maxTextureSize',
        base: fullInput(),
        variant: fullInput({ maxTextureSize: 1024 }),
      },
      {
        label: 'maxPixels',
        base: fullInput(),
        variant: fullInput({ maxPixels: 999_999 }),
      },
    ]

    for (const { label, base, variant } of cases) {
      const baseKey = keyOf(base)
      const variantKey = keyOf(variant)
      expect(variantKey, label).not.toEqual(baseKey)
      expect(projectedPlaneCacheKeyString(variantKey), label).not.toBe(
        projectedPlaneCacheKeyString(baseKey)
      )

      const cache = createProjectedPlaneCache()
      const basePlan = cache.plan(base)
      const variantPlan = cache.plan(variant)
      expect(variantPlan, label).not.toBe(basePlan)
      expect(cache.stats(), label).toEqual({ hits: 0, misses: 2, entries: 2 })
    }
  })

  it('returns null without throwing for invalid inputs', () => {
    const nanMatrix = [...readyTransform().matrix]
    nanMatrix[0] = Number.NaN
    const nanParent = [...(translationMat4(10, 5, 0) ?? [])]
    nanParent[0] = Number.NaN
    const invalidInputs: Array<{ label: string; input: unknown }> = [
      { label: 'null input', input: null },
      { label: 'undefined input', input: undefined },
      { label: 'array input', input: [] },
      { label: 'number input', input: 42 },
      { label: 'string input', input: 'input' },
      { label: 'rasterScale zero', input: makeInput({ rasterScale: 0 }) },
      { label: 'rasterScale NaN', input: makeInput({ rasterScale: Number.NaN }) },
      { label: 'rasterScale negative', input: makeInput({ rasterScale: -1 }) },
      {
        label: 'elementBounds zero width',
        input: makeInput({ elementBounds: { x: 0, y: 0, width: 0, height: 60 } }),
      },
      {
        label: 'elementBounds NaN x',
        input: makeInput({ elementBounds: { x: Number.NaN, y: 50, width: 80, height: 60 } }),
      },
      {
        label: 'localBounds negative height',
        input: makeInput({ localBounds: { x: 0, y: 0, width: 80, height: -1 } }),
      },
      {
        label: 'sourceRect zero height',
        input: makeInput({ sourceRect: { x: 100, y: 50, width: 80, height: 0 } }),
      },
      {
        label: 'unsupported transform',
        input: makeInput({
          transform: { status: 'unsupported', reason: 'singular-transform' },
        }),
      },
      {
        label: 'transform missing',
        input: { ...makeInput(), transform: undefined },
      },
      {
        label: 'transform matrix short',
        input: makeInput({ transform: { ...readyTransform(), matrix: [1, 0, 0] } }),
      },
      {
        label: 'transform matrix NaN',
        input: makeInput({ transform: { ...readyTransform(), matrix: nanMatrix } }),
      },
      {
        label: 'transform matrix missing',
        input: makeInput({
          transform: { ...readyTransform(), matrix: undefined as unknown as number[] },
        }),
      },
      {
        label: 'perspective distance zero',
        input: makeInput({ perspectiveContext: { distance: 0, originX: 0, originY: 0 } }),
      },
      {
        label: 'perspective origin NaN',
        input: makeInput({
          perspectiveContext: { distance: 400, originX: Number.NaN, originY: 0 },
        }),
      },
      {
        label: 'perspective null',
        input: { ...makeInput(), perspectiveContext: null },
      },
      {
        label: 'parentMatrix short',
        input: makeInput({ parentMatrix: [1, 2, 3] }),
      },
      { label: 'parentMatrix NaN', input: makeInput({ parentMatrix: nanParent }) },
      {
        label: 'clipRect zero width',
        input: makeInput({ clipRect: { x: 0, y: 0, width: 0, height: 10 } }),
      },
      { label: 'clipRect null', input: { ...makeInput(), clipRect: null } },
      {
        label: 'extraTargetPixels negative',
        input: makeInput({ extraTargetPixels: -1 }),
      },
      {
        label: 'extraTargetPixels NaN',
        input: makeInput({ extraTargetPixels: Number.NaN }),
      },
      { label: 'maxTextureSize zero', input: makeInput({ maxTextureSize: 0 }) },
      {
        label: 'maxTextureSize fractional',
        input: makeInput({ maxTextureSize: 4096.5 }),
      },
      { label: 'maxPixels negative', input: makeInput({ maxPixels: -5 }) },
      { label: 'maxPixels fractional', input: makeInput({ maxPixels: 2.5 }) },
    ]

    for (const { label, input } of invalidInputs) {
      const typed = input as ProjectedPlanePlanInput
      expect(projectedPlaneCacheKey(typed), label).toBeNull()

      const cache = createProjectedPlaneCache()
      const cachedPlan = cache.plan(typed)
      const directPlan = planProjectedPlane(typed)
      expect(cachedPlan.status, label).toBe(directPlan.status)
      if (cachedPlan.status === 'unsupported' && directPlan.status === 'unsupported') {
        expect(cachedPlan.reason, label).toBe(directPlan.reason)
      }
      expect(cache.stats(), label).toEqual({ hits: 0, misses: 1, entries: 0 })
    }
  })

  it('returns null key without throwing when a getter throws', () => {
    const evil: Record<string, unknown> = {}
    Object.defineProperty(evil, 'elementBounds', {
      enumerable: true,
      get() {
        throw new Error('boom')
      },
    })
    expect(() => projectedPlaneCacheKey(evil as unknown as ProjectedPlanePlanInput)).not.toThrow()
    expect(projectedPlaneCacheKey(evil as unknown as ProjectedPlanePlanInput)).toBeNull()
  })

  it('produces deterministic key strings that differ for different keys', () => {
    const first = keyOf(makeInput())
    const second = keyOf(makeInput())
    expect(projectedPlaneCacheKeyString(first)).toBe(projectedPlaneCacheKeyString(first))
    expect(projectedPlaneCacheKeyString(second)).toBe(projectedPlaneCacheKeyString(first))
    expect(typeof projectedPlaneCacheKeyString(first)).toBe('string')
    expect(projectedPlaneCacheKeyString(first).length).toBeGreaterThan(0)
    expect(projectedPlaneCacheKeyString(first)).toBe(JSON.stringify(first))

    const different = keyOf(makeInput({ rasterScale: 3 }))
    expect(projectedPlaneCacheKeyString(different)).not.toBe(projectedPlaneCacheKeyString(first))

    const negativeZero = keyOf(
      makeInput({ elementBounds: { x: -0, y: 50, width: 80, height: 60 } })
    )
    const positiveZero = keyOf(makeInput({ elementBounds: { x: 0, y: 50, width: 80, height: 60 } }))
    expect(projectedPlaneCacheKeyString(negativeZero)).toBe(
      projectedPlaneCacheKeyString(positiveZero)
    )
  })
})

describe('projected plane cache', () => {
  it('misses first, hits second, and returns the identical plan object', () => {
    const cache = createProjectedPlaneCache()
    const input = makeInput()
    const first = cache.plan(input)
    expect(first.status).toBe('ready')
    expect(first).toEqual(planProjectedPlane(input))
    expect(cache.stats()).toEqual({ hits: 0, misses: 1, entries: 1 })

    const second = cache.plan(input)
    expect(second).toBe(first)
    expect(cache.stats()).toEqual({ hits: 1, misses: 1, entries: 1 })
  })

  it('reuses deep-equal but distinct input objects and matrix arrays', () => {
    const cache = createProjectedPlaneCache()
    const firstInput = makeInput()
    const ready = firstInput.transform
    if (ready.status !== 'ready') throw new Error('expected ready transform')
    const secondInput: ProjectedPlanePlanInput = {
      elementBounds: { ...elementBounds },
      localBounds: { ...localBounds },
      transform: { ...ready, matrix: [...ready.matrix] },
      rasterScale: 2,
    }
    const first = cache.plan(firstInput)
    const second = cache.plan(secondInput)
    expect(second).toBe(first)
    expect(cache.stats()).toEqual({ hits: 1, misses: 1, entries: 1 })
  })

  it('keeps cache instances isolated', () => {
    const input = makeInput()
    const firstCache = createProjectedPlaneCache()
    const secondCache = createProjectedPlaneCache()
    const first = firstCache.plan(input)
    const second = secondCache.plan(input)
    expect(second).not.toBe(first)
    expect(second).toEqual(first)
    expect(firstCache.stats()).toEqual({ hits: 0, misses: 1, entries: 1 })
    expect(secondCache.stats()).toEqual({ hits: 0, misses: 1, entries: 1 })
  })

  it('preserves budgets: an over-budget plan is not reused for a larger budget', () => {
    const cache = createProjectedPlaneCache()
    const small = makeInput({ maxPixels: 1000 })
    const large = makeInput({ maxPixels: 2_000_000 })

    const smallPlan = cache.plan(small)
    expect(smallPlan.status).toBe('unsupported')
    if (smallPlan.status === 'unsupported') expect(smallPlan.reason).toBe('over-budget')
    expect(smallPlan).toEqual(planProjectedPlane(small))

    const largePlan = cache.plan(large)
    expect(largePlan.status).toBe('ready')
    expect(largePlan).not.toBe(smallPlan)
    expect(largePlan).toEqual(planProjectedPlane(large))
    expect(cache.stats()).toEqual({ hits: 0, misses: 2, entries: 2 })

    expect(cache.plan(small)).toBe(smallPlan)
    expect(cache.stats()).toEqual({ hits: 1, misses: 2, entries: 2 })

    const reverseCache = createProjectedPlaneCache()
    const reverseLarge = reverseCache.plan(large)
    const reverseSmall = reverseCache.plan(small)
    expect(reverseLarge.status).toBe('ready')
    expect(reverseSmall.status).toBe('unsupported')
    expect(reverseSmall).not.toBe(reverseLarge)
    expect(reverseCache.stats()).toEqual({ hits: 0, misses: 2, entries: 2 })
  })

  it('caches unsupported singular plans deterministically', () => {
    const ready = readyTransform()
    const singular = makeInput({
      transform: {
        ...ready,
        matrix: [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
      },
    })
    expect(projectedPlaneCacheKey(singular)).not.toBeNull()
    const cache = createProjectedPlaneCache()
    const first = cache.plan(singular)
    expect(first.status).toBe('unsupported')
    if (first.status === 'unsupported') expect(first.reason).toBe('singular-transform')
    expect(cache.plan(singular)).toBe(first)
    expect(cache.stats()).toEqual({ hits: 1, misses: 1, entries: 1 })
  })

  it('evicts the least recently used entry past the bound and refreshes on hit', () => {
    const distinct = (seed: number) =>
      makeInput({
        elementBounds: { x: 100 + seed, y: 50, width: 80, height: 60 },
        rasterScale: 1,
      })

    const cache = createProjectedPlaneCache(2)
    const a = distinct(0)
    const b = distinct(1)
    const c = distinct(2)
    const aPlan = cache.plan(a)
    cache.plan(b)
    cache.plan(c)
    expect(cache.stats()).toEqual({ hits: 0, misses: 3, entries: 2 })

    const aAgain = cache.plan(a)
    expect(aAgain).not.toBe(aPlan)
    expect(cache.stats()).toEqual({ hits: 0, misses: 4, entries: 2 })

    const refreshing = createProjectedPlaneCache(2)
    const firstA = refreshing.plan(a)
    refreshing.plan(b)
    expect(refreshing.plan(a)).toBe(firstA)
    refreshing.plan(c)
    expect(refreshing.stats().entries).toBe(2)
    expect(refreshing.plan(a)).toBe(firstA)
    refreshing.plan(b)
    expect(refreshing.stats()).toEqual({ hits: 2, misses: 4, entries: 2 })
  })

  it('falls back to 64 entries for invalid maxEntries without throwing', () => {
    const distinct = (seed: number) =>
      makeInput({
        elementBounds: { x: 100 + seed, y: 50, width: 80, height: 60 },
        rasterScale: 1,
      })

    for (const value of [0, -1, Number.NaN, 2.5, Number.POSITIVE_INFINITY]) {
      let cache: ReturnType<typeof createProjectedPlaneCache> | undefined
      expect(() => {
        cache = createProjectedPlaneCache(value)
      }).not.toThrow()
      if (!cache) throw new Error('expected cache')
      cache.plan(distinct(0))
      cache.plan(distinct(1))
      cache.plan(distinct(2))
      expect(cache.stats().entries).toBe(3)
    }

    const fallback = createProjectedPlaneCache(0)
    for (let seed = 0; seed < 70; seed += 1) {
      fallback.plan(distinct(seed))
    }
    expect(fallback.stats().entries).toBe(64)
  })

  it('clear resets entries and counters and stats returns copies', () => {
    const cache = createProjectedPlaneCache()
    const input = makeInput()
    const first = cache.plan(input)
    cache.plan(input)
    expect(cache.stats()).toEqual({ hits: 1, misses: 1, entries: 1 })

    const snapshot = cache.stats()
    snapshot.hits = 999
    snapshot.misses = 999
    snapshot.entries = 999
    expect(cache.stats()).toEqual({ hits: 1, misses: 1, entries: 1 })
    expect(cache.stats()).not.toBe(cache.stats())

    cache.clear()
    expect(cache.stats()).toEqual({ hits: 0, misses: 0, entries: 0 })

    const replanned = cache.plan(input)
    expect(replanned).not.toBe(first)
    expect(replanned).toEqual(first)
    expect(cache.stats()).toEqual({ hits: 0, misses: 1, entries: 1 })
  })
})
