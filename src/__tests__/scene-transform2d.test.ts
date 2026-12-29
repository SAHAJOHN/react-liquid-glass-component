import { describe, expect, it } from 'vitest'
import {
  identityTransform2D,
  invertTransform2D,
  isFiniteTransform2D,
  isReadyLeafTransformPlan,
  multiplyTransform2D,
  parseIndividualRotate,
  parseIndividualScale,
  parseIndividualTranslate,
  parseTransform,
  parseTransformOrigin,
  planLeafTransform,
  rotationTransform2D,
  transformBounds,
  transformPoint,
  withTransformOrigin,
  type LeafTransformStyleInput,
  type LeafTransformUnsupportedReason,
  type SceneTransform2D,
} from '../scene/transform2d'

const closeMatrix = (matrix: SceneTransform2D | null, expected: SceneTransform2D) => {
  if (!matrix) throw new Error('Missing matrix')
  for (const key of ['a', 'b', 'c', 'd', 'e', 'f'] as const)
    expect(matrix[key]).toBeCloseTo(expected[key], 6)
}

describe('parseTransform', () => {
  it('treats empty values as identity and reads computed matrices', () => {
    expect(parseTransform(undefined)).toEqual(identityTransform2D())
    expect(parseTransform('none')).toEqual(identityTransform2D())
    expect(parseTransform('matrix(0, 1, -1, 0, 12, 34)')).toEqual({
      a: 0,
      b: 1,
      c: -1,
      d: 0,
      e: 12,
      f: 34,
    })
  })

  it('accepts only truly 2D matrix3d values', () => {
    expect(
      parseTransform('matrix3d(0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 10, 20, 0, 1)')
    ).toEqual({ a: 0, b: 1, c: -1, d: 0, e: 10, f: 20 })
    expect(
      parseTransform('matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -0.01, 1)')
    ).toBeNull()
    expect(
      parseTransform(
        'matrix3d(1, 0, 0, 0, 0, 0.7071, 0.7071, 0, 0, -0.7071, 0.7071, 0, 0, 0, 0, 1)'
      )
    ).toBeNull()
  })

  it('composes function lists from the leftmost function outward', () => {
    const matrix = parseTransform('translate(10px, 20px) rotate(90deg)')
    closeMatrix(matrix, { a: 0, b: 1, c: -1, d: 0, e: 10, f: 20 })
    if (!matrix) throw new Error('Missing matrix')
    const point = transformPoint(matrix, { x: 1, y: 0 })
    expect(point?.x).toBeCloseTo(10)
    expect(point?.y).toBeCloseTo(21)
  })

  it('supports skew, scale and percentage translation with a reference box', () => {
    closeMatrix(parseTransform('skewX(45deg)'), { a: 1, b: 0, c: 1, d: 1, e: 0, f: 0 })
    closeMatrix(parseTransform('skewY(45deg)'), { a: 1, b: 1, c: 0, d: 1, e: 0, f: 0 })
    expect(parseTransform('scale(2, 50%)')).toEqual({ a: 2, b: 0, c: 0, d: 0.5, e: 0, f: 0 })
    expect(parseTransform('translate(50%, 10px)', { width: 200, height: 100 })).toEqual({
      a: 1,
      b: 0,
      c: 0,
      d: 1,
      e: 100,
      f: 10,
    })
    expect(parseTransform('translate(50%, 10px)')).toBeNull()
  })

  it.each([
    'perspective(100px)',
    'rotateX(45deg)',
    'rotateY(45deg)',
    'rotateZ(45deg)',
    'translateZ(10px)',
    'translate3d(1px, 2px, 3px)',
    'scaleZ(2)',
    'scale3d(1, 1, 2)',
    'skewX(90deg)',
    'translate(calc(50% - 1px))',
    'matrix(NaN, 0, 0, 1, 0, 0)',
    'matrix(Infinity, 0, 0, 1, 0, 0)',
    'matrix(1, 2, 3)',
    'rotate(45)',
    'not-a-transform',
  ])('rejects unsupported or non-finite transform: %s', (value) => {
    expect(parseTransform(value, { width: 100, height: 100 })).toBeNull()
  })
})

describe('individual transform properties', () => {
  it('parses rotate angles in every unit', () => {
    closeMatrix(parseIndividualRotate('90deg'), rotationTransform2D(Math.PI / 2))
    closeMatrix(parseIndividualRotate('0.25turn'), rotationTransform2D(Math.PI / 2))
    closeMatrix(parseIndividualRotate('100grad'), rotationTransform2D(Math.PI / 2))
    closeMatrix(parseIndividualRotate('1.57079632679rad'), rotationTransform2D(Math.PI / 2))
    expect(parseIndividualRotate('none')).toEqual(identityTransform2D())
    expect(parseIndividualRotate('0')).toEqual(identityTransform2D())
  })

  it('rejects axis rotate forms and unitless non-zero angles', () => {
    expect(parseIndividualRotate('x 45deg')).toBeNull()
    expect(parseIndividualRotate('1 0 0 45deg')).toBeNull()
    expect(parseIndividualRotate('45')).toBeNull()
  })

  it('parses scale numbers and percentages', () => {
    expect(parseIndividualScale('none')).toEqual({ x: 1, y: 1 })
    expect(parseIndividualScale('2')).toEqual({ x: 2, y: 2 })
    expect(parseIndividualScale('2 0.5')).toEqual({ x: 2, y: 0.5 })
    expect(parseIndividualScale('50%')).toEqual({ x: 0.5, y: 0.5 })
    expect(parseIndividualScale('2 3 4')).toBeNull()
    expect(parseIndividualScale('2px')).toBeNull()
  })

  it('resolves individual translate against the reference box', () => {
    const reference = { width: 100, height: 50 }
    expect(parseIndividualTranslate('none', reference)).toEqual({ x: 0, y: 0 })
    expect(parseIndividualTranslate('10px', reference)).toEqual({ x: 10, y: 0 })
    expect(parseIndividualTranslate('10px 20%', reference)).toEqual({ x: 10, y: 10 })
    expect(parseIndividualTranslate('-5px -10%', reference)).toEqual({ x: -5, y: -5 })
    expect(parseIndividualTranslate('10', reference)).toBeNull()
    expect(parseIndividualTranslate('1em 2px', reference)).toBeNull()
    expect(parseIndividualTranslate('1px 2px 3px', reference)).toBeNull()
  })
})

describe('parseTransformOrigin', () => {
  it('resolves keywords, percentages and lengths', () => {
    expect(parseTransformOrigin('50% 50%', 200, 100)).toEqual({ x: 100, y: 50 })
    expect(parseTransformOrigin('left top', 200, 100)).toEqual({ x: 0, y: 0 })
    expect(parseTransformOrigin('right bottom', 200, 100)).toEqual({ x: 200, y: 100 })
    expect(parseTransformOrigin('center', 200, 100)).toEqual({ x: 100, y: 50 })
    expect(parseTransformOrigin('left', 200, 100)).toEqual({ x: 0, y: 50 })
    expect(parseTransformOrigin('top', 200, 100)).toEqual({ x: 100, y: 0 })
    expect(parseTransformOrigin('10px 20px', 200, 100)).toEqual({ x: 10, y: 20 })
    expect(parseTransformOrigin('25% 10px', 200, 100)).toEqual({ x: 50, y: 10 })
    expect(parseTransformOrigin('top left', 200, 100)).toEqual({ x: 0, y: 0 })
    expect(parseTransformOrigin(undefined, 200, 100)).toEqual({ x: 100, y: 50 })
  })

  it('rejects offsets, calc and unknown keywords instead of guessing', () => {
    expect(parseTransformOrigin('left 10px top', 200, 100)).toBeNull()
    expect(parseTransformOrigin('calc(50%) 50%', 200, 100)).toBeNull()
    expect(parseTransformOrigin('10em 20px', 200, 100)).toBeNull()
    expect(parseTransformOrigin('middle center', 200, 100)).toBeNull()
    expect(parseTransformOrigin('50% 50%', Number.NaN, 100)).toBeNull()
  })
})

describe('matrix algebra', () => {
  it('multiplies in point-mapping order and rejects non-finite input', () => {
    const translate = { a: 1, b: 0, c: 0, d: 1, e: 10, f: 20 }
    const rotate = rotationTransform2D(Math.PI / 2)
    const combined = multiplyTransform2D(translate, rotate)
    closeMatrix(combined, { a: 0, b: 1, c: -1, d: 0, e: 10, f: 20 })
    const viaSteps = transformPoint(translate, transformPoint(rotate, { x: 1, y: 0 }) ?? {
      x: 0,
      y: 0,
    })
    const viaCombined = combined ? transformPoint(combined, { x: 1, y: 0 }) : null
    expect(viaCombined?.x).toBeCloseTo(viaSteps?.x ?? 0)
    expect(viaCombined?.y).toBeCloseTo(viaSteps?.y ?? 0)
    expect(
      multiplyTransform2D({ ...translate, a: Number.NaN }, rotate)
    ).toBeNull()
    expect(isFiniteTransform2D(rotate)).toBe(true)
    expect(isFiniteTransform2D({ ...rotate, e: Infinity })).toBe(false)
  })

  it('inverts a general matrix and rejects singular matrices', () => {
    const matrix: SceneTransform2D = { a: 0, b: 1, c: -1, d: 0, e: 10, f: 20 }
    const inverse = invertTransform2D(matrix)
    closeMatrix(inverse && multiplyTransform2D(inverse, matrix), identityTransform2D())
    expect(invertTransform2D({ a: 0, b: 0, c: 0, d: 0, e: 5, f: 5 })).toBeNull()
    expect(invertTransform2D({ a: 0, b: 0, c: 0, d: 1, e: 5, f: 5 })).toBeNull()
  })

  it('keeps the origin fixed when wrapping a matrix with its origin', () => {
    const origin = { x: 10, y: 5 }
    const wrapped = withTransformOrigin(rotationTransform2D(Math.PI / 2), origin)
    if (!wrapped) throw new Error('Missing wrapped matrix')
    const mapped = transformPoint(wrapped, origin)
    expect(mapped?.x).toBeCloseTo(origin.x)
    expect(mapped?.y).toBeCloseTo(origin.y)
    expect(withTransformOrigin(identityTransform2D(), origin)).toEqual(identityTransform2D())
  })
})

describe('transformBounds', () => {
  it('bounds a quarter-turned rectangle', () => {
    expect(
      transformBounds(
        { a: 0, b: 1, c: -1, d: 0, e: 0, f: 0 },
        { x: 0, y: 0, width: 20, height: 10 }
      )
    ).toEqual({
      x: -10,
      y: 0,
      width: 10,
      height: 20,
    })
  })

  it('bounds scaled, skewed and translated rectangles', () => {
    expect(
      transformBounds(
        { a: 2, b: 0, c: 0, d: 3, e: 5, f: 7 },
        { x: 0, y: 0, width: 10, height: 10 }
      )
    ).toEqual({ x: 5, y: 7, width: 20, height: 30 })
    expect(
      transformBounds(
        { a: 1, b: 0, c: 1, d: 1, e: 0, f: 0 },
        { x: 0, y: 0, width: 10, height: 10 }
      )
    ).toEqual({ x: 0, y: 0, width: 20, height: 10 })
    expect(
      transformBounds(
        { a: 1, b: 0, c: 0, d: 1, e: -4, f: 9 },
        { x: 10, y: 10, width: 5, height: 5 }
      )
    ).toEqual({ x: 6, y: 19, width: 5, height: 5 })
  })

  it('bounds a 45-degree rotation of a square', () => {
    const bounds = transformBounds(rotationTransform2D(Math.PI / 4), {
      x: 0,
      y: 0,
      width: 10,
      height: 10,
    })
    if (!bounds) throw new Error('Missing bounds')
    expect(bounds.width).toBeCloseTo(10 * Math.SQRT2, 6)
    expect(bounds.height).toBeCloseTo(10 * Math.SQRT2, 6)
    expect(bounds.x).toBeCloseTo(-10 * Math.SQRT2 / 2, 6)
  })

  it('rejects non-finite input instead of returning partial bounds', () => {
    expect(
      transformBounds(
        { a: Number.NaN, b: 0, c: 0, d: 1, e: 0, f: 0 },
        { x: 0, y: 0, width: 1, height: 1 }
      )
    ).toBeNull()
  })
})

describe('planLeafTransform', () => {
  const localBounds = { x: 100, y: 200, width: 20, height: 10 }

  it('plans a computed matrix about the resolved center origin', () => {
    const plan = planLeafTransform({
      style: { transform: 'matrix(0, 1, -1, 0, 0, 0)', transformOrigin: '50% 50%' },
      localBounds,
    })
    expect(isReadyLeafTransformPlan(plan)).toBe(true)
    if (plan.status !== 'ready') throw new Error('Plan was not ready')
    expect(plan.matrix).toEqual({ a: 0, b: 1, c: -1, d: 0, e: 0, f: 0 })
    expect(plan.origin).toEqual({ x: 10, y: 5 })
    expect(plan.effectiveMatrix).toEqual({ a: 0, b: 1, c: -1, d: 0, e: 15, f: -5 })
    expect(plan.paintedBounds).toEqual({ x: 105, y: 195, width: 10, height: 20 })
  })

  it('composes individual translate, rotate and scale outside the transform list', () => {
    const plan = planLeafTransform({
      style: {
        transform: 'none',
        translate: '10px 0px',
        rotate: '90deg',
        scale: '2',
        transformOrigin: '0px 0px',
      },
      localBounds: { x: 0, y: 0, width: 10, height: 10 },
    })
    if (plan.status !== 'ready') throw new Error('Plan was not ready')
    const mapped = transformPoint(plan.matrix, { x: 1, y: 0 })
    expect(mapped?.x).toBeCloseTo(10)
    expect(mapped?.y).toBeCloseTo(2)
  })

  it('accepts a mirrored matrix with a finite non-zero determinant', () => {
    const plan = planLeafTransform({
      style: { transform: 'matrix(-1, 0, 0, 1, 0, 0)', transformOrigin: '0px 0px' },
      localBounds: { x: 0, y: 0, width: 20, height: 10 },
    })
    if (plan.status !== 'ready') throw new Error('Plan was not ready')
    expect(plan.paintedBounds).toEqual({ x: -20, y: 0, width: 20, height: 10 })
  })

  it.each([
    [{ perspective: '100px' }, 'perspective'],
    [{ transformStyle: 'preserve-3d' }, 'preserve-3d'],
    [{ transformOrigin: 'bogus value extra tokens here' }, 'invalid-origin'],
    [{ rotate: 'x 45deg' }, 'invalid-individual-transform'],
    [{ scale: '0' }, 'singular-transform'],
    [
      { transform: 'matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -0.01, 1)' },
      'invalid-transform',
    ],
    [{ transform: 'matrix(Infinity, 0, 0, 1, 0, 0)' }, 'invalid-transform'],
  ] as const)(
    'reports unsupported leaf transforms: %s',
    (style: LeafTransformStyleInput, reason: LeafTransformUnsupportedReason) => {
      const plan = planLeafTransform({ style, localBounds })
      expect(plan).toEqual({ status: 'unsupported', reason, localBounds })
    }
  )

  it('rejects invalid local bounds before reading the style', () => {
    const plan = planLeafTransform({
      style: { transform: 'none' },
      localBounds: { x: 0, y: 0, width: 0, height: 10 },
    })
    expect(plan.status).toBe('unsupported')
    if (plan.status === 'unsupported') expect(plan.reason).toBe('invalid-bounds')
  })
})
