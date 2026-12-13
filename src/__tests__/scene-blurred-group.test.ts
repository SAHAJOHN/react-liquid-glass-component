import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearBlurredGroupCache, composeBlurredGroup } from '../scene/blurred-group'
import { planSpriteBlur } from '../scene/sprite-blur-pass'
import type { SceneClip, SceneItem } from '../scene/types'

function setup() {
  const calls: string[] = []
  const alphas: number[] = []
  let globalAlpha = 1
  const context = {
    save: vi.fn(() => calls.push('save')),
    restore: vi.fn(() => calls.push('restore')),
    beginPath: vi.fn(() => calls.push('path')),
    rect: vi.fn(() => calls.push('rect')),
    roundRect: vi.fn(() => calls.push('roundRect')),
    clip: vi.fn(() => calls.push('clip')),
    drawImage: vi.fn(() => {
      calls.push('sprite')
      alphas.push(globalAlpha)
    }),
    fillRect: vi.fn(() => {
      calls.push('solid')
      alphas.push(globalAlpha)
    }),
    get globalAlpha() {
      return globalAlpha
    },
    set globalAlpha(value: number) {
      globalAlpha = value
    },
    fillStyle: '',
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D
  )
  const ancestor = document.createElement('main')
  const owner = document.createElement('section')
  ancestor.append(owner)
  document.body.append(ancestor)
  const bitmap = document.createElement('canvas')
  bitmap.width = 40
  bitmap.height = 30
  const sprite: SceneItem = {
    kind: 'sprite',
    bitmap,
    space: 'document',
    opacity: 0.4,
    rect: { x: 10, y: 20, width: 40, height: 30 },
  }
  const solid: SceneItem = {
    kind: 'solid',
    color: [1, 0, 0, 0.5],
    radius: 0,
    space: 'document',
    opacity: 0.4,
    rect: { x: 25, y: 25, width: 30, height: 20 },
  }
  const input = {
    owner,
    items: [sprite, solid],
    inheritedOpacity: 0.8,
    groupOpacity: 0.5,
    sigma: 4,
    rasterScale: 2,
    maxTextureSize: 2048,
    validatedInnerClipOwners: new Set<Element>(),
  }
  return { ancestor, owner, bitmap, sprite, solid, input, context, calls, alphas }
}

afterEach(() => {
  vi.restoreAllMocks()
  document.body.replaceChildren()
})

describe('blurred group composition', () => {
  it('preserves paint order, group alpha and a padded source for the GPU blur', () => {
    const { input, calls } = setup()
    const result = composeBlurredGroup(input)
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    expect(calls).toEqual(['sprite', 'solid'])
    expect(result.item.opacity).toBeCloseTo(0.4)
    expect(result.item.blur).toMatchObject({ kind: 'gaussian', sigma: 4, rasterScale: 2 })
    const source = result.item.blur!.sourceRect
    expect(source.x).toBeLessThan(10)
    expect(source.x + source.width).toBeGreaterThan(55)
    expect(result.item.rect.x).toBeLessThan(source.x)
    expect(result.item.rect.width).toBeGreaterThan(source.width)
    expect(result.item.bitmap.width).toBe(source.width * 2)
  })

  it('applies isolated child alpha before blur and the owner alpha once afterwards', () => {
    const { input, sprite, solid, owner, alphas } = setup()
    const clip: SceneClip = {
      owner,
      space: 'document',
      radius: 0,
      rect: { x: 20, y: 20, width: 20, height: 20 },
    }
    const result = composeBlurredGroup({
      ...input,
      validatedInnerClipOwners: new Set([owner]),
      items: [
        { ...sprite, opacity: 0.2, clips: [clip] },
        { ...solid, opacity: 0.1, clips: [clip] },
      ],
    })
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    expect(result.item.opacity).toBeCloseTo(0.4)
    expect(alphas).toEqual([0.5, 0.25, 1])
  })

  it('reuses explicitly immutable source paint across blur and whole-pixel translation', () => {
    const { input, sprite, solid, calls } = setup()
    const immutableRevision = {}
    const first = composeBlurredGroup({ ...input, immutableRevision })
    const painted = calls.length
    const translate = (item: SceneItem): SceneItem => ({
      ...item,
      rect: { ...item.rect, x: item.rect.x + 20, y: item.rect.y - 30 },
    })
    const second = composeBlurredGroup({
      ...input,
      immutableRevision,
      sigma: 2,
      inheritedOpacity: 0.4,
      groupOpacity: 0.5,
      items: [
        { ...translate(sprite), opacity: 0.2 },
        { ...translate(solid), opacity: 0.2 },
      ],
    })
    expect(first.status).toBe('ready')
    expect(second.status).toBe('ready')
    if (first.status !== 'ready' || second.status !== 'ready') return
    expect(second.item.bitmap).toBe(first.item.bitmap)
    expect(second.item.blur?.sigma).toBe(2)
    expect(second.item.opacity).toBeCloseTo(0.2)
    expect(calls).toHaveLength(painted)
  })

  it('does not reuse source unless the caller promises immutable inputs', () => {
    const { input } = setup()
    const first = composeBlurredGroup(input)
    const second = composeBlurredGroup(input)
    expect(first.status).toBe('ready')
    expect(second.status).toBe('ready')
    if (first.status !== 'ready' || second.status !== 'ready') return
    expect(second.item.bitmap).not.toBe(first.item.bitmap)
  })

  it('evicts only the matching compiler revision on disposal', () => {
    const { owner, input } = setup()
    const immutableRevision = {}
    const render = () => {
      const result = composeBlurredGroup({ ...input, immutableRevision })
      if (result.status !== 'ready') throw new Error(`Unexpected ${result.status}`)
      return result.item.bitmap
    }
    const first = render()
    clearBlurredGroupCache(owner, {})
    expect(render()).toBe(first)
    clearBlurredGroupCache(owner, immutableRevision)
    expect(render()).not.toBe(first)
  })

  it('keeps a newer revision when an earlier compiler is disposed', () => {
    const { owner, input } = setup()
    const previousRevision = {}
    const nextRevision = {}
    const render = (immutableRevision: object) => {
      const result = composeBlurredGroup({ ...input, immutableRevision })
      if (result.status !== 'ready') throw new Error(`Unexpected ${result.status}`)
      return result.item.bitmap
    }
    const old = render(previousRevision)
    const next = render(nextRevision)
    expect(next).not.toBe(old)
    clearBlurredGroupCache(owner, previousRevision)
    expect(render(nextRevision)).toBe(next)
  })

  it('invalidates immutable source on geometry, bitmap, child alpha, clip, color and revision changes', () => {
    const { input, sprite, solid, bitmap, owner } = setup()
    if (sprite.kind !== 'sprite' || solid.kind !== 'solid')
      throw new Error('Expected fixture paints')
    const immutableRevision = {}
    const run = (items: SceneItem[], revision: object = immutableRevision) => {
      const result = composeBlurredGroup({
        ...input,
        immutableRevision: revision,
        items,
        validatedInnerClipOwners: new Set([owner]),
      })
      if (result.status !== 'ready') throw new Error(`Unexpected ${result.status}`)
      return result.item.bitmap
    }
    const first = run([sprite, solid])
    const geometry = run([{ ...sprite, rect: { ...sprite.rect, width: 39 } }, solid])
    expect(geometry).not.toBe(first)
    const replacement = document.createElement('canvas')
    replacement.width = bitmap.width
    replacement.height = bitmap.height
    const image = run([{ ...sprite, bitmap: replacement }, solid])
    expect(image).not.toBe(geometry)
    const alpha = run([{ ...sprite, bitmap: replacement, opacity: 0.2 }, solid])
    expect(alpha).not.toBe(image)
    const color = run([
      { ...sprite, bitmap: replacement, opacity: 0.2 },
      { ...solid, color: [0, 0, 1, 1] },
    ])
    expect(color).not.toBe(alpha)
    const clip: SceneClip = {
      owner,
      space: 'document',
      radius: 0,
      rect: { x: 20, y: 20, width: 20, height: 20 },
    }
    const clipped = run([
      { ...sprite, bitmap: replacement, opacity: 0.2, clips: [clip] },
      { ...solid, color: [0, 0, 1, 1] },
    ])
    expect(clipped).not.toBe(color)
    const newRevision = {}
    const changedRevision = run(
      [
        { ...sprite, bitmap: replacement, opacity: 0.2, clips: [clip] },
        { ...solid, color: [0, 0, 1, 1] },
      ],
      newRevision
    )
    expect(changedRevision).not.toBe(clipped)
    replacement.width += 1
    const resizedBitmap = run(
      [
        { ...sprite, bitmap: replacement, opacity: 0.2, clips: [clip] },
        { ...solid, color: [0, 0, 1, 1] },
      ],
      newRevision
    )
    expect(resizedBitmap).not.toBe(changedRevision)
  })

  it('invalidates the group source when a reused sprite canvas advances its revision', () => {
    const { input, sprite, solid } = setup()
    if (sprite.kind !== 'sprite') throw new Error('Expected a sprite')
    const immutableRevision = {}
    const run = (revision: number) => {
      const result = composeBlurredGroup({
        ...input,
        immutableRevision,
        items: [{ ...sprite, revision }, solid],
      })
      if (result.status !== 'ready') throw new Error(`Unexpected ${result.status}`)
      return result.item.bitmap
    }
    const first = run(1)
    expect(run(1)).toBe(first)
    expect(run(2)).not.toBe(first)
  })

  it('keeps a common ancestor clip outside the GPU filter', () => {
    const { input, ancestor, sprite, solid, calls } = setup()
    const clip: SceneClip = {
      owner: ancestor,
      space: 'document',
      radius: 0,
      rect: { x: 0, y: 0, width: 30, height: 30 },
    }
    const result = composeBlurredGroup({
      ...input,
      items: [
        { ...sprite, clips: [clip] },
        { ...solid, clips: [clip] },
      ],
    })
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    expect(result.item.clips).toEqual([clip])
    expect(calls).not.toContain('clip')
  })

  it('clips one paint inside the group before applying blur', () => {
    const { input, owner, sprite, solid, calls } = setup()
    const clip: SceneClip = {
      owner,
      space: 'document',
      radius: 6,
      rect: { x: 10, y: 20, width: 22, height: 30 },
    }
    const result = composeBlurredGroup({
      ...input,
      validatedInnerClipOwners: new Set([owner]),
      items: [{ ...sprite, clips: [clip] }, solid],
    })
    expect(result.status).toBe('ready')
    expect(calls).toEqual([
      'sprite',
      'save',
      'path',
      'roundRect',
      'clip',
      'sprite',
      'restore',
      'solid',
    ])
  })

  it('composites overlapping paints before applying their shared clip once', () => {
    const { input, owner, sprite, solid, calls } = setup()
    const clip: SceneClip = {
      owner,
      space: 'document',
      radius: 0,
      rect: { x: 20, y: 20, width: 20, height: 20 },
    }
    const result = composeBlurredGroup({
      ...input,
      validatedInnerClipOwners: new Set([owner]),
      items: [
        { ...sprite, clips: [clip] },
        { ...solid, clips: [clip] },
      ],
    })
    expect(result.status).toBe('ready')
    expect(calls).toEqual(['sprite', 'solid', 'save', 'path', 'rect', 'clip', 'sprite', 'restore'])
  })

  it('applies nested clipping once per isolated subgroup', () => {
    const { input, owner, sprite, solid, calls } = setup()
    const inner = document.createElement('div')
    owner.append(inner)
    const outerClip: SceneClip = {
      owner,
      space: 'document',
      radius: 0,
      rect: { x: 20, y: 20, width: 20, height: 20 },
    }
    const innerClip: SceneClip = {
      owner: inner,
      space: 'document',
      radius: 4,
      rect: { x: 24, y: 24, width: 10, height: 10 },
    }
    const result = composeBlurredGroup({
      ...input,
      validatedInnerClipOwners: new Set([owner, inner]),
      items: [
        { ...sprite, clips: [outerClip, innerClip] },
        { ...solid, clips: [outerClip, innerClip] },
      ],
    })
    expect(result.status).toBe('ready')
    expect(calls).toEqual([
      'sprite',
      'solid',
      'save',
      'path',
      'roundRect',
      'clip',
      'sprite',
      'restore',
      'save',
      'path',
      'rect',
      'clip',
      'sprite',
      'restore',
    ])
  })

  it('rejects a clip group that reopens after other paint', () => {
    const { input, owner, sprite, solid } = setup()
    const clip: SceneClip = {
      owner,
      space: 'document',
      radius: 0,
      rect: { x: 20, y: 20, width: 20, height: 20 },
    }
    const result = composeBlurredGroup({
      ...input,
      validatedInnerClipOwners: new Set([owner]),
      items: [{ ...sprite, clips: [clip] }, solid, { ...sprite, clips: [clip] }],
    })
    expect(result).toMatchObject({
      status: 'unsupported',
      reason: 'Blurred group has a cross-layer clip stack',
    })
  })

  it('limits the total size of simultaneously nested temporary canvases', () => {
    const { input, owner, sprite } = setup()
    const inner = document.createElement('div')
    const nested = document.createElement('div')
    const deepest = document.createElement('div')
    owner.append(inner)
    inner.append(nested)
    nested.append(deepest)
    const clips: SceneClip[] = [owner, inner, nested, deepest].map((clipOwner) => ({
      owner: clipOwner,
      space: 'document',
      radius: 0,
      rect: { x: 0, y: 0, width: 10, height: 10 },
    }))
    const result = composeBlurredGroup({
      ...input,
      sigma: 1,
      rasterScale: 1,
      validatedInnerClipOwners: new Set([owner, inner, nested, deepest]),
      items: [{ ...sprite, rect: { x: 0, y: 0, width: 800, height: 550 }, clips }],
    })
    expect(result.status).toBe('ready')
    if (result.status !== 'ready' || !result.item.blur) throw new Error('Expected blurred group')
    expect(result.item.blur.rasterScale).toBeLessThan(1)
    expect(result.item.bitmap.width * result.item.bitmap.height * 5).toBeLessThanOrEqual(2_000_000)
  })

  it('reduces only oversized groups and keeps the same CSS blur and paint coverage', () => {
    const { input, sprite } = setup()
    const item = { ...sprite, rect: { x: -132.25, y: -81.75, width: 1800, height: 1100 } }
    const result = composeBlurredGroup({ ...input, items: [item] })
    expect(result.status).toBe('ready')
    if (result.status !== 'ready' || !result.item.blur) throw new Error('Expected blurred group')
    const { sourceRect, rasterScale, sigma } = result.item.blur
    expect(rasterScale).toBeLessThan(input.rasterScale)
    expect(rasterScale).toBeGreaterThanOrEqual(0.25)
    expect(sigma).toBe(input.sigma)
    expect(sourceRect.x).toBeLessThan(item.rect.x)
    expect(sourceRect.y).toBeLessThan(item.rect.y)
    expect(sourceRect.x + sourceRect.width).toBeGreaterThan(item.rect.x + item.rect.width)
    expect(sourceRect.y + sourceRect.height).toBeGreaterThan(item.rect.y + item.rect.height)
    expect(
      planSpriteBlur({
        width: sourceRect.width,
        height: sourceRect.height,
        textureWidth: result.item.bitmap.width,
        textureHeight: result.item.bitmap.height,
        sigma,
        rasterScale,
        maxTextureSize: input.maxTextureSize,
      }).status
    ).toBe('ready')
  })

  it('keeps the native fallback when even the minimum raster scale exceeds the budget', () => {
    const { input, sprite } = setup()
    const result = composeBlurredGroup({
      ...input,
      items: [{ ...sprite, rect: { x: 0, y: 0, width: 50_000, height: 50_000 } }],
    })
    expect(result.status).toBe('unsupported')
  })

  it('does not upscale a caller that already requested a low raster scale', () => {
    const { input } = setup()
    const result = composeBlurredGroup({ ...input, rasterScale: 0.2 })
    expect(result.status).toBe('ready')
    if (result.status !== 'ready' || !result.item.blur) throw new Error('Expected blurred group')
    expect(result.item.blur.rasterScale).toBe(0.2)
  })

  it('invalidates the cached source when the blur requires a lower raster scale', () => {
    const { input, sprite } = setup()
    const immutableRevision = {}
    const items = [{ ...sprite, rect: { x: 0, y: 0, width: 800, height: 500 } }]
    const first = composeBlurredGroup({
      ...input,
      rasterScale: 1,
      sigma: 1,
      items,
      immutableRevision,
    })
    const second = composeBlurredGroup({
      ...input,
      rasterScale: 1,
      sigma: 40,
      items,
      immutableRevision,
    })
    const third = composeBlurredGroup({
      ...input,
      rasterScale: 1,
      sigma: 40,
      items,
      immutableRevision,
    })
    if (first.status !== 'ready' || second.status !== 'ready' || third.status !== 'ready')
      throw new Error('Expected blurred groups')
    expect(first.item.blur?.rasterScale).toBe(1)
    expect(second.item.blur?.rasterScale).toBeLessThan(1)
    expect(second.item.bitmap).not.toBe(first.item.bitmap)
    expect(third.item.bitmap).toBe(second.item.bitmap)
  })

  it('rejects clipping with unproved provenance, invalid alpha and nested filters', () => {
    const { input, owner, sprite, solid } = setup()
    const clip: SceneClip = {
      owner,
      space: 'document',
      radius: 0,
      rect: { x: 10, y: 20, width: 20, height: 20 },
    }
    expect(composeBlurredGroup({ ...input, items: [{ ...sprite, clips: [clip] }] }).status).toBe(
      'unsupported'
    )
    expect(
      composeBlurredGroup({ ...input, items: [sprite, { ...solid, opacity: 0.5 }] }).status
    ).toBe('unsupported')
    if (sprite.kind !== 'sprite') throw new Error('Expected sprite')
    expect(
      composeBlurredGroup({
        ...input,
        items: [
          {
            ...sprite,
            blur: {
              kind: 'gaussian',
              sigma: 1,
              sourceRect: sprite.rect,
              rasterScale: 1,
            },
          },
        ],
      }).status
    ).toBe('unsupported')
  })

  it('rejects protected or native descendants without reading their values', () => {
    const { input, owner } = setup()
    const field = document.createElement('input')
    Object.defineProperty(field, 'value', {
      get: () => {
        throw new Error('private value accessed')
      },
    })
    owner.append(field)
    expect(composeBlurredGroup(input)).toMatchObject({
      status: 'unsupported',
      reason: 'Blurred group contains native or protected content',
    })
  })

  it('fails closed for oversized targets and unsupported clip shape', () => {
    const { input, owner, sprite } = setup()
    expect(composeBlurredGroup({ ...input, maxTextureSize: 16 }).status).toBe('unsupported')
    const clip: SceneClip = {
      owner,
      space: 'document',
      radius: 4,
      roundness: 4,
      rect: { x: 0, y: 0, width: 50, height: 50 },
    }
    expect(
      composeBlurredGroup({
        ...input,
        validatedInnerClipOwners: new Set([owner]),
        items: [{ ...sprite, clips: [clip] }],
      }).status
    ).toBe('unsupported')
  })

  it('keeps fractional DPR target dimensions stable', () => {
    const { input, sprite } = setup()
    const result = composeBlurredGroup({
      ...input,
      rasterScale: 1.3,
      items: [{ ...sprite, rect: { x: 10, y: 20, width: 15.5, height: 15.5 } }],
    })
    expect(result.status).toBe('ready')
    if (result.status !== 'ready' || !result.item.blur) return
    expect(Math.ceil(result.item.blur.sourceRect.width * 1.3)).toBe(result.item.bitmap.width)
  })
})
