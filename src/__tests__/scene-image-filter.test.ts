import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  inspectImageFilter,
  paintCanvasFilter,
  paintImageFilter,
} from '../scene/image-filter'

afterEach(() => vi.restoreAllMocks())

function installCanvasContext(changesPixels: boolean) {
  const context = {
    filter: 'none',
    globalCompositeOperation: 'source-over',
    fillStyle: '',
    drawImage: vi.fn(),
    fillRect: vi.fn(),
    getImageData: vi.fn(() => ({
      data: changesPixels && context.filter !== 'none' ? [54, 54, 54, 255] : [255, 0, 0, 255],
    })),
  }
  const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D
  )
  return { context, getContext }
}

function sourceCanvas(width = 20, height = 12) {
  const source = document.createElement('canvas')
  source.width = width
  source.height = height
  return source
}

describe('bounded image color filtering', () => {
  it.each([
    'brightness(0) invert(1)',
    '  brightness(0%)   invert(100%)  ',
    'BRIGHTNESS(+0.0) INVERT(1.00)',
  ])('recognizes the supported chain: %s', (value) => {
    expect(inspectImageFilter(value)).toBe('brightness(0) invert(1)')
  })

  it.each([
    'none',
    'brightness(0) invert(1) blur(1px)',
    'brightness(0) invert(1) url(#filter)',
    'brightness(NaN) invert(1)',
    'grayscale(120%)',
    'contrast(-1)',
    'drop-shadow(0 0 2px black)',
    'brightness(20)',
  ])('rejects an unbounded or non-color filter: %s', (value) => {
    expect(inspectImageFilter(value)).toBeNull()
  })

  it('normalizes bounded color filter chains', () => {
    expect(inspectImageFilter('grayscale(100%)')).toBe('grayscale(1)')
    expect(inspectImageFilter('brightness(50%) contrast(120%) hue-rotate(90deg)')).toBe(
      'brightness(0.5) contrast(1.2) hue-rotate(90deg)'
    )
    expect(inspectImageFilter('sepia(0.5) invert(0) saturate(50%)')).toBe(
      'sepia(0.5) invert(0) saturate(0.5)'
    )
  })

  it('filters a same-sized raster without reading its pixels', () => {
    const source = document.createElement('canvas')
    source.width = 20
    source.height = 12
    const drawImage = vi.fn()
    const getImageData = vi.fn(() => {
      throw new Error('origin-tainted')
    })
    const fillRect = vi.fn()
    const context = {
      globalCompositeOperation: 'source-over',
      fillStyle: '',
      drawImage,
      fillRect,
      getImageData,
    }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D
    )

    const output = paintImageFilter(source, 'brightness(0) invert(1)')
    expect(output).not.toBe(source)
    expect(output?.width).toBe(20)
    expect(output?.height).toBe(12)
    expect(context.globalCompositeOperation).toBe('source-in')
    expect(context.fillStyle).toBe('#fff')
    expect(drawImage).toHaveBeenCalledWith(source, 0, 0)
    expect(fillRect).toHaveBeenCalledWith(0, 0, 20, 12)
    expect(getImageData).not.toHaveBeenCalled()
  })

  it('applies a general bounded color filter through canvas filter when available', () => {
    const source = document.createElement('canvas')
    source.width = 20
    source.height = 12
    const drawImage = vi.fn()
    const context = {
      filter: 'none',
      globalCompositeOperation: 'source-over',
      drawImage,
      fillStyle: '',
      fillRect: vi.fn(),
      getImageData: vi.fn(() => ({
        data: context.filter === 'none' ? [255, 0, 0, 255] : [54, 54, 54, 255],
      })),
    }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D
    )
    const output = paintImageFilter(source, 'grayscale(1)')
    expect(output).not.toBeNull()
    expect(drawImage).toHaveBeenCalledWith(source, 0, 0)
    expect(context.filter).toBe('none')
  })

  it('fails closed if compositing is unavailable', () => {
    const source = document.createElement('canvas')
    const drawImage = vi.fn()
    const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    expect(paintImageFilter(source, 'brightness(0) invert(1)')).toBeNull()
    const ignored = {
      drawImage,
      get globalCompositeOperation() {
        return 'source-over'
      },
      set globalCompositeOperation(_value: string) {},
    }
    context.mockReturnValue(ignored as unknown as CanvasRenderingContext2D)
    expect(paintImageFilter(source, 'brightness(0) invert(1)')).toBeNull()
    expect(drawImage).not.toHaveBeenCalled()
  })

  it('rejects empty and oversized input and handles drawing failures', () => {
    const source = document.createElement('canvas')
    const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    source.width = 0
    expect(paintImageFilter(source, 'brightness(0) invert(1)')).toBeNull()
    source.width = 4097
    expect(paintImageFilter(source, 'brightness(0) invert(1)')).toBeNull()
    source.width = 2000
    source.height = 1001
    expect(paintImageFilter(source, 'brightness(0) invert(1)')).toBeNull()
    expect(context).not.toHaveBeenCalled()
    source.width = 10
    source.height = 10
    context.mockReturnValue({
      globalCompositeOperation: 'source-over',
      drawImage: () => {
        throw new Error('draw failed')
      },
    } as unknown as CanvasRenderingContext2D)
    expect(paintImageFilter(source, 'brightness(0) invert(1)')).toBeNull()
  })

  it('paints arbitrary leaf sources through the generic bounded filter', () => {
    const { context } = installCanvasContext(true)
    const source = sourceCanvas()
    const filtered = paintCanvasFilter(source, 'grayscale(100%)')
    expect(filtered).not.toBeNull()
    expect(filtered?.width).toBe(20)
    expect(filtered?.height).toBe(12)
    expect(context.drawImage).toHaveBeenCalledWith(source, 0, 0)
    expect(context.filter).toBe('none')

    const sourceIn = paintCanvasFilter(source, 'BRIGHTNESS(0%) INVERT(100%)')
    expect(sourceIn).not.toBeNull()
    expect(context.globalCompositeOperation).toBe('source-in')
    expect(context.fillStyle).toBe('#fff')
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 20, 12)
  })

  it('rejects unsupported chains through the generic helper without allocating', () => {
    const { context, getContext } = installCanvasContext(true)
    const source = sourceCanvas()
    for (const value of [
      'blur(2px)',
      'drop-shadow(0 0 2px black)',
      'grayscale(2)',
      'brightness(-1)',
      'brightness(20)',
      'none',
      '',
    ])
      expect(paintCanvasFilter(source, value)).toBeNull()
    expect(getContext).not.toHaveBeenCalled()
    expect(context.drawImage).not.toHaveBeenCalled()
  })

  it('accepts the exact allocation boundary', () => {
    const { context } = installCanvasContext(true)
    const source = sourceCanvas(2000, 1000)
    const output = paintCanvasFilter(source, 'grayscale(1)')
    expect(output?.width).toBe(2000)
    expect(output?.height).toBe(1000)
    expect(context.drawImage).toHaveBeenCalledWith(source, 0, 0)
  })

  it('confirms canvas filter support only when pixels change', async () => {
    vi.resetModules()
    installCanvasContext(true)
    const fresh = await import('../scene/image-filter')
    expect(fresh.supportsCanvasFilter()).toBe(true)
  })

  it('reports no canvas filter support when pixels stay unchanged', async () => {
    vi.resetModules()
    const { context } = installCanvasContext(false)
    const fresh = await import('../scene/image-filter')
    expect(fresh.supportsCanvasFilter()).toBe(false)
    const source = sourceCanvas()
    expect(fresh.paintCanvasFilter(source, 'grayscale(1)')).toBeNull()
    expect(fresh.paintImageFilter(source, 'brightness(0) invert(1)')).not.toBeNull()
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 20, 12)
  })
})
