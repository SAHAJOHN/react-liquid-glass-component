import { afterEach, describe, expect, it, vi } from 'vitest'
import { createOpacityGroupPainter } from '../scene/opacity-group'
import type { SceneClip, SceneItem } from '../scene/types'

type Pixel = [number, number, number, number]
const frame = { width: 100, height: 100, pixelRatio: 1, scrollX: 0, scrollY: 0 }

function fixture() {
  const pixels = new WeakMap<HTMLCanvasElement, Pixel>()
  const contexts = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>()
  const drawCalls: Array<{ alpha: number; source: HTMLCanvasElement }> = []
  function getContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
    const previous = contexts.get(canvas)
    if (previous) return previous
    const context = {
      globalAlpha: 1,
      fillStyle: '',
      fillRect: vi.fn(() => {
        const match = /^rgba\(([^)]+)\)$/.exec(context.fillStyle)
        if (!match?.[1]) throw new Error('unexpected fill color')
        const [r = 0, g = 0, b = 0, a = 0] = match[1].split(',').map(Number)
        composite([r / 255, g / 255, b / 255, a * context.globalAlpha])
      }),
      drawImage: vi.fn((source: HTMLCanvasElement) => {
        const pixel = pixels.get(source)
        if (!pixel) throw new Error('missing source pixel')
        drawCalls.push({ alpha: context.globalAlpha, source })
        composite([pixel[0], pixel[1], pixel[2], pixel[3] * context.globalAlpha])
      }),
    }
    function composite(source: Pixel) {
      const destination = pixels.get(canvas) ?? [0, 0, 0, 0]
      const alpha = source[3] + destination[3] * (1 - source[3])
      if (!alpha) {
        pixels.set(canvas, [0, 0, 0, 0])
        return
      }
      pixels.set(canvas, [
        (source[0] * source[3] + destination[0] * destination[3] * (1 - source[3])) / alpha,
        (source[1] * source[3] + destination[1] * destination[3] * (1 - source[3])) / alpha,
        (source[2] * source[3] + destination[2] * destination[3] * (1 - source[3])) / alpha,
        alpha,
      ])
    }
    const result = context as unknown as CanvasRenderingContext2D
    contexts.set(canvas, result)
    return result
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
    this: HTMLCanvasElement
  ) {
    return getContext(this)
  })
  const painter = createOpacityGroupPainter()
  const owner = document.createElement('div')
  const rect = { x: 10, y: 10, width: 10, height: 10 }
  const solid = (color: [number, number, number, number], opacity = 0.2): SceneItem => ({
    kind: 'solid',
    color,
    radius: 0,
    space: 'document',
    opacity,
    rect,
  })
  const input = {
    owner,
    items: [solid([1, 0, 0, 1]), solid([0, 1, 0, 1])],
    inheritedOpacity: 0.4,
    groupOpacity: 0.5,
    focused: false,
    frame,
  }
  return { painter, input, solid, pixels, drawCalls }
}

afterEach(() => vi.restoreAllMocks())

describe('static nested opacity', () => {
  it('composites overlapping paints first and applies inner opacity once', () => {
    const { painter, input, solid, pixels } = fixture()
    const inner = painter.composeNestedStatic(input)
    if (inner.status !== 'ready' || inner.item.kind !== 'sprite')
      throw new Error('expected a static nested sprite')
    expect(inner.item.opacity).toBe(0.4)
    const innerPixel = pixels.get(inner.item.bitmap)
    expect(innerPixel).toEqual([0, 1, 0, 0.5])

    const outer = painter.compose({
      owner: document.createElement('div'),
      items: [solid([0, 0, 1, 1], 0.4), inner.item],
      inheritedOpacity: 1,
      groupOpacity: 0.4,
      frame,
    })
    if (outer.status !== 'ready' || outer.item.kind !== 'sprite')
      throw new Error('expected a static outer sprite')
    expect(outer.item.opacity).toBe(0.4)
    expect(pixels.get(outer.item.bitmap)).toEqual([0, 0.5, 0.5, 1])
    painter.dispose()
  })

  it('reuses a baked bitmap until the inner opacity or source paint changes', () => {
    const { painter, input } = fixture()
    const first = painter.composeNestedStatic(input)
    const same = painter.composeNestedStatic(input)
    if (first.status !== 'ready' || same.status !== 'ready') throw new Error('expected sprites')
    expect(first.item.kind).toBe('sprite')
    expect(same.item.kind).toBe('sprite')
    if (first.item.kind !== 'sprite' || same.item.kind !== 'sprite') return
    expect(same.item.bitmap).toBe(first.item.bitmap)
    const changed = painter.composeNestedStatic({
      ...input,
      groupOpacity: 0.25,
      items: input.items.map((item) => ({ ...item, opacity: 0.1 })),
    })
    if (changed.status !== 'ready' || changed.item.kind !== 'sprite')
      throw new Error('expected sprite')
    expect(changed.item.bitmap).not.toBe(first.item.bitmap)
    painter.dispose()
  })

  it('rejects focused content, live media and mismatched nested opacity', () => {
    const { painter, input } = fixture()
    expect(painter.composeNestedStatic({ ...input, focused: true })).toMatchObject({
      status: 'unsupported',
      reason: 'visible focus',
    })
    const media: SceneItem = {
      kind: 'media',
      source: document.createElement('video'),
      rect: { x: 0, y: 0, width: 10, height: 10 },
      space: 'document',
      opacity: 0.2,
      fit: 'fill',
      position: [0.5, 0.5],
      radius: 0,
    }
    expect(painter.composeNestedStatic({ ...input, items: [media] }).status).toBe('unsupported')
    expect(
      painter.composeNestedStatic({
        ...input,
        items: input.items.map((item) => ({ ...item, opacity: 0.3 })),
      }).status
    ).toBe('unsupported')
    painter.dispose()
  })

  it('rejects bitmap size beyond its bounded nested budget', () => {
    const { painter, input } = fixture()
    const large = input.items.map((item) => ({
      ...item,
      rect: { x: 0, y: 0, width: 900, height: 600 },
    }))
    expect(painter.composeNestedStatic({ ...input, items: large })).toMatchObject({
      status: 'unsupported',
      reason: 'Nested opacity bitmap exceeds safe size',
    })
    painter.dispose()
  })

  it('rejects a GPU group when intersecting nested clips cannot be safely rasterized', () => {
    const { painter, input } = fixture()
    const clipOwner = document.createElement('div')
    const clip: SceneClip = {
      owner: clipOwner,
      space: 'document',
      rect: { x: 12, y: 12, width: 4, height: 4 },
      radius: 0,
    }
    const first = input.items[0]
    const second = input.items[1]
    if (!first || !second) throw new Error('missing fixture paint')
    const result = painter.composeNestedStatic({
      ...input,
      items: [{ ...first, clips: [clip] }, second],
    })
    expect(result.status).toBe('unsupported')
    painter.dispose()
  })
})
