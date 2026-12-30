import { describe, expect, it } from 'vitest'
import {
  multiplyMat4,
  rotationXMat4,
  rotationYMat4,
  translationMat4,
  type Mat4,
} from '../scene/matrix4'
import {
  DEFAULT_PLANE_SLICING_BUDGETS,
  slicePlanes,
  type PlaneSliceSource,
  type PlaneSlicingResult,
} from '../scene/plane-slicing'
import type { SceneRect } from '../scene/types'

const rect: SceneRect = { x: -50, y: -50, width: 100, height: 100 }

function mat(value: Mat4 | null): Mat4 {
  if (!value) throw new Error('matrix construction failed')
  return value
}

function plane(matrix: Mat4, overrides: Partial<PlaneSliceSource> = {}): PlaneSliceSource {
  return { matrix, localBounds: rect, ...overrides }
}

function ready(result: PlaneSlicingResult) {
  expect(result.status).toBe('ready')
  if (result.status !== 'ready') throw new Error(`expected ready result, got ${result.reason}`)
  return result
}

function unsupported(result: PlaneSlicingResult) {
  expect(result.status).toBe('unsupported')
  if (result.status !== 'unsupported') throw new Error('expected unsupported result')
  return result
}

function polygonArea(points: readonly { x: number; y: number }[]): number {
  let total = 0
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index]!
    const next = points[(index + 1) % points.length]!
    total += current.x * next.y - next.x * current.y
  }
  return Math.abs(total) / 2
}

describe('plane slicing', () => {
  it('splits two crossing planes into convex fragments', () => {
    const planes = [plane(mat(translationMat4(0, 0, 0))), plane(mat(rotationYMat4(Math.PI / 2)))]
    const first = ready(slicePlanes({ planes }))
    expect(first.fragments).toHaveLength(4)
    expect(first.slicedPlaneIndices).toEqual([0, 1])
    expect(first.copiedPlanes).toEqual([0, 1])
    expect(new Set(first.order)).toEqual(new Set([0, 1, 2, 3]))
    for (const planeIndex of [0, 1]) {
      const fragments = first.fragments.filter((fragment) => fragment.planeIndex === planeIndex)
      expect(fragments).toHaveLength(2)
      expect(fragments.every((fragment) => !fragment.unsliced)).toBe(true)
      expect(fragments.every((fragment) => fragment.polygon.length >= 3)).toBe(true)
      const totalArea = fragments.reduce((sum, fragment) => sum + polygonArea(fragment.polygon), 0)
      expect(totalArea).toBeGreaterThan(rect.width * rect.height - 1)
      expect(totalArea).toBeLessThan(rect.width * rect.height + 1)
    }
    const second = ready(slicePlanes({ planes }))
    expect(second.fragments).toEqual(first.fragments)
    expect(second.order).toEqual(first.order)
  })

  it('splits two planes crossing at an angle with an offset', () => {
    const tilted = mat(
      multiplyMat4(
        mat(translationMat4(10, 0, 0)),
        mat(multiplyMat4(mat(rotationYMat4(Math.PI / 3)), mat(rotationXMat4(Math.PI / 5))))
      )
    )
    const result = ready(slicePlanes({ planes: [plane(mat(translationMat4(0, 0, 0))), plane(tilted)] }))
    expect(result.fragments.length).toBeGreaterThanOrEqual(4)
    expect(result.slicedPlaneIndices).toEqual([0, 1])
    expect(result.fragments.every((fragment) => fragment.polygon.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y)))).toBe(true)
  })

  it('keeps parallel and non-overlapping planes unsliced in depth order', () => {
    const result = ready(
      slicePlanes({
        planes: [
          plane(mat(translationMat4(0, 0, 0))),
          plane(mat(translationMat4(0, 0, 160))),
          plane(mat(translationMat4(0, 0, 20))),
        ],
      })
    )
    expect(result.fragments).toHaveLength(3)
    expect(result.slicedPlaneIndices).toEqual([])
    expect(result.fragments.every((fragment) => fragment.unsliced)).toBe(true)
    expect(result.order.map((index) => result.fragments[index]?.depthKey)).toEqual([0, 20, 160])
  })

  it('keeps coplanar overlaps in source order and never slices them', () => {
    const result = ready(
      slicePlanes({
        planes: [
          plane(mat(translationMat4(0, 0, 0))),
          plane(mat(translationMat4(15, 0, 0))),
        ],
      })
    )
    expect(result.fragments).toHaveLength(2)
    expect(result.slicedPlaneIndices).toEqual([])
    expect(result.order).toEqual([0, 1])
    expect(result.copiedPlanes).toEqual([])
  })

  it('orders a three-plane perpendicular fan deterministically', () => {
    const planes = [
      plane(mat(translationMat4(0, 0, 0))),
      plane(mat(rotationYMat4(Math.PI / 2))),
      plane(mat(rotationXMat4(Math.PI / 2))),
    ]
    const first = ready(slicePlanes({ planes }))
    expect(first.fragments).toHaveLength(12)
    expect(first.slicedPlaneIndices).toEqual([0, 1, 2])
    expect(first.order).toHaveLength(12)
    expect(new Set(first.order).size).toBe(12)
    const second = ready(slicePlanes({ planes }))
    expect(second.order).toEqual(first.order)
  })

  it('keeps hidden planes unsliced and excluded from cuts', () => {
    const result = ready(
      slicePlanes({
        planes: [
          plane(mat(translationMat4(0, 0, 0))),
          plane(mat(rotationYMat4(Math.PI / 2)), { visible: false }),
        ],
      })
    )
    expect(result.fragments).toHaveLength(2)
    expect(result.slicedPlaneIndices).toEqual([])
    expect(result.fragments.every((fragment) => fragment.unsliced)).toBe(true)
  })

  it('enforces plane, fragment, per-plane and vertex budgets', () => {
    expect(unsupported(slicePlanes({ planes: [] })).reason).toBe('invalid')
    const twoParallel = [plane(mat(translationMat4(0, 0, 0))), plane(mat(translationMat4(0, 0, 20)))]
    expect(unsupported(slicePlanes({ planes: twoParallel, maxPlanes: 1 })).reason).toBe('over-budget')
    expect(unsupported(slicePlanes({ planes: twoParallel, maxFragments: 1 })).reason).toBe('over-budget')
    expect(unsupported(slicePlanes({ planes: [twoParallel[0]!], maxVertices: 3 })).reason).toBe(
      'over-budget'
    )
    const crossing = [plane(mat(translationMat4(0, 0, 0))), plane(mat(rotationYMat4(Math.PI / 2)))]
    expect(
      unsupported(slicePlanes({ planes: crossing, maxFragmentsPerPlane: 1 })).reason
    ).toBe('over-budget')
    expect(unsupported(slicePlanes({ planes: crossing, maxFragments: 3 })).reason).toBe(
      'over-budget'
    )
    expect(DEFAULT_PLANE_SLICING_BUDGETS.maxPlanes).toBe(16)
  })

  it('fails closed for invalid input without throwing', () => {
    expect(unsupported(slicePlanes(null as never)).reason).toBe('invalid')
    expect(unsupported(slicePlanes({ planes: null as never })).reason).toBe('invalid')
    expect(
      unsupported(slicePlanes({ planes: [plane([1, 2, 3] as unknown as Mat4)] })).reason
    ).toBe('invalid')
    expect(
      unsupported(
        slicePlanes({
          planes: [plane(mat(translationMat4(0, 0, 0)), { localBounds: { x: 0, y: 0, width: 0, height: 10 } })],
        })
      ).reason
    ).toBe('invalid')
    expect(
      unsupported(
        slicePlanes({
          planes: [plane([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, Number.NaN, 1])],
        })
      ).reason
    ).toBe('invalid')
    expect(
      unsupported(
        slicePlanes({
          planes: [plane(mat(translationMat4(0, 0, 0)), { localBounds: { x: 0, y: 0, width: Number.POSITIVE_INFINITY, height: 10 } })],
        })
      ).reason
    ).toBe('invalid')
  })

  it('does not mutate its input sources', () => {
    const planes = [
      Object.freeze(plane(mat(translationMat4(0, 0, 0)))),
      Object.freeze(plane(mat(rotationYMat4(Math.PI / 2)))),
    ]
    const snapshot = JSON.stringify(planes)
    ready(slicePlanes({ planes }))
    expect(JSON.stringify(planes)).toBe(snapshot)
  })
})
