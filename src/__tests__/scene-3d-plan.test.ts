import { describe, expect, it } from 'vitest'
import {
  planScene3D,
  type Scene3DContextInput,
  type Scene3DContextPlan,
  type Scene3DPlaneCandidate,
} from '../scene/scene-3d-plan'
import { planTransform3D, type Transform3DStyleInput } from '../scene/transform3d'
import type { SceneRect } from '../scene/types'

interface MakeOptions {
  key?: string
  x?: number
  y?: number
  width?: number
  height?: number
  style?: Transform3DStyleInput
  order?: number
  zIndex?: number
  opacity?: number
  backfaceVisibility?: 'visible' | 'hidden'
  perspectiveContext?: Scene3DPlaneCandidate['perspectiveContext']
  extraTargetPixels?: number
  clips?: Scene3DPlaneCandidate['clips']
  hasMask?: boolean
}

function makePlane(options: MakeOptions = {}): Scene3DPlaneCandidate {
  const width = options.width ?? 80
  const height = options.height ?? 60
  const localBounds: SceneRect = { x: 0, y: 0, width, height }
  const transform = planTransform3D({ style: options.style ?? {}, localBounds })
  if (transform.status !== 'ready') throw new Error(`unexpected transform ${transform.reason}`)
  return {
    key: options.key ?? 'plane',
    elementBounds: { x: options.x ?? 0, y: options.y ?? 0, width, height },
    localBounds,
    transform,
    ...(options.perspectiveContext !== undefined ? { perspectiveContext: options.perspectiveContext } : {}),
    ...(options.backfaceVisibility !== undefined ? { backfaceVisibility: options.backfaceVisibility } : {}),
    ...(options.zIndex !== undefined ? { zIndex: options.zIndex } : {}),
    ...(options.clips !== undefined ? { clips: options.clips } : {}),
    ...(options.hasMask !== undefined ? { hasMask: options.hasMask } : {}),
    ...(options.extraTargetPixels !== undefined ? { extraTargetPixels: options.extraTargetPixels } : {}),
    opacity: options.opacity ?? 1,
    order: options.order ?? 0,
  }
}

function planContext(
  candidates: readonly Scene3DPlaneCandidate[],
  overrides: Partial<Scene3DContextInput> = {}
): Scene3DContextPlan {
  return planScene3D({ candidates, rasterScale: 1, ...overrides })
}

function ready(result: Scene3DContextPlan) {
  expect(result.status).toBe('ready')
  if (result.status !== 'ready') throw new Error('expected ready plan')
  return result
}

function unsupported(result: Scene3DContextPlan) {
  expect(result.status).toBe('unsupported')
  if (result.status !== 'unsupported') throw new Error('expected unsupported plan')
  return result
}

describe('scene 3d context planner', () => {
  it('orders two separated planes far to near, ignoring DOM order', () => {
    const far = makePlane({
      key: 'far',
      x: 0,
      style: { transform: 'translateZ(-40px)' },
      order: 99,
    })
    const near = makePlane({
      key: 'near',
      x: 200,
      style: { transform: 'translateZ(40px)' },
      order: 0,
    })
    const result = ready(planContext([near, far]))
    expect(result.order).toEqual(['far', 'near'])
    expect(result.planes.map((plane) => plane.key)).toEqual(['far', 'near'])
    expect(result.depthRange).toEqual({ min: -40, max: 40 })
    expect(result.intersections).toBe('none')
    // Each 80x60 plane at rasterScale 1 commits texture + projected pixels.
    expect(result.totalPixels).toBe(2 * (80 * 60 + 80 * 60))
  })

  it('breaks depth ties by zIndex before order', () => {
    const lowZ = makePlane({
      key: 'low-z',
      style: { transform: 'translateZ(10px)' },
      order: 99,
      zIndex: 1,
    })
    const highZ = makePlane({
      key: 'high-z',
      style: { transform: 'translateZ(10px)' },
      order: 0,
      zIndex: 10,
    })
    // Identical projected bounds and depth: distinct zIndex clearly orders
    // the coincident pair, so zIndex (not order) decides paint order.
    const result = ready(planContext([highZ, lowZ]))
    expect(result.order).toEqual(['low-z', 'high-z'])
    expect(result.planes[0]?.zIndex).toBe(1)
  })

  it('breaks depth and zIndex ties by order', () => {
    const second = makePlane({
      key: 'second',
      x: 200,
      style: { transform: 'translateZ(10px)' },
      order: 2,
    })
    const first = makePlane({
      key: 'first',
      x: 0,
      style: { transform: 'translateZ(10px)' },
      order: 1,
    })
    const result = ready(planContext([second, first]))
    expect(result.order).toEqual(['first', 'second'])
  })

  it('marks a backface-hidden plane invisible but keeps the context ready', () => {
    const front = makePlane({ key: 'front', x: 0, style: {}, backfaceVisibility: 'hidden', order: 0 })
    const back = makePlane({
      key: 'back',
      x: 200,
      style: { transform: 'rotateY(180deg)' },
      backfaceVisibility: 'hidden',
      order: 1,
    })
    const result = ready(planContext([front, back]))
    const frontPlan = result.planes.find((plane) => plane.key === 'front')
    const backPlan = result.planes.find((plane) => plane.key === 'back')
    expect(frontPlan?.facing).toBe('front')
    expect(frontPlan?.visible).toBe(true)
    expect(backPlan?.facing).toBe('back')
    expect(backPlan?.visible).toBe(false)
    expect(result.order).toContain('back')
  })

  it('divides depth by perspective w and applies perspective-origin to projected bounds', () => {
    const withPerspective = makePlane({
      key: 'perspective',
      x: 0,
      style: { transform: 'translateZ(100px)' },
      perspectiveContext: { distance: 400, originX: 0, originY: 0 },
      order: 1,
    })
    const plain = makePlane({
      key: 'plain',
      x: 200,
      style: { transform: 'translateZ(120px)' },
      order: 0,
    })
    const result = ready(planContext([plain, withPerspective]))
    // 100 / (1 - 100/400) = 133.33 > 120, so the perspective plane is nearer
    // even though its raw translateZ is smaller and its order is later.
    expect(result.order).toEqual(['plain', 'perspective'])
    const perspectivePlan = result.planes.find((plane) => plane.key === 'perspective')
    expect(perspectivePlan?.depthKey).toBeCloseTo(100 / (1 - 100 / 400), 6)

    const cornerOrigin = ready(
      planContext([
        makePlane({
          key: 'corner',
          style: { transform: 'translateZ(60px) rotateY(18deg)' },
          perspectiveContext: { distance: 400, originX: 0, originY: 0 },
        }),
      ])
    )
    const centerOrigin = ready(
      planContext([
        makePlane({
          key: 'center',
          style: { transform: 'translateZ(60px) rotateY(18deg)' },
          perspectiveContext: { distance: 400, originX: 40, originY: 30 },
        }),
      ])
    )
    const cornerDepth = cornerOrigin.planes[0]?.depthKey ?? Number.NaN
    const centerDepth = centerOrigin.planes[0]?.depthKey ?? Number.NaN
    expect(centerDepth).toBeCloseTo(cornerDepth, 6)
    expect(centerOrigin.planes[0]?.projected.projectedBounds.x).not.toBeCloseTo(
      cornerOrigin.planes[0]?.projected.projectedBounds.x ?? 0,
      1
    )
  })

  it('rejects planes whose projected edges properly intersect', () => {
    const horizontal = makePlane({ key: 'horizontal', x: 0, y: 40, width: 200, height: 20, order: 0 })
    const vertical = makePlane({
      key: 'vertical',
      x: 90,
      y: 0,
      width: 20,
      height: 200,
      style: { transform: 'translateZ(10px)' },
      order: 1,
    })
    const result = unsupported(planContext([horizontal, vertical]))
    expect(result.reason).toBe('intersecting-planes')
    expect(result.key).toBe('vertical')
    expect(result.planeCount).toBe(2)
  })

  it('rejects overlapping planes at near-coincident depth with no clear tie-break', () => {
    const a = makePlane({ key: 'a', style: { transform: 'translateZ(10px)' }, order: 0, zIndex: 0 })
    const b = makePlane({ key: 'b', style: { transform: 'translateZ(10px)' }, order: 0, zIndex: 0 })
    const result = unsupported(planContext([a, b]))
    expect(result.reason).toBe('ambiguous-depth')
    expect(result.key).toBe('b')
  })

  it('rejects duplicate keys', () => {
    const a = makePlane({ key: 'same', x: 0 })
    const b = makePlane({ key: 'same', x: 200 })
    const result = unsupported(planContext([a, b]))
    expect(result.reason).toBe('duplicate-key')
    expect(result.key).toBe('same')
    expect(result.planeCount).toBe(2)
  })

  it('rejects more planes than maxPlanes', () => {
    const planes = [
      makePlane({ key: 'a', x: 0 }),
      makePlane({ key: 'b', x: 200 }),
      makePlane({ key: 'c', x: 400 }),
    ]
    const result = unsupported(planContext(planes, { maxPlanes: 2 }))
    expect(result.reason).toBe('too-many-planes')
    expect(result.planeCount).toBe(3)
  })

  it('enforces the node budget from nodeCount', () => {
    const only = [makePlane({ key: 'only' })]
    expect(unsupported(planContext(only, { nodeCount: 601 })).reason).toBe('node-budget')
    expect(unsupported(planContext(only, { maxNodes: 5, nodeCount: 6 })).reason).toBe('node-budget')
    expect(ready(planContext(only, { nodeCount: 600 })).order).toEqual(['only'])
  })

  it('rejects when the shared pixel sum exceeds maxPixels, beyond per-plane limits', () => {
    const a = makePlane({ key: 'a', x: 0 })
    const b = makePlane({ key: 'b', x: 200 })
    // Each plane alone commits 9600 px (4800 texture + 4800 projected), which
    // fits 15000 per-plane; the shared 19200 total does not.
    const result = unsupported(planContext([a, b], { maxPixels: 15_000 }))
    expect(result.reason).toBe('over-budget')
    expect(result.key).toBe('b')
    expect(ready(planContext([a], { maxPixels: 15_000 })).totalPixels).toBe(9600)
  })

  it('maps singular and near-plane candidates to explicit reasons', () => {
    const good = makePlane({ key: 'singular' })
    const singularTransform = planTransform3D({
      style: { transform: 'scale3d(0, 1, 1)' },
      localBounds: good.localBounds,
    })
    expect(singularTransform.status).toBe('unsupported')
    const singular = unsupported(planContext([{ ...good, transform: singularTransform }]))
    expect(singular.reason).toBe('singular-transform')
    expect(singular.key).toBe('singular')

    const behind = makePlane({ key: 'near', style: { transform: 'translateZ(500px)' } })
    const nearPlane = unsupported(
      planContext([behind], { perspectiveContext: { distance: 100, originX: 0, originY: 0 } })
    )
    expect(nearPlane.reason).toBe('near-plane')
    expect(nearPlane.key).toBe('near')
  })

  it('maps invalid perspective and invalid transform candidates', () => {
    const badPerspective = makePlane({
      key: 'bad-perspective',
      perspectiveContext: { distance: 0, originX: 0, originY: 0 },
    })
    const perspectiveResult = unsupported(planContext([badPerspective]))
    expect(perspectiveResult.reason).toBe('invalid-perspective')
    expect(perspectiveResult.key).toBe('bad-perspective')

    const good = makePlane({ key: 'bad-transform' })
    const badTransform = unsupported(
      planContext([{ ...good, transform: { status: 'unsupported', reason: 'invalid-transform' } }])
    )
    expect(badTransform.reason).toBe('invalid-transform')
    expect(badTransform.key).toBe('bad-transform')
  })

  it('rejects invalid input, opacity, order and raster scale', () => {
    const notArray = planScene3D({ candidates: {} as never, rasterScale: 1 })
    expect(unsupported(notArray).reason).toBe('invalid-input')
    expect(unsupported(notArray).planeCount).toBe(0)

    const badOpacity = { ...makePlane({ key: 'opacity' }), opacity: Number.NaN }
    expect(unsupported(planContext([badOpacity])).reason).toBe('invalid-input')
    expect(unsupported(planContext([badOpacity])).key).toBe('opacity')

    const outOfRangeOpacity = { ...makePlane({ key: 'opacity-high' }), opacity: 1.5 }
    expect(unsupported(planContext([outOfRangeOpacity])).reason).toBe('invalid-input')

    const badOrder = { ...makePlane({ key: 'order' }), order: Number.POSITIVE_INFINITY }
    expect(unsupported(planContext([badOrder])).reason).toBe('invalid-input')
    expect(unsupported(planContext([badOrder])).key).toBe('order')

    const badZIndex = { ...makePlane({ key: 'zindex' }), zIndex: Number.NaN }
    expect(unsupported(planContext([badZIndex])).reason).toBe('invalid-input')

    expect(unsupported(planContext([makePlane({ key: 'scale' })], { rasterScale: 0 })).reason).toBe(
      'invalid-input'
    )
    expect(unsupported(planScene3D(null as never)).reason).toBe('invalid-input')
  })

  it('accepts a missing root and an empty candidate list', () => {
    const withoutRoot = ready(planContext([makePlane({ key: 'solo' })]))
    expect(withoutRoot.order).toEqual(['solo'])

    const empty = ready(planContext([]))
    expect(empty.planes).toEqual([])
    expect(empty.order).toEqual([])
    expect(empty.depthRange).toEqual({ min: 0, max: 0 })
    expect(empty.totalPixels).toBe(0)
  })

  it('does not mutate the input candidates, clips or transform matrix', () => {
    const clips = [{ rect: { x: 0, y: 0, width: 40, height: 30 }, space: 'document' as const, radius: 4 }]
    const near = makePlane({
      key: 'near',
      x: 200,
      style: { transform: 'translateZ(20px)' },
      order: 0,
      clips,
      hasMask: true,
    })
    const far = makePlane({ key: 'far', x: 0, style: { transform: 'translateZ(-20px)' }, order: 1 })
    const candidates = [near, far]
    const matrixBefore = [...(near.transform.status === 'ready' ? near.transform.matrix : [])]
    const input: Scene3DContextInput = { candidates, rasterScale: 1 }

    const result = ready(planScene3D(input))

    expect(candidates.map((candidate) => candidate.key)).toEqual(['near', 'far'])
    expect(result.order).toEqual(['far', 'near'])
    expect(near.transform.status).toBe('ready')
    if (near.transform.status === 'ready') expect([...near.transform.matrix]).toEqual(matrixBefore)
    expect(near.clips).toBe(clips)
    const nearPlan = result.planes.find((plane) => plane.key === 'near')
    expect(nearPlan?.clips).toEqual(clips)
    expect(nearPlan?.clips).not.toBe(clips)
    expect(nearPlan?.hasMask).toBe(true)
    expect(far.clips).toBeUndefined()
    expect(result.planes.find((plane) => plane.key === 'far')?.clips).toEqual([])
  })
})
