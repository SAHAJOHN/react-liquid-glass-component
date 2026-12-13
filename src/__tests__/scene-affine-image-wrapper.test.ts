import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { inspectAffineImageWrapper, paintAffineImageWrapper } from '../scene/affine-image-wrapper'
import * as paintContent from '../scene/paint-content'
import * as subtreeMask from '../scene/subtree-mask'

class TestMatrix {
  readonly is2D = true
  readonly a: number
  readonly b: number
  readonly c: number
  readonly d: number
  readonly e: number
  readonly f: number

  constructor(value?: string) {
    const match = /^matrix\(([^)]+)\)$/.exec(value ?? 'matrix(1, 0, 0, 1, 0, 0)')
    const values = match?.[1]?.split(',').map(Number)
    if (!values || values.length !== 6 || values.some((part) => !Number.isFinite(part)))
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

function fixture() {
  const root = document.createElement('main')
  const wrapper = document.createElement('span')
  const image = document.createElement('img')
  root.append(wrapper)
  wrapper.append(image)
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
    perspective: 'none',
    transformStyle: 'flat',
    filter: 'none',
    backdropFilter: 'none',
    boxShadow: 'none',
    clipPath: 'none',
    maskImage: 'none',
    mixBlendMode: 'normal',
    outlineStyle: 'none',
    borderImageSource: 'none',
    backgroundColor: 'rgba(0, 0, 0, 0)',
    backgroundImage: 'none',
    contentVisibility: 'visible',
    overflowX: 'visible',
    overflowY: 'visible',
    borderTopWidth: '0px',
    borderRightWidth: '0px',
    borderBottomWidth: '0px',
    borderLeftWidth: '0px',
    paddingTop: '0px',
    paddingRight: '0px',
    paddingBottom: '0px',
    paddingLeft: '0px',
    borderTopLeftRadius: '0px',
    borderTopRightRadius: '0px',
    borderBottomLeftRadius: '0px',
    borderBottomRightRadius: '0px',
    objectFit: 'fill',
    objectPosition: '50% 50%',
    imageRendering: 'auto',
    width: '100px',
    height: '80px',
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
  const imageStyle = style({ position: 'absolute', width: '200px', height: '80px' })
  const pseudoStyle = style({ content: 'none' })
  const styles = new Map<Element, CSSStyleDeclaration>([
    [root, rootStyle],
    [wrapper, wrapperStyle],
    [image, imageStyle],
  ])
  const readStyle = (element: Element, pseudo?: string | null) => {
    if (pseudo) return pseudoStyle
    const result = styles.get(element)
    if (!result) throw new Error('missing fixture style')
    return result
  }
  const wrapperBounds = new DOMRect(10, 20, 100, 80)
  const imageBounds = new DOMRect(-90, 20, 200, 80)
  const readRect = (element: Element) => (element === wrapper ? wrapperBounds : imageBounds)
  const inspect = () => inspectAffineImageWrapper({ element: wrapper, root, readStyle, readRect })
  return {
    root,
    wrapper,
    image,
    rootStyle,
    wrapperStyle,
    imageStyle,
    pseudoStyle,
    wrapperBounds,
    imageBounds,
    inspect,
  }
}

beforeEach(() => vi.stubGlobal('DOMMatrixReadOnly', TestMatrix))
afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('affine clipped image proof', () => {
  it('proves a mirrored wrapper and recovers its child position', () => {
    const { image, inspect } = fixture()
    const plan = inspect()
    expect(plan?.image).toBe(image)
    expect(plan).toMatchObject({
      width: 100,
      height: 80,
      imageY: 0,
      imageWidth: 200,
      imageHeight: 80,
      matrix: { a: -1, b: 0, c: 0, d: 1 },
      outputWidth: 100,
      outputHeight: 80,
    })
    expect(plan?.imageX).toBeCloseTo(0)
  })

  it('includes a positive uniform ancestor scale in the raster transform', () => {
    const { rootStyle, wrapperBounds, imageBounds, inspect } = fixture()
    rootStyle.transform = 'matrix(0.5, 0, 0, 0.5, 0, 0)'
    wrapperBounds.width = 50
    wrapperBounds.height = 40
    imageBounds.x = -40
    imageBounds.width = 100
    imageBounds.height = 40
    const plan = inspect()
    expect(plan).not.toBeNull()
    expect(plan?.matrix.a).toBeCloseTo(-0.5)
    expect(plan?.matrix.d).toBeCloseTo(0.5)
    expect(plan?.imageX).toBeCloseTo(0)
    expect(plan?.outputWidth).toBeCloseTo(50)
  })

  it('includes an individual ancestor scale and preserves filter fallback', () => {
    const { rootStyle, wrapperBounds, imageBounds, inspect } = fixture()
    rootStyle.scale = '0.5'
    wrapperBounds.width = 50
    wrapperBounds.height = 40
    imageBounds.x = -40
    imageBounds.width = 100
    imageBounds.height = 40
    expect(inspect()?.matrix.a).toBeCloseTo(-0.5)
    rootStyle.filter = 'blur(2px)'
    expect(inspect()).toBeNull()
  })

  it('fails closed for rotated, mirrored or non-uniformly scaled ancestors', () => {
    for (const transform of [
      'matrix(1, 0.1, 0, 1, 0, 0)',
      'matrix(-1, 0, 0, 1, 0, 0)',
      'matrix(0.5, 0, 0, 0.6, 0, 0)',
    ]) {
      const { rootStyle, inspect } = fixture()
      rootStyle.transform = transform
      expect(inspect()).toBeNull()
    }
  })

  it('allows visible overflow only when the complete image stays inside the wrapper', () => {
    const { wrapperStyle, imageStyle, imageBounds, inspect } = fixture()
    wrapperStyle.overflowX = 'visible'
    wrapperStyle.overflowY = 'visible'
    imageStyle.width = '100px'
    imageBounds.x = 10
    imageBounds.width = 100
    expect(inspect()).not.toBeNull()
    imageStyle.width = '101px'
    imageBounds.x = 9
    imageBounds.width = 101
    expect(inspect()).toBeNull()
  })

  it('resolves individual 2D rotation independently of transform origin', () => {
    const { wrapperStyle, wrapperBounds, imageBounds, inspect } = fixture()
    wrapperStyle.transform = 'none'
    wrapperStyle.rotate = '90deg'
    wrapperBounds.width = 80
    wrapperBounds.height = 100
    imageBounds.x = 10
    imageBounds.y = 20
    imageBounds.width = 80
    imageBounds.height = 200
    const plan = inspect()
    expect(plan).not.toBeNull()
    expect(plan?.matrix.a).toBeCloseTo(0)
    expect(plan?.matrix.b).toBeCloseTo(1)
    expect(plan?.outputWidth).toBeCloseTo(80)
    expect(plan?.outputHeight).toBeCloseTo(100)
  })

  it.each([
    ['maskImage', 'url(#unsupported-mask)'],
    ['contentVisibility', 'hidden'],
    ['contentVisibility', 'auto'],
    ['filter', 'blur(3px)'],
    ['borderTopWidth', '1px'],
    ['borderTopLeftRadius', '5px'],
    ['overflowX', 'visible'],
    ['rotate', '1 0 0 45deg'],
  ])('fails closed for unsupported wrapper %s=%s', (name, value) => {
    const { wrapperStyle, inspect } = fixture()
    Reflect.set(wrapperStyle, name, value)
    expect(inspect()).toBeNull()
  })

  it('rejects unsupported child and ancestor effects, pseudo content, and nonmatching geometry', () => {
    const a = fixture()
    a.imageStyle.opacity = '0.5'
    expect(a.inspect()).toBeNull()
    const b = fixture()
    b.rootStyle.contentVisibility = 'auto'
    expect(b.inspect()).toBeNull()
    const c = fixture()
    c.pseudoStyle.content = '"label"'
    expect(c.inspect()).toBeNull()
    const d = fixture()
    d.imageBounds.width = 100
    expect(d.inspect()).toBeNull()
    const e = fixture()
    e.wrapper.append(document.createElement('span'))
    expect(e.inspect()).toBeNull()
    const f = fixture()
    f.wrapperStyle.position = 'static'
    f.wrapperStyle.transform = 'none'
    expect(f.inspect()).toBeNull()
  })

  it('accepts a supported border-box gradient mask with visible overflow', () => {
    const { wrapperStyle, inspect } = fixture()
    wrapperStyle.overflowX = 'visible'
    wrapperStyle.overflowY = 'visible'
    wrapperStyle.maskImage = 'linear-gradient(transparent, black 8%)'
    expect(inspect()?.maskStyle).toBe(wrapperStyle)
  })

  it('accepts independent gradient masks on a single image and its translucent wrapper', () => {
    const { wrapperStyle, imageStyle, inspect } = fixture()
    wrapperStyle.opacity = '0.75'
    wrapperStyle.maskImage = 'linear-gradient(black 42%, transparent)'
    imageStyle.maskImage = 'linear-gradient(black 45%, transparent)'
    const plan = inspect()
    expect(plan?.maskStyle).toBe(wrapperStyle)
    expect(plan?.imageMaskStyle).toBe(imageStyle)
  })

  it('accepts a transformed masked image leaf and preserves its own opacity', () => {
    const { root, image, imageStyle, rootStyle, pseudoStyle, imageBounds } = fixture()
    root.append(image)
    imageStyle.transform = 'matrix(-1, 0, 0, 1, 0, 0)'
    imageStyle.opacity = '0.2'
    imageStyle.maskImage = 'linear-gradient(transparent, black)'
    const plan = inspectAffineImageWrapper({
      element: image,
      root,
      readStyle: (element, pseudo) =>
        pseudo ? pseudoStyle : element === image ? imageStyle : rootStyle,
      readRect: () => imageBounds,
    })
    expect(plan?.image).toBe(image)
    expect(plan?.maskStyle).toBe(imageStyle)
    expect(plan?.matrix.a).toBe(-1)
    expect(plan?.imageX).toBeCloseTo(0)
  })
})

describe('affine clipped image painting', () => {
  it('clips in the local space and applies the mirrored 2D matrix', () => {
    const { image, inspect } = fixture()
    const plan = inspect()
    if (!plan) throw new Error('expected plan')
    const source = document.createElement('canvas')
    vi.spyOn(paintContent, 'paintImage').mockReturnValue(source)
    const context = {
      setTransform: vi.fn(),
      beginPath: vi.fn(),
      rect: vi.fn(),
      clip: vi.fn(),
      drawImage: vi.fn(),
    }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D
    )
    const issues = new Set<string>()
    const result = paintAffineImageWrapper({ plan, image, ratio: 2, issues })
    expect([result?.width, result?.height]).toEqual([200, 160])
    expect(context.setTransform).toHaveBeenCalledWith(-2, 0, 0, 2, 200, -0)
    expect(context.rect).toHaveBeenCalledWith(0, 0, 100, 80)
    expect(context.drawImage).toHaveBeenCalledWith(source, -0, 0, 200, 80)
    expect(issues.size).toBe(0)
  })

  it('applies a supported gradient mask to the local image before transforming it', () => {
    const { image, wrapperStyle, inspect } = fixture()
    wrapperStyle.maskImage = 'linear-gradient(transparent, black 8%)'
    const plan = inspect()
    if (!plan) throw new Error('expected masked image plan')
    const source = document.createElement('canvas')
    const mask = document.createElement('canvas')
    vi.spyOn(paintContent, 'paintImage').mockReturnValue(source)
    vi.spyOn(subtreeMask, 'paintSubtreeMask').mockReturnValue(mask)
    const context = {
      setTransform: vi.fn(),
      beginPath: vi.fn(),
      rect: vi.fn(),
      clip: vi.fn(),
      drawImage: vi.fn(),
      globalCompositeOperation: 'source-over',
    }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D
    )
    const result = paintAffineImageWrapper({ plan, image, ratio: 1, issues: new Set() })
    expect(result).not.toBeNull()
    expect(context.globalCompositeOperation).toBe('destination-in')
    expect(context.drawImage).toHaveBeenCalledWith(mask, 0, 0, 100, 80)
  })

  it('applies the child mask before the wrapper mask', () => {
    const { image, wrapperStyle, imageStyle, inspect } = fixture()
    wrapperStyle.maskImage = 'linear-gradient(black 42%, transparent)'
    imageStyle.maskImage = 'linear-gradient(black 45%, transparent)'
    const plan = inspect()
    if (!plan) throw new Error('expected nested mask plan')
    const source = document.createElement('canvas')
    const imageMask = document.createElement('canvas')
    const wrapperMask = document.createElement('canvas')
    vi.spyOn(paintContent, 'paintImage').mockReturnValue(source)
    vi.spyOn(subtreeMask, 'paintSubtreeMask')
      .mockReturnValueOnce(imageMask)
      .mockReturnValueOnce(wrapperMask)
    const context = {
      setTransform: vi.fn(),
      beginPath: vi.fn(),
      rect: vi.fn(),
      clip: vi.fn(),
      drawImage: vi.fn(),
      globalCompositeOperation: 'source-over',
    }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D
    )
    expect(paintAffineImageWrapper({ plan, image, ratio: 1, issues: new Set() })).not.toBeNull()
    expect(context.drawImage).toHaveBeenCalledWith(imageMask, 0, 0, 200, 80)
    expect(context.drawImage).toHaveBeenCalledWith(wrapperMask, 0, 0, 100, 80)
  })

  it('preserves a CORS failure and refuses oversized allocations', () => {
    const { image, inspect } = fixture()
    const plan = inspect()
    if (!plan) throw new Error('expected plan')
    const painter = vi
      .spyOn(paintContent, 'paintImage')
      .mockImplementation((_image, _width, _height, _ratio, _style, issues) => {
        issues.add('Cross-origin image requires CORS permission')
        return document.createElement('canvas')
      })
    const issues = new Set<string>()
    expect(paintAffineImageWrapper({ plan, image, ratio: 1, issues })).toBeNull()
    expect(issues.has('Cross-origin image requires CORS permission')).toBe(true)
    expect(paintAffineImageWrapper({ plan, image, ratio: 100, issues: new Set() })).toBeNull()
    expect(painter).toHaveBeenCalledTimes(1)
  })
})
