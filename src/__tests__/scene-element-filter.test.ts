import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  inspectElementFilter,
  paintElementFilter,
  type ElementFilterPlan,
  type SupportedFilterFunction,
} from '../scene/element-filter'

afterEach(() => {
  vi.restoreAllMocks()
  vi.resetModules()
})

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

function manualPlan(overrides: Partial<ElementFilterPlan> = {}): ElementFilterPlan {
  return {
    functions: [{ kind: 'grayscale', amount: 1 }],
    filterString: 'grayscale(1)',
    supportsCanvasFilter: true,
    status: 'ready',
    ...overrides,
  }
}

describe('leaf element filter plans', () => {
  it('normalizes a supported chain into structured functions', () => {
    installCanvasContext(true)
    const plan = inspectElementFilter('brightness(50%) contrast(120%) hue-rotate(90deg)')
    expect(plan.status).toBe('ready')
    expect(plan.supportsCanvasFilter).toBe(true)
    expect(plan.filterString).toBe('brightness(0.5) contrast(1.2) hue-rotate(90deg)')
    expect(plan.functions).toEqual([
      { kind: 'brightness', amount: 0.5 },
      { kind: 'contrast', amount: 1.2 },
      { kind: 'hue-rotate', amount: 90 },
    ])
  })

  it('normalizes hue-rotate units to degrees', () => {
    installCanvasContext(true)
    expect(inspectElementFilter('hue-rotate(0.25turn)').functions).toEqual([
      { kind: 'hue-rotate', amount: 90 },
    ])
    expect(inspectElementFilter('hue-rotate(100grad)').functions).toEqual([
      { kind: 'hue-rotate', amount: 90 },
    ])
    const radians = inspectElementFilter('hue-rotate(3.14159265rad)')
    expect(radians.functions[0]?.amount).toBeCloseTo(180, 2)
    expect(radians.filterString).toBe('hue-rotate(3.14159265rad)')
  })

  it('normalizes the source-in chain', () => {
    installCanvasContext(true)
    const plan = inspectElementFilter('  BRIGHTNESS(0%)   INVERT(100%)  ')
    expect(plan.status).toBe('ready')
    expect(plan.filterString).toBe('brightness(0) invert(1)')
    expect(plan.functions).toEqual([
      { kind: 'brightness', amount: 0 },
      { kind: 'invert', amount: 1 },
    ])
  })

  it.each([
    '',
    'none',
    'blur(4px)',
    'grayscale(1) blur(2px)',
    'brightness(0) invert(1) blur(1px)',
    'drop-shadow(0 0 2px black)',
    'url(#filter)',
    'opacity(0.5)',
    'grayscale(120%)',
    'contrast(-1)',
    'brightness(20)',
    'brightness(NaN)',
    'brightness(Infinity)',
    'hue-rotate(NaNdeg)',
  ])('rejects an unsupported or unbounded chain: %s', (value) => {
    installCanvasContext(true)
    const plan = inspectElementFilter(value)
    expect(plan.status).toBe('unsupported')
    expect(plan.functions).toEqual([])
    expect(plan.filterString).toBe('')
  })

  it('paints a ready chain onto a same-sized leaf raster', () => {
    const { context } = installCanvasContext(true)
    const source = sourceCanvas()
    const plan = inspectElementFilter('contrast(120%) hue-rotate(90deg)')
    expect(plan.status).toBe('ready')
    const output = paintElementFilter(source, plan)
    expect(output).not.toBe(source)
    expect(output?.width).toBe(20)
    expect(output?.height).toBe(12)
    expect(context.drawImage).toHaveBeenCalledWith(source, 0, 0)
    expect(context.filter).toBe('none')
  })

  it('falls back instead of returning unchanged pixels when the canvas filter is inert', async () => {
    vi.resetModules()
    const { context } = installCanvasContext(false)
    const fresh = await import('../scene/element-filter')
    const plan = fresh.inspectElementFilter('grayscale(1)')
    expect(plan.supportsCanvasFilter).toBe(false)
    expect(plan.status).toBe('unsupported')
    expect(plan.functions).toEqual([{ kind: 'grayscale', amount: 1 }])
    expect(plan.filterString).toBe('grayscale(1)')
    context.drawImage.mockClear()
    expect(fresh.paintElementFilter(sourceCanvas(), plan)).toBeNull()
    expect(context.drawImage).not.toHaveBeenCalled()
  })

  it('keeps the source-in chain ready when the canvas filter is inert', async () => {
    vi.resetModules()
    const { context } = installCanvasContext(false)
    const fresh = await import('../scene/element-filter')
    const plan = fresh.inspectElementFilter('brightness(0%) invert(100%)')
    expect(plan.supportsCanvasFilter).toBe(false)
    expect(plan.status).toBe('ready')
    const source = sourceCanvas()
    const output = fresh.paintElementFilter(source, plan)
    expect(output).not.toBeNull()
    expect(context.globalCompositeOperation).toBe('source-in')
    expect(context.fillStyle).toBe('#fff')
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 20, 12)
  })

  const invalidFunctions: unknown[] = [
    [{ kind: 'grayscale', amount: Number.NaN }],
    [{ kind: 'brightness', amount: Number.POSITIVE_INFINITY }],
    [{ kind: 'hue-rotate', amount: Number.NEGATIVE_INFINITY }],
    [{ kind: 'grayscale', amount: 2 }],
    [{ kind: 'sepia', amount: -0.5 }],
    [{ kind: 'brightness', amount: -1 }],
    [{ kind: 'saturate', amount: 11 }],
    [{ kind: 'blur', amount: 1 }],
    [],
  ]

  it.each(invalidFunctions)('rejects invalid plan functions: %o', (functions) => {
    const { context } = installCanvasContext(true)
    const plan = manualPlan({ functions: functions as SupportedFilterFunction[] })
    expect(paintElementFilter(sourceCanvas(), plan)).toBeNull()
    expect(context.drawImage).not.toHaveBeenCalled()
  })

  it('rejects an unsupported plan even when its functions are valid', () => {
    const { context } = installCanvasContext(true)
    expect(paintElementFilter(sourceCanvas(), manualPlan({ status: 'unsupported' }))).toBeNull()
    expect(context.drawImage).not.toHaveBeenCalled()
  })

  it('rejects empty and oversized sources before allocating', () => {
    const { getContext } = installCanvasContext(true)
    for (const [width, height] of [
      [0, 10],
      [10, 0],
      [4097, 10],
      [10, 4097],
      [2000, 1001],
    ])
      expect(paintElementFilter(sourceCanvas(width, height), manualPlan())).toBeNull()
    expect(getContext).not.toHaveBeenCalled()
  })

  it('accepts the exact allocation boundary', () => {
    const { context } = installCanvasContext(true)
    const source = sourceCanvas(2000, 1000)
    const output = paintElementFilter(source, manualPlan())
    expect(output?.width).toBe(2000)
    expect(output?.height).toBe(1000)
    expect(context.drawImage).toHaveBeenCalledWith(source, 0, 0)
  })
})
