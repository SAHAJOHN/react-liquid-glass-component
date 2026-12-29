import { afterEach, describe, expect, it, vi } from 'vitest'
import { paintBox } from '../scene/paint-box'

type Side = 'Top' | 'Right' | 'Bottom' | 'Left'

function fixture(mutate?: (style: CSSStyleDeclaration) => void) {
  const fills: string[] = []
  const context = {
    scale: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    ellipse: vi.fn(),
    closePath: vi.fn(),
    clip: vi.fn(),
    fillRect: vi.fn(),
    fill: vi.fn(function (this: { fillStyle: string }) {
      fills.push(this.fillStyle)
    }),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    stroke: vi.fn(),
    setLineDash: vi.fn(),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    lineCap: '',
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D
  )
  const style = document.createElement('div').style
  style.backgroundColor = 'transparent'
  style.backgroundImage = 'none'
  style.backgroundClip = 'border-box'
  for (const side of ['Top', 'Right', 'Bottom', 'Left'] as const) {
    style[`border${side}Width` as const] = '0px'
    style[`border${side}Style` as const] = 'none'
    style[`border${side}Color` as const] = 'rgb(0, 0, 0)'
  }
  style.borderTopLeftRadius = '0px'
  style.borderTopRightRadius = '0px'
  style.borderBottomRightRadius = '0px'
  style.borderBottomLeftRadius = '0px'
  mutate?.(style)
  return { context, style, issues: new Set<string>(), fills }
}

function setSide(
  style: CSSStyleDeclaration,
  side: Side,
  width: string,
  kind: string,
  color: string
) {
  style[`border${side}Width` as const] = width
  style[`border${side}Style` as const] = kind
  style[`border${side}Color` as const] = color
}

function setAll(style: CSSStyleDeclaration, width: string, kind: string, color: string) {
  for (const side of ['Top', 'Right', 'Bottom', 'Left'] as const) setSide(style, side, width, kind, color)
}

function setRadii(style: CSSStyleDeclaration, value: string) {
  style.borderTopLeftRadius = value
  style.borderTopRightRadius = value
  style.borderBottomRightRadius = value
  style.borderBottomLeftRadius = value
}

afterEach(() => vi.restoreAllMocks())

describe('border styles in paintBox', () => {
  it('preserves the equal solid rounded stroke path', () => {
    const { context, style, issues } = fixture((value) => {
      setAll(value, '3px', 'solid', 'rgb(255, 0, 0)')
      setRadii(value, '12px')
    })
    paintBox(style, 100, 50, 2, issues)
    expect(context.fillRect).toHaveBeenCalledOnce()
    expect(context.stroke).toHaveBeenCalledOnce()
    expect(context.setLineDash).not.toHaveBeenCalled()
    expect(context.fill).not.toHaveBeenCalled()
    expect(issues.size).toBe(0)
  })

  it('paints equal dashed rounded borders with a dash pattern', () => {
    const { context, style, issues } = fixture((value) => {
      setAll(value, '4px', 'dashed', 'rgb(0, 0, 255)')
      setRadii(value, '10px')
    })
    paintBox(style, 100, 50, 1, issues)
    expect(context.setLineDash).toHaveBeenCalledWith([12, 8])
    expect(context.lineCap).toBe('butt')
    expect(context.stroke).toHaveBeenCalledOnce()
    expect(issues.size).toBe(0)
  })

  it('paints equal dotted rounded borders with round caps', () => {
    const { context, style, issues } = fixture((value) => {
      setAll(value, '4px', 'dotted', 'rgb(0, 0, 255)')
      setRadii(value, '10px')
    })
    paintBox(style, 100, 50, 1, issues)
    expect(context.setLineDash).toHaveBeenCalledWith([0.01, 8])
    expect(context.lineCap).toBe('round')
    expect(context.stroke).toHaveBeenCalledOnce()
    expect(issues.size).toBe(0)
  })

  it('paints equal double borders as two strokes at third offsets', () => {
    const { context, style, issues } = fixture((value) => {
      setAll(value, '9px', 'double', 'rgb(0, 128, 0)')
      setRadii(value, '12px')
    })
    paintBox(style, 100, 50, 1, issues)
    expect(context.stroke).toHaveBeenCalledTimes(2)
    expect(context.translate).toHaveBeenCalledWith(1.5, 1.5)
    expect(context.translate).toHaveBeenCalledWith(7.5, 7.5)
    expect(issues.size).toBe(0)
  })

  it('treats a double border thinner than 3px as one stroke', () => {
    const { context, style, issues } = fixture((value) => {
      setAll(value, '2px', 'double', 'rgb(0, 128, 0)')
    })
    paintBox(style, 100, 50, 1, issues)
    expect(context.stroke).toHaveBeenCalledOnce()
    expect(issues.size).toBe(0)
  })

  it('paints unequal rounded solid borders with clipped per-side fills', () => {
    const { context, style, issues, fills } = fixture((value) => {
      setSide(value, 'Top', '3px', 'solid', 'rgb(255, 0, 0)')
      setSide(value, 'Right', '5px', 'solid', 'rgb(0, 255, 0)')
      setSide(value, 'Bottom', '3px', 'solid', 'rgb(0, 0, 255)')
      setSide(value, 'Left', '5px', 'solid', 'rgb(255, 255, 0)')
      setRadii(value, '12px')
    })
    paintBox(style, 100, 50, 1, issues, new Map(), 'border')
    expect(issues.size).toBe(0)
    expect(fills).toEqual(['rgb(255, 0, 0)', 'rgb(0, 255, 0)', 'rgb(0, 0, 255)', 'rgb(255, 255, 0)'])
    expect(context.fill).toHaveBeenCalledTimes(4)
    expect(context.ellipse).toHaveBeenCalled()
  })

  it('paints unequal straight borders in side order', () => {
    const { style, issues, fills } = fixture((value) => {
      setSide(value, 'Top', '2px', 'solid', 'rgb(255, 0, 0)')
      setSide(value, 'Left', '6px', 'solid', 'rgb(0, 0, 255)')
    })
    paintBox(style, 100, 50, 1, issues, new Map(), 'border')
    expect(fills).toEqual(['rgb(255, 0, 0)', 'rgb(0, 0, 255)'])
    expect(issues.size).toBe(0)
  })

  it('paints per-side dashed segments on a rounded box', () => {
    const { context, style, issues, fills } = fixture((value) => {
      setSide(value, 'Top', '4px', 'dashed', 'rgb(255, 0, 0)')
      setRadii(value, '10px')
    })
    paintBox(style, 100, 50, 1, issues, new Map(), 'border')
    expect(fills).toEqual(Array(5).fill('rgb(255, 0, 0)'))
    expect(context.fill).toHaveBeenCalledTimes(5)
    expect(issues.size).toBe(0)
  })

  it('paints per-side dotted segments on a vertical side', () => {
    const { style, issues, fills } = fixture((value) => {
      setSide(value, 'Left', '2px', 'dotted', 'rgb(0, 0, 255)')
    })
    paintBox(style, 80, 40, 1, issues, new Map(), 'border')
    expect(fills).toHaveLength(10)
    expect(issues.size).toBe(0)
  })

  it('paints per-side double bands on a rounded side', () => {
    const { style, issues, fills } = fixture((value) => {
      setSide(value, 'Top', '6px', 'double', 'rgb(0, 128, 0)')
      setRadii(value, '8px')
    })
    paintBox(style, 100, 50, 1, issues, new Map(), 'border')
    expect(fills).toEqual(['rgb(0, 128, 0)', 'rgb(0, 128, 0)'])
    expect(issues.size).toBe(0)
  })

  it('falls back to per-side segments when setLineDash is unavailable', () => {
    const { context, style, issues, fills } = fixture((value) =>
      setAll(value, '4px', 'dashed', 'rgb(255, 0, 0)')
    )
    context.setLineDash = undefined as unknown as typeof context.setLineDash
    paintBox(style, 100, 50, 1, issues, new Map(), 'border')
    expect(fills.length).toBeGreaterThan(0)
    expect(new Set(fills)).toEqual(new Set(['rgb(255, 0, 0)']))
    expect(issues.size).toBe(0)
  })

  it.each(['groove', 'ridge', 'inset', 'outset'])('keeps %s borders on fallback', (kind) => {
    const { context, style, issues } = fixture((value) => {
      setSide(value, 'Top', '3px', kind, 'rgb(255, 0, 0)')
    })
    paintBox(style, 100, 50, 1, issues, new Map(), 'border')
    expect(issues).toContain(`Unsupported border style: ${kind}`)
    expect(context.fill).not.toHaveBeenCalled()
    expect(context.fillRect).toHaveBeenCalledOnce()
  })

  it('keeps a non-round corner shape on the rounded fallback issue', () => {
    const { context, style, issues } = fixture((value) => {
      setSide(value, 'Top', '2px', 'solid', 'rgb(255, 0, 0)')
      setRadii(value, '12px')
      const original = value.getPropertyValue.bind(value)
      vi.spyOn(value, 'getPropertyValue').mockImplementation((name) =>
        name === 'corner-shape' ? 'bevel' : original(name)
      )
    })
    paintBox(style, 100, 50, 1, issues, new Map(), 'border')
    expect(issues).toContain('Unequal rounded borders require native HTML rendering')
    expect(context.fill).not.toHaveBeenCalled()
  })

  it('keeps equal dashed borders with a bevel corner shape on fallback', () => {
    const { context, style, issues } = fixture((value) => {
      setAll(value, '4px', 'dashed', 'rgb(255, 0, 0)')
      setRadii(value, '12px')
      const original = value.getPropertyValue.bind(value)
      vi.spyOn(value, 'getPropertyValue').mockImplementation((name) =>
        name === 'corner-shape' ? 'bevel' : original(name)
      )
    })
    paintBox(style, 100, 50, 1, issues, new Map(), 'border')
    expect(issues).toContain('Unequal rounded borders require native HTML rendering')
    expect(context.stroke).not.toHaveBeenCalled()
    expect(context.fill).not.toHaveBeenCalled()
  })

  it('keeps degenerate border widths on the legacy rect path', () => {
    const { context, style, issues } = fixture((value) => {
      setSide(value, 'Left', '60px', 'solid', 'rgb(255, 0, 0)')
      setSide(value, 'Right', '60px', 'solid', 'rgb(0, 0, 255)')
    })
    paintBox(style, 100, 50, 1, issues, new Map(), 'border')
    expect(context.fill).not.toHaveBeenCalled()
    expect(context.fillRect).toHaveBeenCalledTimes(2)
    expect(issues.size).toBe(0)
  })

  it('keeps excessive dash segments on fallback', () => {
    const { context, style, issues } = fixture((value) => {
      setSide(value, 'Top', '0.01px', 'dashed', 'rgb(255, 0, 0)')
    })
    paintBox(style, 1000, 100, 1, issues, new Map(), 'border')
    expect(context.fill).not.toHaveBeenCalled()
    expect(issues).toContain('Unsupported border style: dashed')
  })

  it('paints nothing for none borders even with a declared width', () => {
    const { context, style, issues } = fixture((value) => {
      setAll(value, '3px', 'none', 'rgb(255, 0, 0)')
    })
    paintBox(style, 100, 50, 1, issues, new Map(), 'border')
    expect(context.fill).not.toHaveBeenCalled()
    expect(context.fillRect).not.toHaveBeenCalled()
    expect(issues.size).toBe(0)
  })
})
