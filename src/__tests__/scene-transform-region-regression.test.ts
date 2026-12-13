import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSceneCompiler } from '../scene/dom-scene'
import { proveTransformPaintBounds } from '../scene/foreground-region-proof'
import type * as PaintBox from '../scene/paint-box'
import * as paintContent from '../scene/paint-content'

vi.mock('../scene/paint-box', async (original) => ({
  ...(await original<typeof PaintBox>()),
  createColorReader: () => (value: string) =>
    value === 'transparent' ? [0, 0, 0, 0] : [1, 1, 1, 1],
  paintBox: vi.fn(() => document.createElement('canvas')),
}))

const frame = { width: 400, height: 800, pixelRatio: 1, scrollX: 0, scrollY: 0 }
const region = { x: 0, y: 0, width: 200, height: 80 }

function fixture() {
  const root = document.createElement('main')
  const clipped = document.createElement('section')
  const effect = document.createElement('div')
  const label = document.createElement('span')
  label.append(document.createTextNode('Effect'))
  effect.append(label)
  root.append(clipped)
  clipped.append(effect)
  document.body.append(root)

  const defaults: Record<string, string> = {
    display: 'block',
    visibility: 'visible',
    opacity: '1',
    position: 'static',
    transform: 'none',
    translate: 'none',
    rotate: 'none',
    scale: 'none',
    filter: 'none',
    backdropFilter: 'none',
    boxShadow: 'none',
    textShadow: 'none',
    outlineStyle: 'none',
    borderImageSource: 'none',
    backgroundBlendMode: 'normal',
    perspective: 'none',
    listStyleType: 'none',
    clipPath: 'none',
    maskImage: 'none',
    mixBlendMode: 'normal',
    backgroundClip: 'border-box',
    backgroundAttachment: 'scroll',
    writingMode: 'horizontal-tb',
    zIndex: 'auto',
    isolation: 'auto',
    contain: 'none',
    willChange: 'auto',
    overflowX: 'visible',
    overflowY: 'visible',
    backgroundColor: 'transparent',
    backgroundImage: 'none',
    color: 'black',
    font: '16px sans-serif',
    fontFamily: 'sans-serif',
    fontSize: '16px',
    fontWeight: '400',
    fontStyle: 'normal',
    letterSpacing: 'normal',
    lineHeight: 'normal',
    textTransform: 'none',
    textDecorationLine: 'none',
    textOverflow: 'clip',
    borderTopWidth: '0px',
    borderRightWidth: '0px',
    borderBottomWidth: '0px',
    borderLeftWidth: '0px',
    borderTopStyle: 'none',
    borderRightStyle: 'none',
    borderBottomStyle: 'none',
    borderLeftStyle: 'none',
    borderTopColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: 'transparent',
    borderTopLeftRadius: '0px',
    borderTopRightRadius: '0px',
    borderBottomRightRadius: '0px',
    borderBottomLeftRadius: '0px',
  }
  function style(overrides: Record<string, string> = {}) {
    const result = document.createElement('div').style
    const properties: Record<string, string> = {}
    for (const [key, value] of Object.entries({ ...defaults, ...overrides }))
      Object.defineProperty(result, key, { value, writable: true, configurable: true })
    vi.spyOn(result, 'getPropertyValue').mockImplementation((name) => {
      if (name in properties) return properties[name] ?? ''
      const camel = name.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase())
      return Object.prototype.hasOwnProperty.call(result, camel) ? Reflect.get(result, camel) : ''
    })
    return { value: result, properties }
  }
  const rootStyle = style()
  const clippedStyle = style({ position: 'relative', overflowX: 'hidden', overflowY: 'hidden' })
  const effectStyle = style()
  const labelStyle = style()
  const pseudoStyle = style({ content: 'none' })
  const styles = new Map<Element, CSSStyleDeclaration>([
    [root, rootStyle.value],
    [clipped, clippedStyle.value],
    [effect, effectStyle.value],
    [label, labelStyle.value],
  ])
  vi.spyOn(globalThis, 'getComputedStyle').mockImplementation((element, pseudo) => {
    if (pseudo) return pseudoStyle.value
    const result = styles.get(element)
    if (!result) throw new Error('Missing fixture style')
    return result
  })
  vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 2000))
  vi.spyOn(clipped, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 2000))
  const effectRect = vi
    .spyOn(effect, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(100, 1600, 100, 40))
  const labelRect = vi
    .spyOn(label, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(110, 1610, 60, 20))
  vi.spyOn(document, 'createRange').mockReturnValue({
    selectNodeContents: vi.fn(),
    setStart: vi.fn(),
    setEnd: vi.fn(),
    getBoundingClientRect: () => label.getBoundingClientRect(),
  } as unknown as Range)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    font: '',
    scale: vi.fn(),
    translate: vi.fn(),
    setTransform: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    fillRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    createLinearGradient: () => ({ addColorStop: vi.fn() }),
    measureText: () => ({
      width: 60,
      actualBoundingBoxLeft: 2,
      actualBoundingBoxRight: 60,
      actualBoundingBoxAscent: 16,
      actualBoundingBoxDescent: 4,
    }),
  } as unknown as CanvasRenderingContext2D)
  vi.spyOn(paintContent, 'paintText').mockReturnValue(document.createElement('canvas'))
  const compiler = createSceneCompiler(() => {})
  return {
    root,
    effect,
    label,
    clippedStyle,
    effectStyle,
    labelStyle,
    pseudoStyle,
    styles,
    effectRect,
    labelRect,
    compiler,
  }
}

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('transform deferral', () => {
  it('defers a clipped rotated subtree outside the sampling area and falls back when it enters', () => {
    const { root, effect, clippedStyle, effectStyle, compiler } = fixture()
    const clipped = effect.parentElement!
    clippedStyle.value.position = 'relative'
    effectStyle.value.rotate = '20deg'
    vi.spyOn(clipped, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 500, 100, 80))

    const outside = compiler.compile(root, new Map(), frame, 'white', region)
    expect(outside.issues).not.toContain(
      'Individual CSS transform properties require native HTML rendering; use transform instead'
    )
    expect(outside.samplingWatches).toContainEqual({ element: clipped, relation: 'outside' })

    vi.mocked(clipped.getBoundingClientRect).mockReturnValue(new DOMRect(100, 10, 100, 80))
    const intersecting = compiler.compile(root, new Map(), frame, 'white', region)
    expect(intersecting.issues).toContain(
      'Individual CSS transform properties require native HTML rendering; use transform instead'
    )
    compiler.dispose()
  })

  it('keeps unsupported masked transforms on the native path', () => {
    const { root, effect, effectStyle, compiler } = fixture()
    const clipped = effect.parentElement!
    effectStyle.value.rotate = '20deg'
    effectStyle.value.maskImage = 'linear-gradient(black, transparent)'
    vi.spyOn(clipped, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 500, 100, 80))

    const outside = compiler.compile(root, new Map(), frame, 'white', region)
    expect(outside.issues).toContain('CSS masks and clip paths require native HTML rendering')
    expect(outside.issues).toContain(
      'Individual CSS transform properties require native HTML rendering; use transform instead'
    )

    vi.mocked(clipped.getBoundingClientRect).mockReturnValue(new DOMRect(100, 10, 100, 80))
    const intersecting = compiler.compile(root, new Map(), frame, 'white', region)
    expect(intersecting.issues).toContain(
      'Individual CSS transform properties require native HTML rendering; use transform instead'
    )
    compiler.dispose()
  })

  it('rejects a 3D transform and an absolutely positioned descendant that escapes the clip', () => {
    const { root, effect, clippedStyle, effectStyle } = fixture()
    const clipped = effect.parentElement!
    vi.spyOn(clipped, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 500, 100, 80))
    const proof = () =>
      proveTransformPaintBounds({
        element: effect,
        root,
        readStyle: getComputedStyle,
        readRect: (element) => element.getBoundingClientRect(),
        shouldSkip: () => false,
        containsGlass: () => false,
        budget: { remaining: 512 },
      })

    effectStyle.value.rotate = '1 0 0 30deg'
    expect(proof().status).toBe('unproven')
    effectStyle.value.rotate = '20deg'
    clippedStyle.value.position = 'static'
    effectStyle.value.position = 'absolute'
    expect(proof().status).toBe('unproven')
    clippedStyle.value.position = 'relative'
    expect(proof().status).toBe('proven')
  })

  it('rejects an absolutely positioned generated child that escapes a static overflow clip', () => {
    const { root, effect, clippedStyle, effectStyle, pseudoStyle } = fixture()
    const clipped = effect.parentElement!
    vi.spyOn(clipped, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 500, 100, 80))
    clippedStyle.value.position = 'static'
    effectStyle.value.rotate = '20deg'
    pseudoStyle.value.position = 'absolute'
    pseudoStyle.value.content = '"decoration"'
    const proof = () =>
      proveTransformPaintBounds({
        element: effect,
        root,
        readStyle: getComputedStyle,
        readRect: (element) => element.getBoundingClientRect(),
        shouldSkip: () => false,
        containsGlass: () => false,
        budget: { remaining: 512 },
      })

    expect(proof().status).toBe('unproven')
    clippedStyle.value.position = 'relative'
    expect(proof().status).toBe('proven')
  })

  it('defers a clipped blur when its clipping box is outside the glass', () => {
    const { root, effect, effectStyle, effectRect, labelRect, compiler } = fixture()
    const clipped = effect.parentElement!
    effectStyle.value.filter = 'blur(5px)'
    vi.spyOn(clipped, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 500, 100, 80))
    effectRect.mockReturnValue(new DOMRect(100, 500, 100, 40))
    labelRect.mockReturnValue(new DOMRect(110, 510, 60, 20))
    const outside = compiler.compile(root, new Map(), frame, 'white', region)
    expect(outside.issues).not.toContain(
      'CSS filters outside LiquidGlass require native HTML rendering'
    )
    vi.mocked(clipped.getBoundingClientRect).mockReturnValue(new DOMRect(100, 10, 100, 80))
    effectRect.mockReturnValue(new DOMRect(100, 10, 100, 40))
    labelRect.mockReturnValue(new DOMRect(110, 20, 60, 20))
    const inside = compiler.compile(root, new Map(), frame, 'white', region)
    expect(inside.issues).toContain('CSS filters outside LiquidGlass require native HTML rendering')
    compiler.dispose()
  })
})
