import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createBorderImageCanvas,
  paintBorderImage,
  parseBorderImage,
} from '../scene/border-image'

function contextFixture() {
  const gradient = { addColorStop: vi.fn() }
  const context = {
    drawImage: vi.fn(),
    scale: vi.fn(),
    translate: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    fillRect: vi.fn(),
    fillStyle: '' as string | CanvasGradient,
    createLinearGradient: vi.fn(() => gradient),
    createRadialGradient: vi.fn(() => gradient),
    createConicGradient: vi.fn(() => gradient),
    getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(4) })),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D
  )
  vi.stubGlobal('CSS', {
    supports: (property: string, value: string) =>
      property === 'color' && !/var\(|calc\(/.test(value),
  })
  return { context, gradient }
}

function image(width: number, height: number) {
  const result = document.createElement('img')
  Object.defineProperty(result, 'naturalWidth', { value: width })
  Object.defineProperty(result, 'naturalHeight', { value: height })
  return result
}

function styleFixture(overrides: Record<string, string> = {}) {
  const values: Record<string, string> = {
    borderTopWidth: '5px',
    borderRightWidth: '5px',
    borderBottomWidth: '5px',
    borderLeftWidth: '5px',
    ...overrides,
  }
  const style = {
    getPropertyValue: vi.fn(() => ''),
    ...values,
  }
  return style as unknown as CSSStyleDeclaration
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('border image plan', () => {
  it('parses url, slice, width, outset and repeat longhands', () => {
    const plan = parseBorderImage(
      styleFixture({
        borderImageSource: 'url(image.png)',
        borderImageSlice: '10 20 30 40',
        borderImageWidth: '5px',
        borderImageOutset: '2px',
        borderImageRepeat: 'stretch',
      })
    )
    expect(plan.status).toBe('ready')
    expect(plan.source).toEqual({ kind: 'url', url: 'image.png' })
    expect(plan.slice).toMatchObject({ top: { value: 10, unit: 'px' }, right: { value: 20, unit: 'px' }, bottom: { value: 30, unit: 'px' }, left: { value: 40, unit: 'px' }, fill: false })
    expect(plan.width.top).toEqual({ kind: 'length', value: 5, unit: 'px' })
    expect(plan.outset.left).toEqual({ kind: 'length', value: 2 })
    expect(plan.repeat).toEqual({ horizontal: 'stretch', vertical: 'stretch' })
  })

  it('reports none when no border image source is present', () => {
    const plan = parseBorderImage(styleFixture({ borderImageSource: 'none' }))
    expect(plan.status).toBe('none')
    const { context } = contextFixture()
    expect(paintBorderImage(context as unknown as CanvasRenderingContext2D, plan, 100, 50)).toBe(false)
    expect(context.drawImage).not.toHaveBeenCalled()
  })

  it('parses a bounded shorthand fallback', () => {
    const plan = parseBorderImage(
      styleFixture({
        borderTopWidth: '0px',
        borderRightWidth: '0px',
        borderBottomWidth: '0px',
        borderLeftWidth: '0px',
        borderImage: 'url(a.png) 20 / 5px / 1px repeat stretch',
      })
    )
    expect(plan.status).toBe('ready')
    expect(plan.slice.top).toEqual({ value: 20, unit: 'px' })
    expect(plan.width.right).toEqual({ kind: 'length', value: 5, unit: 'px' })
    expect(plan.outset.bottom).toEqual({ kind: 'length', value: 1 })
    expect(plan.repeat).toEqual({ horizontal: 'repeat', vertical: 'stretch' })
  })

  it.each([
    ['complex source', { borderImageSource: 'cross-fade(url(a.png), red)' }, 'source'],
    ['multiple sources', { borderImageSource: 'url(a.png), url(b.png)' }, 'source'],
    ['calc slice', { borderImageSlice: 'calc(10px)' }, 'slice'],
    ['negative slice', { borderImageSlice: '-5' }, 'slice'],
    ['var width', { borderImageWidth: 'var(--w)' }, 'width'],
    ['percent outset', { borderImageOutset: '10%' }, 'outset'],
    ['three repeat tokens', { borderImageRepeat: 'stretch repeat stretch' }, 'repeat'],
    ['too many slices', { borderImageSlice: '1 2 3 4 5' }, 'slice'],
  ])('rejects %s without partial paint', (_label, extra, kind) => {
    const plan = parseBorderImage(
      styleFixture({
        borderImageSource: 'url(image.png)',
        borderImageSlice: '10',
        ...extra,
      })
    )
    expect(plan.status).toBe('unsupported')
    expect((plan.reason ?? '').toLowerCase()).toContain(kind)
    const { context } = contextFixture()
    expect(
      paintBorderImage(context as unknown as CanvasRenderingContext2D, plan, 100, 80, new Map([['image.png', image(100, 80)]]))
    ).toBe(false)
    expect(context.drawImage).not.toHaveBeenCalled()
  })
})

  it('plans round and space repeat modes', () => {
    for (const [repeat, expected] of [
      ['round stretch', { horizontal: 'round', vertical: 'stretch' }],
      ['space', { horizontal: 'space', vertical: 'space' }],
      ['round space', { horizontal: 'round', vertical: 'space' }],
    ] as const) {
      const plan = parseBorderImage(
        styleFixture({
          borderImageSource: 'url(image.png)',
          borderImageSlice: '10',
          borderImageRepeat: repeat,
        })
      )
      expect(plan.status).toBe('ready')
      expect(plan.repeat).toEqual(expected)
    }
  })

describe('border image painter', () => {
  it('paints stretched corners and edges with outset expansion', () => {
    const plan = parseBorderImage(
      styleFixture({
        borderImageSource: 'url(image.png)',
        borderImageSlice: '10 20 30 40',
        borderImageWidth: '5px',
        borderImageOutset: '2px',
        borderImageRepeat: 'stretch',
      })
    )
    const { context } = contextFixture()
    const painted = paintBorderImage(
      context as unknown as CanvasRenderingContext2D,
      plan,
      100,
      80,
      new Map([['image.png', image(100, 80)]])
    )
    expect(painted).toBe(true)
    expect(context.drawImage).toHaveBeenCalledTimes(8)
    expect(context.drawImage).toHaveBeenNthCalledWith(1, expect.any(HTMLImageElement), 0, 0, 40, 10, -2, -2, 7, 7)
    expect(context.drawImage).toHaveBeenNthCalledWith(5, expect.any(HTMLImageElement), 40, 0, 40, 10, 5, -2, 90, 7)
  })

  it('tiles round edges to an exact count', () => {
    const plan = parseBorderImage(
      styleFixture({
        borderImageSource: 'url(image.png)',
        borderImageSlice: '10',
        borderImageWidth: '5px',
        borderImageRepeat: 'round stretch',
      })
    )
    expect(plan.status).toBe('ready')
    const { context } = contextFixture()
    expect(
      paintBorderImage(
        context as unknown as CanvasRenderingContext2D,
        plan,
        100,
        80,
        new Map([['image.png', image(100, 80)]])
      )
    ).toBe(true)
    expect(context.drawImage).toHaveBeenCalledTimes(10)
    expect(context.drawImage).toHaveBeenNthCalledWith(5, expect.any(HTMLImageElement), 10, 0, 80, 10, 5, 0, 45, 5)
    expect(context.drawImage).toHaveBeenNthCalledWith(6, expect.any(HTMLImageElement), 10, 0, 80, 10, 50, 0, 45, 5)
  })

  it('tiles space edges with distributed gaps', () => {
    const plan = parseBorderImage(
      styleFixture({
        borderImageSource: 'url(image.png)',
        borderImageSlice: '10',
        borderImageWidth: '5px',
        borderImageRepeat: 'space stretch',
      })
    )
    expect(plan.status).toBe('ready')
    const { context } = contextFixture()
    expect(
      paintBorderImage(
        context as unknown as CanvasRenderingContext2D,
        plan,
        100,
        80,
        new Map([['image.png', image(100, 80)]])
      )
    ).toBe(true)
    expect(context.drawImage).toHaveBeenCalledTimes(10)
    expect(context.drawImage).toHaveBeenNthCalledWith(5, expect.any(HTMLImageElement), 10, 0, 80, 10, 5, 0, 40, 5)
    expect(context.drawImage).toHaveBeenNthCalledWith(6, expect.any(HTMLImageElement), 10, 0, 80, 10, 55, 0, 40, 5)
  })

  it('paints the center only with fill and resolves multipliers and percents', () => {
    const plan = parseBorderImage(
      styleFixture({
        borderImageSource: 'url(image.png)',
        borderImageSlice: '10% fill',
        borderImageWidth: '2',
        borderImageOutset: '0',
        borderImageRepeat: 'stretch',
      })
    )
    expect(plan.status).toBe('ready')
    expect(plan.slice.fill).toBe(true)
    const { context } = contextFixture()
    expect(
      paintBorderImage(
        context as unknown as CanvasRenderingContext2D,
        plan,
        100,
        80,
        new Map([['image.png', image(100, 80)]])
      )
    ).toBe(true)
    expect(context.drawImage).toHaveBeenCalledTimes(9)
    expect(context.drawImage).toHaveBeenNthCalledWith(1, expect.any(HTMLImageElement), 0, 0, 10, 8, 0, 0, 10, 10)
  })

  it('scales slices proportionally when they exceed the source', () => {
    const plan = parseBorderImage(
      styleFixture({
        borderImageSource: 'url(image.png)',
        borderImageSlice: '80',
        borderImageWidth: '5px',
      })
    )
    const { context } = contextFixture()
    expect(
      paintBorderImage(
        context as unknown as CanvasRenderingContext2D,
        plan,
        100,
        80,
        new Map([['image.png', image(100, 80)]])
      )
    ).toBe(true)
    expect(context.drawImage).toHaveBeenNthCalledWith(1, expect.any(HTMLImageElement), 0, 0, 50, 40, 0, 0, 5, 5)
  })

  it('tiles repeat edges from a rasterized gradient source', () => {
    const plan = parseBorderImage(
      styleFixture({
        borderImageSource: 'linear-gradient(red, blue)',
        borderImageSlice: '25%',
        borderImageWidth: 'auto',
        borderImageOutset: '0px',
        borderImageRepeat: 'repeat stretch',
      })
    )
    expect(plan.status).toBe('ready')
    const { context } = contextFixture()
    expect(paintBorderImage(context as unknown as CanvasRenderingContext2D, plan, 100, 50)).toBe(true)
    expect(context.createLinearGradient).toHaveBeenCalled()
    expect(context.drawImage.mock.calls.length).toBeGreaterThan(8)
  })

  it('paints nothing when the source image is unavailable', () => {
    const plan = parseBorderImage(
      styleFixture({ borderImageSource: 'url(missing.png)', borderImageSlice: '10' })
    )
    const { context } = contextFixture()
    expect(paintBorderImage(context as unknown as CanvasRenderingContext2D, plan, 100, 80)).toBe(false)
    expect(context.drawImage).not.toHaveBeenCalled()
  })

  it('paints nothing for zero slices or widths exceeding the box', () => {
    const { context } = contextFixture()
    const zero = parseBorderImage(
      styleFixture({ borderImageSource: 'url(image.png)', borderImageSlice: '0', borderImageWidth: '5px' })
    )
    expect(
      paintBorderImage(
        context as unknown as CanvasRenderingContext2D,
        zero,
        100,
        80,
        new Map([['image.png', image(100, 80)]])
      )
    ).toBe(false)
    const wide = parseBorderImage(
      styleFixture({ borderImageSource: 'url(image.png)', borderImageSlice: '10', borderImageWidth: '60px' })
    )
    expect(
      paintBorderImage(
        context as unknown as CanvasRenderingContext2D,
        wide,
        100,
        80,
        new Map([['image.png', image(100, 80)]])
      )
    ).toBe(false)
    expect(context.drawImage).not.toHaveBeenCalled()
  })

  it('rejects repeat tiling above the tile budget without partial paint', () => {
    const plan = parseBorderImage(
      styleFixture({
        borderImageSource: 'url(image.png)',
        borderImageSlice: '49',
        borderImageWidth: '1px',
        borderImageRepeat: 'repeat',
      })
    )
    const { context } = contextFixture()
    expect(
      paintBorderImage(
        context as unknown as CanvasRenderingContext2D,
        plan,
        1000,
        1000,
        new Map([['image.png', image(100, 100)]])
      )
    ).toBe(false)
    expect(context.drawImage).not.toHaveBeenCalled()
  })

  it('creates an outset-expanded canvas at the requested ratio', () => {
    const plan = parseBorderImage(
      styleFixture({
        borderImageSource: 'url(image.png)',
        borderImageSlice: '10',
        borderImageWidth: '5px',
        borderImageOutset: '2px',
      })
    )
    const { context } = contextFixture()
    const canvas = createBorderImageCanvas(
      plan,
      100,
      50,
      2,
      new Map([['image.png', image(100, 80)]])
    )
    expect(canvas).toMatchObject({ width: 208, height: 108 })
    expect(context.scale).toHaveBeenCalledWith(2, 2)
    expect(context.translate).toHaveBeenCalledWith(2, 2)
    expect(context.getImageData).toHaveBeenCalled()
  })

  it.each([
    [3000, 1000, 1],
    [4097, 10, 1],
    [3000, 20, 2],
  ])('rejects an over-budget canvas %sx%s at ratio %s before allocation', (width, height, ratio) => {
    const plan = parseBorderImage(
      styleFixture({ borderImageSource: 'url(image.png)', borderImageSlice: '10', borderImageWidth: '5px' })
    )
    const { context } = contextFixture()
    expect(
      createBorderImageCanvas(plan, width, height, ratio, new Map([['image.png', image(100, 80)]]))
    ).toBeNull()
    expect(context.drawImage).not.toHaveBeenCalled()
  })
})
