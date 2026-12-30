import { describe, expect, it } from 'vitest'
import {
  MAT4_EPSILON,
  applyMat3,
  applyMat3Raw,
  applyPoint4,
  applyPoint4Raw,
  classifyTransform2D,
  clipPlaneQuad,
  determinantMat4,
  identityMat4,
  invertMat3,
  invertMat4,
  isFiniteMat3,
  isFiniteMat4,
  isSingularMat4,
  multiplyMat4,
  perspectiveMat4,
  planeFacingForPolygons,
  planeHomography,
  projectedBoundsFromPolygons,
  projectLocalPoint,
  rotationAxisMat4,
  rotationXMat4,
  rotationYMat4,
  rotationZMat4,
  scalingMat4,
  signedPolygonArea,
  skewXMat4,
  skewYMat4,
  translationMat4,
  triangulateConvexPolygon,
  type Mat3,
  type Mat4,
  type NearClipPolygon,
  type Point2,
} from '../scene/matrix4'

const expectMatClose = (actual: Mat4 | Mat3 | null, expected: readonly number[]) => {
  if (!actual) throw new Error('Missing matrix')
  expect(actual.length).toBe(expected.length)
  expected.forEach((value, index) => {
    expect(actual[index]).toBeCloseTo(value, 9)
  })
}

const must = <T>(value: T | null): T => {
  if (value === null) throw new Error('Expected non-null value')
  return value
}

const pointClose = (point: Point2 | null, x: number, y: number) => {
  if (!point) throw new Error('Missing point')
  expect(point.x).toBeCloseTo(x, 6)
  expect(point.y).toBeCloseTo(y, 6)
}

const bounds = { x: 0, y: 0, width: 100, height: 100 }

describe('matrix constructors', () => {
  it('builds the identity matrix', () => {
    expect(identityMat4()).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
    expect(MAT4_EPSILON).toBe(1e-4)
  })

  it('builds translation and scaling matrices and rejects non-finite input', () => {
    expect(translationMat4(3, -4, 5)).toEqual([1, 0, 0, 3, 0, 1, 0, -4, 0, 0, 1, 5, 0, 0, 0, 1])
    expect(scalingMat4(2, 3, 4)).toEqual([2, 0, 0, 0, 0, 3, 0, 0, 0, 0, 4, 0, 0, 0, 0, 1])
    expect(translationMat4(Number.NaN, 0, 0)).toBeNull()
    expect(scalingMat4(1, Number.POSITIVE_INFINITY, 1)).toBeNull()
  })

  it('matches the CSS row-major rotation matrices at 90 degrees', () => {
    expectMatClose(rotationXMat4(Math.PI / 2), [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1])
    expectMatClose(rotationYMat4(Math.PI / 2), [0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1])
    expectMatClose(rotationZMat4(Math.PI / 2), [0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
    expect(rotationXMat4(Number.NaN)).toBeNull()
    expect(rotationYMat4(Number.POSITIVE_INFINITY)).toBeNull()
  })

  it('rotates around an arbitrary axis and rejects a zero axis', () => {
    expectMatClose(rotationAxisMat4(0, 0, 5, Math.PI / 2), must(rotationZMat4(Math.PI / 2)))
    expectMatClose(rotationAxisMat4(1, 0, 0, Math.PI / 2), must(rotationXMat4(Math.PI / 2)))
    const flipped = applyPoint4(must(rotationAxisMat4(1, 1, 0, Math.PI)), 1, 0, 0)
    if (!flipped) throw new Error('Missing point')
    expect(flipped.x).toBeCloseTo(0, 6)
    expect(flipped.y).toBeCloseTo(1, 6)
    expect(flipped.z).toBeCloseTo(0, 6)
    expect(rotationAxisMat4(0, 0, 0, 1)).toBeNull()
    expect(rotationAxisMat4(1, 0, 0, Number.NaN)).toBeNull()
  })

  it('builds skew matrices and rejects undefined tangents', () => {
    expectMatClose(skewXMat4(Math.PI / 4), [1, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
    expectMatClose(skewYMat4(Math.PI / 4), [1, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
    expect(skewXMat4(Math.PI / 2)).toBeNull()
    expect(skewYMat4(Number.NaN)).toBeNull()
  })

  it('builds the CSS perspective matrix and rejects bad distances', () => {
    expect(perspectiveMat4(200)).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -0.005, 1])
    expect(perspectiveMat4(0)).toBeNull()
    expect(perspectiveMat4(-100)).toBeNull()
    expect(perspectiveMat4(Number.NaN)).toBeNull()
  })
})

describe('multiplication, determinant, inverse', () => {
  it('multiplies right-to-left: a * b applies b first', () => {
    const translate = must(translationMat4(10, 20, 0))
    const rotate = must(rotationZMat4(Math.PI / 2))
    const composed = must(multiplyMat4(translate, rotate))
    const point = applyPoint4(composed, 1, 0, 0)
    expect(point?.x).toBeCloseTo(10, 6)
    expect(point?.y).toBeCloseTo(21, 6)
    const reversed = must(multiplyMat4(rotate, translate))
    const other = applyPoint4(reversed, 1, 0, 0)
    expect(other?.x).toBeCloseTo(-20, 6)
    expect(other?.y).toBeCloseTo(11, 6)
  })

  it('rejects invalid operands and overflowing products', () => {
    expect(multiplyMat4([1, 2, 3], identityMat4())).toBeNull()
    expect(
      multiplyMat4(identityMat4(), [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, Number.NaN])
    ).toBeNull()
    const huge = must(scalingMat4(1e308, 1, 1))
    expect(multiplyMat4(huge, huge)).toBeNull()
  })

  it('computes determinants and singular state', () => {
    expect(determinantMat4(identityMat4())).toBeCloseTo(1, 9)
    expect(determinantMat4(must(scalingMat4(2, 3, 4)))).toBeCloseTo(24, 9)
    expect(determinantMat4(must(translationMat4(5, 6, 7)))).toBeCloseTo(1, 9)
    expect(determinantMat4(must(rotationYMat4(0.7)))).toBeCloseTo(1, 9)
    expect(determinantMat4(must(scalingMat4(0, 1, 1)))).toBe(0)
    expect(determinantMat4([1, 2, 3])).toBe(0)
    expect(isSingularMat4(identityMat4())).toBe(false)
    expect(isSingularMat4(must(scalingMat4(0, 1, 1)))).toBe(true)
    expect(isSingularMat4(must(scalingMat4(1e-6, 1e-4, 1)))).toBe(true)
    expect(isSingularMat4(must(scalingMat4(1e-4, 1e-4, 1)))).toBe(false)
    expect(isSingularMat4(null)).toBe(true)
    expect(isFiniteMat4(identityMat4())).toBe(true)
    expect(isFiniteMat4([1, 0, 0])).toBe(false)
    expect(isFiniteMat4(null)).toBe(false)
    expect(isFiniteMat3([1, 0, 0, 0, 1, 0, 0, 0, 1])).toBe(true)
    expect(isFiniteMat3([1, 0, 0])).toBe(false)
  })

  it('inverts matrices with a round trip back to identity', () => {
    const composed = must(
      multiplyMat4(
        must(translationMat4(12, -7, 30)),
        must(multiplyMat4(must(rotationYMat4(0.5)), must(scalingMat4(1.5, 0.75, 2))))
      )
    )
    const inverse = must(invertMat4(composed))
    expectMatClose(must(multiplyMat4(composed, inverse)), identityMat4())
    expectMatClose(must(multiplyMat4(inverse, composed)), identityMat4())

    const perspectiveInverse = must(invertMat4(must(perspectiveMat4(300))))
    expectMatClose(
      must(multiplyMat4(must(perspectiveMat4(300)), perspectiveInverse)),
      identityMat4()
    )

    expect(invertMat4(must(scalingMat4(0, 1, 1)))).toBeNull()
    expect(invertMat4([1, 2, 3])).toBeNull()
  })
})

describe('applyPoint4 and applyPoint4Raw', () => {
  it('keeps homogeneous coordinates raw and divides on request', () => {
    const matrix = must(perspectiveMat4(100))
    const raw = applyPoint4Raw(matrix, 10, 20, 50)
    expect(raw).toEqual({ x: 10, y: 20, z: 50, w: 0.5 })
    const divided = applyPoint4(matrix, 10, 20, 50)
    expect(divided?.x).toBeCloseTo(20, 9)
    expect(divided?.y).toBeCloseTo(40, 9)
    expect(divided?.z).toBeCloseTo(100, 9)
    expect(divided?.w).toBeCloseTo(0.5, 9)
  })

  it('agrees with the raw form for filler-row matrices and rejects w near zero', () => {
    const matrix = must(translationMat4(5, 6, 7))
    expect(applyPoint4Raw(matrix, 1, 2, 3)).toEqual({ x: 6, y: 8, z: 10, w: 1 })
    expect(applyPoint4(matrix, 1, 2, 3)).toEqual({ x: 6, y: 8, z: 10, w: 1 })
    const perspective = must(perspectiveMat4(100))
    expect(applyPoint4(perspective, 0, 0, 100)).toBeNull()
    expect(applyPoint4(matrix, Number.NaN, 0)).toBeNull()
    expect(applyPoint4Raw([1, 2], 0, 0)).toBeNull()
  })
})

describe('plane homographies', () => {
  it('extracts the identity homography', () => {
    expect(planeHomography(identityMat4())).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1])
    expect(planeHomography([1, 2, 3])).toBeNull()
    expect(planeHomography(identityMat4(), Number.NaN)).toBeNull()
  })

  it('agrees with applyPoint4 on the plane, including non-zero z', () => {
    const matrix = must(
      multiplyMat4(
        must(perspectiveMat4(400)),
        must(multiplyMat4(must(translationMat4(10, 20, 30)), must(rotationYMat4(0.6))))
      )
    )
    for (const z of [0, 25]) {
      const homography = must(planeHomography(matrix, z))
      for (const [x, y] of [
        [0, 0],
        [100, 0],
        [100, 80],
        [37, 53],
      ] as const) {
        const viaHomography = projectLocalPoint(homography, x, y)
        const viaMatrix = applyPoint4(matrix, x, y, z)
        if (!viaHomography || !viaMatrix) throw new Error('Missing projection')
        expect(viaHomography.x).toBeCloseTo(viaMatrix.x, 6)
        expect(viaHomography.y).toBeCloseTo(viaMatrix.y, 6)
      }
    }
  })

  it('round-trips plane corners through the 3x3 inverse', () => {
    const matrix = must(multiplyMat4(must(perspectiveMat4(500)), must(rotationXMat4(-0.4))))
    const homography = must(planeHomography(matrix))
    const inverse = must(invertMat3(homography))
    for (const [x, y] of [
      [0, 0],
      [120, 0],
      [120, 90],
      [0, 90],
      [33, 44],
    ] as const) {
      const projected = applyMat3(homography, x, y)
      if (!projected) throw new Error('Missing projection')
      const recovered = projectLocalPoint(inverse, projected.x, projected.y)
      pointClose(recovered, x, y)
    }
  })

  it('applies and inverts 3x3 matrices and rejects singular input', () => {
    const homography: Mat3 = [2, 0, 10, 0, 3, 20, 0, 0, 1]
    expect(applyMat3(homography, 5, 5)).toEqual({ x: 20, y: 35 })
    expect(applyMat3Raw(homography, 5, 5)).toEqual({ x: 20, y: 35, w: 1 })
    const inverse = must(invertMat3(homography))
    pointClose(applyMat3(inverse, 20, 35), 5, 5)
    expect(applyMat3([1, 0, 0, 0, 1, 0, 0, 0, 0], 3, 4)).toBeNull()
    expect(invertMat3([1, 0, 0, 0, 1, 0, 0, 0, 0])).toBeNull()
    expect(invertMat3([1, 2])).toBeNull()
  })
})

describe('clipPlaneQuad', () => {
  it('returns the unclipped quad for a 2D matrix', () => {
    const polygon = clipPlaneQuad(identityMat4(), bounds)
    if (!polygon) throw new Error('Missing polygon')
    expect(polygon.vertices).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ])
    expect(polygon.winding).toBe('positive')
    expect(polygon.area).toBeCloseTo(10000, 6)
  })

  it('reports negative winding for a back-facing plane', () => {
    const polygon = clipPlaneQuad(must(rotationYMat4(Math.PI)), bounds)
    if (!polygon) throw new Error('Missing polygon')
    expect(polygon.winding).toBe('negative')
    expect(polygon.area).toBeCloseTo(10000, 6)
    expect(polygon.vertices[0]).toEqual({ x: 0, y: 0 })
    pointClose(polygon.vertices[1] ?? null, -100, 0)
  })

  it('rejects edge-on, behind-camera, and invalid planes', () => {
    expect(clipPlaneQuad(must(rotationYMat4(Math.PI / 2)), bounds)).toBeNull()
    const behind = must(multiplyMat4(must(perspectiveMat4(100)), must(translationMat4(0, 0, 200))))
    expect(clipPlaneQuad(behind, bounds)).toBeNull()
    expect(clipPlaneQuad(identityMat4(), { ...bounds, width: 0 })).toBeNull()
    expect(clipPlaneQuad(identityMat4(), { ...bounds, height: Number.NaN })).toBeNull()
    expect(clipPlaneQuad([1, 2, 3], bounds)).toBeNull()
    expect(clipPlaneQuad(identityMat4(), bounds, -1)).toBeNull()
  })

  it('clips a quad whose w straddles a custom epsilon deterministically', () => {
    // w = 1.5 - 0.02 * x: left corners are inside at epsilon 0.5, right
    // corners are behind; the clip boundary is x = 50 before the divide.
    const matrix: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -0.02, 0, 0, 1.5]
    const polygon = clipPlaneQuad(matrix, { x: 0, y: 0, width: 100, height: 50 }, 0.5)
    if (!polygon) throw new Error('Missing polygon')
    expect(polygon.vertices).toHaveLength(4)
    expect(polygon.winding).toBe('positive')
    // Shoelace over (0,0), (100,0), (100,100), (0, 50/1.5) is 20000/3.
    expect(polygon.area).toBeCloseTo(20000 / 3, 6)
    const expected: Array<[number, number]> = [
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 50 / 1.5],
    ]
    expected.forEach(([x, y], index) => {
      pointClose(polygon.vertices[index] ?? null, x, y)
    })
  })

  it('clips a plane crossing the default near plane and recovers inside corners', () => {
    const matrix = must(
      multiplyMat4(
        must(perspectiveMat4(100)),
        must(
          multiplyMat4(must(translationMat4(0, 0, 110)), must(rotationYMat4((80 * Math.PI) / 180)))
        )
      )
    )
    const polygon = clipPlaneQuad(matrix, bounds)
    if (!polygon) throw new Error('Missing polygon')
    expect(polygon.vertices.length).toBeGreaterThanOrEqual(3)
    // The surviving trapezoid wraps around the camera plane, so its
    // divided-space winding mirrors the local plane orientation.
    expect(polygon.winding).toBe('negative')
    expect(polygon.area).toBeGreaterThan(0)
    expect(
      polygon.vertices.every((vertex) => Number.isFinite(vertex.x) && Number.isFinite(vertex.y))
    ).toBe(true)
    // The inside top-right corner (100, 0) survives the clip.
    const insideCornerX =
      (100 * Math.cos((80 * Math.PI) / 180)) /
      (1 - (110 - 100 * Math.sin((80 * Math.PI) / 180)) / 100)
    const hasInsideCorner = polygon.vertices.some(
      (vertex) => Math.abs(vertex.x - insideCornerX) < 1e-6 && Math.abs(vertex.y) < 1e-6
    )
    expect(hasInsideCorner).toBe(true)
  })
})

describe('triangulation, bounds, and facing', () => {
  it('fan-triangulates convex polygons', () => {
    const square: Point2[] = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ]
    expect(triangulateConvexPolygon(square)).toEqual([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ])
    expect(triangulateConvexPolygon(square.slice(0, 3))).toHaveLength(3)
    // Clockwise (back-facing) winding triangulates as well.
    expect(triangulateConvexPolygon([...square].reverse())).toHaveLength(6)
    const withCollinearPoint: Point2[] = [
      { x: 0, y: 0 },
      { x: 5, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ]
    expect(triangulateConvexPolygon(withCollinearPoint)).toHaveLength(9)
  })

  it('rejects non-convex, degenerate, and non-finite polygons', () => {
    const arrow: Point2[] = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 5, y: 5 },
      { x: 0, y: 10 },
    ]
    expect(triangulateConvexPolygon(arrow)).toEqual([])
    expect(
      triangulateConvexPolygon([
        { x: 0, y: 0 },
        { x: 5, y: 0 },
        { x: 10, y: 0 },
      ])
    ).toEqual([])
    expect(
      triangulateConvexPolygon([
        { x: 0, y: 0 },
        { x: Number.NaN, y: 1 },
        { x: 1, y: 1 },
      ])
    ).toEqual([])
    expect(
      triangulateConvexPolygon([
        { x: 0, y: 0 },
        { x: 1, y: 0 },
      ])
    ).toEqual([])
  })

  it('computes projected bounds over multiple polygons', () => {
    const front = must(clipPlaneQuad(identityMat4(), bounds))
    const back = must(
      clipPlaneQuad(
        must(multiplyMat4(must(translationMat4(-50, 25, 0)), must(rotationYMat4(Math.PI)))),
        bounds
      )
    )
    expect(projectedBoundsFromPolygons([front])).toEqual({ x: 0, y: 0, width: 100, height: 100 })
    expect(projectedBoundsFromPolygons([front, back])).toEqual({
      x: -150,
      y: 0,
      width: 250,
      height: 125,
    })
    expect(
      projectedBoundsFromPolygons([
        [
          { x: 2, y: 3 },
          { x: 8, y: 3 },
          { x: 8, y: 9 },
        ],
      ])
    ).toEqual({
      x: 2,
      y: 3,
      width: 6,
      height: 6,
    })
    expect(projectedBoundsFromPolygons([])).toBeNull()
    expect(projectedBoundsFromPolygons([[{ x: Number.NaN, y: 0 }]])).toBeNull()
  })

  it('classifies facing from total signed area', () => {
    const front = must(clipPlaneQuad(identityMat4(), bounds))
    const back = must(clipPlaneQuad(must(rotationYMat4(Math.PI)), bounds))
    expect(planeFacingForPolygons([front])).toBe('front')
    expect(planeFacingForPolygons([back])).toBe('back')
    expect(planeFacingForPolygons([front, back])).toBe('edge')
    expect(planeFacingForPolygons([])).toBe('edge')
    expect(
      planeFacingForPolygons([
        [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
          { x: 20, y: 0 },
        ],
      ])
    ).toBe('edge')
    const literal: NearClipPolygon = {
      vertices: [
        { x: 0, y: 0 },
        { x: 0, y: 10 },
        { x: 10, y: 10 },
        { x: 10, y: 0 },
      ],
      winding: 'negative',
      area: 100,
    }
    expect(planeFacingForPolygons([literal])).toBe('back')
  })

  it('computes signed area with CSS y-down orientation', () => {
    expect(
      signedPolygonArea([
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
        { x: 0, y: 100 },
      ])
    ).toBe(10000)
    expect(
      signedPolygonArea([
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ])
    ).toBe(0)
  })
})

describe('classifyTransform2D', () => {
  it('accepts affine 2D matrices and rejects 3D ones', () => {
    expect(classifyTransform2D(identityMat4())).toBe(true)
    expect(classifyTransform2D(must(translationMat4(10, 20, 0)))).toBe(true)
    expect(classifyTransform2D(must(scalingMat4(2, 3, 1)))).toBe(true)
    expect(classifyTransform2D(must(rotationZMat4(0.9)))).toBe(true)
    expect(classifyTransform2D(must(rotationXMat4(0.2)))).toBe(false)
    expect(classifyTransform2D(must(rotationYMat4(0.2)))).toBe(false)
    expect(classifyTransform2D(must(perspectiveMat4(500)))).toBe(false)
    expect(classifyTransform2D(must(translationMat4(0, 0, 5)))).toBe(false)
    expect(classifyTransform2D([1, 2, 3])).toBe(false)
  })

  it('applies the 1e-6 entry tolerance to the z and w rows', () => {
    const within = [...identityMat4()]
    within[14] = 5e-7
    expect(classifyTransform2D(within)).toBe(true)
    const beyond = [...identityMat4()]
    beyond[14] = 2e-6
    expect(classifyTransform2D(beyond)).toBe(false)
  })
})
