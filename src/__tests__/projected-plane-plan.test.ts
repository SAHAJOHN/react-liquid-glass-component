import { describe, expect, it } from 'vitest'
import {
  applyMat3,
  scalingMat4,
  translationMat4,
  invertMat3,
  planeFacingForPolygons,
  projectedBoundsFromPolygons,
} from '../scene/matrix4'
import {
  planProjectedPlane,
  planProjectedPlaneFragment,
  translateProjectedPlanePlan,
  type ProjectedPlanePlan,
} from '../scene/projected-plane-plan'
import { planTransform3D, type Transform3DStyleInput } from '../scene/transform3d'
import type { SceneRect } from '../scene/types'

const bounds: SceneRect = { x: 100, y: 50, width: 80, height: 60 }
const localBounds: SceneRect = { x: 0, y: 0, width: 80, height: 60 }

function transform(style: Transform3DStyleInput, rect: SceneRect = localBounds) {
  const plan = planTransform3D({ style, localBounds: rect })
  if (plan.status !== 'ready') throw new Error(`unexpected transform ${plan.reason}`)
  return plan
}

function plan(
  style: Transform3DStyleInput,
  overrides: Partial<Parameters<typeof planProjectedPlane>[0]> = {}
): ProjectedPlanePlan {
  return planProjectedPlane({
    elementBounds: bounds,
    localBounds,
    transform: transform(style),
    rasterScale: 2,
    ...overrides,
  })
}

function ready(result: ProjectedPlanePlan) {
  expect(result.status).toBe('ready')
  if (result.status !== 'ready') throw new Error('expected ready plan')
  return result
}

function unsupportedReason(result: ProjectedPlanePlan) {
  expect(result.status).toBe('unsupported')
  if (result.status !== 'unsupported') throw new Error('expected unsupported plan')
  return result.reason
}

describe('projected plane planner', () => {
  it('projects rotateX, rotateY, rotateZ and translateZ within bounds', () => {
    for (const style of [
      { transform: 'rotateX(20deg)' },
      { transform: 'rotateY(24deg)' },
      { transform: 'rotateZ(18deg)' },
      { transform: 'translateZ(12px)' },
      { transform: 'scale3d(1.2, 0.8, 1)' },
      { transform: 'matrix3d(1,0,0,0,0,0.94,0.342,0,0,-0.342,0.94,0,0,0,20,1)' },
    ]) {
      const result = ready(plan(style))
      expect(result.projectedBounds.width).toBeGreaterThan(0)
      expect(result.projectedBounds.height).toBeGreaterThan(0)
      expect(result.visibleForBackface).toBe(true)
      expect(result.clippedPolygons).toHaveLength(1)
      expect(result.facing).toBe('front')
      expect(result.textureWidth).toBe(160)
      expect(result.textureHeight).toBe(120)
    }
  })

  it('round trips projected corners through the inverse homography', () => {
    const result = ready(plan({ transform: 'perspective(400px) rotateY(24deg)' }))
    const polygon = result.clippedPolygons[0]
    expect(polygon).toBeDefined()
    for (const vertex of polygon?.vertices ?? []) {
      const local = applyMat3(result.inverseHomography, vertex.x, vertex.y)
      expect(local).not.toBeNull()
      if (!local) continue
      expect(local.x).toBeGreaterThanOrEqual(-0.001)
      expect(local.x).toBeLessThanOrEqual(80.001)
      expect(local.y).toBeGreaterThanOrEqual(-0.001)
      expect(local.y).toBeLessThanOrEqual(60.001)
    }
    const inverse = invertMat3(result.homography)
    expect(inverse).toEqual(result.inverseHomography)
  })

  it('composes perspective() and ancestor perspective with perspective-origin', () => {
    const fn = ready(plan({ transform: 'perspective(400px) rotateY(24deg)' }))
    const ancestor = ready(
      plan(
        { transform: 'rotateY(24deg)' },
        { perspectiveContext: { distance: 400, originX: 100, originY: 50 } }
      )
    )
    expect(fn.usedPerspective).toBe(true)
    expect(ancestor.usedPerspective).toBe(true)
    expect(ancestor.projectedBounds.x).not.toBeCloseTo(fn.projectedBounds.x, 1)
    const origin = ready(
      plan(
        { transform: 'translateZ(60px) rotateY(18deg)' },
        { perspectiveContext: { distance: 400, originX: 100, originY: 50 } }
      )
    )
    const centered = ready(
      plan(
        { transform: 'translateZ(60px) rotateY(18deg)' },
        { perspectiveContext: { distance: 400, originX: 140, originY: 80 } }
      )
    )
    expect(origin.projectedBounds.x).not.toBeCloseTo(centered.projectedBounds.x, 1)
  })

  it('projects a 3D transform origin offset', () => {
    const centered = ready(plan({ transform: 'rotateY(30deg)' }))
    const offset = ready(plan({ transform: 'rotateY(30deg)', transformOrigin: '0px 0px 0px' }))
    expect(offset.projectedBounds.x).not.toBeCloseTo(centered.projectedBounds.x, 1)
  })

  it('marks backface hidden planes invisible without dropping a ready plan', () => {
    const hidden = ready(plan({ transform: 'rotateY(180deg)', backfaceVisibility: 'hidden' }))
    expect(hidden.facing).toBe('back')
    expect(hidden.visibleForBackface).toBe(false)
    const visible = ready(plan({ transform: 'rotateY(180deg)' }))
    expect(visible.visibleForBackface).toBe(true)
    const mirrored = ready(plan({ transform: 'scaleX(-1)' }))
    expect(mirrored.facing).toBe('back')
  })

  it('clips near-plane crossing quads into a convex polygon', () => {
    const result = ready(
      plan(
        { transform: 'translateZ(150.003px) rotateY(20deg)', transformOrigin: '0px 0px 0px' },
        {
          elementBounds: { x: 100, y: 50, width: 0.1, height: 0.1 },
          localBounds: { x: 0, y: 0, width: 0.1, height: 0.1 },
          rasterScale: 1,
          perspectiveContext: { distance: 150, originX: 100, originY: 50 },
        }
      )
    )
    const polygon = result.clippedPolygons[0]
    expect(polygon?.vertices.length).toBeGreaterThanOrEqual(3)
    expect(result.facing).toBe(planeFacingForPolygons(result.clippedPolygons))
    const aabb = projectedBoundsFromPolygons(result.clippedPolygons)
    expect(aabb).toEqual(result.projectedBounds)
  })

  it('rejects singular, malformed, invalid perspective and near-plane failures', () => {
    expect(
      unsupportedReason(
        planProjectedPlane({
          elementBounds: bounds,
          localBounds,
          transform: {
            status: 'unsupported',
            reason: 'singular-transform',
          },
          rasterScale: 1,
        })
      )
    ).toBe('invalid-transform')
    const good = transform({ transform: 'rotateY(20deg)' })
    expect(
      unsupportedReason(
        planProjectedPlane({
          elementBounds: bounds,
          localBounds,
          transform: { ...good, matrix: scalingMat4(0, 1, 1) ?? good.matrix },
          rasterScale: 1,
        })
      )
    ).toBe('singular-transform')
    expect(unsupportedReason(plan({ transform: 'rotateY(20deg)' }, { rasterScale: 0 }))).toBe(
      'invalid-input'
    )
    expect(
      unsupportedReason(
        plan(
          { transform: 'rotateY(20deg)' },
          { perspectiveContext: { distance: 0, originX: 0, originY: 0 } }
        )
      )
    ).toBe('invalid-perspective')
    expect(
      unsupportedReason(
        plan(
          { transform: 'translateZ(500px)' },
          { perspectiveContext: { distance: 100, originX: 0, originY: 0 } }
        )
      )
    ).toBe('near-plane')
    expect(
      unsupportedReason(
        planProjectedPlane({
          elementBounds: { ...bounds, width: -1 },
          localBounds,
          transform: transform({ transform: 'rotateY(20deg)' }),
          rasterScale: 1,
        })
      )
    ).toBe('invalid-bounds')
  })

  it('rejects over-budget textures and projected AABBs', () => {
    expect(unsupportedReason(plan({ transform: 'scale3d(80, 80, 1)' }))).toBe('over-budget')
    expect(unsupportedReason(plan({ transform: 'rotateY(20deg)' }, { maxPixels: 1000 }))).toBe(
      'over-budget'
    )
    expect(
      unsupportedReason(plan({ transform: 'rotateY(20deg)' }, { extraTargetPixels: 2_000_000 }))
    ).toBe('over-budget')
    expect(unsupportedReason(plan({ transform: 'rotateY(20deg)' }, { maxTextureSize: 64 }))).toBe(
      'over-budget'
    )
  })

  it('clips near-plane crossing polygons to the bounded destination rect', () => {
    const style = { transform: 'perspective(20px) rotateY(60deg)' }
    const context = {}
    expect(unsupportedReason(plan(style, context))).toBe('over-budget')
    const clipRect = { x: 20, y: -20, width: 260, height: 220 }
    const result = ready(plan(style, { ...context, clipRect }))
    expect(result.nearClipped).toBe(true)
    expect(result.projectedBounds.x).toBeGreaterThanOrEqual(clipRect.x - 1e-6)
    expect(result.projectedBounds.y).toBeGreaterThanOrEqual(clipRect.y - 1e-6)
    expect(result.projectedBounds.x + result.projectedBounds.width).toBeLessThanOrEqual(
      clipRect.x + clipRect.width + 1e-6
    )
    expect(result.projectedBounds.y + result.projectedBounds.height).toBeLessThanOrEqual(
      clipRect.y + clipRect.height + 1e-6
    )
    expect(result.budgets.projectedPixels).toBeLessThanOrEqual(2_000_000)
    expect(result.clippedPolygons[0]?.vertices.length).toBeGreaterThanOrEqual(3)
  })

  it('applies a preserved 3D parent matrix before perspective', () => {
    const base = ready(plan({ transform: 'rotateY(20deg)' }))
    const parentMatrix = translationMat4(25, -15, 0)
    expect(parentMatrix).not.toBeNull()
    const parented = ready(
      plan({ transform: 'rotateY(20deg)' }, { parentMatrix: parentMatrix ?? [] })
    )
    expect(parented.projectedBounds.x).toBeCloseTo(base.projectedBounds.x + 25, 6)
    expect(parented.projectedBounds.y).toBeCloseTo(base.projectedBounds.y - 15, 6)
    expect(
      unsupportedReason(plan({ transform: 'rotateY(20deg)' }, { parentMatrix: [1, 2, 3] }))
    ).toBe('invalid-input')
  })

  it('rejects invalid clip rects', () => {
    expect(
      unsupportedReason(
        plan({ transform: 'rotateY(20deg)' }, { clipRect: { x: 0, y: 0, width: -1, height: 10 } })
      )
    ).toBe('invalid-input')
  })

  it('translates a ready plan for scroll rebasing', () => {
    const original = ready(plan({ transform: 'rotateY(24deg)' }))
    const shifted = translateProjectedPlanePlan(original, 30, -20)
    expect(shifted).not.toBeNull()
    if (!shifted) return
    expect(shifted.projectedBounds.x).toBeCloseTo(original.projectedBounds.x + 30, 6)
    expect(shifted.projectedBounds.y).toBeCloseTo(original.projectedBounds.y - 20, 6)
    expect(shifted.sourceRect.x).toBe(original.sourceRect.x + 30)
    expect(shifted.textureWidth).toBe(original.textureWidth)
    const before = original.inverseHomography
    const after = shifted.inverseHomography
    expect(after).not.toEqual(before)
    expect(translateProjectedPlanePlan(original, Number.NaN, 0)).toBeNull()
  })
})


describe('projected plane local polygons and fragments', () => {
  it('projects an explicit convex local polygon list', () => {
    const triangle = [
      { x: 0, y: 0 },
      { x: 80, y: 0 },
      { x: 0, y: 60 },
    ]
    const result = ready(plan({ transform: 'rotateY(20deg)' }, { localPolygons: [triangle] }))
    expect(result.clippedPolygons).toHaveLength(1)
    expect(result.clippedPolygons[0]?.vertices.length).toBeGreaterThanOrEqual(3)
    const rect = ready(plan({ transform: 'rotateY(20deg)' }))
    expect(rect.projectedBounds.width).toBeGreaterThan(result.projectedBounds.width - 0.001)
    expect(result.localBounds).toEqual(localBounds)
    expect(result.sourceRect).toEqual(bounds)
  })

  it('rejects invalid local polygon lists', () => {
    expect(
      unsupportedReason(plan({ transform: 'rotateY(20deg)' }, { localPolygons: [] }))
    ).toBe('invalid-input')
    expect(
      unsupportedReason(
        plan(
          { transform: 'rotateY(20deg)' },
          { localPolygons: [[{ x: 0, y: 0 }, { x: 10, y: 0 }]] }
        )
      )
    ).toBe('invalid-input')
    expect(
      unsupportedReason(
        plan(
          { transform: 'rotateY(20deg)' },
          {
            localPolygons: [
              [
                { x: 0, y: 0 },
                { x: 200, y: 0 },
                { x: 0, y: 20 },
              ],
            ],
          }
        )
      )
    ).toBe('invalid-bounds')
    expect(
      unsupportedReason(
        plan(
          { transform: 'rotateY(20deg)' },
          {
            localPolygons: [
              [
                { x: 0, y: 0 },
                { x: 10, y: 0 },
                { x: 20, y: 0 },
              ],
            ],
          }
        )
      )
    ).toBe('invalid-bounds')
  })

  it('replans a local fragment with the source texture and matrix', () => {
    const source = ready(plan({ transform: 'perspective(400px) rotateY(20deg)' }))
    const polygon = [
      { x: 0, y: 0 },
      { x: 40, y: 0 },
      { x: 40, y: 60 },
      { x: 0, y: 60 },
    ]
    const fragment = planProjectedPlaneFragment(source, polygon)
    expect(fragment.status).toBe('ready')
    if (fragment.status !== 'ready') return
    expect(fragment.matrix).toEqual(source.matrix)
    expect(fragment.inverseHomography).toEqual(source.inverseHomography)
    expect(fragment.sourceRect).toEqual(source.sourceRect)
    expect(fragment.localBounds).toEqual(source.localBounds)
    expect(fragment.textureWidth).toBe(source.textureWidth)
    expect(fragment.textureHeight).toBe(source.textureHeight)
    expect(fragment.clippedPolygons).toHaveLength(1)
    expect(fragment.budgets.projectedPixels).toBeLessThanOrEqual(source.budgets.projectedPixels)
    expect(fragment.facing).toBe(source.facing)
  })

  it('fails closed for invalid, near-plane and over-budget fragments', () => {
    const source = ready(plan({ transform: 'rotateY(20deg)' }))
    expect(planProjectedPlaneFragment(null as never, [{ x: 0, y: 0 }]).status).toBe('unsupported')
    expect(
      planProjectedPlaneFragment(source, [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
      ]).status
    ).toBe('unsupported')
    expect(
      planProjectedPlaneFragment(source, [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 0, y: 20 },
      ]).status
    ).toBe('unsupported')
    const overBudget = planProjectedPlaneFragment(
      source,
      [
        { x: 0, y: 0 },
        { x: 80, y: 0 },
        { x: 0, y: 60 },
      ],
      { maxPixels: 1 }
    )
    expect(overBudget.status).toBe('unsupported')
    if (overBudget.status === 'unsupported') expect(overBudget.reason).toBe('over-budget')
    const near = plan({ transform: 'perspective(100px) translateZ(96px)' })
    if (near.status === 'ready') {
      const nearFragment = planProjectedPlaneFragment(near, [
        { x: 0, y: 0 },
        { x: 80, y: 0 },
        { x: 0, y: 60 },
      ])
      expect(nearFragment.status).toBe('unsupported')
    }
  })
})
