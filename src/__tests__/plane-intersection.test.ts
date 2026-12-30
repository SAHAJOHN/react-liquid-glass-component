import { describe, expect, it } from 'vitest'
import {
  identityMat4,
  multiplyMat4,
  rotationAxisMat4,
  rotationXMat4,
  rotationYMat4,
  rotationZMat4,
  translationMat4,
  type Mat4,
} from '../scene/matrix4'
import {
  planeIntersection3D,
  planeQuad3D,
  type PlaneIntersectionInput,
} from '../scene/plane-intersection'
import type { SceneRect } from '../scene/types'

const must = <T>(value: T | null): T => {
  if (value === null) throw new Error('Expected non-null value')
  return value
}

const bounds100: SceneRect = { x: 0, y: 0, width: 100, height: 100 }

const input = (matrix: Mat4, localBounds: SceneRect = bounds100): PlaneIntersectionInput => ({
  matrix,
  localBounds,
})

const translated = (x: number, y: number, z: number): Mat4 => must(translationMat4(x, y, z))

/** `T(cx, cy, 0) * rotation * T(-cx, -cy, 0)`: local `(cx, cy)` maps to `(cx, cy, 0)`. */
const centeredRotation = (rotation: Mat4, cx: number, cy: number): Mat4 =>
  must(multiplyMat4(must(multiplyMat4(translated(cx, cy, 0), rotation)), translated(-cx, -cy, 0)))

const withRow3 = (matrix: Mat4, row3: readonly number[]): Mat4 => [...matrix.slice(0, 12), ...row3]

const expectVecClose = (
  actual: { x: number; y: number; z: number },
  x: number,
  y: number,
  z: number
) => {
  expect(actual.x).toBeCloseTo(x, 9)
  expect(actual.y).toBeCloseTo(y, 9)
  expect(actual.z).toBeCloseTo(z, 9)
}

describe('planeQuad3D', () => {
  it('derives origin and axes from rows 0..2 of a translated identity', () => {
    const quad = planeQuad3D(translated(10, 20, 30), bounds100)
    if (!quad) throw new Error('Expected a quad')
    expectVecClose(quad.origin, 10, 20, 30)
    expectVecClose(quad.u, 1, 0, 0)
    expectVecClose(quad.v, 0, 1, 0)
    expect(quad.bounds).toEqual(bounds100)
    expect(quad.bounds).not.toBe(bounds100)
  })

  it('reads scaled columns and keeps a non-zero local bounds origin', () => {
    const scaled: Mat4 = [2, 0, 0, 10, 0, 3, 0, 20, 0, 0, 1, 30, 0, 0, 0, 1]
    const bounds: SceneRect = { x: -50, y: 10, width: 80, height: 40 }
    const quad = planeQuad3D(scaled, bounds)
    if (!quad) throw new Error('Expected a quad')
    expectVecClose(quad.origin, 10, 20, 30)
    expectVecClose(quad.u, 2, 0, 0)
    expectVecClose(quad.v, 0, 3, 0)
    expect(quad.bounds).toEqual(bounds)
  })

  it('maps a quarter-turn about Y onto the -z axis', () => {
    const quad = planeQuad3D(must(rotationYMat4(Math.PI / 2)), bounds100)
    if (!quad) throw new Error('Expected a quad')
    expectVecClose(quad.u, 0, 0, -1)
    expectVecClose(quad.v, 0, 1, 0)
  })

  it('ignores row 3 entirely', () => {
    const base = translated(5, -5, 15)
    const altered = withRow3(base, [3, -2, 0.5, 7])
    expect(planeQuad3D(altered, bounds100)).toEqual(planeQuad3D(base, bounds100))
  })

  it('returns null for non-finite, wrong-length, singular and zero-bounds input', () => {
    const identity = identityMat4()
    const nanMatrix = [...identity]
    nanMatrix[5] = Number.NaN
    const infiniteMatrix = [...identity]
    infiniteMatrix[0] = Number.POSITIVE_INFINITY

    expect(planeQuad3D(nanMatrix, bounds100)).toBeNull()
    expect(planeQuad3D(infiniteMatrix, bounds100)).toBeNull()
    expect(planeQuad3D([1, 0, 0, 0], bounds100)).toBeNull()
    expect(planeQuad3D(new Array<number>(16).fill(0), bounds100)).toBeNull()
    // u and v parallel: cross(u, v) is zero even though entries are finite.
    expect(planeQuad3D([1, 2, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], bounds100)).toBeNull()
    expect(planeQuad3D(identity, { x: 0, y: 0, width: 0, height: 100 })).toBeNull()
    expect(planeQuad3D(identity, { x: 0, y: 0, width: 100, height: -1 })).toBeNull()
    expect(planeQuad3D(identity, { x: Number.NaN, y: 0, width: 100, height: 100 })).toBeNull()
  })
})

describe('planeIntersection3D parallel and coplanar planes', () => {
  it('reports none for parallel planes separated in z', () => {
    const a = input(identityMat4())
    const b = input(translated(0, 0, 50))
    expect(planeIntersection3D(a, b)).toBe('none')
    expect(planeIntersection3D(b, a)).toBe('none')
  })

  it('reports coplanar for overlapping quads on the same plane', () => {
    const a = input(identityMat4())
    const b = input(translated(50, 0, 0))
    expect(planeIntersection3D(a, b)).toBe('coplanar')
    expect(planeIntersection3D(b, a)).toBe('coplanar')
  })

  it('reports coplanar for overlapping quads with opposite normals', () => {
    const a = input(identityMat4())
    const b = input(must(multiplyMat4(translated(50, 50, 0), must(rotationXMat4(Math.PI)))))
    expect(planeIntersection3D(a, b)).toBe('coplanar')
  })

  it('reports coplanar for a quad rotated within the same plane', () => {
    const a = input(identityMat4())
    const b = input(centeredRotation(must(rotationZMat4(Math.PI / 4)), 50, 50))
    expect(planeIntersection3D(a, b)).toBe('coplanar')
  })

  it('reports none for disjoint coplanar quads', () => {
    expect(planeIntersection3D(input(identityMat4()), input(translated(200, 0, 0)))).toBe('none')
  })

  it('reports none when coplanar quads only share an edge or a corner', () => {
    const a = input(identityMat4())
    expect(planeIntersection3D(a, input(translated(100, 0, 0)))).toBe('none')
    expect(planeIntersection3D(a, input(translated(100, 100, 0)))).toBe('none')
  })

  it('gives the same result when only row 3 differs', () => {
    const b = input(translated(50, 0, 0))
    const plain = input(identityMat4())
    const perspectiveRow = input(withRow3(identityMat4(), [0, 0, -1 / 500, 1]))
    const wildRow = input(withRow3(identityMat4(), [3, -2, 0.5, 7]))
    expect(planeIntersection3D(plain, b)).toBe('coplanar')
    expect(planeIntersection3D(perspectiveRow, b)).toBe(planeIntersection3D(plain, b))
    expect(planeIntersection3D(wildRow, b)).toBe(planeIntersection3D(plain, b))
  })
})

describe('planeIntersection3D non-parallel planes', () => {
  const crossingB = (): PlaneIntersectionInput => input(must(rotationXMat4(Math.PI / 2)))

  it('reports intersect for perpendicular planes crossing inside both quads', () => {
    const a = input(identityMat4())
    const b = crossingB()
    expect(planeIntersection3D(a, b)).toBe('intersect')
    expect(planeIntersection3D(b, a)).toBe('intersect')
  })

  it('reports intersect at a non-zero local bounds origin', () => {
    const centered: SceneRect = { x: -50, y: -50, width: 100, height: 100 }
    const a = input(identityMat4(), centered)
    const b = input(must(rotationXMat4(Math.PI / 2)), centered)
    expect(planeIntersection3D(a, b)).toBe('intersect')
  })

  it('reports none when the crossing line passes A but misses B', () => {
    const a = input(identityMat4())
    const b = input(must(multiplyMat4(translated(200, 0, 0), must(rotationXMat4(Math.PI / 2)))))
    expect(planeIntersection3D(a, b)).toBe('none')
  })

  it('reports none when the planes line misses both quads', () => {
    const a = input(identityMat4())
    const b = input(must(multiplyMat4(translated(300, 300, 300), must(rotationYMat4(Math.PI / 2)))))
    expect(planeIntersection3D(a, b)).toBe('none')
  })

  it('reports none when perpendicular quads touch at a single corner point', () => {
    const a = input(identityMat4())
    const b = input(must(multiplyMat4(translated(100, 100, 0), must(rotationXMat4(Math.PI / 2)))))
    expect(planeIntersection3D(a, b)).toBe('none')
  })

  it('reports intersect for an arbitrarily tilted plane through the quad center', () => {
    const a = input(identityMat4())
    const tilted = centeredRotation(must(rotationXMat4(Math.PI / 4)), 50, 50)
    expect(planeIntersection3D(a, input(tilted))).toBe('intersect')

    const axisTilted = centeredRotation(must(rotationAxisMat4(1, 2, 3, 0.7)), 50, 50)
    expect(planeIntersection3D(a, input(axisTilted))).toBe('intersect')
    expect(planeIntersection3D(input(axisTilted), a)).toBe('intersect')
  })

  it('reports none for the same tilted plane translated far away', () => {
    const a = input(identityMat4())
    const tilted = centeredRotation(must(rotationXMat4(Math.PI / 4)), 50, 50)
    const far = must(multiplyMat4(translated(0, 0, 500), tilted))
    expect(planeIntersection3D(a, input(far))).toBe('none')
  })

  it('gives the same result when only row 3 differs', () => {
    const b = crossingB()
    const plain = input(identityMat4())
    const perspectiveRow = input(withRow3(identityMat4(), [0, 0, -1 / 500, 1]))
    expect(planeIntersection3D(plain, b)).toBe('intersect')
    expect(planeIntersection3D(perspectiveRow, b)).toBe(planeIntersection3D(plain, b))
  })
})

describe('planeIntersection3D invalid input', () => {
  it('reports invalid for non-finite matrices', () => {
    const a = input(identityMat4())
    const nanMatrix = [...identityMat4()]
    nanMatrix[9] = Number.NaN
    expect(planeIntersection3D(a, input(nanMatrix))).toBe('invalid')

    const infiniteMatrix = [...identityMat4()]
    infiniteMatrix[11] = Number.POSITIVE_INFINITY
    expect(planeIntersection3D(input(infiniteMatrix), a)).toBe('invalid')
  })

  it('reports invalid for singular matrices and wrong-length matrices', () => {
    const a = input(identityMat4())
    expect(planeIntersection3D(a, input(new Array<number>(16).fill(0)))).toBe('invalid')
    expect(planeIntersection3D(a, input([1, 2, 3]))).toBe('invalid')
    expect(planeIntersection3D(a, input([1, 2, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]))).toBe(
      'invalid'
    )
  })

  it('reports invalid for zero, negative or non-finite bounds', () => {
    const a = input(identityMat4())
    const identity = identityMat4()
    expect(planeIntersection3D(a, input(identity, { x: 0, y: 0, width: 0, height: 10 }))).toBe(
      'invalid'
    )
    expect(planeIntersection3D(a, input(identity, { x: 0, y: 0, width: 10, height: -4 }))).toBe(
      'invalid'
    )
    expect(
      planeIntersection3D(a, input(identity, { x: 0, y: Number.NaN, width: 10, height: 10 }))
    ).toBe('invalid')
  })

  it('never throws on nullish runtime input', () => {
    const a = input(identityMat4())
    const nullInput = null as unknown as PlaneIntersectionInput
    const missingBounds = { matrix: identityMat4() } as unknown as PlaneIntersectionInput
    expect(() => planeIntersection3D(nullInput, a)).not.toThrow()
    expect(planeIntersection3D(nullInput, a)).toBe('invalid')
    expect(planeIntersection3D(missingBounds, a)).toBe('invalid')
    expect(planeIntersection3D(a, nullInput)).toBe('invalid')
  })
})

describe('planeIntersection3D large coordinates', () => {
  const offset = 1_000_000

  it('still reports intersect for a crossing pair far from the origin', () => {
    const a = input(translated(offset, offset, 0))
    const b = input(
      must(
        multiplyMat4(translated(offset + 50, offset + 50, -50), must(rotationXMat4(Math.PI / 2)))
      )
    )
    expect(planeIntersection3D(a, b)).toBe('intersect')
    expect(planeIntersection3D(b, a)).toBe('intersect')
  })

  it('still separates parallel planes and overlaps coplanar quads at large offsets', () => {
    const a = input(translated(offset, offset, 0))
    expect(planeIntersection3D(a, input(translated(offset, offset, 2000)))).toBe('none')
    expect(planeIntersection3D(a, input(translated(offset + 50, offset, 0)))).toBe('coplanar')
  })
})
