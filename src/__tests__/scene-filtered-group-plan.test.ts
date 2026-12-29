import { describe, expect, it } from 'vitest'
import { planFilteredGroup } from '../scene/filtered-group-plan'
import { planSpriteBlur } from '../scene/sprite-blur-pass'
import type { SceneItem } from '../scene/types'

function inputs() {
  const bitmap = document.createElement('canvas')
  bitmap.width = 40
  bitmap.height = 20
  const sprite: SceneItem = {
    kind: 'sprite',
    bitmap,
    rect: { x: 10, y: 20, width: 40, height: 20 },
    space: 'document',
    opacity: 0.4,
    blur: {
      kind: 'gaussian',
      sigma: 2,
      sourceRect: { x: 17, y: 27, width: 26, height: 6 },
      rasterScale: 1,
    },
  }
  const items: SceneItem[] = [sprite]
  return {
    items,
    sigma: 4,
    rasterScale: 1,
    opacity: 0.7,
    space: 'document' as const,
    maxTextureSize: 2048,
  }
}

describe('nested filtered group plan', () => {
  it('keeps ordered child blur and opacity and includes both halos', () => {
    const input = inputs()
    const result = planFilteredGroup(input)
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    expect(result.item.items).toHaveLength(1)
    expect(result.item.items[0]).toMatchObject({ kind: 'sprite', opacity: 0.4, blur: { sigma: 2 } })
    expect(result.item.sourceRect.x).toBeLessThan(10)
    expect(result.item.sourceRect.width).toBeGreaterThan(40)
    expect(result.item.rect.x).toBeLessThan(result.item.sourceRect.x)
    expect(result.item.opacity).toBe(0.7)
  })

  it('preserves ancestor clips after filtering and removes non-cutting internal clips', () => {
    const input = inputs()
    const clip = {
      rect: { x: -100, y: -100, width: 300, height: 300 },
      space: 'document' as const,
      radius: 0,
    }
    input.items[0]!.clips = [clip]
    const result = planFilteredGroup({ ...input, clips: [clip] })
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    expect(result.item.clips).toEqual([clip])
    expect(result.item.items[0]?.clips).toBeUndefined()
  })

  it('retains fallback for a clip that cuts the source or an unsupported item', () => {
    const input = inputs()
    input.items[0]!.clips = [
      { rect: { x: 20, y: 20, width: 20, height: 20 }, space: 'document', radius: 0 },
    ]
    expect(planFilteredGroup(input)).toEqual({ status: 'unsupported' })
    expect(
      planFilteredGroup({
        ...inputs(),
        items: [
          {
            kind: 'media',
            source: document.createElement('canvas'),
            fit: 'fill',
            position: [0.5, 0.5],
            rect: { x: 0, y: 0, width: 10, height: 10 },
            space: 'document',
            opacity: 1,
            radius: 0,
          },
        ],
      })
    ).toEqual({ status: 'unsupported' })
  })

  it('preserves backdrop paint in order for isolated GPU sampling', () => {
    const input = inputs()
    const mask = document.createElement('canvas')
    mask.width = 1
    mask.height = 1
    input.items.push({
      kind: 'backdrop',
      bitmap: mask,
      rect: { x: 15, y: 25, width: 20, height: 10 },
      space: 'document',
      opacity: 1,
      sigma: 2,
      radius: 0,
    })
    const result = planFilteredGroup(input)
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    expect(result.item.items.map((item) => item.kind)).toEqual(['sprite', 'backdrop'])
  })

  it('preserves valid ordered backdrop operations and rejects invalid ones', () => {
    const input = inputs()
    const mask = document.createElement('canvas')
    mask.width = 1
    mask.height = 1
    const backdrop: SceneItem = {
      kind: 'backdrop',
      bitmap: mask,
      rect: { x: 15, y: 25, width: 20, height: 10 },
      space: 'document',
      opacity: 1,
      sigma: 2,
      radius: 0,
      filterOps: [
        { kind: 'sepia', amount: 0.5 },
        { kind: 'hue-rotate', amount: 45 },
      ],
    }
    input.items.push(backdrop)
    const result = planFilteredGroup(input)
    expect(result.status).toBe('ready')
    if (result.status === 'ready')
      expect(result.item.items[1]).toMatchObject({
        kind: 'backdrop',
        filterOps: [
          { kind: 'sepia', amount: 0.5 },
          { kind: 'hue-rotate', amount: 45 },
        ],
      })
    input.items[1] = { ...backdrop, filterOps: [{ kind: 'contrast', amount: 5 }] }
    expect(planFilteredGroup(input)).toEqual({ status: 'unsupported' })
  })

  it('rejects nonfinite clip geometry before treating it as non-cutting', () => {
    const input = inputs()
    input.items[0]!.clips = [
      { rect: { x: 0, y: 0, width: 100, height: 100 }, space: 'document', radius: NaN },
    ]
    expect(planFilteredGroup(input)).toEqual({ status: 'unsupported' })
  })

  it('reduces scale for a source wider than the maximum texture', () => {
    const input = inputs()
    input.items = [
      {
        kind: 'solid',
        rect: { x: 10, y: 20, width: 3000, height: 20 },
        space: 'document',
        opacity: 1,
        radius: 0,
        color: [1, 1, 1, 1],
      },
    ]
    const result = planFilteredGroup(input)
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    expect(result.item.rasterScale).toBeLessThan(input.rasterScale)
    expect(Math.ceil(result.item.sourceRect.width * result.item.rasterScale)).toBeLessThanOrEqual(
      input.maxTextureSize
    )
    expect(result.item.sigma).toBe(input.sigma)
  })

  it('reduces scale when the blur halo exceeds the maximum target texture', () => {
    const input = inputs()
    const solid: SceneItem = {
      kind: 'solid',
      rect: { x: 0, y: 0, width: 2000, height: 100 },
      space: 'document',
      opacity: 1,
      radius: 0,
      color: [1, 1, 1, 1],
    }
    const options = { ...input, items: [solid], sigma: 20 }
    expect(
      planSpriteBlur({
        width: 2002,
        height: 102,
        textureWidth: 2002,
        textureHeight: 102,
        sigma: 20,
        rasterScale: 1,
        maxTextureSize: options.maxTextureSize,
      })
    ).toEqual({ status: 'unsupported', reason: 'Sprite blur target exceeds safe size' })
    const result = planFilteredGroup(options)
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    expect(result.item.rasterScale).toBeLessThan(1)
    expect(result.item.sigma).toBe(20)
    expect(result.item.items).toEqual([solid])
  })

  it('retains fallback if the group cannot fit at the minimum scale', () => {
    const input = inputs()
    input.items = [
      {
        kind: 'solid',
        rect: { x: 10, y: 20, width: 10_000, height: 20 },
        space: 'document',
        opacity: 1,
        radius: 0,
        color: [1, 1, 1, 1],
      },
    ]
    expect(planFilteredGroup(input)).toEqual({ status: 'unsupported' })
  })

  it('isolates an overlapping clipped subtree once after child blur and before owner blur', () => {
    const input = inputs()
    const owner = document.createElement('div')
    const clip = {
      owner,
      rect: { x: 20, y: 20, width: 20, height: 20 },
      space: 'document' as const,
      radius: 6,
    }
    const sprite = { ...input.items[0]!, clips: [clip] }
    if (sprite.kind !== 'sprite') throw new Error('Expected blurred sprite')
    sprite.bitmap.width = 26
    sprite.bitmap.height = 6
    const solid: SceneItem = {
      kind: 'solid',
      rect: { x: 12, y: 24, width: 40, height: 12 },
      space: 'document',
      opacity: 0.5,
      radius: 0,
      color: [1, 0, 0, 1],
      clips: [clip],
    }
    const result = planFilteredGroup({
      ...input,
      owner,
      validatedInnerClipOwners: new Set([owner]),
      items: [sprite, solid],
    })
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    const group = result.item.items[0]
    expect(group).toMatchObject({ kind: 'filtered-group', opacity: 1, sigma: 0, clips: [clip] })
    if (!group || group.kind !== 'filtered-group') throw new Error('Expected clip group')
    expect(group.items.map((item) => item.kind)).toEqual(['sprite', 'solid'])
    expect(group.items[0]).toMatchObject({ opacity: 0.4, blur: { sigma: 2 } })
    expect(group.items[0]?.clips).toBeUndefined()
    expect(group.sourceRect.x).toBeLessThan(sprite.rect.x)
    expect(group.sourceRect.x + group.sourceRect.width).toBeGreaterThan(
      sprite.rect.x + sprite.rect.width
    )
    expect(result.item.sourceRect.x).toBeLessThan(group.rect.x)
  })

  it('rejects unproved and reopened cut clips', () => {
    const input = inputs()
    const owner = document.createElement('div')
    const clip = {
      owner,
      rect: { x: 20, y: 20, width: 20, height: 20 },
      space: 'document' as const,
      radius: 0,
    }
    const clipped = { ...input.items[0]!, clips: [clip] }
    expect(planFilteredGroup({ ...input, owner, items: [clipped] })).toEqual({
      status: 'unsupported',
    })
    expect(
      planFilteredGroup({
        ...input,
        owner,
        validatedInnerClipOwners: new Set([owner]),
        items: [clipped, input.items[0]!, clipped],
      })
    ).toEqual({ status: 'unsupported' })
  })

  it('preserves backdrop sibling order in a single proven cutting clip group', () => {
    const input = inputs()
    const owner = document.createElement('div')
    const clip = {
      owner,
      rect: { x: 20, y: 20, width: 20, height: 20 },
      space: 'document' as const,
      radius: 6,
    }
    const mask = document.createElement('canvas')
    mask.width = mask.height = 1
    const prior: SceneItem = {
      kind: 'solid',
      rect: { x: 10, y: 15, width: 50, height: 35 },
      space: 'document',
      opacity: 1,
      radius: 0,
      color: [1, 0, 0, 1],
    }
    const inside: SceneItem = {
      kind: 'solid',
      rect: { x: 15, y: 15, width: 35, height: 30 },
      space: 'document',
      opacity: 0.6,
      radius: 0,
      color: [0, 0, 1, 1],
      clips: [clip],
    }
    const backdrop: SceneItem = {
      kind: 'backdrop',
      bitmap: mask,
      rect: { x: 15, y: 15, width: 35, height: 30 },
      space: 'document',
      opacity: 0.8,
      sigma: 2,
      radius: 0,
      clips: [clip],
    }
    const result = planFilteredGroup({
      ...input,
      owner,
      validatedInnerClipOwners: new Set([owner]),
      items: [prior, inside, backdrop],
    })
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    expect(result.item.items.map((item) => item.kind)).toEqual(['solid', 'clip-group'])
    const group = result.item.items[1]
    if (!group || group.kind !== 'clip-group') throw new Error('Expected clip group')
    expect(group.opacity).toBe(1)
    expect(group.rect).toEqual(group.sourceRect)
    expect(group.clips).toEqual([clip])
    expect(group.items.map((item) => item.kind)).toEqual(['solid', 'backdrop'])
    expect(group.items[1]).toMatchObject({ opacity: 0.8, sigma: 2 })
  })

  it('keeps non-cutting siblings inside a clip group that cuts other paints', () => {
    const input = inputs()
    const owner = document.createElement('div')
    const clip = {
      owner,
      rect: { x: 20, y: 20, width: 100, height: 100 },
      space: 'document' as const,
      radius: 8,
    }
    const mask = document.createElement('canvas')
    mask.width = mask.height = 1
    const solid = (rect: { x: number; y: number; width: number; height: number }): SceneItem => ({
      kind: 'solid',
      rect,
      space: 'document',
      opacity: 1,
      radius: 0,
      color: [1, 0, 0, 1],
      clips: [clip],
    })
    const backdrop: SceneItem = {
      kind: 'backdrop',
      bitmap: mask,
      rect: { x: 10, y: 10, width: 30, height: 30 },
      space: 'document',
      opacity: 1,
      sigma: 2,
      radius: 0,
      clips: [clip],
    }
    const first = solid({ x: 10, y: 10, width: 30, height: 30 })
    const fullyInside = solid({ x: 50, y: 50, width: 20, height: 20 })
    const last = solid({ x: 110, y: 20, width: 30, height: 30 })
    const result = planFilteredGroup({
      ...input,
      owner,
      validatedInnerClipOwners: new Set([owner]),
      items: [first, backdrop, fullyInside, last],
    })
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    expect(result.item.items).toHaveLength(1)
    const group = result.item.items[0]
    if (!group || group.kind !== 'clip-group') throw new Error('Expected one clip group')
    expect(group.items.map((item) => item.kind)).toEqual(['solid', 'backdrop', 'solid', 'solid'])
    expect(group.items[2]?.rect).toEqual(fullyInside.rect)
  })

  it('rejects mismatched geometry for a retained clip owner', () => {
    const input = inputs()
    const owner = document.createElement('div')
    const clip = {
      owner,
      rect: { x: 20, y: 20, width: 100, height: 100 },
      space: 'document' as const,
      radius: 8,
    }
    const first: SceneItem = {
      kind: 'solid',
      rect: { x: 10, y: 10, width: 30, height: 30 },
      space: 'document',
      opacity: 1,
      radius: 0,
      color: [1, 0, 0, 1],
      clips: [clip],
    }
    const second: SceneItem = {
      kind: 'solid',
      rect: { x: 50, y: 50, width: 20, height: 20 },
      space: 'document',
      opacity: 1,
      radius: 0,
      color: [1, 0, 0, 1],
      clips: [{ ...clip, rect: { ...clip.rect, width: 120 } }],
    }
    expect(
      planFilteredGroup({
        ...input,
        owner,
        validatedInnerClipOwners: new Set([owner]),
        items: [first, second],
      })
    ).toEqual({ status: 'unsupported' })
  })

  it('bounds a huge raw image to the clip and complete protruding backdrop boxes', () => {
    const input = inputs()
    const owner = document.createElement('div')
    const clip = {
      owner,
      rect: { x: 20, y: 20, width: 350, height: 230 },
      space: 'document' as const,
      radius: 20,
    }
    const bitmap = document.createElement('canvas')
    bitmap.width = 460
    bitmap.height = 825
    const mask = document.createElement('canvas')
    mask.width = mask.height = 1
    const prior: SceneItem = {
      kind: 'solid',
      rect: clip.rect,
      space: 'document',
      opacity: 1,
      radius: 0,
      color: [1, 1, 1, 1],
    }
    const image: SceneItem = {
      kind: 'sprite',
      bitmap,
      rect: { x: -62, y: -229, width: 460, height: 825 },
      space: 'document',
      opacity: 1,
      clips: [clip],
    }
    const top: SceneItem = {
      kind: 'backdrop',
      bitmap: mask,
      rect: { x: 20, y: 17, width: 350, height: 25 },
      space: 'document',
      opacity: 1,
      sigma: 2,
      radius: 0,
      clips: [clip],
    }
    const bottom: SceneItem = {
      kind: 'backdrop',
      bitmap: mask,
      rect: { x: 20, y: 245, width: 350, height: 28 },
      space: 'document',
      opacity: 1,
      sigma: 2,
      radius: 0,
      clips: [clip],
    }
    const result = planFilteredGroup({
      ...input,
      owner,
      validatedInnerClipOwners: new Set([owner]),
      items: [prior, image, top, bottom],
    })
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    const group = result.item.items.find((item) => item.kind === 'clip-group')
    if (!group || group.kind !== 'clip-group') throw new Error('Expected clip group')
    expect(group.sourceRect.width).toBeLessThan(360)
    expect(group.sourceRect.height).toBeLessThan(270)
    expect(group.sourceRect.y).toBeLessThan(top.rect.y)
    expect(group.sourceRect.y + group.sourceRect.height).toBeGreaterThan(
      bottom.rect.y + bottom.rect.height
    )
    expect(group.items[0]?.rect).toEqual(image.rect)
    expect(group.items.map((item) => item.kind)).toEqual(['sprite', 'backdrop', 'backdrop'])
  })

  it('accepts one direct clipped backdrop but rejects a duplicated ancestor clip', () => {
    const input = inputs()
    const owner = document.createElement('div')
    const clip = {
      owner,
      rect: { x: 20, y: 20, width: 20, height: 20 },
      space: 'document' as const,
      radius: 0,
    }
    const bitmap = document.createElement('canvas')
    bitmap.width = bitmap.height = 1
    const backdrop: SceneItem = {
      kind: 'backdrop',
      bitmap,
      rect: { x: 10, y: 20, width: 40, height: 20 },
      space: 'document',
      opacity: 1,
      sigma: 2,
      radius: 0,
      clips: [clip],
    }
    const opts = { ...input, owner, validatedInnerClipOwners: new Set([owner]) }
    const direct = planFilteredGroup({ ...opts, items: [backdrop] })
    expect(direct.status).toBe('ready')
    if (direct.status === 'ready') expect(direct.item.items[0]?.kind).toBe('clip-group')
    const nested: SceneItem = {
      kind: 'filtered-group',
      rect: { x: 10, y: 20, width: 40, height: 20 },
      sourceRect: { x: 10, y: 20, width: 40, height: 20 },
      space: 'document',
      opacity: 1,
      sigma: 0,
      rasterScale: 1,
      items: [backdrop],
      clips: [clip],
    }
    expect(planFilteredGroup({ ...opts, items: [nested] })).toEqual({ status: 'unsupported' })
  })

  it('keeps backdrop within an inner real filter root when that root is clipped', () => {
    const input = inputs()
    const owner = document.createElement('div')
    const clip = {
      owner,
      rect: { x: 20, y: 20, width: 20, height: 20 },
      space: 'document' as const,
      radius: 6,
    }
    const bitmap = document.createElement('canvas')
    bitmap.width = bitmap.height = 1
    const nested: SceneItem = {
      kind: 'filtered-group',
      rect: { x: 10, y: 20, width: 40, height: 20 },
      sourceRect: { x: 10, y: 20, width: 40, height: 20 },
      space: 'document',
      opacity: 0.5,
      sigma: 0,
      rasterScale: 1,
      clips: [clip],
      items: [
        {
          kind: 'backdrop',
          bitmap,
          rect: { x: 12, y: 22, width: 15, height: 10 },
          space: 'document',
          opacity: 1,
          sigma: 2,
          radius: 0,
        },
      ],
    }
    const result = planFilteredGroup({
      ...input,
      owner,
      validatedInnerClipOwners: new Set([owner]),
      items: [nested],
    })
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    const group = result.item.items[0]
    if (!group || group.kind !== 'clip-group') throw new Error('Expected clip group')
    expect(group.items[0]).toMatchObject({ kind: 'filtered-group', opacity: 0.5, sigma: 0 })
    expect(group.sourceRect.x).toBeLessThan(nested.rect.x)
    expect(group.sourceRect.x + group.sourceRect.width).toBeGreaterThan(
      nested.rect.x + nested.rect.width
    )
  })

  it('rejects two independently clipped backdrop groups in one filter tree', () => {
    const input = inputs()
    const owner = document.createElement('div')
    const other = document.createElement('div')
    owner.append(other)
    const mask = document.createElement('canvas')
    mask.width = mask.height = 1
    const clips = [owner, other].map((node) => ({
      owner: node,
      rect: { x: 20, y: 20, width: 20, height: 20 },
      space: 'document' as const,
      radius: 0,
    }))
    const make = (clip: (typeof clips)[number]): SceneItem => ({
      kind: 'backdrop',
      bitmap: mask,
      rect: { x: 10, y: 20, width: 40, height: 20 },
      space: 'document',
      opacity: 1,
      sigma: 2,
      radius: 0,
      clips: [clip],
    })
    const [first, second] = clips
    if (!first || !second) throw new Error('Expected two clips')
    expect(
      planFilteredGroup({
        ...input,
        owner,
        validatedInnerClipOwners: new Set([owner, other]),
        items: [make(first), make(second)],
      })
    ).toEqual({ status: 'unsupported' })
  })

  it('reduces the group scale when backdrop working targets exceed the shared GPU budget', () => {
    const input = inputs()
    const owner = document.createElement('div')
    const clip = {
      owner,
      rect: { x: 100, y: 100, width: 300, height: 300 },
      space: 'document' as const,
      radius: 20,
    }
    const bitmap = document.createElement('canvas')
    bitmap.width = bitmap.height = 1
    const backdrop: SceneItem = {
      kind: 'backdrop',
      bitmap,
      rect: { x: 0, y: 0, width: 550, height: 550 },
      space: 'document',
      opacity: 1,
      sigma: 2,
      radius: 0,
      clips: [clip],
    }
    const options = { ...input, owner, validatedInnerClipOwners: new Set([owner]), items: [backdrop] }
    const result = planFilteredGroup(options)
    expect(result.status).toBe('ready')
    if (result.status !== 'ready') return
    const { item } = result
    expect(item.rasterScale).toBeLessThan(input.rasterScale)
    expect(item.rasterScale).toBeGreaterThanOrEqual(0.25)
    expect(item.sigma).toBe(input.sigma)
    const child = item.items[0]
    if (!child || child.kind !== 'clip-group') throw new Error('Expected clipped backdrop')
    expect(child.rasterScale).toBe(item.rasterScale)
    expect(child.items).toEqual([
      expect.objectContaining({ kind: 'backdrop', bitmap, rect: backdrop.rect, sigma: 2 }),
    ])
    const parentWidth = Math.ceil(item.sourceRect.width * item.rasterScale)
    const parentHeight = Math.ceil(item.sourceRect.height * item.rasterScale)
    const clipWidth = Math.ceil(child.sourceRect.width * child.rasterScale)
    const clipHeight = Math.ceil(child.sourceRect.height * child.rasterScale)
    const blur = planSpriteBlur({
      width: item.sourceRect.width,
      height: item.sourceRect.height,
      textureWidth: parentWidth,
      textureHeight: parentHeight,
      sigma: item.sigma,
      rasterScale: item.rasterScale,
      maxTextureSize: options.maxTextureSize,
    })
    if (blur.status !== 'ready' || blur.kind !== 'blur') throw new Error('Expected blur')
    const budget =
      parentWidth * parentHeight +
      clipWidth * clipHeight * 5 +
      3200 +
      blur.textureWidth * blur.textureHeight * 3 +
      32 +
      bitmap.width * bitmap.height
    expect(budget).toBeLessThanOrEqual(2_000_000)
  })

  it('retains fallback if a backdrop mask alone exceeds the shared GPU budget', () => {
    const input = inputs()
    const owner = document.createElement('div')
    const clip = {
      owner,
      rect: { x: 100, y: 100, width: 300, height: 300 },
      space: 'document' as const,
      radius: 20,
    }
    const bitmap = document.createElement('canvas')
    bitmap.width = bitmap.height = 1500
    const backdrop: SceneItem = {
      kind: 'backdrop',
      bitmap,
      rect: { x: 0, y: 0, width: 550, height: 550 },
      space: 'document',
      opacity: 1,
      sigma: 2,
      radius: 0,
      clips: [clip],
    }
    expect(
      planFilteredGroup({
        ...input,
        owner,
        validatedInnerClipOwners: new Set([owner]),
        items: [backdrop],
      })
    ).toEqual({ status: 'unsupported' })
  })

  it('rejects nested clip groups exceeding renderer depth', () => {
    const input = inputs()
    const owner = document.createElement('div')
    const inner = document.createElement('div')
    owner.append(inner)
    const clips = [owner, inner].map((element) => ({
      owner: element,
      rect: { x: 20, y: 20, width: 20, height: 20 },
      space: 'document' as const,
      radius: 0,
    }))
    const nested: SceneItem = {
      kind: 'filtered-group',
      rect: { x: 10, y: 20, width: 40, height: 20 },
      sourceRect: { x: 10, y: 20, width: 40, height: 20 },
      space: 'document',
      opacity: 1,
      sigma: 0,
      rasterScale: 1,
      items: [input.items[0] as Extract<SceneItem, { kind: 'sprite' }>],
      clips,
    }
    expect(
      planFilteredGroup({
        ...input,
        owner,
        validatedInnerClipOwners: new Set([owner, inner]),
        items: [nested],
      })
    ).toEqual({ status: 'unsupported' })
  })
})
