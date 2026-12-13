import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSceneCompiler } from '../scene/dom-scene'
import { samplingRelationToRegions } from '../scene/sampling-boundary'
import type * as PaintBox from '../scene/paint-box'
import type { SceneItem } from '../scene/types'

vi.mock('../scene/paint-box', async (original) => ({
  ...(await original<typeof PaintBox>()),
  createColorReader: () => (value: string) =>
    value === 'transparent' || value === 'rgba(0, 0, 0, 0)' ? [0, 0, 0, 0] : [1, 1, 1, 1],
}))

const filterError = 'CSS filters outside LiquidGlass require native HTML rendering'
const frame = { width: 400, height: 800, pixelRatio: 1, scrollX: 0, scrollY: 0 }

function fixture() {
  const root = document.createElement('main')
  const owner = document.createElement('p')
  const node = document.createTextNode('Hello')
  owner.append(node)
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
    backgroundBlendMode: 'normal',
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
    backgroundAttachment: 'scroll',
    backgroundColor: 'rgba(0, 0, 0, 0)',
    backgroundImage: 'none',
    borderTopWidth: '0px',
    borderRightWidth: '0px',
    borderBottomWidth: '0px',
    borderLeftWidth: '0px',
    borderTopLeftRadius: '0px',
    borderTopRightRadius: '0px',
    borderBottomRightRadius: '0px',
    borderBottomLeftRadius: '0px',
    listStyleType: 'none',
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
    zIndex: 'auto',
    isolation: 'auto',
    contain: 'none',
    willChange: 'auto',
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
  const rootStyle = style()
  const ownerStyle = style({ filter: 'blur(5px)' })
  const pseudoStyle = style({ content: 'none' })
  vi.spyOn(globalThis, 'getComputedStyle').mockImplementation((element, pseudo) => {
    if (pseudo) return pseudoStyle
    if (element === owner) return ownerStyle
    if (element === root) return rootStyle
    throw new Error('Unexpected element')
  })
  const bounds = new DOMRect(25.25, 50.5, 100.25, 20.75)
  vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 800))
  vi.spyOn(owner, 'getBoundingClientRect').mockReturnValue(bounds)
  vi.spyOn(document, 'createRange').mockImplementation(
    () =>
      ({
        selectNodeContents: vi.fn(),
        setStart: vi.fn(),
        setEnd: vi.fn(),
        getBoundingClientRect: () => bounds,
        getClientRects: () => [bounds],
      }) as unknown as Range
  )
  const drawing = {
    font: '',
    fillStyle: '',
    textBaseline: '',
    letterSpacing: '',
    scale: vi.fn(),
    translate: vi.fn(),
    fillText: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    closePath: vi.fn(),
    clip: vi.fn(),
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
  return { root, owner, node, ownerStyle, drawing, compiler: createSceneCompiler(() => {}) }
}

function blurred(items: readonly SceneItem[]) {
  const item = items.find((candidate) => candidate.kind === 'sprite' && candidate.blur)
  if (!item || item.kind !== 'sprite' || !item.blur) throw new Error('Expected a blurred sprite')
  return item
}

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

describe('GPU blurred text compiler', () => {
  it('emits a padded Gaussian sprite and reuses the source bitmap as blur changes', () => {
    const { root, ownerStyle, drawing, compiler } = fixture()
    const first = compiler.compile(root, new Map(), frame, 'transparent')
    expect(first.issues).not.toContain(filterError)
    const a = blurred(first.scene.items)
    expect(a.blur).toMatchObject({ kind: 'gaussian', sigma: 5, rasterScale: 1 })
    expect(a.rect.x).toBeLessThan(a.blur!.sourceRect.x)
    expect(a.rect.y).toBeLessThan(a.blur!.sourceRect.y)
    expect(a.rect.width).toBeGreaterThan(a.blur!.sourceRect.width)
    expect(a.rect.height).toBeGreaterThan(a.blur!.sourceRect.height)
    expect(first.scrollTranslationSafe).not.toBe(true)
    ownerStyle.filter = 'blur(2px)'
    const second = compiler.compile(root, new Map(), frame, 'transparent')
    const b = blurred(second.scene.items)
    expect(b.blur?.sigma).toBe(2)
    expect(b.bitmap).toBe(a.bitmap)
    expect(b.rect.width).toBeLessThan(a.rect.width)
    expect(drawing.fillText).toHaveBeenCalledTimes(1)
    compiler.dispose()
  })

  it('captures a tiny CSSOM exponent blur without falling back', () => {
    const { root, ownerStyle, compiler } = fixture()
    ownerStyle.filter = 'blur(1.88034e-05px)'
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).not.toContain(filterError)
    expect(blurred(result.scene.items).blur?.sigma).toBeCloseTo(0.0000188034, 10)
    compiler.dispose()
  })

  it('uses document coordinates for scrolling text and viewport coordinates for fixed text', () => {
    const { root, ownerStyle, compiler } = fixture()
    const scrolled = { ...frame, scrollX: 20, scrollY: 300 }
    const documentItem = blurred(
      compiler.compile(root, new Map(), scrolled, 'transparent').scene.items
    )
    expect(documentItem.space).toBe('document')
    expect(documentItem.blur?.sourceRect).toMatchObject({ x: 27.25, y: 332.5 })
    ownerStyle.position = 'fixed'
    const fixedItem = blurred(
      compiler.compile(root, new Map(), scrolled, 'transparent').scene.items
    )
    expect(fixedItem.space).toBe('viewport')
    expect(fixedItem.blur?.sourceRect).toMatchObject({ x: 7.25, y: 32.5 })
    compiler.dispose()
  })

  it('keeps the blur halo when the unblurred source is outside a sampling region', () => {
    const { root, compiler } = fixture()
    const item = blurred(compiler.compile(root, new Map(), frame, 'transparent').scene.items)
    const source = item.blur!.sourceRect
    const region = { x: item.rect.x, y: source.y, width: 2, height: 4 }
    expect(samplingRelationToRegions(source, [region])).toBe('outside')
    expect(samplingRelationToRegions(item.rect, [region])).toBe('inside')
    compiler.dispose()
  })

  it.each([
    ['filter chain', 'filter', 'blur(5px) brightness(0.5)'],
    ['own overflow', 'overflowX', 'hidden'],
    ['painted background', 'backgroundColor', 'rgb(255, 0, 0)'],
    ['text shadow', 'textShadow', 'black 1px 1px 2px'],
  ])('retains native fallback for %s', (_label, property, value) => {
    const { root, ownerStyle, compiler } = fixture()
    Reflect.set(ownerStyle, property, value)
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).toContain(filterError)
    expect(result.scene.items.some((item) => item.kind === 'sprite' && item.blur)).toBe(false)
    compiler.dispose()
  })

  it('does not read protected text while preserving the protected-content fallback', () => {
    const { root, owner, node, compiler } = fixture()
    owner.setAttribute('data-liquid-glass-ignore', '')
    Object.defineProperty(node, 'data', {
      configurable: true,
      get: () => {
        throw new Error('protected text was read')
      },
    })
    const result = compiler.compile(root, new Map(), frame, 'transparent')
    expect(result.issues).toContain(
      'Protected native content cannot be safely excluded from glass sampling'
    )
    expect(result.scene.items.some((item) => item.kind === 'sprite' && item.blur)).toBe(false)
    compiler.dispose()
  })
})
