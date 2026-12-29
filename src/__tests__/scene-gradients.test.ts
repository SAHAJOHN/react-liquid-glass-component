import { afterEach, describe, expect, it, vi } from 'vitest'
import { backgroundBlendOperation, paintGradient } from '../scene/paint-box'

function gradientContext() {
  const gradients: Array<{ stops: Array<[number, string]> }> = []
  const make = () => {
    const entry = { stops: [] as Array<[number, string]> }
    gradients.push(entry)
    return {
      addColorStop: (offset: number, color: string) => entry.stops.push([offset, color]),
    }
  }
  const context = {
    fillStyle: '',
    globalCompositeOperation: 'source-over',
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    fillRect: vi.fn(),
    createLinearGradient: vi.fn(() => make()),
    createRadialGradient: vi.fn(() => make()),
    createConicGradient: vi.fn(() => make()),
  }
  return { context: context as unknown as CanvasRenderingContext2D, gradients, raw: context }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('gradient painting v2', () => {
  it('creates a conic gradient with CSS from-angle converted to canvas coordinates', () => {
    vi.stubGlobal('CSS', { supports: () => true })
    const { context, gradients, raw } = gradientContext()
    expect(
      paintGradient(
        context,
        'conic-gradient(from 90deg at 25% 75%, red 0deg, blue 90deg)',
        200,
        100
      )
    ).toBe(true)
    expect(raw.createConicGradient).toHaveBeenCalledWith(0, 50, 75)
    expect(gradients[0]?.stops).toEqual([
      [0, 'red'],
      [0.25, 'blue'],
    ])
  })

  it('defaults conic gradients to the top center and percentage stops', () => {
    vi.stubGlobal('CSS', { supports: () => true })
    const { context, gradients, raw } = gradientContext()
    expect(paintGradient(context, 'conic-gradient(red, blue 25%, red 50%)', 200, 100)).toBe(true)
    expect(raw.createConicGradient).toHaveBeenCalledWith(-Math.PI / 2, 100, 50)
    expect(gradients[0]?.stops).toEqual([
      [0, 'red'],
      [0.25, 'blue'],
      [0.5, 'red'],
    ])
  })

  it('repeats linear gradients across the full box', () => {
    vi.stubGlobal('CSS', { supports: () => true })
    const { context, gradients, raw } = gradientContext()
    expect(
      paintGradient(context, 'repeating-linear-gradient(90deg, red 0%, blue 25%)', 100, 100)
    ).toBe(true)
    expect(raw.createLinearGradient).toHaveBeenCalledWith(0, 50, 100, 50)
    const stops = gradients[0]?.stops ?? []
    expect(stops.length).toBeGreaterThan(4)
    expect(stops.some(([offset, color]) => offset === 0 && color === 'red')).toBe(true)
    expect(stops[stops.length - 1]?.[0]).toBe(1)
    expect(stops.some(([offset, color]) => offset === 0.25 && color === 'blue')).toBe(true)
    expect(stops.some(([offset, color]) => offset === 0.5 && color === 'red')).toBe(true)
  })

  it('rejects conic gradients when canvas lacks createConicGradient', () => {
    vi.stubGlobal('CSS', { supports: () => true })
    const { context, raw } = gradientContext()
    ;(raw as { createConicGradient?: unknown }).createConicGradient = undefined
    expect(paintGradient(context, 'conic-gradient(red, blue)', 100, 100)).toBe(false)
  })

  it('maps supported background blend modes and rejects unknown values', () => {
    expect(backgroundBlendOperation('normal')).toBe('source-over')
    expect(backgroundBlendOperation('multiply')).toBe('multiply')
    expect(backgroundBlendOperation('soft-light')).toBe('soft-light')
    expect(backgroundBlendOperation('unknown-mode')).toBeNull()
  })
})
