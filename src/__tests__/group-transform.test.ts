import { describe, expect, it } from 'vitest'
import {
  planGroupTransform,
  sampleGroupTransform,
  type GroupTransformPlanInput,
  type GroupTransformReadyPlan,
  type GroupTransformUnsupportedReason,
} from '../scene/group-transform'
import type { SceneTransform2D, TransformPoint } from '../scene/transform2d'
import type { SceneRect } from '../scene/types'

type InputOverrides = Partial<GroupTransformPlanInput>

function makeInput(overrides: InputOverrides = {}): GroupTransformPlanInput {
  return {
    style: {},
    localBounds: { x: 0, y: 0, width: 100, height: 50 },
    sourceRect: { x: 1000, y: 2000, width: 100, height: 50 },
    rasterScale: 2,
    ...overrides,
  }
}

function readyPlan(overrides: InputOverrides = {}): GroupTransformReadyPlan {
  const plan = planGroupTransform(makeInput(overrides))
  if (plan.status !== 'ready') throw new Error(`Expected ready plan, got ${plan.reason}`)
  return plan
}

function unsupportedReason(overrides: InputOverrides = {}): GroupTransformUnsupportedReason {
  const plan = planGroupTransform(makeInput(overrides))
  if (plan.status !== 'unsupported') throw new Error('Expected unsupported plan')
  return plan.reason
}

function expectRectClose(actual: SceneRect, expected: SceneRect): void {
  expect(actual.x).toBeCloseTo(expected.x, 6)
  expect(actual.y).toBeCloseTo(expected.y, 6)
  expect(actual.width).toBeCloseTo(expected.width, 6)
  expect(actual.height).toBeCloseTo(expected.height, 6)
}

function expectPointClose(actual: TransformPoint, expected: TransformPoint): void {
  expect(actual.x).toBeCloseTo(expected.x, 6)
  expect(actual.y).toBeCloseTo(expected.y, 6)
}

function applyMatrix(matrix: SceneTransform2D, point: TransformPoint): TransformPoint {
  return {
    x: matrix.a * point.x + matrix.c * point.y + matrix.e,
    y: matrix.b * point.x + matrix.d * point.y + matrix.f,
  }
}

function expectRoundTripWithin1e6(actual: TransformPoint, expected: TransformPoint): void {
  expect(Math.abs(actual.x - expected.x)).toBeLessThanOrEqual(1e-6)
  expect(Math.abs(actual.y - expected.y)).toBeLessThanOrEqual(1e-6)
}

const asInput = (value: unknown): GroupTransformPlanInput => value as GroupTransformPlanInput
const asReadyPlan = (value: unknown): GroupTransformReadyPlan => value as GroupTransformReadyPlan

describe('planGroupTransform basic transforms', () => {
  it('plans identity with the default center origin and source-sized texture', () => {
    const plan = readyPlan()
    expect(plan.matrix).toEqual({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 })
    expect(plan.origin).toEqual({ x: 50, y: 25 })
    expect(plan.sourceRect).toEqual({ x: 1000, y: 2000, width: 100, height: 50 })
    expect(plan.transformedRect).toEqual(plan.sourceRect)
    expect(plan.rasterScale).toBe(2)
    expect(plan.textureWidth).toBe(200)
    expect(plan.textureHeight).toBe(100)
  })

  it('plans translation in scene space', () => {
    const plan = readyPlan({ style: { transform: 'translate(10px, 5px)' } })
    expect(plan.matrix).toEqual({ a: 1, b: 0, c: 0, d: 1, e: 10, f: 5 })
    expect(plan.transformedRect).toEqual({ x: 1010, y: 2005, width: 100, height: 50 })
  })

  it('plans a quarter-turn rotation about the top-left origin', () => {
    const plan = readyPlan({
      style: { transform: 'rotate(90deg)', transformOrigin: '0px 0px' },
    })
    expect(plan.matrix.a).toBeCloseTo(0, 6)
    expect(plan.matrix.b).toBeCloseTo(1, 6)
    expect(plan.matrix.c).toBeCloseTo(-1, 6)
    expect(plan.matrix.d).toBeCloseTo(0, 6)
    expectRectClose(plan.transformedRect, { x: 950, y: 2000, width: 50, height: 100 })
  })

  it('keeps the source center fixed for a rotation about the center origin', () => {
    const plan = readyPlan({ style: { transform: 'rotate(90deg)' } })
    expect(plan.origin).toEqual({ x: 50, y: 25 })
    expect(plan.transformedRect).toEqual({ x: 1025, y: 1975, width: 50, height: 100 })
  })

  it('plans uniform scale 1.5 about the center', () => {
    const plan = readyPlan({ style: { transform: 'scale(1.5)' } })
    expect(plan.matrix).toEqual({ a: 1.5, b: 0, c: 0, d: 1.5, e: -25, f: -12.5 })
    expect(plan.transformedRect).toEqual({ x: 975, y: 1987.5, width: 150, height: 75 })
  })

  it('plans non-uniform scale about the left-top origin', () => {
    const plan = readyPlan({
      style: { transform: 'scale(2, 0.5)', transformOrigin: 'left top' },
    })
    expect(plan.matrix).toEqual({ a: 2, b: 0, c: 0, d: 0.5, e: 0, f: 0 })
    expect(plan.transformedRect).toEqual({ x: 1000, y: 2000, width: 200, height: 25 })
  })

  it('plans skewX and skewY', () => {
    const skewX = readyPlan({
      style: { transform: 'skewX(45deg)', transformOrigin: '0px 0px' },
    })
    expect(skewX.matrix.c).toBeCloseTo(1, 6)
    expect(skewX.transformedRect).toEqual({ x: 1000, y: 2000, width: 150, height: 50 })

    const skewY = readyPlan({
      style: { transform: 'skewY(45deg)', transformOrigin: '0px 0px' },
    })
    expect(skewY.matrix.b).toBeCloseTo(1, 6)
    expect(skewY.transformedRect).toEqual({ x: 1000, y: 2000, width: 100, height: 150 })
  })

  it('plans a computed matrix() value', () => {
    const plan = readyPlan({
      style: { transform: 'matrix(0, 1, -1, 0, 12, 34)', transformOrigin: '0px 0px' },
    })
    expect(plan.matrix).toEqual({ a: 0, b: 1, c: -1, d: 0, e: 12, f: 34 })
    expect(plan.transformedRect).toEqual({ x: 962, y: 2034, width: 50, height: 100 })
  })

  it('accepts a truly 2D matrix3d value through the existing leaf rules', () => {
    const plan = readyPlan({
      style: {
        transform: 'matrix3d(0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 10, 20, 0, 1)',
        transformOrigin: '0px 0px',
      },
    })
    expect(plan.matrix).toEqual({ a: 0, b: 1, c: -1, d: 0, e: 10, f: 20 })
    expect(plan.transformedRect).toEqual({ x: 960, y: 2020, width: 50, height: 100 })
  })
})

describe('planGroupTransform individual properties and origins', () => {
  it('composes individual translate, rotate and scale outside the transform list', () => {
    const plan = readyPlan({
      style: {
        transform: 'none',
        translate: '10px 5px',
        rotate: '90deg',
        scale: '2',
        transformOrigin: '0px 0px',
      },
    })
    expectPointClose(applyMatrix(plan.matrix, { x: 1, y: 0 }), { x: 10, y: 7 })
    expectRectClose(plan.transformedRect, { x: 910, y: 2005, width: 100, height: 200 })
  })

  it('resolves individual translate percentages against the local box', () => {
    const plan = readyPlan({ style: { translate: '50% 20%' } })
    expect(plan.transformedRect).toEqual({ x: 1050, y: 2010, width: 100, height: 50 })
  })

  it('plans non-uniform individual scale', () => {
    const plan = readyPlan({
      style: { scale: '2 0.5', transformOrigin: '0px 0px' },
    })
    expect(plan.matrix).toEqual({ a: 2, b: 0, c: 0, d: 0.5, e: 0, f: 0 })
    expect(plan.transformedRect).toEqual({ x: 1000, y: 2000, width: 200, height: 25 })
  })

  it('resolves percentage origins', () => {
    const plan = readyPlan({
      style: { transform: 'scale(2)', transformOrigin: '25% 20%' },
    })
    expect(plan.origin).toEqual({ x: 25, y: 10 })
    expect(plan.transformedRect).toEqual({ x: 975, y: 1990, width: 200, height: 100 })
  })

  it('resolves keyword origins, including swapped and single-token forms', () => {
    const rightBottom = readyPlan({
      style: { transform: 'rotate(90deg)', transformOrigin: 'right bottom' },
    })
    expect(rightBottom.origin).toEqual({ x: 100, y: 50 })
    expect(rightBottom.transformedRect).toEqual({ x: 1100, y: 1950, width: 50, height: 100 })

    expect(readyPlan({ style: { transformOrigin: 'left' } }).origin).toEqual({ x: 0, y: 25 })
    expect(readyPlan({ style: { transformOrigin: 'top' } }).origin).toEqual({ x: 50, y: 0 })
    expect(readyPlan({ style: { transformOrigin: 'center' } }).origin).toEqual({ x: 50, y: 25 })
    expectRectClose(
      readyPlan({ style: { transform: 'rotate(90deg)', transformOrigin: 'top left' } })
        .transformedRect,
      { x: 950, y: 2000, width: 50, height: 100 }
    )
  })
})

describe('planGroupTransform transformed bounds', () => {
  it('computes the -8deg rotation AABB about the center origin', () => {
    const plan = readyPlan({ style: { transform: 'rotate(-8deg)' } })
    const radians = (-8 * Math.PI) / 180
    const width = 100 * Math.abs(Math.cos(radians)) + 50 * Math.abs(Math.sin(radians))
    const height = 100 * Math.abs(Math.sin(radians)) + 50 * Math.abs(Math.cos(radians))
    expectRectClose(plan.transformedRect, {
      x: 1050 - width / 2,
      y: 2025 - height / 2,
      width,
      height,
    })
    expect(plan.matrix.a).toBeCloseTo(Math.cos(radians), 6)
    expect(plan.matrix.b).toBeCloseTo(Math.sin(radians), 6)
    expect(plan.matrix.c).toBeCloseTo(-Math.sin(radians), 6)
    expect(plan.matrix.d).toBeCloseTo(Math.cos(radians), 6)
  })

  it('offsets the painted bounds from local-bounds space onto the source rect', () => {
    const offsetLocal = readyPlan({
      localBounds: { x: 10, y: 20, width: 100, height: 50 },
      style: { transform: 'scale(2)', transformOrigin: 'left top' },
    })
    expect(offsetLocal.transformedRect).toEqual({ x: 1000, y: 2000, width: 200, height: 100 })
    expect(offsetLocal.textureWidth).toBe(200)
    expect(offsetLocal.textureHeight).toBe(100)

    const sameRect = readyPlan({
      localBounds: { x: 1000, y: 2000, width: 100, height: 50 },
      style: { transform: 'translate(5px, 7px)' },
    })
    expect(sameRect.transformedRect).toEqual({ x: 1005, y: 2007, width: 100, height: 50 })
  })
})

describe('planGroupTransform texture budget', () => {
  it('ceilings the source texture dimensions at the raster scale', () => {
    const plan = readyPlan({
      localBounds: { x: 0, y: 0, width: 100.2, height: 50.1 },
      sourceRect: { x: 1000, y: 2000, width: 100.2, height: 50.1 },
      rasterScale: 1.5,
    })
    expect(plan.textureWidth).toBe(151)
    expect(plan.textureHeight).toBe(76)
  })

  it('rejects a source texture side over the default 4096 limit', () => {
    expect(
      unsupportedReason({
        localBounds: { x: 0, y: 0, width: 3000, height: 10 },
        sourceRect: { x: 0, y: 0, width: 3000, height: 10 },
      })
    ).toBe('over-budget')
  })

  it('rejects a transformed side over the limit even when the source texture fits', () => {
    expect(
      unsupportedReason({
        localBounds: { x: 0, y: 0, width: 2000, height: 100 },
        sourceRect: { x: 0, y: 0, width: 2000, height: 100 },
        style: { transform: 'scale(2, 1)', transformOrigin: 'left top' },
      })
    ).toBe('over-budget')
  })

  it('rejects source and transformed pixel counts over the default pixel limit', () => {
    expect(
      unsupportedReason({
        localBounds: { x: 0, y: 0, width: 2000, height: 1001 },
        sourceRect: { x: 0, y: 0, width: 2000, height: 1001 },
        rasterScale: 1,
      })
    ).toBe('over-budget')
    expect(
      unsupportedReason({
        localBounds: { x: 0, y: 0, width: 1000, height: 1000 },
        sourceRect: { x: 0, y: 0, width: 1000, height: 1000 },
        rasterScale: 1,
        style: { transform: 'scale(1.5)' },
      })
    ).toBe('over-budget')
  })

  it('accepts geometry exactly at the pixel limit', () => {
    const plan = readyPlan({
      localBounds: { x: 0, y: 0, width: 2000, height: 1000 },
      sourceRect: { x: 0, y: 0, width: 2000, height: 1000 },
      rasterScale: 1,
    })
    expect(plan.textureWidth * plan.textureHeight).toBe(2_000_000)
  })

  it('honours custom texture-size and pixel limits', () => {
    expect(unsupportedReason({ maxTextureSize: 100 })).toBe('over-budget')
    expect(unsupportedReason({ rasterScale: 1, maxPixels: 4999 })).toBe('over-budget')
    expect(readyPlan({ maxTextureSize: 200, maxPixels: 20_000 }).textureWidth).toBe(200)
  })
})

describe('planGroupTransform rejections', () => {
  it.each([
    [{ perspective: '100px' }, 'perspective'],
    [{ transformStyle: 'preserve-3d' }, 'preserve-3d'],
    [{ transform: 'perspective(100px)' }, 'invalid-transform'],
    [{ transform: 'rotateX(45deg)' }, 'invalid-transform'],
    [
      { transform: 'matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -0.01, 1)' },
      'invalid-transform',
    ],
    [{ transformOrigin: 'bogus value extra tokens here' }, 'invalid-origin'],
    [{ transformOrigin: 'calc(50%) 50%' }, 'invalid-origin'],
    [{ transformOrigin: 'middle center' }, 'invalid-origin'],
    [{ transform: 'not-a-transform' }, 'invalid-transform'],
    [{ transform: 'rotate(45)' }, 'invalid-transform'],
    [{ transform: 'skewX(90deg)' }, 'invalid-transform'],
    [{ rotate: 'x 45deg' }, 'invalid-individual-transform'],
    [{ scale: '2px' }, 'invalid-individual-transform'],
    [{ translate: '1em 2px' }, 'invalid-individual-transform'],
    [{ transform: 'scale(0)' }, 'singular-transform'],
    [{ transform: 'scale(1, 0)' }, 'singular-transform'],
    [{ scale: '0' }, 'singular-transform'],
    [{ transform: 'matrix(0, 0, 0, 0, 0, 0)' }, 'singular-transform'],
  ] as const)(
    'rejects %o as %s',
    (style: GroupTransformPlanInput['style'], reason: GroupTransformUnsupportedReason) => {
      expect(unsupportedReason({ style })).toBe(reason)
    }
  )

  it('rejects invalid local bounds as invalid-bounds', () => {
    expect(unsupportedReason({ localBounds: { x: 0, y: 0, width: 0, height: 50 } })).toBe(
      'invalid-bounds'
    )
    expect(
      unsupportedReason({ localBounds: { x: Number.NaN, y: 0, width: 100, height: 50 } })
    ).toBe('invalid-bounds')
    expect(unsupportedReason({ localBounds: { x: 0, y: 0, width: 100, height: -5 } })).toBe(
      'invalid-bounds'
    )
  })

  it('rejects non-finite or zero source rects and echoes the source rect copy', () => {
    const zeroWidth = planGroupTransform(
      makeInput({ sourceRect: { x: 1000, y: 2000, width: 0, height: 50 } })
    )
    expect(zeroWidth).toEqual({
      status: 'unsupported',
      reason: 'invalid-input',
      sourceRect: { x: 1000, y: 2000, width: 0, height: 50 },
    })

    expect(
      unsupportedReason({ sourceRect: { x: Infinity, y: 2000, width: 100, height: 50 } })
    ).toBe('invalid-input')

    const nanHeight = planGroupTransform(
      makeInput({ sourceRect: { x: 1000, y: 2000, width: 100, height: Number.NaN } })
    )
    expect(nanHeight.status).toBe('unsupported')
    if (nanHeight.status === 'unsupported') {
      expect(nanHeight.reason).toBe('invalid-input')
      expect(Number.isNaN(nanHeight.sourceRect.height)).toBe(true)
    }
  })

  it.each([0, -2, Number.NaN, Infinity])(
    'rejects rasterScale %s as invalid-input',
    (rasterScale) => {
      expect(unsupportedReason({ rasterScale })).toBe('invalid-input')
    }
  )

  it('rejects invalid budget limits as invalid-input', () => {
    expect(unsupportedReason({ maxTextureSize: 0 })).toBe('invalid-input')
    expect(unsupportedReason({ maxTextureSize: Number.NaN })).toBe('invalid-input')
    expect(unsupportedReason({ maxTextureSize: 100.5 })).toBe('invalid-input')
    expect(unsupportedReason({ maxPixels: -1 })).toBe('invalid-input')
  })

  it('rejects malformed runtime input without throwing', () => {
    const nullInput = planGroupTransform(asInput(null))
    expect(nullInput.status).toBe('unsupported')
    if (nullInput.status === 'unsupported') expect(nullInput.reason).toBe('invalid-input')

    const missingStyle = planGroupTransform(
      asInput({
        localBounds: makeInput().localBounds,
        sourceRect: makeInput().sourceRect,
        rasterScale: 2,
      })
    )
    expect(missingStyle.status).toBe('unsupported')
    if (missingStyle.status === 'unsupported') expect(missingStyle.reason).toBe('invalid-input')

    const numericTransform = planGroupTransform(
      asInput({ ...makeInput(), style: { transform: 42 } })
    )
    expect(numericTransform.status).toBe('unsupported')
    if (numericTransform.status === 'unsupported')
      expect(numericTransform.reason).toBe('invalid-input')
  })

  it('copies rects instead of aliasing or mutating the input', () => {
    const input = makeInput({ style: { transform: 'translate(1px, 2px)' } })
    const plan = readyPlan({ style: { transform: 'translate(1px, 2px)' } })
    expect(plan.sourceRect).not.toBe(input.sourceRect)
    plan.sourceRect.x = -1
    expect(input.sourceRect.x).toBe(1000)
  })
})

describe('sampleGroupTransform', () => {
  it('returns source/target rects, raster scale and the inverse matrix', () => {
    const plan = readyPlan({ style: { transform: 'rotate(90deg)' } })
    const sample = sampleGroupTransform(plan)
    if (!sample) throw new Error('Expected sample')
    expect(sample.sourceRect).toEqual(plan.sourceRect)
    expect(sample.targetRect).toEqual(plan.transformedRect)
    expect(sample.rasterScale).toBe(plan.rasterScale)
    expect(sample.clipSpace).toBeUndefined()
    expect(sample.sourceRect).not.toBe(plan.sourceRect)
    expect(sample.targetRect).not.toBe(plan.transformedRect)
  })

  it('maps transformed corners back to local corners within 1e-6', () => {
    const plans = [
      readyPlan({ style: { transform: 'rotate(90deg)' } }),
      readyPlan({ style: { transform: 'rotate(-8deg) scale(1.5, 0.75)' } }),
    ]
    const corners: TransformPoint[] = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 50 },
      { x: 0, y: 50 },
    ]
    for (const plan of plans) {
      const sample = sampleGroupTransform(plan)
      if (!sample) throw new Error('Expected sample')
      for (const corner of corners) {
        const paintedLocal = applyMatrix(plan.matrix, corner)
        const paintedScene: TransformPoint = {
          x: plan.sourceRect.x + paintedLocal.x,
          y: plan.sourceRect.y + paintedLocal.y,
        }
        const backToLocalInput: TransformPoint = {
          x: paintedScene.x - sample.sourceRect.x,
          y: paintedScene.y - sample.sourceRect.y,
        }
        expectRoundTripWithin1e6(applyMatrix(sample.inverseMatrix, backToLocalInput), corner)
      }
    }
  })

  it('maps transformed corners directly back when the source rect is at the scene origin', () => {
    const plan = readyPlan({
      sourceRect: { x: 0, y: 0, width: 100, height: 50 },
      style: { transform: 'rotate(-8deg)' },
    })
    const sample = sampleGroupTransform(plan)
    if (!sample) throw new Error('Expected sample')
    const transformedCorner = applyMatrix(plan.matrix, { x: 100, y: 50 })
    expectRoundTripWithin1e6(applyMatrix(sample.inverseMatrix, transformedCorner), {
      x: 100,
      y: 50,
    })
  })

  it('returns the identity inverse for an identity plan', () => {
    const sample = sampleGroupTransform(readyPlan())
    if (!sample) throw new Error('Expected sample')
    expect(sample.inverseMatrix).toEqual({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 })
  })

  it('returns null for singular, non-finite or unsupported plans', () => {
    const singular = asReadyPlan({
      status: 'ready',
      matrix: { a: 0, b: 0, c: 0, d: 0, e: 0, f: 0 },
      origin: { x: 50, y: 25 },
      sourceRect: { x: 0, y: 0, width: 100, height: 50 },
      transformedRect: { x: 0, y: 0, width: 100, height: 50 },
      rasterScale: 2,
      textureWidth: 200,
      textureHeight: 100,
    })
    expect(sampleGroupTransform(singular)).toBeNull()

    const nonFinite = asReadyPlan({
      ...singular,
      matrix: { a: Number.NaN, b: 0, c: 0, d: 1, e: 0, f: 0 },
    })
    expect(sampleGroupTransform(nonFinite)).toBeNull()

    const unsupported = asReadyPlan({
      status: 'unsupported',
      reason: 'perspective',
      sourceRect: { x: 0, y: 0, width: 100, height: 50 },
    })
    expect(sampleGroupTransform(unsupported)).toBeNull()
  })
})
