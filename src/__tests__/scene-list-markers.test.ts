import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createListMarkerCanvas,
  isTextMarkerKind,
  paintListMarker,
  planListMarker,
  planMarkerGeometry,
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

  it.each([
    ['lower-alpha', 3, 'alphabetic', 'c.'],
    ['upper-alpha', 27, 'alphabetic', 'AA.'],
    ['lower-roman', 4, 'roman', 'iv.'],
    ['upper-roman', 1949, 'roman', 'MCMXLIX.'],
  ] as const)('plans %s markers as %s', (type, value, kind, text) => {
    const plan = planListMarker(styleFixture({ listStyleType: type }), { value })
    expect(plan.status).toBe('ready')
    expect(plan.kind).toBe(kind)
    expect(plan.text).toBe(text)
    expect(plan.rect).toEqual({
      x: 0,
      y: 0,
      width: Math.max(16, text.length * 16 * 0.6),
      height: 16,
    })
  })

  it.each([
    ['lower-alpha', 0],
    ['lower-alpha', 10_001],
    ['upper-roman', 0],
    ['upper-roman', 4000],
  ] as const)('rejects out-of-range %s value %s', (type, value) => {
    expect(planListMarker(styleFixture({ listStyleType: type }), { value }).status).toBe(
      'unsupported'
    )
  })

  it.each([
    [1, '01.'],
    [0, '00.'],
    [-1, '-01.'],
    [9, '09.'],
    [10, '10.'],
    [100, '100.'],
    [-100, '-100.'],
  ] as const)('plans decimal-leading-zero value %s as %s', (value, text) => {
    const plan = planListMarker(styleFixture({ listStyleType: 'decimal-leading-zero' }), { value })
    expect(plan.status).toBe('ready')
    expect(plan.kind).toBe('decimal-leading-zero')
    expect(plan.text).toBe(text)
    expect(plan.rect).toEqual({
      x: 0,
      y: 0,
      width: Math.max(16, text.length * 16 * 0.6),
      height: 16,
    })
  })

  it.each([1_000_001, -1_000_001, 1.5, Number.NaN])(
    'rejects out-of-range decimal-leading-zero value %s',
    (value) => {
      const plan = planListMarker(styleFixture({ listStyleType: 'decimal-leading-zero' }), {
        value,
      })
      expect(plan.status).toBe('unsupported')
      expect(plan.reason).toBe('Unsupported decimal marker value')
      expect(plan.kind).toBeNull()
    }
  )

  it.each([
    [1, 'α.'],
    [3, 'γ.'],
    [24, 'ω.'],
    [25, 'αα.'],
    [26, 'αβ.'],
  ] as const)('plans lower-greek value %s as %s', (value, text) => {
    const plan = planListMarker(styleFixture({ listStyleType: 'lower-greek' }), { value })
    expect(plan.status).toBe('ready')
    expect(plan.kind).toBe('greek')
    expect(plan.text).toBe(text)
    expect(plan.rect).toEqual({
      x: 0,
      y: 0,
      width: Math.max(16, text.length * 16 * 0.6),
      height: 16,
    })
  })

  it.each([0, -1, 10_001, 1.5, Number.NaN])('rejects out-of-range greek value %s', (value) => {
    const plan = planListMarker(styleFixture({ listStyleType: 'lower-greek' }), { value })
    expect(plan.status).toBe('unsupported')
    expect(plan.reason).toBe('Unsupported greek marker value')
    expect(plan.kind).toBeNull()
  })

  it.each([
    ['lower-latin', 1, 'a.'],
    ['lower-latin', 3, 'c.'],
    ['lower-latin', 27, 'aa.'],
    ['upper-latin', 1, 'A.'],
    ['upper-latin', 27, 'AA.'],
    ['upper-latin', 52, 'AZ.'],
  ] as const)('plans %s alias value %s as %s', (type, value, text) => {
    const plan = planListMarker(styleFixture({ listStyleType: type }), { value })
    expect(plan.status).toBe('ready')
    expect(plan.kind).toBe('alphabetic')
    expect(plan.text).toBe(text)
  })

  it('keeps lower-latin/upper-latin aliases identical to lower-alpha/upper-alpha', () => {
    for (const value of [1, 3, 26, 27, 100]) {
      expect(planListMarker(styleFixture({ listStyleType: 'lower-latin' }), { value }).text).toBe(
        planListMarker(styleFixture({ listStyleType: 'lower-alpha' }), { value }).text
      )
      expect(planListMarker(styleFixture({ listStyleType: 'upper-latin' }), { value }).text).toBe(
        planListMarker(styleFixture({ listStyleType: 'upper-alpha' }), { value }).text
      )
    }
  })

  it.each([
    ['lower-latin', 0],
    ['lower-latin', 10_001],
    ['upper-latin', 0],
    ['upper-latin', 10_001],
  ] as const)('rejects out-of-range %s value %s', (type, value) => {
    const plan = planListMarker(styleFixture({ listStyleType: type }), { value })
    expect(plan.status).toBe('unsupported')
    expect(plan.reason).toBe('Unsupported alphabetic marker value')
  })

  it('classifies text marker kinds with isTextMarkerKind', () => {
    for (const kind of ['decimal', 'decimal-leading-zero', 'alphabetic', 'roman', 'greek'] as const)
      expect(isTextMarkerKind(kind)).toBe(true)
    for (const kind of ['disc', 'circle', 'square'] as const)
      expect(isTextMarkerKind(kind)).toBe(false)
    expect(isTextMarkerKind(null)).toBe(false)
    expect(isTextMarkerKind(undefined)).toBe(false)
    expect(isTextMarkerKind('lower-greek')).toBe(false)
    expect(isTextMarkerKind('upper-roman')).toBe(false)
    expect(isTextMarkerKind('')).toBe(false)
  })

  it('plans new text kinds deterministically without mutating inputs', () => {
    const style = Object.freeze(styleFixture({ listStyleType: 'lower-greek' }))
    const options = Object.freeze({ value: 25 })
    const first = planListMarker(style, options)
    const second = planListMarker(style, options)
    expect(first).toEqual(second)
    expect(first).toMatchObject({ status: 'ready', kind: 'greek', text: 'αα.' })
    expect(style).toEqual(styleFixture({ listStyleType: 'lower-greek' }))
    expect(options).toEqual({ value: 25 })

    const leadingStyle = Object.freeze(styleFixture({ listStyleType: 'decimal-leading-zero' }))
    const leadingOptions = Object.freeze({ value: -1 })
    const leadingFirst = planListMarker(leadingStyle, leadingOptions)
    const leadingSecond = planListMarker(leadingStyle, leadingOptions)
    expect(leadingFirst).toEqual(leadingSecond)
    expect(leadingFirst).toMatchObject({
      status: 'ready',
      kind: 'decimal-leading-zero',
      text: '-01.',
    })
    expect(leadingOptions).toEqual({ value: -1 })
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


describe('list marker geometry model', () => {
  it('keeps the Chromium disc and square geometry for 16px markers', () => {
    for (const kind of ['disc', 'square'] as const) {
      const plan = planMarkerGeometry({
        kind,
        fontSize: 16,
        lineTop: 0,
        markerWidth: 7,
      })
      expect(plan.status).toBe('ready')
      expect(plan.lineCenterY).toBe(9)
      expect(plan.glyph).toBe(5)
      expect(plan.rect).toEqual({ x: -16, y: 6.5, width: 5, height: 5 })
    }
  })

  it('keeps the Chromium circle geometry for 16px markers', () => {
    const plan = planMarkerGeometry({ kind: 'circle', fontSize: 16, lineTop: 0, markerWidth: 7 })
    expect(plan.status).toBe('ready')
    expect(plan.rect).toEqual({ x: -17, y: 5.5, width: 7, height: 7 })
  })

  it('normalizes Firefox-like wider marker boxes to the stable geometry', () => {
    const chromium = planMarkerGeometry({
      kind: 'disc',
      fontSize: 16,
      lineTop: 0,
      markerWidth: 7,
    })
    const firefox = planMarkerGeometry({
      kind: 'disc',
      fontSize: 16,
      lineTop: 0,
      markerWidth: 15.3667,
    })
    expect(firefox.status).toBe('ready')
    expect(firefox.rect).toEqual(chromium.rect)
    expect(firefox.lineCenterY).toBe(9)
  })

  it('uses computed line height and line top when provided', () => {
    const plan = planMarkerGeometry({
      kind: 'disc',
      fontSize: 16,
      lineTop: 2,
      lineHeight: 24,
      markerWidth: 7,
    })
    expect(plan.status).toBe('ready')
    expect(plan.lineCenterY).toBe(14)
    expect(plan.rect).toEqual({ x: -16, y: 11.5, width: 5, height: 5 })
  })

  it('plans decimal markers from text advance and from the fallback width', () => {
    const measured = planMarkerGeometry({
      kind: 'decimal',
      fontSize: 16,
      lineTop: 0,
      markerWidth: 7,
      textAdvance: 12,
    })
    expect(measured.status).toBe('ready')
    expect(measured.rect).toEqual({ x: -16, y: 1, width: 12, height: 16 })
    const fallback = planMarkerGeometry({
      kind: 'decimal',
      fontSize: 16,
      lineTop: 0,
      markerWidth: 15.3667,
    })
    expect(fallback.status).toBe('ready')
    expect(fallback.rect).toEqual({ x: -7, y: 1, width: 3, height: 16 })
  })

  it.each(['decimal-leading-zero', 'greek'] as const)(
    'plans %s markers from text advance like decimal markers',
    (kind) => {
      const measured = planMarkerGeometry({
        kind,
        fontSize: 16,
        lineTop: 0,
        markerWidth: 7,
        textAdvance: 12,
      })
      expect(measured.status).toBe('ready')
      expect(measured.kind).toBe(kind)
      expect(measured.rect).toEqual({ x: -16, y: 1, width: 12, height: 16 })
      const fallback = planMarkerGeometry({
        kind,
        fontSize: 16,
        lineTop: 0,
        markerWidth: 15.3667,
      })
      expect(fallback.status).toBe('ready')
      expect(fallback.rect).toEqual({ x: -7, y: 1, width: 3, height: 16 })
    }
  )

  it.each(['decimal-leading-zero', 'greek'] as const)(
    'rejects invalid text advance for %s geometry',
    (kind) => {
      expect(planMarkerGeometry({ kind, fontSize: 16, lineTop: 0, textAdvance: 0 }).status).toBe(
        'unsupported'
      )
    }
  )

  it('plans greek geometry deterministically without mutating the input', () => {
    const input = Object.freeze({
      kind: 'greek' as const,
      fontSize: 16,
      lineTop: 0,
      markerWidth: 7,
      textAdvance: 12,
    })
    const first = planMarkerGeometry(input)
    const second = planMarkerGeometry(input)
    expect(first).toEqual(second)
    expect(first.status).toBe('ready')
    expect(input).toEqual({
      kind: 'greek',
      fontSize: 16,
      lineTop: 0,
      markerWidth: 7,
      textAdvance: 12,
    })
  })

  it('handles fractional font sizes deterministically without mutation', () => {
    const input = Object.freeze({
      kind: 'circle' as const,
      fontSize: 12.5,
      lineTop: 1,
      markerWidth: 9,
    })
    const first = planMarkerGeometry(input)
    const second = planMarkerGeometry(input)
    expect(first).toEqual(second)
    expect(first.status).toBe('ready')
    expect(first.rect.width).toBeCloseTo(5.46875)
    expect(first.rect.height).toBeCloseTo(5.46875)
    expect(input).toEqual({ kind: 'circle', fontSize: 12.5, lineTop: 1, markerWidth: 9 })
  })

  it('rejects invalid metrics and unsupported kinds without throwing', () => {
    expect(planMarkerGeometry(null as never).status).toBe('unsupported')
    expect(planMarkerGeometry({ kind: 'disc', fontSize: 0, lineTop: 0 }).status).toBe('unsupported')
    expect(planMarkerGeometry({ kind: 'disc', fontSize: 16, lineTop: Number.NaN }).status).toBe(
      'unsupported'
    )
    expect(
      planMarkerGeometry({ kind: 'disc', fontSize: 16, lineTop: 0, lineHeight: -1 }).status
    ).toBe('unsupported')
    expect(
      planMarkerGeometry({ kind: 'decimal', fontSize: 16, lineTop: 0, textAdvance: 0 }).status
    ).toBe('unsupported')
    expect(
      planMarkerGeometry({ kind: 'upper-roman' as never, fontSize: 16, lineTop: 0 }).status
    ).toBe('unsupported')
    expect(planMarkerGeometry({ kind: 'disc', fontSize: 5000, lineTop: 0 }).status).toBe(
      'unsupported'
    )
  })
})
