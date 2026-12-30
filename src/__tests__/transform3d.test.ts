import { describe, expect, it } from 'vitest'
import { applyPoint4, classifyTransform2D, type Mat4 } from '../scene/matrix4'
import {
  classifyVisibleTransform3D,
  planTransform3D,
  visibleTransform3D,
  type Transform3DPlan,
  type Transform3DStyleInput,
} from '../scene/transform3d'

const localBounds = { x: 0, y: 0, width: 200, height: 100 }

type ReadyPlan = Extract<Transform3DPlan, { status: 'ready' }>

const ready = (style: Transform3DStyleInput, bounds = localBounds): ReadyPlan => {
  const plan = planTransform3D({ style, localBounds: bounds })
  if (plan.status !== 'ready') throw new Error(`Expected ready plan, got ${plan.reason}`)
  return plan
}

const unsupportedReason = (style: Transform3DStyleInput, bounds = localBounds): string => {
  const plan = planTransform3D({ style, localBounds: bounds })
  if (plan.status !== 'unsupported') throw new Error('Expected unsupported plan')
  return plan.reason
}

const expectMatClose = (actual: Mat4, expected: readonly number[]) => {
  expect(actual.length).toBe(expected.length)
  expected.forEach((value, index) => {
    expect(actual[index]).toBeCloseTo(value, 9)
  })
}

const expectPoint = (
  matrix: Mat4,
  x: number,
  y: number,
  z: number,
  expectedX: number,
  expectedY: number,
  expectedZ = 0
) => {
  const point = applyPoint4(matrix, x, y, z)
  if (!point) throw new Error('Missing transformed point')
  expect(point.x).toBeCloseTo(expectedX, 6)
  expect(point.y).toBeCloseTo(expectedY, 6)
  expect(point.z).toBeCloseTo(expectedZ, 6)
}

const originZero = { transformOrigin: '0px 0px' }

describe('planTransform3D defaults', () => {
  it('plans identity for empty and none styles', () => {
    for (const style of [{}, { transform: 'none' }] as Transform3DStyleInput[]) {
      const plan = ready(style)
      expectMatClose(plan.matrix, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
      expect(plan.origin).toEqual({ x: 100, y: 50, z: 0 })
      expect(plan.perspective).toBeNull()
      expect(plan.perspectiveOrigin).toEqual({ x: 100, y: 50 })
      expect(plan.transformStyle).toBe('flat')
      expect(plan.backfaceVisibility).toBe('visible')
      expect(plan.uses3d).toBe(false)
    }
  })

  it('rejects invalid bounds', () => {
    expect(unsupportedReason({}, { ...localBounds, width: 0 })).toBe('invalid-bounds')
    expect(unsupportedReason({}, { ...localBounds, height: -5 })).toBe('invalid-bounds')
    expect(unsupportedReason({}, { ...localBounds, x: Number.NaN })).toBe('invalid-bounds')
  })
})

describe('matrix and matrix3d functions', () => {
  it('parses 2D matrix() exactly and keeps it off the 3D path', () => {
    const plan = ready({ transform: 'matrix(0, 1, -1, 0, 10, 20)', ...originZero })
    expectMatClose(plan.matrix, [0, -1, 0, 10, 1, 0, 0, 20, 0, 0, 1, 0, 0, 0, 0, 1])
    expect(plan.uses3d).toBe(false)
    expect(classifyVisibleTransform3D(plan.matrix)).toBe(false)
  })

  it('parses scientific notation in matrix()', () => {
    const plan = ready({ transform: 'matrix(1e2, 0, 0, 1, -2.5e1, 0)', ...originZero })
    expect(plan.matrix[3]).toBeCloseTo(-25, 9)
    expect(plan.matrix[0]).toBeCloseTo(100, 9)
  })

  it('converts column-major matrix3d to row-major', () => {
    const plan = ready({
      transform: 'matrix3d(0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 10, 20, 0, 1)',
      ...originZero,
    })
    expectMatClose(plan.matrix, [0, -1, 0, 10, 1, 0, 0, 20, 0, 0, 1, 0, 0, 0, 0, 1])
    expect(plan.uses3d).toBe(false)
  })

  it('parses a computed rotateY matrix3d as 3D', () => {
    // Column-major form of row-major rotateY(90deg).
    const plan = ready({
      transform: 'matrix3d(0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1)',
      ...originZero,
    })
    expectMatClose(plan.matrix, [0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1])
    expect(plan.uses3d).toBe(true)
    expect(classifyVisibleTransform3D(plan.matrix)).toBe(true)
    expect(visibleTransform3D(plan.matrix)).toBe(true)
  })

  it('rejects malformed matrix values', () => {
    expect(unsupportedReason({ transform: 'matrix(1, 2, 3)' })).toBe('invalid-transform')
    expect(unsupportedReason({ transform: 'matrix3d(1, 2, 3)' })).toBe('invalid-transform')
    expect(unsupportedReason({ transform: 'matrix(Infinity, 0, 0, 1, 0, 0)' })).toBe(
      'invalid-transform'
    )
    expect(unsupportedReason({ transform: 'matrix(1e999, 0, 0, 1, 0, 0)' })).toBe(
      'invalid-transform'
    )
  })
})

describe('transform functions', () => {
  it('matches exact CSS rotation matrices', () => {
    expectMatClose(
      ready({ transform: 'rotateX(90deg)', ...originZero }).matrix,
      [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1]
    )
    expectMatClose(
      ready({ transform: 'rotateY(90deg)', ...originZero }).matrix,
      [0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1]
    )
    expectMatClose(
      ready({ transform: 'rotateZ(90deg)', ...originZero }).matrix,
      [0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    )
    expectMatClose(
      ready({ transform: 'rotate(90deg)', ...originZero }).matrix,
      [0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    )
  })

  it('accepts every angle unit and case-insensitive names', () => {
    const quarterTurns = ['rotate(0.25turn)', 'rotate(100grad)', 'rotate(90DEG)', 'RotateZ(9e1deg)']
    for (const transform of quarterTurns) {
      const plan = ready({ transform, ...originZero })
      expectPoint(plan.matrix, 1, 0, 0, 0, 1)
    }
    const radians = ready({ transform: 'rotate(1.57079632679rad)', ...originZero })
    expectPoint(radians.matrix, 1, 0, 0, 0, 1)
  })

  it('rotates around arbitrary axes with rotate3d', () => {
    expectMatClose(
      ready({ transform: 'rotate3d(0, 0, 2, 90deg)', ...originZero }).matrix,
      [0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    )
    expectMatClose(
      ready({ transform: 'rotate3d(1, 0, 0, 90deg)', ...originZero }).matrix,
      [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1]
    )
    expect(unsupportedReason({ transform: 'rotate3d(0, 0, 0, 45deg)' })).toBe('invalid-transform')
    expect(unsupportedReason({ transform: 'rotate3d(0, 1, 0)' })).toBe('invalid-transform')
  })

  it('parses translate functions including percentages and translateZ', () => {
    expectMatClose(
      ready({ transform: 'translate(10px, 20px)', ...originZero }).matrix,
      [1, 0, 0, 10, 0, 1, 0, 20, 0, 0, 1, 0, 0, 0, 0, 1]
    )
    expectMatClose(
      ready({ transform: 'translateX(10px)', ...originZero }).matrix,
      [1, 0, 0, 10, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    )
    expectMatClose(
      ready({ transform: 'translateY(20px)', ...originZero }).matrix,
      [1, 0, 0, 0, 0, 1, 0, 20, 0, 0, 1, 0, 0, 0, 0, 1]
    )
    const zPlan = ready({ transform: 'translateZ(30px)', ...originZero })
    expect(zPlan.matrix[11]).toBeCloseTo(30, 9)
    expect(zPlan.uses3d).toBe(true)
    expectMatClose(
      ready({ transform: 'translate3d(1px, 2px, 3px)', ...originZero }).matrix,
      [1, 0, 0, 1, 0, 1, 0, 2, 0, 0, 1, 3, 0, 0, 0, 1]
    )
    expectMatClose(
      ready({ transform: 'translate(50%, 10%)', ...originZero }).matrix,
      [1, 0, 0, 100, 0, 1, 0, 10, 0, 0, 1, 0, 0, 0, 0, 1]
    )
    expect(unsupportedReason({ transform: 'translateZ(50%)' })).toBe('invalid-transform')
    expect(unsupportedReason({ transform: 'translate3d(0, 0, 10%)' })).toBe('invalid-transform')
    expect(unsupportedReason({ transform: 'translate()' })).toBe('invalid-transform')
    expect(unsupportedReason({ transform: 'translate(1px, 2px, 3px)' })).toBe('invalid-transform')
  })

  it('parses scale functions including percentages', () => {
    expectMatClose(
      ready({ transform: 'scale(2, 3)', ...originZero }).matrix,
      [2, 0, 0, 0, 0, 3, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    )
    expectMatClose(
      ready({ transform: 'scale(50%)', ...originZero }).matrix,
      [0.5, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    )
    expectMatClose(
      ready({ transform: 'scaleX(2)', ...originZero }).matrix,
      [2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    )
    expectMatClose(
      ready({ transform: 'scaleY(3)', ...originZero }).matrix,
      [1, 0, 0, 0, 0, 3, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    )
    const zPlan = ready({ transform: 'scaleZ(4)', ...originZero })
    expect(zPlan.matrix[10]).toBeCloseTo(4, 9)
    expect(zPlan.uses3d).toBe(true)
    expectMatClose(
      ready({ transform: 'scale3d(2, 3, 4)', ...originZero }).matrix,
      [2, 0, 0, 0, 0, 3, 0, 0, 0, 0, 4, 0, 0, 0, 0, 1]
    )
    expect(unsupportedReason({ transform: 'scale(1, 2, 3)' })).toBe('invalid-transform')
  })

  it('parses skew functions with the combined CSS skew matrix', () => {
    expectMatClose(
      ready({ transform: 'skewX(45deg)', ...originZero }).matrix,
      [1, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    )
    expectMatClose(
      ready({ transform: 'skewY(45deg)', ...originZero }).matrix,
      [1, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    )
    expectMatClose(
      ready({ transform: 'skew(45deg, -45deg)', ...originZero }).matrix,
      [1, 1, 0, 0, -1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    )
    expect(unsupportedReason({ transform: 'skewX(90deg)' })).toBe('invalid-transform')
  })

  it('parses perspective() and rejects non-positive distances', () => {
    const plan = ready({ transform: 'perspective(200px)', ...originZero })
    expectMatClose(plan.matrix, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -0.005, 1])
    expect(plan.uses3d).toBe(true)
    expect(unsupportedReason({ transform: 'perspective(0px)' })).toBe('invalid-transform')
    expect(unsupportedReason({ transform: 'perspective(-5px)' })).toBe('invalid-transform')
    expect(unsupportedReason({ transform: 'perspective(50%)' })).toBe('invalid-transform')
  })

  it('flags 3D functions as uses3d even when the matrix is an identity', () => {
    const rotateXZero = ready({ transform: 'rotateX(0deg)', ...originZero })
    expect(rotateXZero.uses3d).toBe(true)
    // The matrix itself is still a plain 2D affine matrix.
    expect(classifyVisibleTransform3D(rotateXZero.matrix)).toBe(false)
    expect(classifyTransform2D(rotateXZero.matrix)).toBe(true)
    expect(ready({ transform: 'translateZ(0px)', ...originZero }).uses3d).toBe(true)
    expect(ready({ transform: 'rotateZ(45deg)', ...originZero }).uses3d).toBe(false)
  })

  it('rejects malformed transform strings without throwing', () => {
    for (const transform of [
      'rotateX(45deg',
      'unknownFunction(1)',
      'rotate(45)',
      'translate(calc(10px))',
      'not-a-transform',
      'rotate(45deg) garbage',
      'scale(1) scale()',
    ]) {
      expect(unsupportedReason({ transform })).toBe('invalid-transform')
    }
  })
})

describe('composition order', () => {
  it('multiplies the transform list left to right', () => {
    const translateFirst = ready({
      transform: 'translate(10px, 20px) rotate(90deg)',
      ...originZero,
    })
    expectPoint(translateFirst.matrix, 1, 0, 0, 10, 21)
    const rotateFirst = ready({
      transform: 'rotate(90deg) translate(10px, 20px)',
      ...originZero,
    })
    expectPoint(rotateFirst.matrix, 1, 0, 0, -20, 11)
  })

  it('composes individual properties as translate * rotate * scale * transform', () => {
    const plan = ready({
      translate: '10px 0px',
      rotate: '90deg',
      scale: '2',
      transform: 'translate(1px, 0px)',
      ...originZero,
    })
    // Transform list first: (1,0) -> (2,0); scale: (4,0); rotate: (0,4);
    // individual translate: (10,4).
    expectPoint(plan.matrix, 1, 0, 0, 10, 4)
    expectPoint(plan.matrix, 0, 1, 0, 8, 2)
  })

  it('accepts none for every individual property', () => {
    const plan = ready({ translate: 'none', rotate: 'none', scale: 'none', ...originZero })
    expectMatClose(plan.matrix, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
    expect(plan.uses3d).toBe(false)
  })
})

describe('individual transform properties', () => {
  it('parses individual translate with px, percentages, and z', () => {
    const plan = ready({ translate: '50% 10%', transformOrigin: '0px 0px' })
    expect(plan.matrix[3]).toBeCloseTo(100, 9)
    expect(plan.matrix[7]).toBeCloseTo(10, 9)
    const withZ = ready({ translate: '10px 20px 30px', transformOrigin: '0px 0px' })
    expect(withZ.matrix[11]).toBeCloseTo(30, 9)
    expect(withZ.uses3d).toBe(true)
    const single = ready({ translate: '10px', transformOrigin: '0px 0px' })
    expect(single.matrix[3]).toBeCloseTo(10, 9)
    expect(single.matrix[7]).toBeCloseTo(0, 9)

    expect(unsupportedReason({ translate: '10px 20px 10%' })).toBe('invalid-individual-transform')
    expect(unsupportedReason({ translate: '10em' })).toBe('invalid-individual-transform')
    expect(unsupportedReason({ translate: '1px 2px 3px 4px' })).toBe('invalid-individual-transform')
  })

  it('parses individual rotate angle, axis keyword, and axis-angle forms', () => {
    expectMatClose(
      ready({ rotate: '90deg', ...originZero }).matrix,
      [0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    )
    expectMatClose(
      ready({ rotate: 'x 90deg', ...originZero }).matrix,
      [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1]
    )
    expectMatClose(
      ready({ rotate: 'y 90deg', ...originZero }).matrix,
      [0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1]
    )
    const zAxis = ready({ rotate: 'z 90deg', ...originZero })
    expect(zAxis.uses3d).toBe(false)
    expectMatClose(
      ready({ rotate: '0 1 0 90deg', ...originZero }).matrix,
      [0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1]
    )
    const xAxis = ready({ rotate: 'x 45deg', ...originZero })
    expect(xAxis.uses3d).toBe(true)

    expect(unsupportedReason({ rotate: '45' })).toBe('invalid-individual-transform')
    expect(unsupportedReason({ rotate: 'x' })).toBe('invalid-individual-transform')
    expect(unsupportedReason({ rotate: '0 0 0 45deg' })).toBe('invalid-individual-transform')
    expect(unsupportedReason({ rotate: 'w 45deg' })).toBe('invalid-individual-transform')
  })

  it('parses individual scale with one, two, and three values', () => {
    const uniform = ready({ scale: '2', ...originZero })
    expectMatClose(uniform.matrix, [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1])
    const pair = ready({ scale: '2 3', ...originZero })
    expectMatClose(pair.matrix, [2, 0, 0, 0, 0, 3, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
    expect(pair.uses3d).toBe(false)
    const triple = ready({ scale: '2 3 4', ...originZero })
    expectMatClose(triple.matrix, [2, 0, 0, 0, 0, 3, 0, 0, 0, 0, 4, 0, 0, 0, 0, 1])
    expect(triple.uses3d).toBe(true)
    expectMatClose(
      ready({ scale: '50%', ...originZero }).matrix,
      [0.5, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 1]
    )
    expect(unsupportedReason({ scale: 'big' })).toBe('invalid-individual-transform')
    expect(unsupportedReason({ scale: '1 2 3 4' })).toBe('invalid-individual-transform')
  })
})

describe('transform origin', () => {
  it('parses keywords, percentages, lengths, and swapped keyword order', () => {
    expect(ready({ transformOrigin: 'left top' }).origin).toEqual({ x: 0, y: 0, z: 0 })
    expect(ready({ transformOrigin: 'right bottom' }).origin).toEqual({ x: 200, y: 100, z: 0 })
    expect(ready({ transformOrigin: 'center' }).origin).toEqual({ x: 100, y: 50, z: 0 })
    expect(ready({ transformOrigin: 'left' }).origin).toEqual({ x: 0, y: 50, z: 0 })
    expect(ready({ transformOrigin: 'top' }).origin).toEqual({ x: 100, y: 0, z: 0 })
    expect(ready({ transformOrigin: 'top left' }).origin).toEqual({ x: 0, y: 0, z: 0 })
    expect(ready({ transformOrigin: '25% 75%' }).origin).toEqual({ x: 50, y: 75, z: 0 })
    expect(ready({ transformOrigin: '10px 20px' }).origin).toEqual({ x: 10, y: 20, z: 0 })
    expect(ready({ transformOrigin: 'LEFT TOP' }).origin).toEqual({ x: 0, y: 0, z: 0 })
  })

  it('parses a px z origin and rejects a percentage z origin', () => {
    const plan = ready({ transformOrigin: '10px 20px 30px' })
    expect(plan.origin).toEqual({ x: 10, y: 20, z: 30 })
    expect(plan.uses3d).toBe(true)
    expect(unsupportedReason({ transformOrigin: '10px 20px 50%' })).toBe('invalid-origin')
    expect(unsupportedReason({ transformOrigin: 'middle' })).toBe('invalid-origin')
    // The four-value keyword offset syntax is outside the supported grammar.
    expect(unsupportedReason({ transformOrigin: 'left 10px top 5px' })).toBe('invalid-origin')
  })

  it('wraps the matrix around the origin', () => {
    const plan = ready({ transform: 'rotate(90deg)' }, { x: 0, y: 0, width: 100, height: 100 })
    expectPoint(plan.matrix, 50, 50, 0, 50, 50)
    expectPoint(plan.matrix, 0, 0, 0, 100, 0)
    expect(plan.uses3d).toBe(false)
  })

  it('wraps a z translation around a 3D origin', () => {
    const plan = ready(
      { transform: 'translateZ(10px)', transformOrigin: '50% 50% 20px' },
      { x: 0, y: 0, width: 100, height: 100 }
    )
    expect(plan.origin).toEqual({ x: 50, y: 50, z: 20 })
    expectPoint(plan.matrix, 0, 0, 0, 0, 0, 10)
    expectPoint(plan.matrix, 50, 50, 0, 50, 50, 10)
  })
})

describe('perspective property and perspective origin', () => {
  it('parses the perspective property without forcing uses3d on its own', () => {
    const plan = ready({ perspective: '500px' })
    expect(plan.perspective).toBe(500)
    expect(plan.uses3d).toBe(false)
    expect(ready({ perspective: 'none' }).perspective).toBeNull()
    expect(unsupportedReason({ perspective: '0px' })).toBe('invalid-perspective')
    expect(unsupportedReason({ perspective: '-1px' })).toBe('invalid-perspective')
    expect(unsupportedReason({ perspective: '50%' })).toBe('invalid-perspective')
    expect(unsupportedReason({ perspective: '500' })).toBe('invalid-perspective')
    expect(unsupportedReason({ perspective: '1px 2px' })).toBe('invalid-perspective')
  })

  it('parses perspective-origin keywords, percentages, and computed px', () => {
    expect(ready({ perspectiveOrigin: 'left top' }).perspectiveOrigin).toEqual({ x: 0, y: 0 })
    expect(ready({ perspectiveOrigin: '25% 75%' }).perspectiveOrigin).toEqual({ x: 50, y: 75 })
    expect(ready({ perspectiveOrigin: '120px 40px' }).perspectiveOrigin).toEqual({ x: 120, y: 40 })
    expect(ready({ perspectiveOrigin: 'bottom right' }).perspectiveOrigin).toEqual({
      x: 200,
      y: 100,
    })
    expect(unsupportedReason({ perspectiveOrigin: 'middle' })).toBe('invalid-perspective-origin')
    expect(unsupportedReason({ perspectiveOrigin: '1px 2px 3px' })).toBe(
      'invalid-perspective-origin'
    )
  })
})

describe('transform-style and backface-visibility', () => {
  it('parses supported values case-insensitively', () => {
    const plan = ready({ transformStyle: 'preserve-3d', backfaceVisibility: 'hidden' })
    expect(plan.transformStyle).toBe('preserve-3d')
    expect(plan.backfaceVisibility).toBe('hidden')
    expect(ready({ transformStyle: 'FLAT' }).transformStyle).toBe('flat')
    expect(ready({ backfaceVisibility: 'VISIBLE' }).backfaceVisibility).toBe('visible')
  })

  it('rejects non-standard values as unsupported-value', () => {
    expect(unsupportedReason({ transformStyle: 'bogus' })).toBe('unsupported-value')
    expect(unsupportedReason({ backfaceVisibility: 'bogus' })).toBe('unsupported-value')
  })
})

describe('singular and non-finite results', () => {
  it('rejects singular transforms', () => {
    expect(unsupportedReason({ transform: 'scale(0)' })).toBe('singular-transform')
    expect(unsupportedReason({ transform: 'scale3d(1, 0, 1)' })).toBe('singular-transform')
    expect(unsupportedReason({ transform: 'matrix3d(1,0,0,0, 0,1,0,0, 0,0,0,0, 0,0,0,1)' })).toBe(
      'singular-transform'
    )
    expect(unsupportedReason({ scale: '0' })).toBe('singular-transform')
  })

  it('reports overflow during composition as non-finite', () => {
    expect(unsupportedReason({ transform: 'scale(1e308) scale(1e308)' })).toBe('non-finite')
  })
})

describe('VisibleTransform3D classification', () => {
  it('classifies only non-affine-2D matrices as visible 3D transforms', () => {
    const identity = ready({})
    expect(classifyVisibleTransform3D(identity.matrix)).toBe(false)
    expect(visibleTransform3D(identity.matrix)).toBe(false)
    const rotated = ready({ transform: 'rotateY(45deg)', ...originZero })
    expect(classifyVisibleTransform3D(rotated.matrix)).toBe(true)
    const twoDMatrix3d = ready({
      transform: 'matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 6, 0, 1)',
      ...originZero,
    })
    expect(twoDMatrix3d.uses3d).toBe(false)
    expect(classifyVisibleTransform3D(twoDMatrix3d.matrix)).toBe(false)
  })
})
