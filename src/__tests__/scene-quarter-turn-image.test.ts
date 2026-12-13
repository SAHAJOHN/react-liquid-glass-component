import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSceneCompiler } from '../scene/dom-scene'
import * as quarter from '../scene/quarter-turn-image'
import type * as PaintBox from '../scene/paint-box'
import * as paintContent from '../scene/paint-content'

vi.mock('../scene/paint-box', async (original) => ({
  ...(await original<typeof PaintBox>()),
  createColorReader: () => (value: string) =>
    value === 'transparent' ? [0, 0, 0, 0] : [1, 1, 1, 1],
  paintBox: () => document.createElement('canvas'),
}))

class TestMatrix {
  readonly is2D = true
  readonly a: number
  readonly b: number
  readonly c: number
  readonly d: number
  readonly e: number
  readonly f: number

  constructor(value: string) {
    const match = /^matrix\(([^)]+)\)$/.exec(value)
    const values = match?.[1]?.split(',').map(Number)
    if (!values || values.length !== 6 || values.some((part) => !Number.isFinite(part)))
      throw new Error('invalid test matrix')
    ;[this.a, this.b, this.c, this.d, this.e, this.f] = values as [
      number,
      number,
      number,
      number,
      number,
      number,
    ]
  }
}

const frame = { width: 400, height: 800, pixelRatio: 1, scrollX: 0, scrollY: 0 }
const transformError =
  'Rotated, skewed, mirrored or perspective transforms require native HTML rendering'

function fixture() {
  const root = document.createElement('main')
  const parent = document.createElement('div')
  const image = document.createElement('img')
  image.src = 'data:image/png;base64,AA=='
  root.append(parent)
  parent.append(image)
  document.body.append(root)
  Object.defineProperties(image, {
    complete: { configurable: true, value: true },
    naturalWidth: { configurable: true, value: 143 },
    naturalHeight: { configurable: true, value: 89 },
  })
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
    objectFit: 'fill',
    objectPosition: '50% 50%',
    color: 'black',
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
  const style = (overrides: Record<string, string> = {}) => {
    const result = document.createElement('div').style
    for (const [key, value] of Object.entries({ ...defaults, ...overrides }))
      Object.defineProperty(result, key, { value, writable: true, configurable: true })
    vi.spyOn(result, 'getPropertyValue').mockImplementation((name) => {
      const camel = name.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase())
      return Object.prototype.hasOwnProperty.call(result, camel) ? Reflect.get(result, camel) : ''
    })
    return result
  }
  const rootStyle = style()
  const parentStyle = style()
  const imageStyle = style({
    transform: 'matrix(0, 1, -1, 0, 12, 34)',
    width: '130px',
    height: '80px',
  })
  const pseudoStyle = style({ content: 'none' })
  const styles = new Map<Element, CSSStyleDeclaration>([
    [root, rootStyle],
    [parent, parentStyle],
    [image, imageStyle],
  ])
  vi.spyOn(globalThis, 'getComputedStyle').mockImplementation((element, pseudo) => {
    if (pseudo) return pseudoStyle
    const result = styles.get(element)
    if (!result) throw new Error('Missing fixture style')
    return result
  })
  vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 800))
  vi.spyOn(parent, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 800))
  vi.spyOn(image, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 30, 80, 130))
  const source = document.createElement('canvas')
  source.width = 80
  source.height = 130
  const paint = vi.spyOn(quarter, 'paintQuarterTurnImage').mockReturnValue(source)
  const plain = vi.spyOn(paintContent, 'paintImage').mockReturnValue(source)
  const compiler = createSceneCompiler(() => {})
  return { root, parent, image, parentStyle, imageStyle, source, paint, plain, compiler }
}

beforeEach(() => vi.stubGlobal('DOMMatrixReadOnly', TestMatrix))
afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('quarter-turn image compiler integration', () => {
  it('rasterizes a proven 90-degree image at its measured rotated bounds and caches it', () => {
    const { root, source, paint, compiler } = fixture()
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).not.toContain(transformError)
    expect(result.scene.items).toContainEqual(
      expect.objectContaining({
        kind: 'sprite',
        rect: { x: 20, y: 30, width: 80, height: 130 },
        bitmap: source,
      })
    )
    expect(paint).toHaveBeenCalledOnce()
    expect(paint).toHaveBeenCalledWith(
      expect.objectContaining({ plan: { width: 130, height: 80, direction: 1 } })
    )
    compiler.compile(root, new Map(), frame, 'white')
    expect(paint).toHaveBeenCalledOnce()
    compiler.dispose()
  })

  it('keeps existing fallback for unsupported rotation or image paint', () => {
    const { root, imageStyle, paint, compiler } = fixture()
    imageStyle.objectFit = 'cover'
    expect(compiler.compile(root, new Map(), frame, 'white').issues).toContain(transformError)
    expect(paint).not.toHaveBeenCalled()
    imageStyle.objectFit = 'fill'
    imageStyle.transform = 'matrix(0, 2, -2, 0, 0, 0)'
    expect(compiler.compile(root, new Map(), frame, 'white').issues).toContain(transformError)
    expect(paint).not.toHaveBeenCalled()
    compiler.dispose()
  })

  it('invalidates the image raster when turn direction changes', () => {
    const { root, imageStyle, paint, compiler } = fixture()
    compiler.compile(root, new Map(), frame, 'white')
    imageStyle.transform = 'matrix(0, -1, 1, 0, 12, 34)'
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).not.toContain(transformError)
    expect(paint).toHaveBeenCalledTimes(2)
    expect(paint).toHaveBeenLastCalledWith(
      expect.objectContaining({ plan: { width: 130, height: 80, direction: -1 } })
    )
    compiler.dispose()
  })

  it('uses actual fractional measured bounds and unrotated dimensions', () => {
    const { root, image, imageStyle, paint, compiler } = fixture()
    imageStyle.width = '130.25px'
    imageStyle.height = '80.5px'
    vi.mocked(image.getBoundingClientRect).mockReturnValue(new DOMRect(20.25, 30.5, 80.5, 130.25))
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).not.toContain(transformError)
    expect(result.scene.items).toContainEqual(
      expect.objectContaining({
        kind: 'sprite',
        rect: { x: 20.25, y: 30.5, width: 80.5, height: 130.25 },
      })
    )
    expect(paint).toHaveBeenCalledWith(
      expect.objectContaining({ plan: { width: 130.25, height: 80.5, direction: 1 } })
    )
    compiler.dispose()
  })

  it('retains inherited opacity and clipping around the rotated image', () => {
    const { root, parent, parentStyle, compiler } = fixture()
    parentStyle.opacity = '0.24'
    parentStyle.overflowX = 'hidden'
    parentStyle.overflowY = 'hidden'
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D)
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).not.toContain(transformError)
    expect(result.issues).not.toContain('CSS group opacity requires native HTML rendering')
    expect(result.scene.items).toContainEqual(
      expect.objectContaining({
        kind: 'sprite',
        opacity: 0.24,
        clips: [expect.objectContaining({ owner: parent })],
      })
    )
    compiler.dispose()
  })

  it('retains fallback if the proven image cannot be rasterized safely', () => {
    const { root, paint, compiler } = fixture()
    paint.mockReturnValue(null)
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).toContain('Quarter-turn image could not be rendered')
    compiler.dispose()
  })
})
