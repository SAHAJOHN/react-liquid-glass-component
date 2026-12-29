import { afterEach, describe, expect, it, vi } from 'vitest'
import { paintBox } from '../scene/paint-box'
import {
  measurePseudoContent,
  paintPseudoContent,
  parsePseudoTextContent,
  singlePseudoBackgroundUrl,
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

function bitmapFixture(textWidth = 30) {
  const bitmap = document.createElement('canvas')
  const context = {
    font: '',
    fillStyle: '',
    textBaseline: '',
    letterSpacing: '',
    resetTransform: vi.fn(),
    setTransform: vi.fn(),
    scale: vi.fn(),
    fillText: vi.fn(),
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
})

describe('pseudo-element content parsing', () => {
  it.each([
    ['"NEW"', { status: 'text', text: 'NEW' }],
    ['\'a "quoted" word\'', { status: 'text', text: 'a "quoted" word' }],
    ['"a \\"b\\" c"', { status: 'text', text: 'a "b" c' }],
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
    '"a" "b"',
    '"a" counter(item)',
    '"a "nested" b"',
    '"unterminated',
    '"hex \\41 escape"',
  ])('rejects complex content %s', (content) => {
    expect(parsePseudoTextContent(content).status).toBe('unsupported')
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
    for (const content of ['counter(item)', 'attr(data-label)', 'url(/dot.png)', '"a" "b"']) {
      Object.defineProperty(pseudoStyle, 'content', { configurable: true, value: content })
      expect(measurePseudoContent(element, '::before', read).status, content).toBe('unsupported')
    }
    Object.defineProperty(pseudoStyle, 'content', { configurable: true, value: '"NEW"' })
    pseudoStyle.position = 'static'
    expect(measurePseudoContent(element, '::before', read).status).toBe('unsupported')
  })

  it('rejects decorated, masked and mismatched-line-height generated text', () => {
    const { element, pseudoStyle, read } = fixture()
    pseudoStyle.content = '"NEW"'
    Object.defineProperty(pseudoStyle, 'textDecorationLine', {
      configurable: true,
      value: 'underline',
    })
    expect(measurePseudoContent(element, '::before', read).status).toBe('unsupported')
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
