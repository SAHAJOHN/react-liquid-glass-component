import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSceneCompiler } from '../scene/dom-scene'
import * as affine from '../scene/affine-image-wrapper'
import * as paintContent from '../scene/paint-content'
import type * as PaintBox from '../scene/paint-box'

vi.mock('../scene/paint-box', async (original) => ({
  ...(await original<typeof PaintBox>()),
  createColorReader: () => (value: string) =>
    value === 'transparent' || value === 'rgba(0, 0, 0, 0)' ? [0, 0, 0, 0] : [1, 1, 1, 1],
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

  constructor(value = 'matrix(1, 0, 0, 1, 0, 0)') {
    const match = /^matrix\(([^)]+)\)$/.exec(value)
    const values = match?.[1]?.split(',').map(Number)
    if (!values || values.length !== 6 || values.some((value) => !Number.isFinite(value)))
      throw new Error('invalid matrix')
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
const region = { x: 0, y: 0, width: 200, height: 120 }
const transformError =
  'Rotated, skewed, mirrored or perspective transforms require native HTML rendering'
const corsError = 'Cross-origin image requires CORS permission'

function fixture() {
  const root = document.createElement('main')
  const wrapper = document.createElement('span')
  const image = document.createElement('img')
  image.src = 'data:image/png;base64,AA=='
  root.append(wrapper)
  wrapper.append(image)
  document.body.append(root)
  Object.defineProperties(image, {
    complete: { configurable: true, value: true },
    naturalWidth: { configurable: true, value: 200 },
    naturalHeight: { configurable: true, value: 80 },
  })
  const defaults: Record<string, string> = {
    display: 'block',
    visibility: 'visible',
    contentVisibility: 'visible',
    opacity: '1',
    position: 'static',
    transform: 'none',
    transformStyle: 'flat',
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
    imageRendering: 'auto',
    color: 'black',
    textOverflow: 'clip',
    width: '100px',
    height: '80px',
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
    paddingTop: '0px',
    paddingRight: '0px',
    paddingBottom: '0px',
    paddingLeft: '0px',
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
  const wrapperStyle = style({
    position: 'absolute',
    overflowX: 'hidden',
    overflowY: 'hidden',
    transform: 'matrix(-1, 0, 0, 1, 0, 0)',
  })
  const imageStyle = style({ position: 'absolute', width: '200px' })
  const pseudoStyle = style({ content: 'none' })
  const styles = new Map<Element, CSSStyleDeclaration>([
    [root, rootStyle],
    [wrapper, wrapperStyle],
    [image, imageStyle],
  ])
  vi.spyOn(globalThis, 'getComputedStyle').mockImplementation((element, pseudo) => {
    if (pseudo) return pseudoStyle
    const result = styles.get(element)
    if (!result) throw new Error('Missing fixture style')
    return result
  })
  vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 800))
  const wrapperRect = vi
    .spyOn(wrapper, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(20, 30, 100, 80))
  const imageRect = vi
    .spyOn(image, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(-80, 30, 200, 80))
  const bitmap = document.createElement('canvas')
  bitmap.width = 100
  bitmap.height = 80
  const paint = vi.spyOn(affine, 'paintAffineImageWrapper').mockReturnValue(bitmap)
  vi.spyOn(paintContent, 'paintImage').mockReturnValue(bitmap)
  const compiler = createSceneCompiler(() => {})
  return {
    root,
    wrapper,
    image,
    wrapperStyle,
    imageStyle,
    wrapperRect,
    imageRect,
    bitmap,
    paint,
    compiler,
  }
}

beforeEach(() => vi.stubGlobal('DOMMatrixReadOnly', TestMatrix))
afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('affine wrapper compiler integration', () => {
  it('renders a mirrored clipped image under glass once and reuses its raster', () => {
    const { root, image, bitmap, paint, compiler } = fixture()
    const result = compiler.compile(root, new Map(), frame, 'white', region)
    expect(result.issues).not.toContain(transformError)
    expect(result.scene.items).toContainEqual(
      expect.objectContaining({
        kind: 'sprite',
        rect: { x: 20, y: 30, width: 100, height: 80 },
        bitmap,
      })
    )
    expect(paint).toHaveBeenCalledOnce()
    expect(paint).toHaveBeenCalledWith(
      expect.objectContaining({
        image,
        plan: expect.objectContaining({ matrix: { a: -1, b: 0, c: 0, d: 1 } }),
      })
    )
    compiler.compile(root, new Map(), frame, 'white', region)
    expect(paint).toHaveBeenCalledOnce()
    compiler.dispose()
  })

  it('rerenders when image crop or wrapper transform changes', () => {
    const { root, wrapperStyle, imageRect, paint, compiler } = fixture()
    compiler.compile(root, new Map(), frame, 'white', region)
    imageRect.mockReturnValue(new DOMRect(-60, 30, 200, 80))
    compiler.compile(root, new Map(), frame, 'white', region)
    expect(paint).toHaveBeenCalledTimes(2)
    expect(paint.mock.calls[1]?.[0].plan.imageX).toBeCloseTo(-20)
    wrapperStyle.transform = 'matrix(1, 0, 0, -1, 0, 0)'
    imageRect.mockReturnValue(new DOMRect(20, 30, 200, 80))
    compiler.compile(root, new Map(), frame, 'white', region)
    expect(paint).toHaveBeenCalledTimes(3)
    expect(paint.mock.calls[2]?.[0].plan.matrix).toEqual({ a: 1, b: 0, c: 0, d: -1 })
    compiler.dispose()
  })

  it('keeps native fallback for a sticky image inside the transformed clip', () => {
    const { root, imageStyle, paint, compiler } = fixture()
    imageStyle.position = 'sticky'
    const result = compiler.compile(root, new Map(), frame, 'white', region)
    expect(result.issues).toContain(transformError)
    expect(paint).not.toHaveBeenCalled()
    compiler.dispose()
  })

  it('retries a tainted DOM image using an anonymous image asset', () => {
    const { root, image, bitmap, paint, compiler } = fixture()
    const requested: HTMLImageElement[] = []
    vi.spyOn(globalThis, 'Image').mockImplementation(() => {
      const asset = document.createElement('img')
      requested.push(asset)
      return asset
    })
    paint.mockImplementation(({ image: candidate, issues }) => {
      if (candidate === image) {
        issues.add(corsError)
        return null
      }
      return bitmap
    })
    const loading = compiler.compile(root, new Map(), frame, 'white', region)
    expect(loading.issues).toContain('Image is loading')
    expect(requested).toHaveLength(1)
    requested[0]?.dispatchEvent(new Event('load'))
    const ready = compiler.compile(root, new Map(), frame, 'white', region)
    expect(ready.issues).not.toContain(corsError)
    expect(ready.issues).not.toContain('Image is loading')
    expect(ready.scene.items).toContainEqual(expect.objectContaining({ kind: 'sprite', bitmap }))
    expect(paint).toHaveBeenLastCalledWith(expect.objectContaining({ image: requested[0] }))
    compiler.dispose()
  })
})
