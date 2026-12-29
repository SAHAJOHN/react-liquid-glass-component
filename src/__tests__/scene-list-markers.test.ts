import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createListMarkerCanvas,
  paintListMarker,
  planListMarker,
  type ListMarkerStyle,
} from '../scene/list-markers'

function contextFixture() {
  const context = {
    beginPath: vi.fn(),
    ellipse: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
    fillText: vi.fn(),
    scale: vi.fn(),
    translate: vi.fn(),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    font: '',
    textAlign: '',
    textBaseline: '',
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D
  )
  return context
}

function styleFixture(overrides: ListMarkerStyle = {}): ListMarkerStyle {
  return {
    listStyleType: 'disc',
    listStyleImage: 'none',
    listStylePosition: 'outside',
    color: 'rgb(255, 0, 0)',
    fontSize: '16px',
    fontFamily: 'Arial, sans-serif',
    ...overrides,
  }
}

afterEach(() => vi.restoreAllMocks())

describe('list marker plan', () => {
  it.each(['disc', 'circle', 'square', 'decimal'] as const)('plans a %s marker', (kind) => {
    const plan = planListMarker(styleFixture({ listStyleType: kind }), {
      rect: { x: 10, y: 20, width: 20, height: 10 },
      index: 3,
    })
    expect(plan.status).toBe('ready')
    expect(plan.kind).toBe(kind)
    expect(plan.rect).toEqual({ x: 10, y: 20, width: 20, height: 10 })
    expect(plan.color).toBe('rgb(255, 0, 0)')
    expect(plan.text).toBe(kind === 'decimal' ? '3.' : '')
  })

  it('falls back to getPropertyValue when direct fields are empty', () => {
    const style: ListMarkerStyle = {
      listStyleType: '',
      color: '',
      fontSize: '',
      getPropertyValue: (name) => {
        const values: Record<string, string> = {
          'list-style-type': 'square',
          color: 'rgb(1, 2, 3)',
          'font-size': '12px',
        }
        return values[name] ?? ''
      },
    }
    const plan = planListMarker(style)
    expect(plan).toMatchObject({ status: 'ready', kind: 'square', color: 'rgb(1, 2, 3)', fontSize: 12 })
    expect(plan.rect).toEqual({ x: 0, y: 0, width: 12, height: 12 })
  })

  it('uses a deterministic default decimal rect and allows negative values', () => {
    const plan = planListMarker(styleFixture({ listStyleType: 'decimal', fontSize: '20px' }), {
      value: -2,
    })
    expect(plan.text).toBe('-2.')
    expect(plan.rect).toEqual({ x: 0, y: 0, width: 36, height: 20 })
  })

  it('reports none for a missing list style', () => {
    const plan = planListMarker(styleFixture({ listStyleType: 'none' }))
    expect(plan.status).toBe('none')
    const context = contextFixture()
    expect(paintListMarker(context as unknown as CanvasRenderingContext2D, plan)).toBe(false)
    expect(context.fill).not.toHaveBeenCalled()
    expect(context.fillText).not.toHaveBeenCalled()
  })

  it.each([
    ['decimal-leading-zero', {}],
    ['lower-alpha', {}],
    ['upper-roman', {}],
    ['custom-style', {}],
    ['"bullet"', {}],
    ["'1.'", {}],
    ['counter(custom)', {}],
    ['symbols(cyclic "x")', {}],
    ['url(marker.png)', {}],
  ])('rejects unsupported list style %s', (type) => {
    const plan = planListMarker(styleFixture({ listStyleType: type }))
    expect(plan.status).toBe('unsupported')
    expect(plan.kind).toBeNull()
  })

  it('rejects external marker images and custom content', () => {
    expect(
      planListMarker(styleFixture({ listStyleImage: 'url(marker.png)' })).status
    ).toBe('unsupported')
    expect(planListMarker(styleFixture({ content: '"x"' })).status).toBe('unsupported')
    expect(planListMarker(styleFixture({ content: 'counter(list-item)' })).status).toBe(
      'unsupported'
    )
    expect(
      planListMarker(styleFixture({ content: 'url(marker.png)' })).status
    ).toBe('unsupported')
  })

  it.each([1.5, Number.NaN, 2_000_000])('rejects decimal value %s', (index) => {
    const plan = planListMarker(styleFixture({ listStyleType: 'decimal' }), { index })
    expect(plan.status).toBe('unsupported')
  })

  it('rejects invalid geometry, colors and font sizes', () => {
    expect(
      planListMarker(styleFixture(), { rect: { x: 0, y: 0, width: -1, height: 10 } }).status
    ).toBe('unsupported')
    expect(
      planListMarker(styleFixture(), { rect: { x: 0, y: 0, width: 5000, height: 10 } }).status
    ).toBe('unsupported')
    expect(planListMarker(styleFixture({ color: 'var(--c)' })).status).toBe('unsupported')
    expect(planListMarker(styleFixture({ fontSize: '1em' })).status).toBe('unsupported')
    expect(planListMarker(styleFixture({ listStylePosition: 'sideways' })).status).toBe(
      'unsupported'
    )
  })
})

describe('list marker painter', () => {
  it('paints a filled disc centered in the rect', () => {
    const context = contextFixture()
    const plan = planListMarker(styleFixture(), { rect: { x: 10, y: 20, width: 20, height: 10 } })
    expect(paintListMarker(context as unknown as CanvasRenderingContext2D, plan)).toBe(true)
    expect(context.ellipse).toHaveBeenCalledWith(20, 25, 5, 5, 0, 0, Math.PI * 2)
    expect(context.fillStyle).toBe('rgb(255, 0, 0)')
    expect(context.fill).toHaveBeenCalledOnce()
    expect(context.stroke).not.toHaveBeenCalled()
  })

  it('paints a hollow circle with a deterministic stroke width', () => {
    const context = contextFixture()
    const plan = planListMarker(styleFixture({ listStyleType: 'circle' }), {
      rect: { x: 0, y: 0, width: 20, height: 20 },
    })
    expect(paintListMarker(context as unknown as CanvasRenderingContext2D, plan)).toBe(true)
    expect(context.lineWidth).toBe(2.5)
    expect(context.strokeStyle).toBe('rgb(255, 0, 0)')
    expect(context.stroke).toHaveBeenCalledOnce()
    expect(context.fill).not.toHaveBeenCalled()
  })

  it('paints a centered square using the smaller rect side', () => {
    const context = contextFixture()
    const plan = planListMarker(styleFixture({ listStyleType: 'square' }), {
      rect: { x: 10, y: 10, width: 30, height: 10 },
    })
    expect(paintListMarker(context as unknown as CanvasRenderingContext2D, plan)).toBe(true)
    expect(context.fillRect).toHaveBeenCalledWith(20, 10, 10, 10)
  })

  it('paints decimal text centered with the planned font', () => {
    const context = contextFixture()
    const plan = planListMarker(styleFixture({ listStyleType: 'decimal' }), {
      rect: { x: 0, y: 0, width: 40, height: 20 },
      index: 12,
    })
    expect(paintListMarker(context as unknown as CanvasRenderingContext2D, plan)).toBe(true)
    expect(context.font).toBe('16px Arial, sans-serif')
    expect(context.textAlign).toBe('center')
    expect(context.textBaseline).toBe('middle')
    expect(context.fillText).toHaveBeenCalledWith('12.', 20, 10)
  })

  it('creates a scaled sprite canvas translated to the plan origin', () => {
    const context = contextFixture()
    const plan = planListMarker(styleFixture(), { rect: { x: 10, y: 5, width: 20, height: 20 } })
    const canvas = createListMarkerCanvas(plan, 2)
    expect(canvas).toMatchObject({ width: 40, height: 40 })
    expect(context.scale).toHaveBeenCalledWith(2, 2)
    expect(context.translate).toHaveBeenCalledWith(-10, -5)
    expect(context.ellipse).toHaveBeenCalledWith(20, 15, 10, 10, 0, 0, Math.PI * 2)
  })

  it('rejects over-budget sprite canvases without painting', () => {
    const context = contextFixture()
    const plan = planListMarker(styleFixture(), {
      rect: { x: 0, y: 0, width: 3000, height: 600 },
    })
    expect(plan.status).toBe('ready')
    expect(createListMarkerCanvas(plan, 2)).toBeNull()
    expect(context.fill).not.toHaveBeenCalled()
  })
})
