import { describe, it, expect, vi } from 'vitest'
import { GLASS_STUDIO_DEFAULTS } from '../studio-props'
import { planWebGpuScene, studioSourceBounds } from '../scene/webgpu-plan'
import { paintTile } from '../scene/webgpu-renderer'
import type { GlassScene, SceneFrame, SceneItem, SceneRect } from '../scene/types'
import type { WebGpuStudioGlass } from '../scene/webgpu-studio'

const frame: SceneFrame = {
  width: 390,
  height: 844,
  pixelRatio: 1,
  devicePixelRatio: 3,
  scrollX: 0,
  scrollY: 500,
}
const rect = { x: 10, y: 24, width: 370, height: 64 }
const lens: WebGpuStudioGlass = {
  kind: 'glass',
  rect,
  space: 'viewport',
  opacity: 1,
  radius: 32,
  displacement: [0, 0, 0],
  blur: 3,
  saturation: 1,
  tint: [0, 0, 0, 0],
  studio: {
    ...GLASS_STUDIO_DEFAULTS,
    shapeRoundness: 2,
    refFactor: 1.4,
    refDistance: 0.05,
    refDispersion: 7,
    blurRadius: 3,
    shadowFactor: 0,
  },
}
const canvas = document.createElement('canvas')
const image = {
  kind: 'media',
  source: canvas,
  fit: 'fill',
  rect: { ...rect, y: 524 },
  space: 'document',
  opacity: 1,
  radius: 0,
  position: [0.5, 0.5],
} satisfies SceneItem
const sprite = {
  kind: 'sprite',
  space: 'viewport',
  opacity: 1,
  rect,
  bitmap: document.createElement('canvas'),
} satisfies SceneItem
function scene(items: SceneItem[]): GlassScene {
  return { background: [0.3, 0.2, 0.1, 1], items, samplingRegion: rect }
}
function plan(...items: SceneItem[]) {
  return planWebGpuScene(scene(items), frame, frame.width, frame.height)
}

describe('WebGPU paint plan', () => {
  it('preserves the draw order and full mask, even for multiple uses of one canvas', () => {
    const mask = { bitmap: document.createElement('canvas'), rect, space: 'viewport' as const }
    const group = {
      kind: 'opacity-group',
      items: [sprite, image],
      rect,
      space: 'viewport',
      opacity: 0.4,
      mask,
    } satisfies SceneItem
    const result = plan(image, group, lens)
    expect(result?.paints).toEqual([image, group])
    expect(result?.sources.size).toBe(1)
    expect(result?.sources.get(canvas)).toBeNull()
    expect(result?.bitmaps).toEqual(
      new Map([
        [mask.bitmap, undefined],
        [sprite.bitmap, undefined],
      ])
    )
    expect(plan(image, lens)?.sources.get(canvas)).toEqual(rect)
  })
  it('admits a static interlude only when all paints remain supported', () => {
    expect(plan(sprite, lens)?.sources.size).toBe(0)
    expect(plan(lens, sprite)).toBeNull()
    expect(plan(image, lens, lens)).toBeNull()
    expect(plan(image)).toBeNull()
    expect(plan({ ...image, fit: 'cover' }, lens)).toBeNull()
    expect(plan({ ...image, source: document.createElement('video') }, lens)).toBeNull()
    expect(plan({ ...sprite, kind: 'backdrop', radius: 0, sigma: 4 }, image, lens)).toBeNull()
    expect(plan({ ...image, kind: 'opacity-group', items: [lens] }, lens)).toBeNull()
    expect(plan(image, { ...lens, studio: { ...lens.studio, shadowFactor: 1 } })).toBeNull()
    expect(plan(image, { ...lens, clip: { rect, space: 'viewport', radius: 8 } })).toBeNull()
    expect(plan(image, { ...lens, nativeLayer: canvas })).toBeNull()
    expect(plan(...Array.from({ length: 257 }, () => sprite), lens)).toBeNull()
  })
  it('admits detached sprites with exact Gaussian bounds and preserves paint order', () => {
    const bitmap = Object.assign(document.createElement('canvas'), { width: 370, height: 64 })
    const blurred = {
      ...sprite,
      bitmap,
      revision: 1,
      rect: { x: -4, y: 10, width: 398, height: 92 },
      blur: { kind: 'gaussian', sigma: 4, sourceRect: rect, rasterScale: 1 },
    } satisfies SceneItem
    const result = plan(image, blurred, sprite, lens)
    expect(result?.paints).toEqual([image, blurred, sprite])
    expect(result?.blurs?.get(bitmap)?.plan).toMatchObject({
      textureWidth: 398,
      textureHeight: 92,
      insetPixelsX: 14,
      insetPixelsY: 14,
    })
    const other = { ...blurred, bitmap: bitmap.cloneNode() as HTMLCanvasElement }
    expect(plan(image, blurred, other, lens)?.blurs?.size).toBe(2)
    expect(plan(image, blurred, blurred, lens)).toBeNull()
    expect(plan(image, { ...blurred, revision: -1 }, lens)).toBeNull()
    expect(plan(image, { ...blurred, rect: { ...blurred.rect, width: 397 } }, lens)).toBeNull()
    expect(plan(image, { ...sprite, bitmap }, blurred, lens)).toBeNull()
    expect(plan({ ...image, source: bitmap }, blurred, lens)).toBeNull()
    expect(plan(image, { ...sprite, kind: 'opacity-group', items: [blurred] }, lens)).toBeNull()
    document.body.append(bitmap)
    expect(plan(image, blurred, lens)).toBeNull()
    bitmap.remove()
  })

  it('limits the combined padded sprite storage and includes all filter passes', () => {
    const paint = () =>
      ({
        ...sprite,
        bitmap: Object.assign(document.createElement('canvas'), { width: 700, height: 580 }),
        rect: { x: -14, y: -14, width: 728, height: 608 },
        blur: {
          kind: 'gaussian',
          sigma: 4,
          sourceRect: { x: 0, y: 0, width: 700, height: 580 },
          rasterScale: 1,
        },
      }) satisfies SceneItem
    expect(plan(image, paint(), lens)?.blurs?.size).toBe(1)
    expect(plan(image, paint(), paint(), paint(), lens)).toBeNull()
    expect(plan(image, paint(), ...Array.from({ length: 253 }, () => sprite), lens)).toBeNull()
  })

  it('leaves inconsistent Gaussian geometry and nested effects to the full compositor', () => {
    const blurred = {
      ...sprite,
      blur: { kind: 'gaussian', sigma: 4, sourceRect: rect, rasterScale: 1 },
    } satisfies SceneItem
    expect(plan(image, blurred, lens)).toBeNull()
    expect(plan(image, { ...sprite, kind: 'opacity-group', items: [blurred] }, lens)).toBeNull()
    const group = { ...sprite, sourceRect: rect, rasterScale: 1, items: [sprite] }
    expect(plan(image, { ...group, kind: 'clip-group' }, lens)).toBeNull()
    expect(plan(image, { ...group, kind: 'filtered-group', sigma: 2 }, lens)).toBeNull()
  })
  it('keeps live canvas acceleration until the expanded filter edge reaches the lens', () => {
    const sourceRect = { x: 50, y: 760, width: 90, height: 50 }
    const group = {
      kind: 'filtered-group',
      space: 'document',
      opacity: 1,
      sigma: 4,
      rasterScale: 1,
      sourceRect,
      rect: { x: 36, y: 746, width: 118, height: 78 },
      items: [{ ...sprite, space: 'document', rect: sourceRect }],
    } satisfies SceneItem
    const live = { ...image, rect: { x: 0, y: 0, width: 390, height: 1800 } }
    const current = (scrollY: number) =>
      planWebGpuScene(scene([live, group, lens]), { ...frame, scrollY }, frame.width, frame.height)
    expect(current(603)?.paints).toEqual([live])
    expect(current(604)).toBeNull()
    expect(current(610)).toBeNull()
    expect(current(603)?.sources.has(canvas)).toBe(true)
    expect(plan(live, { ...group, rect: sourceRect }, lens)).toBeNull()
  })
  it('rejects invalid revisions and conflicting uses of a mutable canvas', () => {
    const updated = { ...sprite, revision: 1 }
    expect(plan(image, updated, updated, lens)).not.toBeNull()
    expect(plan(image, updated, { ...updated, revision: 2 }, lens)).toBeNull()
    expect(plan(image, { ...updated, revision: -1 }, lens)).toBeNull()
    expect(plan(image, updated, sprite, lens)).toBeNull()
    const mask = { bitmap: sprite.bitmap, rect, space: 'viewport' as const }
    expect(plan({ ...image, kind: 'opacity-group', items: [updated], mask }, lens)).toBeNull()
  })
  it('keeps samples at the far edge and culls only beyond the inward refraction and blur bound', () => {
    const region = studioSourceBounds(lens, frame, 1)!
    expect(region.y + region.height).toBeCloseTo(141.8255, 3)
    const at = (y: number) => ({ ...image, rect: { ...rect, y: y + frame.scrollY } })
    const child = at(143)
    const group = {
      kind: 'opacity-group',
      items: [child, sprite],
      rect,
      space: 'viewport',
      opacity: 0.4,
    } satisfies SceneItem
    expect(plan(group, lens)?.paints).toEqual([{ ...group, items: [sprite] }])
    expect(plan(at(141), lens)?.sources.has(canvas)).toBe(true)
    expect(plan(at(143), lens)?.sources.size).toBe(0)
    expect(
      plan(at(143), { ...lens, studio: { ...lens.studio, blurRadius: 9 } })?.sources.has(canvas)
    ).toBe(true)
    expect(plan(at(143), { ...lens, studio: { ...lens.studio, refDispersion: 51 } })).toBeNull()
  })
  it('requires valid current-frame proof before dropping any paint', () => {
    expect(planWebGpuScene(scene([image, lens]), frame, frame.width - 1, frame.height)).toBeNull()
    expect(
      planWebGpuScene(
        { ...scene([image, lens]), background: [0, 0, 0, 0] },
        frame,
        frame.width,
        frame.height
      )
    ).toBeNull()
    expect(
      planWebGpuScene(
        { ...scene([image, lens]), samplingRegions: [rect, { ...rect, y: 700 }] },
        frame,
        frame.width,
        frame.height
      )
    ).toBeNull()
    const source = vi.spyOn(canvas, 'getContext')
    try {
      expect(plan(image, lens)).toBeTruthy()
      expect(source).not.toHaveBeenCalled()
    } finally {
      source.mockRestore()
    }
  })
  it('fits a rounded target allocation to the original backing grid at every edge', () => {
    const regions: SceneRect[] = [
      { x: 8, y: 3, width: 150, height: 70 },
      { x: 1470, y: 1010, width: 319, height: 108 },
      { x: 0, y: 0, width: 1789, height: 1118 },
    ]
    for (const r of regions) {
      const t = paintTile(r, 1789, 1118)
      expect(t.x).toBeGreaterThanOrEqual(0)
      expect(t.y).toBeGreaterThanOrEqual(0)
      expect(t.x).toBeLessThanOrEqual(r.x)
      expect(t.y).toBeLessThanOrEqual(r.y)
      expect(t.x + t.width).toBeLessThanOrEqual(1789)
      expect(t.y + t.height).toBeLessThanOrEqual(1118)
      expect(t.x + t.width).toBeGreaterThanOrEqual(r.x + r.width)
      expect(t.y + t.height).toBeGreaterThanOrEqual(r.y + r.height)
    }
  })
})
