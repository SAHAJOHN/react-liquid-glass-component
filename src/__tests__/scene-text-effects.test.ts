import { afterEach, describe, expect, it, vi } from 'vitest'
import { paintText, type TextDecorationPlan } from '../scene/paint-content'
import {
  inspectTextEffect,
  paintTextEffect,
  textEffectGeometry,
  textEffectRasterRatio,
} from '../scene/text-effects'

const none = { content: 'none' } as CSSStyleDeclaration

function textStyle(input: Record<string, string> = {}): CSSStyleDeclaration {
  const values: Record<string, string> = {
    'background-clip': 'border-box',
    'background-image': 'none',
    'background-color': 'rgba(0, 0, 0, 0)',
    'background-size': 'auto',
    'background-position': '0% 0%',
    'background-repeat': 'repeat',
    'background-origin': 'padding-box',
    'background-attachment': 'scroll',
    'text-shadow': 'none',
    'text-decoration-line': 'none',
    'text-decoration-style': 'solid',
    'text-decoration-skip-ink': 'none',
    'text-decoration-thickness': '2px',
    'text-decoration-color': 'currentcolor',
    'text-underline-offset': '3px',
    'text-underline-position': 'auto',
    'text-emphasis-style': 'none',
    '-webkit-text-stroke-width': '0px',
    '-webkit-text-stroke-color': 'rgb(0, 0, 0)',
    '-webkit-text-fill-color': 'rgb(0, 0, 0)',
    color: 'rgb(0, 0, 0)',
    'font-size': '16px',
    'padding-top': '0px',
    'padding-right': '0px',
    'padding-bottom': '0px',
    'padding-left': '0px',
    'border-top-width': '0px',
    'border-right-width': '0px',
    'border-bottom-width': '0px',
    'border-left-width': '0px',
    ...input,
  }
  return new Proxy(document.createElement('div').style, {
    get(target, name) {
      if (name === 'getPropertyValue') return (key: string) => values[key] ?? ''
      if (typeof name === 'string') {
        const key = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)
        if (key in values) return values[key]
      }
      return Reflect.get(target, name)
    },
  })
}
function element(text = 'A clear heading') {
  const e = document.createElement('h2')
  e.append(document.createTextNode(text))
  return e
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('text effects preflight', () => {
  it('recognizes a single direct gradient text node and leaves plain text alone', () => {
    vi.spyOn(window, 'getComputedStyle').mockReturnValue(none)
    const gradient = textStyle({
      'background-clip': 'text',
      'background-image': 'linear-gradient(270deg, rgb(0, 0, 0), rgb(255, 255, 255))',
      '-webkit-text-fill-color': 'rgba(0, 0, 0, 0)',
    })
    expect(inspectTextEffect(element(), gradient)).toMatchObject({ kind: 'gradient' })
    expect(inspectTextEffect(element(), textStyle())).toEqual({ kind: 'none' })
  })
  it('fails closed for nested content, generated text, repeating gradient, and shadow combinations', () => {
    vi.spyOn(window, 'getComputedStyle').mockReturnValue(none)
    vi.stubGlobal('CSS', {
      supports: (property: string, input: string) => property === 'color' && !!input,
    })
    const gradient = textStyle({
      'background-clip': 'text',
      'background-image': 'linear-gradient(90deg, red, blue)',
      '-webkit-text-fill-color': 'rgba(0, 0, 0, 0)',
    })
    const nested = element()
    nested.append(document.createElement('em'))
    expect(inspectTextEffect(nested, gradient)).toEqual({ kind: 'unsupported' })
    expect(
      inspectTextEffect(
        element(),
        textStyle({
          'background-clip': 'text',
          'background-image': 'repeating-linear-gradient(red, blue)',
        })
      )
    ).toEqual({ kind: 'unsupported' })
    expect(
      inspectTextEffect(
        element(),
        textStyle({ 'text-shadow': 'red 1px 1px 3px, blue 2px 2px 3px' })
      )
    ).toMatchObject({
      kind: 'shadow',
      shadow: { color: 'red', x: 1, y: 1, blur: 3 },
      shadows: [
        { color: 'red', x: 1, y: 1, blur: 3 },
        { color: 'blue', x: 2, y: 2, blur: 3 },
      ],
      insets: { left: 23, top: 23, right: 26, bottom: 26 },
    })
    expect(
      inspectTextEffect(
        element(),
        textStyle({
          'text-shadow':
            'red 1px 1px 1px, blue 1px 1px 1px, red 1px 1px 1px, blue 1px 1px 1px, red 1px 1px 1px',
        })
      )
    ).toEqual({ kind: 'unsupported' })
  })
  it('recognizes one CSS text shadow and preserves its full offset and blur', () => {
    vi.spyOn(window, 'getComputedStyle').mockReturnValue(none)
    vi.stubGlobal('CSS', {
      supports: (property: string, input: string) => property === 'color' && !!input,
    })
    const result = inspectTextEffect(
      element(),
      textStyle({
        'text-shadow': 'rgb(22, 71, 142) 4px 4px 10px',
        '-webkit-text-fill-color': 'rgb(255, 255, 255)',
      })
    )
    expect(result).toMatchObject({
      kind: 'shadow',
      shadow: { color: 'rgb(22, 71, 142)', x: 4, y: 4, blur: 10 },
      insets: { left: 34, top: 34, right: 42, bottom: 42 },
    })
  })
  it('recognizes transparent text with an outline and supports combined bounded effects', () => {
    vi.spyOn(window, 'getComputedStyle').mockReturnValue(none)
    vi.stubGlobal('CSS', {
      supports: (property: string, input: string) => property === 'color' && !!input,
    })
    const result = inspectTextEffect(
      element(),
      textStyle({
        '-webkit-text-stroke-width': '1px',
        '-webkit-text-stroke-color': 'rgb(255, 255, 255)',
        '-webkit-text-fill-color': 'rgba(0, 0, 0, 0)',
      })
    )
    expect(result).toMatchObject({
      kind: 'stroke',
      stroke: { width: 1, color: 'rgb(255, 255, 255)' },
    })
    const combined = inspectTextEffect(
      element(),
      textStyle({
        '-webkit-text-stroke-width': '1px',
        '-webkit-text-stroke-color': 'white',
        '-webkit-text-fill-color': 'rgb(255, 255, 255)',
        'text-shadow': 'black 1px 1px 2px',
      })
    )
    expect(combined).toMatchObject({
      kind: 'combined',
      fill: 'rgb(255, 255, 255)',
      shadow: { color: 'black', x: 1, y: 1, blur: 2 },
      stroke: { color: 'white', width: 1 },
    })
    expect(combined.kind !== 'unsupported' && combined.kind !== 'none' && combined.insets).toEqual({
      left: 21,
      top: 21,
      right: 23,
      bottom: 23,
    })
  })
  it('accepts radial, conic and repeating gradient text fills', () => {
    vi.spyOn(window, 'getComputedStyle').mockReturnValue(none)
    vi.stubGlobal('CSS', { supports: (_property: string, input: string) => !!input })
    for (const image of [
      'radial-gradient(circle, red, blue)',
      'conic-gradient(from 90deg, red, blue)',
      'repeating-linear-gradient(90deg, red 0%, blue 25%)',
    ]) {
      const result = inspectTextEffect(
        element(),
        textStyle({
          'background-clip': 'text',
          'background-image': image,
          '-webkit-text-fill-color': 'transparent',
        })
      )
      expect(result).toMatchObject({ kind: 'gradient', image })
    }
    const combined = inspectTextEffect(
      element(),
      textStyle({
        'background-clip': 'text',
        'background-image': 'radial-gradient(circle, red, blue)',
        '-webkit-text-fill-color': 'transparent',
        '-webkit-text-stroke-width': '1px',
        '-webkit-text-stroke-color': 'white',
        'text-shadow': 'black 1px 1px 2px',
      })
    )
    expect(combined).toMatchObject({
      kind: 'combined',
      image: 'radial-gradient(circle, red, blue)',
      stroke: { color: 'white', width: 1 },
      shadow: { color: 'black', x: 1, y: 1, blur: 2 },
    })
  })
  it('rejects generated content and gradient positioning it cannot reproduce', () => {
    const gradient = textStyle({
      'background-clip': 'text',
      'background-image': 'linear-gradient(90deg, red, blue)',
      '-webkit-text-fill-color': 'transparent',
    })
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({
      content: '"Hello"',
    } as CSSStyleDeclaration)
    expect(inspectTextEffect(element(), gradient)).toEqual({ kind: 'unsupported' })
    vi.mocked(window.getComputedStyle).mockReturnValue(none)
    expect(
      inspectTextEffect(
        element(),
        textStyle({
          'background-clip': 'text',
          'background-image': 'linear-gradient(90deg, red, blue)',
          '-webkit-text-fill-color': 'transparent',
          'background-size': '50% 50%',
        })
      )
    ).toEqual({ kind: 'unsupported' })
  })
  it('bounds large outlined text and fits the padded bitmap within GPU limits', () => {
    vi.spyOn(window, 'getComputedStyle').mockReturnValue(none)
    vi.stubGlobal('CSS', {
      supports: (property: string, input: string) => property === 'color' && !!input,
    })
    const e = element()
    const effect = inspectTextEffect(
      e,
      textStyle({
        'font-size': '130px',
        '-webkit-text-stroke-width': '1px',
        '-webkit-text-stroke-color': 'white',
        '-webkit-text-fill-color': 'transparent',
      })
    )
    if (effect.kind !== 'stroke') throw new Error('Expected supported stroke')
    const bounds = new DOMRect(100, 20, 8000, 130)
    const ratio = textEffectRasterRatio(bounds, 1, 1, 2, effect)
    expect(ratio).not.toBeNull()
    if (ratio === null) throw new Error('Expected bounded ratio')
    expect((bounds.width + effect.insets.left + effect.insets.right) * ratio).toBeLessThanOrEqual(
      4095
    )
    expect(textEffectGeometry(bounds, e, ratio, 1, 1, effect)?.rect).toEqual({
      x: 100 - effect.insets.left,
      y: 20 - effect.insets.top,
      width: 8000 + effect.insets.left + effect.insets.right,
      height: 130 + effect.insets.top + effect.insets.bottom,
    })
    expect(textEffectGeometry(bounds, e, 2, 1, 1, effect)).toBeNull()
  })
  it('keeps the gradient bitmap cache key stable when the whole owner scrolls', () => {
    vi.spyOn(window, 'getComputedStyle').mockReturnValue(none)
    const e = element()
    const rect = vi.spyOn(e, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 300, 100))
    const effect = inspectTextEffect(
      e,
      textStyle({
        'background-clip': 'text',
        'background-image': 'linear-gradient(90deg, red, blue)',
        '-webkit-text-fill-color': 'transparent',
      })
    )
    if (effect.kind !== 'gradient') throw new Error('Expected gradient')
    const before = textEffectGeometry(new DOMRect(30, 120, 200, 30), e, 1, 1, 1, effect)
    rect.mockReturnValue(new DOMRect(0, 50, 300, 100))
    const after = textEffectGeometry(new DOMRect(30, 70, 200, 30), e, 1, 1, 1, effect)
    expect(before?.cacheKey).toEqual(after?.cacheKey)
    expect(before?.rect.y).toBe((after?.rect.y ?? 0) + 50)
  })
})

describe('text decoration combinations', () => {
  const shadowAnd = (input: Record<string, string>) =>
    textStyle({ 'text-shadow': 'black 1px 1px 2px', ...input })

  it('paints underline, line-through and overline alongside a shadow in one bitmap plan', () => {
    vi.spyOn(window, 'getComputedStyle').mockReturnValue(none)
    vi.stubGlobal('CSS', {
      supports: (property: string, input: string) => property === 'color' && !!input,
    })
    const result = inspectTextEffect(
      element(),
      shadowAnd({ 'text-decoration-line': 'overline underline line-through' })
    )
    expect(result).toMatchObject({
      kind: 'shadow',
      decoration: {
        lines: ['underline', 'line-through', 'overline'],
        style: 'solid',
        color: 'rgb(0, 0, 0)',
        thickness: 2,
        offset: 3,
      },
    })
  })

  it('combines decoration with gradient, stroke and shadow effects', () => {
    vi.spyOn(window, 'getComputedStyle').mockReturnValue(none)
    vi.stubGlobal('CSS', {
      supports: (property: string, input: string) => property === 'color' && !!input,
    })
    const gradient = inspectTextEffect(
      element(),
      textStyle({
        'background-clip': 'text',
        'background-image': 'linear-gradient(90deg, red, blue)',
        '-webkit-text-fill-color': 'transparent',
        'text-decoration-line': 'underline',
        'text-decoration-color': 'rgb(255, 0, 0)',
      })
    )
    expect(gradient).toMatchObject({
      kind: 'gradient',
      decoration: { lines: ['underline'], color: 'rgb(255, 0, 0)', thickness: 2, offset: 3 },
    })
    const combined = inspectTextEffect(
      element(),
      textStyle({
        'background-clip': 'text',
        'background-image': 'radial-gradient(circle, red, blue)',
        '-webkit-text-fill-color': 'transparent',
        '-webkit-text-stroke-width': '1px',
        '-webkit-text-stroke-color': 'white',
        'text-shadow': 'black 1px 1px 2px',
        'text-decoration-line': 'underline line-through',
      })
    )
    expect(combined).toMatchObject({
      kind: 'combined',
      decoration: { lines: ['underline', 'line-through'] },
    })
    const strokeOnly = inspectTextEffect(
      element(),
      textStyle({
        '-webkit-text-stroke-width': '1px',
        '-webkit-text-stroke-color': 'white',
        'text-decoration-line': 'overline',
      })
    )
    expect(strokeOnly).toMatchObject({
      kind: 'stroke',
      decoration: { lines: ['overline'], offset: 0 },
    })
  })

  it('keeps plain decorated text on the existing path and expands insets for far underlines', () => {
    vi.spyOn(window, 'getComputedStyle').mockReturnValue(none)
    vi.stubGlobal('CSS', {
      supports: (property: string, input: string) => property === 'color' && !!input,
    })
    expect(
      inspectTextEffect(element(), textStyle({ 'text-decoration-line': 'underline' }))
    ).toEqual({ kind: 'none' })
    const far = inspectTextEffect(
      element(),
      shadowAnd({ 'text-decoration-line': 'underline', 'text-underline-offset': '30px' })
    )
    expect(far).toMatchObject({
      kind: 'shadow',
      decoration: { offset: 30 },
      insets: { bottom: 34 },
    })
  })

  it.each([
    ['text-decoration-skip-ink', 'auto'],
    ['text-decoration-thickness', 'auto'],
    ['text-decoration-thickness', '0px'],
    ['text-decoration-thickness', '65px'],
    ['text-underline-offset', 'auto'],
    ['text-underline-offset', '300px'],
    ['text-underline-position', 'from-font'],
  ])('rejects %s=%s beside a text effect', (property, value) => {
    vi.spyOn(window, 'getComputedStyle').mockReturnValue(none)
    vi.stubGlobal('CSS', {
      supports: (name: string, input: string) => name === 'color' && !!input,
    })
    expect(
      inspectTextEffect(
        element(),
        shadowAnd({ 'text-decoration-line': 'underline', [property]: value })
      )
    ).toEqual({ kind: 'unsupported' })
  })

  it.each(['dotted', 'dashed', 'wavy'] as const)(
    'accepts text-decoration-style=%s beside a text effect',
    (style) => {
      vi.spyOn(window, 'getComputedStyle').mockReturnValue(none)
      vi.stubGlobal('CSS', {
        supports: (name: string, input: string) => name === 'color' && !!input,
      })
      const result = inspectTextEffect(
        element(),
        shadowAnd({ 'text-decoration-line': 'underline', 'text-decoration-style': style })
      )
      expect(result.kind).toBe('shadow')
      if (result.kind === 'unsupported' || result.kind === 'none') throw new Error('unexpected')
      expect(result.decoration?.style).toBe(style)
    }
  )

  it('rejects blink, mixed none, invalid decoration color and rich inline text', () => {
    vi.spyOn(window, 'getComputedStyle').mockReturnValue(none)
    vi.stubGlobal('CSS', {
      supports: (property: string, input: string) =>
        property === 'color' && !!input && input !== 'not-a-color',
    })
    for (const line of ['underline blink', 'none underline']) {
      expect(inspectTextEffect(element(), shadowAnd({ 'text-decoration-line': line }))).toEqual({
        kind: 'unsupported',
      })
    }
    expect(
      inspectTextEffect(
        element(),
        shadowAnd({
          'text-decoration-line': 'underline',
          'text-decoration-color': 'not-a-color',
        })
      )
    ).toEqual({ kind: 'unsupported' })
    const rich = element()
    rich.append(document.createElement('em'))
    expect(inspectTextEffect(rich, shadowAnd({ 'text-decoration-line': 'underline' }))).toEqual({
      kind: 'unsupported',
    })
  })
})

describe('text decoration painting', () => {
  function canvasFixture() {
    const owner = element('A clear heading')
    const node = owner.firstChild as Text
    const style = textStyle({ 'text-decoration-line': 'underline line-through overline' })
    const bounds = new DOMRect(10, 20, 40, 20)
    const context = {
      font: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 0,
      textBaseline: '',
      letterSpacing: '',
      shadowColor: '',
      shadowOffsetX: 0,
      shadowOffsetY: 0,
      shadowBlur: 0,
      scale: vi.fn(),
      translate: vi.fn(),
      setTransform: vi.fn(),
      fillRect: vi.fn(),
      fillText: vi.fn(),
      strokeText: vi.fn(),
      drawImage: vi.fn(),
      measureText: vi.fn(() => ({
        width: 40,
        fontBoundingBoxAscent: 12,
        fontBoundingBoxDescent: 3,
        actualBoundingBoxLeft: 0,
        actualBoundingBoxRight: 40,
        actualBoundingBoxAscent: 10,
        actualBoundingBoxDescent: 3,
      })),
    }
    vi.spyOn(document, 'createRange').mockImplementation(
      () =>
        ({
          setStart: vi.fn(),
          setEnd: vi.fn(),
          selectNodeContents: vi.fn(),
          getBoundingClientRect: () => bounds,
          getClientRects: () => [bounds],
        }) as unknown as Range
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D
    )
    return { owner, node, style, bounds, context }
  }

  const plan: TextDecorationPlan = {
    lines: ['underline', 'line-through', 'overline'],
    style: 'solid',
    color: 'rgb(255, 0, 0)',
    thickness: 2,
    offset: 3,
  }

  it('draws the underline behind text and line-through plus overline above it', () => {
    const { node, style, bounds, context } = canvasFixture()
    paintText(node, bounds, style, 1, 1, 1, {
      insets: { left: 16, top: 16, right: 16, bottom: 16 },
      verifyBounds: true,
      decoration: plan,
    })
    expect(context.fillRect.mock.calls).toEqual([
      [0, 15, 40, 2],
      [0, 7.2, 40, 2],
      [0, 0, 40, 2],
    ])
    expect(context.fillRect.mock.invocationCallOrder[0]).toBeLessThan(
      context.fillText.mock.invocationCallOrder[0]!
    )
    expect(context.fillRect.mock.invocationCallOrder[1]).toBeGreaterThan(
      context.fillText.mock.invocationCallOrder[0]!
    )
  })

  it('fails closed when a decoration line would be clipped', () => {
    const { node, style, bounds } = canvasFixture()
    expect(() =>
      paintText(node, bounds, style, 1, 1, 1, {
        insets: { left: 2, top: 2, right: 2, bottom: 2 },
        verifyBounds: true,
        decoration: { ...plan, offset: 100 },
      })
    ).toThrow('Text effect exceeds the bitmap bounds')
  })

  it('suppresses legacy approximate lines when a caller paints decorations separately', () => {
    const { node, style, bounds, context } = canvasFixture()
    paintText(node, bounds, style, 1, 1, 1, {
      insets: { left: 16, top: 16, right: 16, bottom: 16 },
      verifyBounds: true,
      suppressLegacyDecoration: true,
    })
    expect(context.fillRect).not.toHaveBeenCalled()
    expect(context.fillText).toHaveBeenCalled()
  })

  it('paints shadow plus decoration and combined shadow, stroke plus decoration bitmaps', () => {
    vi.spyOn(window, 'getComputedStyle').mockReturnValue(none)
    vi.stubGlobal('CSS', {
      supports: (property: string, input: string) => property === 'color' && !!input,
    })
    const { owner, node, bounds, context } = canvasFixture()
    const shadowStyle = textStyle({
      'text-shadow': 'black 1px 1px 2px',
      'text-decoration-line': 'underline line-through overline',
    })
    const shadowEffect = inspectTextEffect(owner, shadowStyle)
    if (shadowEffect.kind === 'none' || shadowEffect.kind === 'unsupported')
      throw new Error('Expected supported shadow effect')
    const painted = paintTextEffect(node, bounds, owner, shadowStyle, 1, 1, 1, shadowEffect)
    expect(painted).not.toBeNull()
    expect(context.fillRect).toHaveBeenCalledWith(0, 15, 40, 2)
    expect(context.fillText).toHaveBeenCalled()
    const combinedStyle = textStyle({
      '-webkit-text-stroke-width': '1px',
      '-webkit-text-stroke-color': 'white',
      'text-shadow': 'black 1px 1px 2px',
      'text-decoration-line': 'underline',
    })
    const combined = inspectTextEffect(owner, combinedStyle)
    if (combined.kind === 'none' || combined.kind === 'unsupported')
      throw new Error('Expected combined effect')
    context.fillRect.mockClear()
    context.drawImage.mockClear()
    const paintedCombined = paintTextEffect(node, bounds, owner, combinedStyle, 1, 1, 1, combined)
    expect(paintedCombined).not.toBeNull()
    expect(context.drawImage).toHaveBeenCalled()
    expect(context.fillRect).toHaveBeenCalledWith(0, 15, 40, 2)
  })
})
