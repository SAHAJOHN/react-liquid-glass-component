import { afterEach, describe, expect, it, vi } from 'vitest'
import { inspectBlurredText, paintBlurredText } from '../scene/blurred-text-plan'

function fixture() {
  const root = document.createElement('main')
  const owner = document.createElement('p')
  const text = document.createTextNode('Hello')
  owner.append(text)
  root.append(owner)
  document.body.append(root)

  const defaults: Record<string, string> = {
    display: 'block',
    visibility: 'visible',
    opacity: '1',
    position: 'static',
    filter: 'none',
    backdropFilter: 'none',
    boxShadow: 'none',
    textShadow: 'none',
    outlineStyle: 'none',
    clipPath: 'none',
    maskImage: 'none',
    borderImageSource: 'none',
    mixBlendMode: 'normal',
    perspective: 'none',
    transform: 'none',
    transformStyle: 'flat',
    translate: 'none',
    rotate: 'none',
    scale: 'none',
    contentVisibility: 'visible',
    overflowX: 'visible',
    overflowY: 'visible',
    backgroundClip: 'border-box',
    backgroundColor: 'rgba(0, 0, 0, 0)',
    backgroundImage: 'none',
    borderTopWidth: '0px',
    borderRightWidth: '0px',
    borderBottomWidth: '0px',
    borderLeftWidth: '0px',
    textDecorationLine: 'none',
    textTransform: 'none',
    wordSpacing: '0px',
    writingMode: 'horizontal-tb',
    direction: 'ltr',
    font: '16px sans-serif',
    fontSize: '16px',
    fontFamily: 'sans-serif',
    fontWeight: '400',
    fontStyle: 'normal',
    fontVariationSettings: 'normal',
    fontFeatureSettings: 'normal',
    letterSpacing: '0px',
    lineHeight: 'normal',
    textAlign: 'start',
    color: 'rgb(0, 0, 0)',
    clip: 'auto',
  }
  const style = (overrides: Record<string, string> = {}) => {
    const result = document.createElement('div').style
    for (const [key, value] of Object.entries({ ...defaults, ...overrides }))
      Object.defineProperty(result, key, { value, writable: true, configurable: true })
    vi.spyOn(result, 'getPropertyValue').mockImplementation((name) => {
      if (name === '-webkit-text-fill-color') return result.color
      const camel = name.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase())
      return Object.prototype.hasOwnProperty.call(result, camel) ? Reflect.get(result, camel) : ''
    })
    return result
  }
  const ownerStyle = style({ filter: 'blur(5px)' })
  const rootStyle = style()
  const pseudoStyle = style({ content: 'none' })
  const readStyle = vi.fn((element: Element, pseudo?: string | null) => {
    if (pseudo) return pseudoStyle
    if (element === owner) return ownerStyle
    if (element === root) return rootStyle
    if (element instanceof HTMLBRElement) return style({ display: 'inline' })
    throw new Error('Unexpected element')
  })
  let bounds = new DOMRect(25.25, 50.5, 100.25, 20.75)
  let fragments = [bounds]
  const nodeBounds = new Map<Node, DOMRect>()
  vi.spyOn(document, 'createRange').mockImplementation(() => {
    let selected: Node | undefined
    return {
      selectNodeContents: (node: Node) => {
        selected = node
      },
      setStart: (node: Node) => {
        selected = node
      },
      setEnd: vi.fn(),
      getBoundingClientRect: () => (selected && nodeBounds.get(selected)) || bounds,
      getClientRects: () => {
        const selectedBounds = selected && nodeBounds.get(selected)
        return selectedBounds ? [selectedBounds] : fragments
      },
    } as unknown as Range
  })
  const drawing = {
    font: '',
    fillStyle: '',
    textBaseline: '',
    letterSpacing: '',
    scale: vi.fn(),
    translate: vi.fn(),
    fillText: vi.fn(),
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    measureText: vi.fn(() => ({
      fontBoundingBoxAscent: 12,
      actualBoundingBoxLeft: 0,
      actualBoundingBoxRight: 40,
      actualBoundingBoxAscent: 10,
      actualBoundingBoxDescent: 3,
    })),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    drawing as unknown as CanvasRenderingContext2D
  )
  const inspect = (rasterScale = 1.5) =>
    inspectBlurredText({ element: owner, root, rasterScale, readStyle, shouldSkip: () => false })
  return {
    root,
    owner,
    text,
    ownerStyle,
    rootStyle,
    pseudoStyle,
    readStyle,
    drawing,
    inspect,
    setBounds(next: DOMRect) {
      bounds = next
      fragments = [next]
    },
    setFragments(next: DOMRect[]) {
      fragments = next
    },
    setNodeBounds(node: Node, next: DOMRect) {
      nodeBounds.set(node, next)
    },
  }
}

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

describe('blurred text source plan', () => {
  it('paints padded unblurred text with exact viewport-to-texture mapping', () => {
    const { text, inspect, drawing } = fixture()
    const inspection = inspect()
    if (!inspection) throw new Error('expected safe text')
    expect(inspection).toMatchObject({
      status: 'ready',
      node: text,
      sourceRect: { x: 7.25, y: 32.5, width: 136.25, height: 56.75 },
      sigma: 5,
      rasterScale: 1.5,
    })
    const result = paintBlurredText(inspection)
    if (!result) throw new Error('expected source bitmap')
    expect(result.bitmap.width).toBe(Math.ceil(result.sourceRect.width * result.rasterScale))
    expect(result.bitmap.height).toBe(Math.ceil(result.sourceRect.height * result.rasterScale))
    expect(drawing.fillText).toHaveBeenCalledOnce()
  })

  it('reuses the same bitmap when only blur sigma or absolute position changes', () => {
    const { ownerStyle, inspect, setBounds, drawing } = fixture()
    const initial = inspect()
    if (!initial) throw new Error('expected inspection')
    const first = paintBlurredText(initial)
    if (!first) throw new Error('expected bitmap')
    ownerStyle.filter = 'blur(2px)'
    setBounds(new DOMRect(25.25, 10.5, 100.25, 20.75))
    const next = inspect()
    if (!next) throw new Error('expected next inspection')
    expect(next.cacheKey).toBe(initial.cacheKey)
    const reused = paintBlurredText(next, first)
    expect(reused?.bitmap).toBe(first.bitmap)
    expect(reused?.sigma).toBe(2)
    expect(reused?.sourceRect.y).toBe(first.sourceRect.y - 40)
    expect(drawing.fillText).toHaveBeenCalledOnce()
  })

  it('invalidates the cache when the relative text fragment layout changes', () => {
    const { inspect, setFragments } = fixture()
    const first = inspect()
    if (!first) throw new Error('expected inspection')
    setFragments([new DOMRect(30.25, 50.5, 95.25, 20.75)])
    const moved = inspect()
    expect(moved?.cacheKey).not.toBe(first.cacheKey)
  })

  it('composites line-break separated text before applying the GPU blur', () => {
    const { owner, text, inspect, drawing, setNodeBounds } = fixture()
    const second = document.createTextNode('world')
    owner.append(document.createElement('br'), second)
    setNodeBounds(text, new DOMRect(25, 50, 60, 20))
    setNodeBounds(second, new DOMRect(35, 80, 80, 20))
    const plan = inspect(1)
    if (!plan) throw new Error('expected multiline text')
    expect(plan.sourceRect).toEqual({ x: 7, y: 32, width: 126, height: 86 })
    const paint = paintBlurredText(plan)
    expect(paint?.bitmap.width).toBe(126)
    expect(paint?.bitmap.height).toBe(86)
    expect(drawing.drawImage).toHaveBeenCalledTimes(2)
    expect(drawing.drawImage.mock.calls.map((call) => call.slice(1))).toEqual([
      [0, 0],
      [10, 30],
    ])

    setNodeBounds(text, new DOMRect(25, 10, 60, 20))
    setNodeBounds(second, new DOMRect(35, 40, 80, 20))
    const moved = inspect(1)
    if (!moved) throw new Error('expected moved multiline text')
    expect(moved.cacheKey).toBe(plan.cacheKey)
    expect(paintBlurredText(moved, paint ?? undefined)?.bitmap).toBe(paint?.bitmap)
    setNodeBounds(second, new DOMRect(40, 40, 80, 20))
    expect(inspect(1)?.cacheKey).not.toBe(plan.cacheKey)
  })

  it('fails closed for nested elements and non-text line break sequences', () => {
    const { owner, inspect } = fixture()
    owner.append(document.createElement('br'), document.createElement('span'))
    expect(inspect()).toBeNull()
    owner.lastChild?.replaceWith(document.createTextNode('world'))
    expect(inspect()).not.toBeNull()
    owner.querySelector('br')?.setAttribute('data-liquid-glass-ignore', '')
    expect(inspect()).toBeNull()
  })

  it('rejects protected ancestry before reading text or computed pseudo content', () => {
    const { owner, text, root, readStyle } = fixture()
    owner.setAttribute('data-liquid-glass-ignore', '')
    Object.defineProperty(text, 'data', {
      configurable: true,
      get: () => {
        throw new Error('protected text was read')
      },
    })
    expect(
      inspectBlurredText({
        element: owner,
        root,
        rasterScale: 1,
        readStyle,
        shouldSkip: () => false,
      })
    ).toBeNull()
    expect(readStyle).not.toHaveBeenCalled()
  })

  it('rejects a protected ancestor outside the scene root before reading the leaf', () => {
    const { root, text, owner, readStyle } = fixture()
    const protectedWrapper = document.createElement('div')
    protectedWrapper.setAttribute('data-liquid-glass-ignore', '')
    document.body.append(protectedWrapper)
    protectedWrapper.append(root)
    Object.defineProperty(text, 'data', {
      configurable: true,
      get: () => {
        throw new Error('protected text was read')
      },
    })
    expect(
      inspectBlurredText({
        element: owner,
        root,
        rasterScale: 1,
        readStyle,
        shouldSkip: () => false,
      })
    ).toBeNull()
    expect(readStyle).not.toHaveBeenCalled()
  })

  it('rejects a form, editable parent, foreground marker, and nested text elements', () => {
    const a = fixture()
    const form = document.createElement('form')
    a.root.replaceChildren(form)
    form.append(a.owner)
    expect(a.inspect()).toBeNull()
    const b = fixture()
    b.owner.setAttribute('contenteditable', 'true')
    expect(b.inspect()).toBeNull()
    const c = fixture()
    c.owner.setAttribute('data-liquid-glass-foreground', '')
    expect(c.inspect()).toBeNull()
    const d = fixture()
    d.owner.append(document.createElement('br'))
    expect(d.inspect()).toBeNull()
  })

  it.each([
    ['multiple filters', 'filter', 'blur(5px) brightness(0.5)'],
    ['own clipping', 'overflowX', 'hidden'],
    ['background paint', 'backgroundColor', 'rgb(255, 255, 255)'],
    ['border', 'borderTopWidth', '1px'],
    ['shadow', 'textShadow', 'black 1px 1px 2px'],
    ['outline', 'outlineStyle', 'solid'],
    ['mask', 'maskImage', 'linear-gradient(black, transparent)'],
    ['clip path', 'clipPath', 'inset(2px)'],
    ['unsupported scale', 'scale', '0.8'],
    ['vertical text', 'writingMode', 'vertical-rl'],
    ['word spacing', 'wordSpacing', '2px'],
    ['font variations', 'fontVariationSettings', '"wght" 700'],
    ['font features', 'fontFeatureSettings', '"kern" 0'],
  ])('rejects %s', (_label, property, value) => {
    const { ownerStyle, inspect } = fixture()
    Reflect.set(ownerStyle, property, value)
    expect(inspect()).toBeNull()
  })

  it('rejects ancestor filters, rotations and partial opacity', () => {
    const { rootStyle, inspect } = fixture()
    rootStyle.filter = 'blur(1px)'
    expect(inspect()).toBeNull()
    rootStyle.filter = 'none'
    rootStyle.transform = 'matrix(0, 1, -1, 0, 0, 0)'
    expect(inspect()).toBeNull()
    rootStyle.transform = 'none'
    rootStyle.opacity = '0.5'
    expect(inspect()).toBeNull()
  })

  it('rejects generated content, unsupported geometry and missing ink metrics', () => {
    const { pseudoStyle, inspect, drawing, setBounds } = fixture()
    pseudoStyle.content = '"generated"'
    expect(inspect()).toBeNull()
    pseudoStyle.content = 'none'
    setBounds(new DOMRect(0, 0, 0, 20))
    expect(inspect()).toBeNull()
    setBounds(new DOMRect(0, 0, 100, 20))
    const inspection = inspect()
    if (!inspection) throw new Error('expected inspection')
    drawing.measureText.mockReturnValue({
      fontBoundingBoxAscent: Number.NaN,
      actualBoundingBoxLeft: 0,
      actualBoundingBoxRight: 40,
      actualBoundingBoxAscent: 10,
      actualBoundingBoxDescent: 3,
    })
    expect(paintBlurredText(inspection)).toBeNull()
  })

  it('rejects ink exceeding its padding and refuses wrongly sized cached bitmaps', () => {
    const { inspect, drawing } = fixture()
    const inspection = inspect()
    if (!inspection) throw new Error('expected inspection')
    drawing.measureText.mockReturnValue({
      fontBoundingBoxAscent: 12,
      actualBoundingBoxLeft: 1000,
      actualBoundingBoxRight: 40,
      actualBoundingBoxAscent: 10,
      actualBoundingBoxDescent: 3,
    })
    expect(paintBlurredText(inspection)).toBeNull()
    expect(
      paintBlurredText(inspection, {
        node: inspection.node,
        cacheKey: inspection.cacheKey,
        bitmap: document.createElement('canvas'),
      })
    ).toBeNull()
  })
})
