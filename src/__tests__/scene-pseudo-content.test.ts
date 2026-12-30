import { afterEach, describe, expect, it, vi } from 'vitest'
import { paintBox } from '../scene/paint-box'
import {
  measurePseudoContent,
  paintPseudoContent,
  parsePseudoTextContent,
  singlePseudoBackgroundUrl,
  type PseudoTextParseLimits,
} from '../scene/paint-pseudo'
import type * as PaintBoxModule from '../scene/paint-box'

vi.mock('../scene/paint-box', async (importOriginal) => ({
  ...(await importOriginal<typeof PaintBoxModule>()),
  paintBox: vi.fn(),
}))

function fixture() {
  const element = document.createElement('div')
  const parentStyle = document.createElement('div').style
  const pseudoStyle = document.createElement('div').style
  parentStyle.position = 'relative'
  parentStyle.borderLeftWidth = '2px'
  parentStyle.borderRightWidth = '4px'
  parentStyle.borderTopWidth = '3px'
  parentStyle.borderBottomWidth = '1px'
  pseudoStyle.content = '""'
  pseudoStyle.position = 'absolute'
  pseudoStyle.display = 'block'
  pseudoStyle.visibility = 'visible'
  pseudoStyle.width = '80px'
  pseudoStyle.height = '30px'
  pseudoStyle.boxSizing = 'border-box'
  pseudoStyle.left = '10px'
  pseudoStyle.top = '5px'
  pseudoStyle.right = 'auto'
  pseudoStyle.bottom = 'auto'
  pseudoStyle.opacity = '1'
  pseudoStyle.fontSize = '16px'
  pseudoStyle.color = 'rgb(0, 0, 0)'
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(40, 80, 200, 100))
  Object.defineProperties(element, {
    clientWidth: { configurable: true, value: 194 },
    clientHeight: { configurable: true, value: 96 },
  })
  const read = (_element: Element, pseudo?: string | null) => (pseudo ? pseudoStyle : parentStyle)
  return { element, parentStyle, pseudoStyle, read }
}

function imageFixture() {
  const image = document.createElement('img')
  Object.defineProperties(image, {
    naturalWidth: { configurable: true, value: 8 },
    naturalHeight: { configurable: true, value: 8 },
  })
  return image
}

function setDecoration(pseudoStyle: CSSStyleDeclaration, overrides: Record<string, string> = {}) {
  const values: Record<string, string> = {
    'text-decoration-line': 'underline',
    'text-decoration-style': 'solid',
    'text-decoration-skip-ink': 'none',
    'text-decoration-thickness': '2px',
    'text-decoration-color': 'currentcolor',
    'text-underline-offset': '2px',
    'text-underline-position': 'auto',
    ...overrides,
  }
  const original = pseudoStyle.getPropertyValue.bind(pseudoStyle)
  vi.spyOn(pseudoStyle, 'getPropertyValue').mockImplementation(
    (name: string) => values[name] ?? original(name)
  )
  Object.defineProperty(pseudoStyle, 'textDecorationLine', {
    configurable: true,
    value: values['text-decoration-line'],
  })
  vi.stubGlobal('CSS', {
    supports: (property: string, input: string) => property === 'color' && !!input,
  })
}

function setPseudoProperty(pseudoStyle: CSSStyleDeclaration, property: string, value: string) {
  Object.defineProperty(pseudoStyle, property, { configurable: true, value })
}

function bitmapFixture(textWidth = 30) {
  const bitmap = document.createElement('canvas')
  const context = {
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    textBaseline: '',
    letterSpacing: '',
    resetTransform: vi.fn(),
    setTransform: vi.fn(),
    scale: vi.fn(),
    fillText: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    measureText: vi.fn((value: string) => ({
      width: value === 'Mg' ? 10 : textWidth,
      fontBoundingBoxAscent: 12,
      fontBoundingBoxDescent: 3,
      actualBoundingBoxAscent: 10,
      actualBoundingBoxDescent: 3,
    })),
  }
  vi.spyOn(bitmap, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
  vi.mocked(paintBox).mockReturnValue(bitmap)
  return { bitmap, context }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.resetAllMocks()
  vi.unstubAllGlobals()
})

describe('pseudo-element content parsing', () => {
  it.each([
    ['"NEW"', { status: 'text', text: 'NEW' }],
    ['\'a "quoted" word\'', { status: 'text', text: 'a "quoted" word' }],
    ['"a \\"b\\" c"', { status: 'text', text: 'a "b" c' }],
    ['"a" "b"', { status: 'text', text: 'ab' }],
    ['"hex \\41 escape"', { status: 'text', text: 'hex Aescape' }],
    ['""', { status: 'empty' }],
    ["''", { status: 'empty' }],
  ] as const)('accepts %s', (content, expected) => {
    expect(parsePseudoTextContent(content)).toEqual(expected)
  })

  it.each([
    'counter(item)',
    'counters(item, ".")',
    'attr(data-label)',
    'url(/dot.png)',
    'open-quote',
    '"a" counter(item)',
    '"a "nested" b"',
    '"unterminated',
  ])('rejects complex content %s', (content) => {
    expect(parsePseudoTextContent(content).status).toBe('unsupported')
  })

  it('keeps the exact fallback reasons for legacy unsupported content shapes', () => {
    expect(parsePseudoTextContent('counter(item)')).toEqual({
      status: 'unsupported',
      reason: 'Complex pseudo-element content requires native HTML rendering',
    })
    expect(parsePseudoTextContent('"a "nested" b"')).toEqual({
      status: 'unsupported',
      reason:
        'Multiple or nested pseudo-element content strings require native HTML rendering',
    })
    expect(parsePseudoTextContent('"a" counter(item)')).toEqual({
      status: 'unsupported',
      reason:
        'Multiple or nested pseudo-element content strings require native HTML rendering',
    })
    expect(parsePseudoTextContent('"unterminated')).toEqual({
      status: 'unsupported',
      reason: 'Unterminated pseudo-element content requires native HTML rendering',
    })
  })

  it('concatenates adjacent strings with mixed quotes, empty strings and CSS whitespace', () => {
    expect(parsePseudoTextContent('"a" \'b\' "c"')).toEqual({ status: 'text', text: 'abc' })
    expect(parsePseudoTextContent('"" \'\' "x"')).toEqual({ status: 'text', text: 'x' })
    expect(parsePseudoTextContent('"" ""')).toEqual({ status: 'empty' })
    expect(parsePseudoTextContent('"a""b"')).toEqual({ status: 'text', text: 'ab' })
    expect(parsePseudoTextContent('"a"\t\'b\'\n"c"')).toEqual({ status: 'text', text: 'abc' })
  })

  it('decodes bounded hex escapes and consumes one following CSS whitespace', () => {
    expect(parsePseudoTextContent('"\\41"')).toEqual({ status: 'text', text: 'A' })
    expect(parsePseudoTextContent('"\\000041b"')).toEqual({ status: 'text', text: 'Ab' })
    expect(parsePseudoTextContent('"\\41  B"')).toEqual({ status: 'text', text: 'A B' })
    expect(parsePseudoTextContent('"\\9 x"')).toEqual({ status: 'text', text: '\tx' })
    expect(parsePseudoTextContent('"\\1F600"')).toEqual({
      status: 'text',
      text: String.fromCodePoint(0x1f600),
    })
    expect(parsePseudoTextContent('"\\10FFFF"')).toEqual({
      status: 'text',
      text: String.fromCodePoint(0x10ffff),
    })
  })

  it('decodes simple backslash, quote and slash escapes', () => {
    expect(parsePseudoTextContent('"a\\\\b"')).toEqual({ status: 'text', text: 'a\\b' })
    expect(parsePseudoTextContent('"a\\/b"')).toEqual({ status: 'text', text: 'a/b' })
    expect(parsePseudoTextContent('"a\\\'b"')).toEqual({ status: 'text', text: "a'b" })
    expect(parsePseudoTextContent("'a\\'b'")).toEqual({ status: 'text', text: "a'b" })
  })

  it('rejects invalid code points and other escapes with the escape reason', () => {
    const reason = 'Complex pseudo-element content escapes require native HTML rendering'
    for (const content of ['"\\0"', '"\\D800"', '"\\DFFF"', '"\\110000"', '"\\FFFFFF"', '"\\q"']) {
      expect(parsePseudoTextContent(content), content).toEqual({ status: 'unsupported', reason })
    }
  })

  it('rejects line-break code points with the line break reason', () => {
    const reason = 'Pseudo-element generated text line breaks require native HTML rendering'
    for (const content of ['"\\A"', '"\\D"', '"\\2028"', '"\\2029"']) {
      expect(parsePseudoTextContent(content), content).toEqual({ status: 'unsupported', reason })
    }
  })

  it('enforces text length and escape limits deterministically', () => {
    expect(parsePseudoTextContent('"abcd"', { maxTextLength: 3, maxEscapes: 256 })).toEqual({
      status: 'unsupported',
      reason: 'Pseudo-element content exceeds the safe text limit',
    })
    expect(parsePseudoTextContent('"\\\\a\\\\b"', { maxTextLength: 4096, maxEscapes: 1 })).toEqual({
      status: 'unsupported',
      reason: 'Pseudo-element content escapes exceed the safe limit',
    })
  })

  it('fails closed for malformed limits without mutating them', () => {
    const malformed: PseudoTextParseLimits[] = [
      { maxTextLength: 0, maxEscapes: 256 },
      { maxTextLength: -1, maxEscapes: 256 },
      { maxTextLength: Number.NaN, maxEscapes: 256 },
      { maxTextLength: Number.POSITIVE_INFINITY, maxEscapes: 256 },
      { maxTextLength: 1.5, maxEscapes: 256 },
      { maxTextLength: 4096, maxEscapes: 0 },
      { maxTextLength: 4096, maxEscapes: Number.NaN },
    ]
    for (const limits of malformed) {
      expect(parsePseudoTextContent('"a"', limits).status, JSON.stringify(limits)).toBe(
        'unsupported'
      )
    }
    const limits: PseudoTextParseLimits = { maxTextLength: 10, maxEscapes: 10 }
    const first = parsePseudoTextContent('"\\41 B"', limits)
    const second = parsePseudoTextContent('"\\41 B"', limits)
    expect(first).toEqual({ status: 'text', text: 'AB' })
    expect(second).toEqual(first)
    expect(limits).toEqual({ maxTextLength: 10, maxEscapes: 10 })
  })

  it('extracts a single background URL layer only', () => {
    expect(singlePseudoBackgroundUrl('url("/dot.png")')).toBe('/dot.png')
    expect(singlePseudoBackgroundUrl('url(/dot.png)')).toBe('/dot.png')
    expect(singlePseudoBackgroundUrl('url(/a.png), linear-gradient(red, blue)')).toBeNull()
    expect(singlePseudoBackgroundUrl('linear-gradient(red, blue)')).toBeNull()
    expect(singlePseudoBackgroundUrl('none')).toBeNull()
  })
})

describe('pseudo-element generated text plans', () => {
  it('measures simple quoted text on the proven absolute box', () => {
    const { element, pseudoStyle, read } = fixture()
    pseudoStyle.content = '"NEW"'
    expect(measurePseudoContent(element, '::before', read)).toMatchObject({
      status: 'ready',
      kind: 'text',
      text: 'NEW',
      pseudo: '::before',
      rect: { x: 52, y: 88, width: 80, height: 30 },
    })
  })

  it('returns none for absent and empty content without a background image', () => {
    const { element, pseudoStyle, read } = fixture()
    expect(measurePseudoContent(element, '::before', read)).toEqual({ status: 'none' })
    pseudoStyle.content = 'none'
    expect(measurePseudoContent(element, '::before', read)).toEqual({ status: 'none' })
  })

  it('keeps counters, replaced content and unsupported layouts on fallback', () => {
    const { element, pseudoStyle, read } = fixture()
    for (const content of ['counter(item)', 'attr(data-label)', 'url(/dot.png)']) {
      Object.defineProperty(pseudoStyle, 'content', { configurable: true, value: content })
      expect(measurePseudoContent(element, '::before', read).status, content).toBe('unsupported')
    }
    Object.defineProperty(pseudoStyle, 'content', { configurable: true, value: '"NEW"' })
    pseudoStyle.position = 'static'
    expect(measurePseudoContent(element, '::before', read).status).toBe('unsupported')
  })

  it('rejects unsupported decorations, masked and mismatched-line-height generated text', () => {
    const { element, pseudoStyle, read } = fixture()
    pseudoStyle.content = '"NEW"'
    Object.defineProperty(pseudoStyle, 'textDecorationLine', {
      configurable: true,
      value: 'underline',
    })
    expect(measurePseudoContent(element, '::before', read)).toEqual({
      status: 'unsupported',
      reason: 'Decorated pseudo-element generated text requires native HTML rendering',
    })
    Object.defineProperty(pseudoStyle, 'textDecorationLine', {
      configurable: true,
      value: 'none',
    })
    pseudoStyle.lineHeight = '24px'
    expect(measurePseudoContent(element, '::before', read).status).toBe('unsupported')
    pseudoStyle.lineHeight = '16px'
    Object.defineProperty(pseudoStyle, 'maskImage', {
      configurable: true,
      value: 'linear-gradient(rgb(0, 0, 0), rgb(0, 0, 0))',
    })
    expect(measurePseudoContent(element, '::before', read).status).toBe('unsupported')
  })

  it('measures supported generated text decoration', () => {
    const { element, pseudoStyle, read } = fixture()
    pseudoStyle.content = '"NEW"'
    setDecoration(pseudoStyle, {
      'text-decoration-line': 'underline line-through overline',
      'text-decoration-color': 'rgb(255, 0, 0)',
    })
    expect(measurePseudoContent(element, '::before', read)).toMatchObject({
      status: 'ready',
      kind: 'text',
      text: 'NEW',
      decoration: {
        lines: ['underline', 'line-through', 'overline'],
        style: 'solid',
        color: 'rgb(255, 0, 0)',
        thickness: 2,
        offset: 2,
      },
    })
  })

  it('rejects generated text combined with a background image', () => {
    const { element, pseudoStyle, read } = fixture()
    pseudoStyle.content = '"NEW"'
    pseudoStyle.backgroundImage = 'url("/dot.png")'
    expect(
      measurePseudoContent(element, '::before', read, {
        images: new Map([['/dot.png', imageFixture()]]),
      }).status
    ).toBe('unsupported')
  })
})

describe('pseudo-element background image plans', () => {
  it('measures a single URL background supplied through the injected image map', () => {
    const { element, pseudoStyle, read } = fixture()
    pseudoStyle.backgroundImage = 'url("/dot.png")'
    const image = imageFixture()
    const result = measurePseudoContent(element, '::before', read, {
      images: new Map([['/dot.png', image]]),
    })
    expect(result).toMatchObject({
      status: 'ready',
      kind: 'image',
      source: '/dot.png',
      rect: { x: 52, y: 88, width: 80, height: 30 },
    })
    if (result.status === 'ready') expect(result.image).toBe(image)
  })

  it('resolves the image through the injected loader', () => {
    const { element, pseudoStyle, read } = fixture()
    pseudoStyle.backgroundImage = 'url("/dot.png")'
    const loadImage = vi.fn(() => imageFixture())
    const result = measurePseudoContent(element, '::before', read, { loadImage })
    expect(result).toMatchObject({ status: 'ready', kind: 'image', source: '/dot.png' })
    expect(loadImage).toHaveBeenCalledWith('/dot.png')
  })

  it('falls back without an injected image, for unloaded images and layered backgrounds', () => {
    const { element, pseudoStyle, read } = fixture()
    pseudoStyle.backgroundImage = 'url("/dot.png")'
    expect(measurePseudoContent(element, '::before', read).status).toBe('unsupported')
    const unloaded = document.createElement('img')
    expect(
      measurePseudoContent(element, '::before', read, {
        images: new Map([['/dot.png', unloaded]]),
      }).status
    ).toBe('unsupported')
    pseudoStyle.backgroundImage = 'url("/dot.png"), linear-gradient(red, blue)'
    expect(
      measurePseudoContent(element, '::before', read, {
        images: new Map([['/dot.png', imageFixture()]]),
      }).status
    ).toBe('unsupported')
  })

  it('reports a loading image separately from an unavailable image', () => {
    const { element, pseudoStyle, read } = fixture()
    pseudoStyle.backgroundImage = 'url("/dot.png")'
    expect(
      measurePseudoContent(element, '::before', read, {
        loadImage: () => undefined,
        isImageLoading: (source) => source === '/dot.png',
      })
    ).toEqual({
      status: 'unsupported',
      reason: 'Pseudo-element background image is loading',
    })
    expect(
      measurePseudoContent(element, '::before', read, {
        loadImage: () => undefined,
        isImageLoading: () => false,
      })
    ).toEqual({
      status: 'unsupported',
      reason: 'Pseudo-element background image is not available from the injected asset loader',
    })
  })
})

describe('pseudo-element background paint expansion', () => {
  function imagePlan(overrides: Record<string, string> = {}) {
    const { element, pseudoStyle, read } = fixture()
    pseudoStyle.backgroundImage = 'url("/dot.png")'
    for (const [property, value] of Object.entries(overrides))
      setPseudoProperty(pseudoStyle, property, value)
    return measurePseudoContent(element, '::before', read, {
      images: new Map([['/dot.png', imageFixture()]]),
    })
  }

  it.each(['50% 50%', '120px auto', 'auto 40px', '10px', 'cover', 'contain', '100% 100%'])(
    'accepts background size %s',
    (backgroundSize) => {
      expect(imagePlan({ backgroundSize })).toMatchObject({ status: 'ready', kind: 'image' })
    }
  )

  it.each(['center', 'right bottom', 'left 10px top 20px', 'calc(100% - 10px) 0%', '10px 20px'])(
    'accepts background position %s',
    (backgroundPosition) => {
      expect(imagePlan({ backgroundPosition })).toMatchObject({ status: 'ready', kind: 'image' })
    }
  )

  it.each([
    'no-repeat',
    'repeat-x',
    'repeat-y',
    'space',
    'round',
    'repeat no-repeat',
    'space round',
  ])('accepts background repeat %s', (backgroundRepeat) => {
    expect(imagePlan({ backgroundRepeat })).toMatchObject({ status: 'ready', kind: 'image' })
  })

  it.each([
    '0px 10px',
    '-10px 10px',
    'calc(50% + 10px) auto',
    'var(--size)',
    '10em 10px',
    'cover auto',
    '10px 20px 30px',
  ])('rejects background size %s', (backgroundSize) => {
    expect(imagePlan({ backgroundSize })).toEqual({
      status: 'unsupported',
      reason: 'Pseudo-element background sizing requires native HTML rendering',
    })
  })

  it.each(['left 10px right 20px center', '10px 20px 30px 40px 50px'])(
    'rejects background position %s',
    (backgroundPosition) => {
      expect(imagePlan({ backgroundPosition })).toEqual({
        status: 'unsupported',
        reason: 'Pseudo-element background position requires native HTML rendering',
      })
    }
  )

  it.each(['repeat-x no-repeat', 'banana', 'repeat repeat repeat'])(
    'rejects background repeat %s',
    (backgroundRepeat) => {
      expect(imagePlan({ backgroundRepeat })).toEqual({
        status: 'unsupported',
        reason: 'Pseudo-element background repeat requires native HTML rendering',
      })
    }
  )

  it('fails closed when paintBox reports an issue for an expanded background', () => {
    const { element, pseudoStyle, read } = fixture()
    pseudoStyle.backgroundImage = 'url("/dot.png")'
    setPseudoProperty(pseudoStyle, 'backgroundSize', '50% 50%')
    setPseudoProperty(pseudoStyle, 'backgroundRepeat', 'repeat-x')
    const { bitmap } = bitmapFixture()
    vi.mocked(paintBox).mockImplementation((_style, _width, _height, _ratio, issues) => {
      issues.add('Unsupported background repeat requires native HTML rendering')
      return bitmap
    })
    const result = paintPseudoContent(element, '::before', 2, read, {
      images: new Map([['/dot.png', imageFixture()]]),
    })
    expect(result).toEqual({
      status: 'unsupported',
      reason: 'Unsupported background repeat requires native HTML rendering',
    })
  })
})

describe('pseudo-element content painting', () => {
  it('paints generated text at the content-box origin', () => {
    const { element, pseudoStyle, read } = fixture()
    pseudoStyle.content = '"NEW"'
    const { bitmap, context } = bitmapFixture()
    const result = paintPseudoContent(element, '::before', 2, read)
    expect(result).toMatchObject({ status: 'ready', kind: 'text', text: 'NEW' })
    if (result.status === 'ready') expect(result.bitmap).toBe(bitmap)
    expect(context.fillText).toHaveBeenCalledWith('NEW', 0, 12)
  })

  it('centers generated text and paints through the injected background image', () => {
    const { element, pseudoStyle, read } = fixture()
    pseudoStyle.content = '"NEW"'
    pseudoStyle.textAlign = 'center'
    const { context } = bitmapFixture()
    expect(paintPseudoContent(element, '::before', 2, read).status).toBe('ready')
    expect(context.fillText).toHaveBeenCalledWith('NEW', 25, 12)

    const imageCase = fixture()
    imageCase.pseudoStyle.backgroundImage = 'url("/dot.png")'
    const image = imageFixture()
    bitmapFixture()
    const painted = paintPseudoContent(imageCase.element, '::after', 2, imageCase.read, {
      images: new Map([['/dot.png', image]]),
    })
    expect(painted).toMatchObject({ status: 'ready', kind: 'image', source: '/dot.png' })
    const calls = vi.mocked(paintBox).mock.calls
    const images = calls[calls.length - 1]?.[5]
    expect(images?.get('/dot.png')).toBe(image)
  })

  it('paints solid underline before text and line-through and overline after text', () => {
    const { element, pseudoStyle, read } = fixture()
    pseudoStyle.content = '"NEW"'
    setDecoration(pseudoStyle, {
      'text-decoration-line': 'underline line-through overline',
      'text-decoration-color': 'rgb(255, 0, 0)',
    })
    const { context } = bitmapFixture()
    expect(paintPseudoContent(element, '::before', 2, read).status).toBe('ready')
    expect(context.fillRect.mock.calls).toEqual([
      [0, 14, 30, 2],
      [0, 7.2, 30, 2],
      [0, 0, 30, 2],
    ])
    expect(context.fillRect.mock.invocationCallOrder[0]).toBeLessThan(
      context.fillText.mock.invocationCallOrder[0] as number
    )
    expect(context.fillRect.mock.invocationCallOrder[1]).toBeGreaterThan(
      context.fillText.mock.invocationCallOrder[0] as number
    )
    expect(context.fillStyle).toBe('rgb(0, 0, 0)')
  })

  it('paints dotted underline before generated text', () => {
    const { element, pseudoStyle, read } = fixture()
    pseudoStyle.content = '"NEW"'
    setDecoration(pseudoStyle, { 'text-decoration-style': 'dotted' })
    const { context } = bitmapFixture()
    expect(paintPseudoContent(element, '::before', 2, read).status).toBe('ready')
    expect(context.fillRect.mock.calls[0]).toEqual([0, 14, 2, 2])
    expect(context.fillRect.mock.calls.length).toBeGreaterThan(1)
    expect(context.fillRect.mock.invocationCallOrder[0]).toBeLessThan(
      context.fillText.mock.invocationCallOrder[0] as number
    )
  })

  it('paints dashed underline before generated text', () => {
    const { element, pseudoStyle, read } = fixture()
    pseudoStyle.content = '"NEW"'
    setDecoration(pseudoStyle, { 'text-decoration-style': 'dashed' })
    const { context } = bitmapFixture()
    expect(paintPseudoContent(element, '::before', 2, read).status).toBe('ready')
    expect(context.fillRect.mock.calls[0]).toEqual([0, 14, 4, 2])
    expect(context.fillRect.mock.calls.length).toBeGreaterThan(1)
  })

  it('paints wavy underline with the shared decoration painter', () => {
    const { element, pseudoStyle, read } = fixture()
    pseudoStyle.content = '"NEW"'
    setDecoration(pseudoStyle, { 'text-decoration-style': 'wavy' })
    const { context } = bitmapFixture()
    expect(paintPseudoContent(element, '::before', 2, read).status).toBe('ready')
    expect(context.beginPath).toHaveBeenCalled()
    expect(context.moveTo).toHaveBeenCalled()
    expect(context.lineTo).toHaveBeenCalled()
    expect(context.stroke).toHaveBeenCalled()
    expect(context.fillText).toHaveBeenCalled()
  })

  it('falls back before painting when a decoration exceeds the measured box', () => {
    const cases: Record<string, string>[] = [
      { 'text-underline-offset': '30px' },
      { 'text-decoration-line': 'overline', 'text-decoration-style': 'wavy' },
    ]
    for (const overrides of cases) {
      const { element, pseudoStyle, read } = fixture()
      pseudoStyle.content = '"NEW"'
      setDecoration(pseudoStyle, overrides)
      const { context } = bitmapFixture()
      expect(paintPseudoContent(element, '::before', 2, read)).toMatchObject({
        status: 'unsupported',
        reason: 'Pseudo-element generated text exceeds its measured box',
      })
      expect(context.fillText).not.toHaveBeenCalled()
      expect(context.fillRect).not.toHaveBeenCalled()
      expect(context.stroke).not.toHaveBeenCalled()
    }
  })

  it('falls back when generated text overflows the measured box', () => {
    const { element, pseudoStyle, read } = fixture()
    pseudoStyle.content = '"overflow"'
    const { context } = bitmapFixture(999)
    const result = paintPseudoContent(element, '::before', 2, read)
    expect(result.status).toBe('unsupported')
    expect(context.fillText).not.toHaveBeenCalled()
  })

  it('falls back for complex content without invoking the box painter', () => {
    const { element, pseudoStyle, read } = fixture()
    Object.defineProperty(pseudoStyle, 'content', {
      configurable: true,
      value: 'counter(item)',
    })
    bitmapFixture()
    expect(paintPseudoContent(element, '::before', 2, read).status).toBe('unsupported')
    expect(paintBox).not.toHaveBeenCalled()
  })
})
