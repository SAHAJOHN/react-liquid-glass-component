import { describe, expect, it } from 'vitest'
import { planFilteredGroup } from '../scene/filtered-group-plan'
import type { BackdropOperation } from '../scene/backdrop-filter'
import type { SceneItem } from '../scene/types'

const colorOps: readonly BackdropOperation[] = [
  { kind: 'sepia', amount: 0.5 },
  { kind: 'hue-rotate', amount: 45 },
]

function solid(width = 40, height = 20): SceneItem {
  return {
    kind: 'solid',
    rect: { x: 10, y: 20, width, height },
    space: 'document',
    opacity: 1,
    radius: 0,
    color: [1, 0, 0, 1],
  }
}

function nestedColorGroup(width: number, height: number, sigma = 0): SceneItem {
  return {
    kind: 'filtered-group',
    rect: { x: 10, y: 20, width, height },
    sourceRect: { x: 10, y: 20, width, height },
    space: 'document',
    opacity: 1,
    sigma,
    filterOps: colorOps,
    rasterScale: 1,
    items: [
      {
        kind: 'solid',
        rect: { x: 10, y: 20, width, height },
        space: 'document',
        opacity: 1,
        radius: 0,
        color: [0, 0, 1, 1],
      },
    ],
  }
}

type PlanOverrides = Omit<Partial<Parameters<typeof planFilteredGroup>[0]>, 'filterOps'> & {
  filterOps?: readonly BackdropOperation[] | undefined
}

function base(overrides: PlanOverrides = {}) {
  const { filterOps, ...rest } = overrides
  return {
    items: [solid()],
    sigma: 0,
    ...('filterOps' in overrides ? (filterOps ? { filterOps } : {}) : { filterOps: colorOps }),
    rasterScale: 1,
    opacity: 0.7,
    space: 'document' as const,
    maxTextureSize: 2048,
    ...rest,
  }
}

describe('group filter plan', () => {
  it('plans a color-only group at sigma 0 with no blur halo', () => {
    const result = planFilteredGroup(base())
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    expect(result.item.sigma).toBe(0)
    expect(result.item.filterOps).toBe(colorOps)
    expect(result.item.rect).toEqual(result.item.sourceRect)
    expect(result.item.rect.x).toBe(result.item.sourceRect.x)
    expect(result.item.rect.width).toBe(result.item.sourceRect.width)
  })

  it('keeps legacy blur-only output unchanged when no filterOps are given', () => {
    const result = planFilteredGroup(base({ sigma: 4, filterOps: undefined }))
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    expect(result.item.sigma).toBe(4)
    expect('filterOps' in result.item).toBe(false)
    expect(result.item.rect.x).toBeLessThan(result.item.sourceRect.x)
    expect(result.item.rect.width).toBeGreaterThan(result.item.sourceRect.width)
    expect(result.item.rect.height).toBeGreaterThan(result.item.sourceRect.height)
  })

  it('plans blur plus color with the existing halo and echoes filterOps', () => {
    const result = planFilteredGroup(base({ sigma: 4 }))
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    expect(result.item.sigma).toBe(4)
    expect(result.item.filterOps).toEqual(colorOps)
    expect(result.item.rect.x).toBeLessThan(result.item.sourceRect.x)
    expect(result.item.rect.y).toBeLessThan(result.item.sourceRect.y)
    expect(result.item.rect.width).toBeGreaterThan(result.item.sourceRect.width)
  })

  it.each([
    ['sigma 0 without ops', { sigma: 0, filterOps: undefined }],
    ['sigma 0 with empty ops', { sigma: 0, filterOps: [] }],
    ['sigma above 0 with empty ops', { sigma: 4, filterOps: [] }],
    ['nine ops', { sigma: 0, filterOps: Array.from({ length: 9 }, () => colorOps[0]!) }],
    ['op amount over limit', { sigma: 0, filterOps: [{ kind: 'contrast', amount: 5 }] }],
    ['hue-rotate at 360', { sigma: 4, filterOps: [{ kind: 'hue-rotate', amount: 360 }] }],
    ['unknown kind', { sigma: 0, filterOps: [{ kind: 'blur', amount: 1 }] }],
    ['negative sigma with ops', { sigma: -1, filterOps: colorOps }],
    ['nonfinite sigma with ops', { sigma: Number.NaN, filterOps: colorOps }],
  ])('rejects %s as unsupported', (_label, overrides) => {
    expect(planFilteredGroup(base(overrides as never))).toEqual({ status: 'unsupported' })
  })

  it('reduces scale for a wide color-only group instead of exceeding the texture limit', () => {
    const result = planFilteredGroup(base({ items: [solid(3000, 20)] }))
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    expect(result.item.rasterScale).toBeLessThan(1)
    expect(result.item.sigma).toBe(0)
    expect(result.item.filterOps).toBe(colorOps)
    expect(result.item.rect).toEqual(result.item.sourceRect)
    expect(Math.ceil(result.item.sourceRect.width * result.item.rasterScale)).toBeLessThanOrEqual(
      2048
    )
  })

  it('retains fallback when a color-only group cannot fit at minimum scale', () => {
    expect(planFilteredGroup(base({ items: [solid(100_000, 20)] }))).toEqual({
      status: 'unsupported',
    })
  })

  it('preserves filterOps when capacity retry scales a blur-plus-color group', () => {
    const result = planFilteredGroup(base({ items: [solid(2000, 100)], sigma: 20 }))
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    expect(result.item.rasterScale).toBeLessThan(1)
    expect(result.item.sigma).toBe(20)
    expect(result.item.filterOps).toBe(colorOps)
    expect(result.item.rect.x).toBeLessThan(result.item.sourceRect.x)
  })

  it('accepts a nested color-only group inside the shared pixel budget', () => {
    const result = planFilteredGroup(
      base({ sigma: 2, filterOps: undefined, items: [nestedColorGroup(200, 200)] })
    )
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    expect(result.item.filterOps).toBeUndefined()
    const child = result.item.items[0]
    expect(child).toMatchObject({ kind: 'filtered-group', sigma: 0, filterOps: colorOps })
  })

  it('accepts a nested blur-plus-color group without falsely rejecting its blur kind', () => {
    const result = planFilteredGroup(
      base({ sigma: 2, filterOps: undefined, items: [nestedColorGroup(100, 80, 2)] })
    )
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    expect(result.item.items[0]).toMatchObject({
      kind: 'filtered-group',
      sigma: 2,
      filterOps: colorOps,
    })
  })

  it('rejects a nested color-only group whose targets exceed the shared budget', () => {
    const result = planFilteredGroup(
      base({ sigma: 2, filterOps: undefined, items: [nestedColorGroup(1500, 1500)] })
    )
    expect(result).toEqual({ status: 'unsupported' })
  })

  it('rejects a nested filtered group carrying invalid filterOps', () => {
    const nested = nestedColorGroup(100, 100)
    if (nested.kind !== 'filtered-group') throw new Error('Expected filtered group')
    const invalid: SceneItem = { ...nested, filterOps: [{ kind: 'grayscale', amount: 2 }] }
    expect(planFilteredGroup(base({ sigma: 2, filterOps: undefined, items: [invalid] }))).toEqual({
      status: 'unsupported',
    })
    const empty: SceneItem = { ...nested, filterOps: [] }
    expect(planFilteredGroup(base({ sigma: 2, filterOps: undefined, items: [empty] }))).toEqual({
      status: 'unsupported',
    })
  })
})
