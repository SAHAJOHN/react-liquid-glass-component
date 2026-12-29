import { afterEach, describe, expect, it, vi } from 'vitest'
import { paintBox } from '../scene/paint-box'

function fixture() {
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
    fill: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    stroke: vi.fn(),
    fillStyle: '',
    lineWidth: 0,
    strokeStyle: '',
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D
  )
  const style = document.createElement('div').style
  style.backgroundColor = 'white'
  style.backgroundImage = 'none'
  style.backgroundClip = 'border-box'
  style.borderTopWidth = '1px'
  style.borderTopStyle = 'solid'
  style.borderTopColor = 'rgba(45, 95, 63, 0.18)'
  style.borderRightWidth = '0px'
  style.borderBottomWidth = '0px'
  style.borderLeftWidth = '0px'
  style.borderTopLeftRadius = '32px'
  style.borderTopRightRadius = '32px'
  style.borderBottomRightRadius = '32px'
  style.borderBottomLeftRadius = '32px'
  return { context, style, issues: new Set<string>() }
}

afterEach(() => vi.restoreAllMocks())

describe('rounded single top border', () => {
  it('paints a translucent 1px top border as the area between exact rounded paths', () => {
    const { context, style, issues } = fixture()
    const canvas = paintBox(style, 390, 1360, 1, issues)
    expect([canvas.width, canvas.height]).toEqual([390, 1360])
    expect(context.fillRect).toHaveBeenCalledOnce()
    expect(context.ellipse).toHaveBeenCalled()
    expect(context.quadraticCurveTo).not.toHaveBeenCalled()
    expect(context.translate).toHaveBeenCalledWith(0, 1)
    expect(context.fill).toHaveBeenCalledWith('evenodd')
    expect(context.fillStyle).toBe('rgba(45, 95, 63, 0.18)')
    expect(context.save).toHaveBeenCalledTimes(2)
    expect(context.restore).toHaveBeenCalledTimes(2)
    expect(issues.size).toBe(0)
  })

  it('preserves the split background and border paint order', () => {
    const { context, style, issues } = fixture()
    paintBox(style, 390, 1360, 1, issues, new Map(), 'background')
    expect(context.fillRect).toHaveBeenCalledOnce()
    expect(context.fill).not.toHaveBeenCalled()
    paintBox(style, 390, 1360, 1, issues, new Map(), 'border')
    expect(context.fillRect).toHaveBeenCalledOnce()
    expect(context.fill).toHaveBeenCalledWith('evenodd')
    expect(issues.size).toBe(0)
  })

  it('accepts the browser serialization of the default rounded corner shape', () => {
    const { context, style, issues } = fixture()
    const originalGetPropertyValue = style.getPropertyValue.bind(style)
    vi.spyOn(style, 'getPropertyValue').mockImplementation((name) =>
      name === 'corner-shape' ? 'superellipse(1)' : originalGetPropertyValue(name)
    )
    paintBox(style, 390, 1360, 1, issues)
    expect(context.fill).toHaveBeenCalledWith('evenodd')
    expect(issues.size).toBe(0)
  })

  it('keeps fallback for a non-round corner shape', () => {
    const { style, issues } = fixture()
    const originalGetPropertyValue = style.getPropertyValue.bind(style)
    vi.spyOn(style, 'getPropertyValue').mockImplementation((name) =>
      name === 'corner-shape' ? 'bevel' : originalGetPropertyValue(name)
    )
    paintBox(style, 390, 1360, 1, issues)
    expect(issues).toContain('Unequal rounded borders require native HTML rendering')
  })

  it('keeps the existing fallback for a second border with an empty style', () => {
    const { style, issues } = fixture()
    style.borderLeftWidth = '1px'
    paintBox(style, 390, 1360, 1, issues)
    expect(issues).toContain('Unequal rounded borders require native HTML rendering')
  })

  it.each([
    ['a thicker top border', (style: CSSStyleDeclaration) => (style.borderTopWidth = '2px')],
    ['a dashed top border', (style: CSSStyleDeclaration) => (style.borderTopStyle = 'dashed')],
    ['unequal radii', (style: CSSStyleDeclaration) => (style.borderTopLeftRadius = '16px')],
    ['percentage radii', (style: CSSStyleDeclaration) => (style.borderTopLeftRadius = '10%')],
    [
      'a background image',
      (style: CSSStyleDeclaration) => (style.backgroundImage = 'url(example.png)'),
    ],
    [
      'a different background clip',
      (style: CSSStyleDeclaration) => (style.backgroundClip = 'padding-box'),
    ],
  ])('paints %s through the rounded border path', (_label, mutate) => {
    const { context, style, issues } = fixture()
    mutate(style)
    paintBox(style, 390, 1360, 1, issues)
    expect(issues.size).toBe(0)
    expect(context.fill).toHaveBeenCalled()
  })

  it('keeps fallback when exact elliptical paths are unavailable', () => {
    const { context, style, issues } = fixture()
    Object.defineProperty(context, 'ellipse', { value: undefined })
    paintBox(style, 390, 1360, 1, issues)
    expect(issues).toContain('Split rounded box layers require Canvas ellipse')
    expect(context.fill).not.toHaveBeenCalled()
  })
})
