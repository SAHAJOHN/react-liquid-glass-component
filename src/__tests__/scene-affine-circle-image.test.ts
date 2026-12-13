import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { inspectAffineImageWrapper, paintAffineImageWrapper } from '../scene/affine-image-wrapper'
import { paintImage } from '../scene/paint-content'

class TestMatrix {
  readonly is2D = true
  readonly a: number
  readonly b: number
  readonly c: number
  readonly d: number
  readonly e = 0
  readonly f = 0
  constructor(value?: string) {
    const rotated = value !== undefined
    this.a = rotated ? 0 : 1
    this.b = rotated ? 1 : 0
    this.c = rotated ? -1 : 0
    this.d = rotated ? 0 : 1
  }
}

function fixture() {
  const root = document.createElement('main')
  const image = document.createElement('img')
  root.append(image)
  document.body.append(root)
  const defaults: Record<string, string> = {
    display: 'block',
    visibility: 'visible',
    opacity: '1',
    position: 'absolute',
    transform: 'matrix(0, 1, -1, 0, 0, 0)',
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
    overflowX: 'clip',
    overflowY: 'clip',
    borderTopWidth: '0px',
    borderRightWidth: '0px',
    borderBottomWidth: '0px',
    borderLeftWidth: '0px',
    paddingTop: '0px',
    paddingRight: '0px',
    paddingBottom: '0px',
    paddingLeft: '0px',
    borderTopLeftRadius: '50%',
    borderTopRightRadius: '50%',
    borderBottomLeftRadius: '50%',
    borderBottomRightRadius: '50%',
    objectFit: 'cover',
    objectPosition: '50% 50%',
    imageRendering: 'auto',
    width: '56px',
    height: '56px',
  }
  const style = document.createElement('div').style
  for (const [key, value] of Object.entries(defaults))
    Object.defineProperty(style, key, { value, writable: true, configurable: true })
  const rootStyle = document.createElement('div').style
  Object.defineProperties(rootStyle, {
    transform: { value: 'none', configurable: true },
    translate: { value: 'none', configurable: true },
    rotate: { value: 'none', configurable: true },
    scale: { value: 'none', configurable: true },
  })
  const pseudo = document.createElement('div').style
  Object.defineProperty(pseudo, 'content', { value: 'none', configurable: true })
  const readStyle = (element: Element, name?: string | null) =>
    name ? pseudo : element === image ? style : rootStyle
  const readRect = () => new DOMRect(30, 40, 56, 56)
  const inspect = () => inspectAffineImageWrapper({ element: image, root, readStyle, readRect })
  return { root, image, style, inspect }
}

beforeEach(() => vi.stubGlobal('DOMMatrixReadOnly', TestMatrix))
afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('affine circular direct image', () => {
  it('proves a square cover image clipped to a true circle', () => {
    const { image, inspect } = fixture()
    const plan = inspect()
    expect(plan).toMatchObject({
      image,
      clipShape: 'circle',
      width: 56,
      height: 56,
      imageX: 0,
      imageY: 0,
    })
  })

  it.each([
    ['width', '60px'],
    ['borderTopWidth', '1px'],
    ['paddingTop', '1px'],
    ['borderTopLeftRadius', '49%'],
    ['boxShadow', '0 0 2px black'],
    ['maskImage', 'linear-gradient(black, transparent)'],
  ])('rejects an unproven circle: %s = %s', (name, value) => {
    const { style, inspect } = fixture()
    Reflect.set(style, name, value)
    expect(inspect()).toBeNull()
  })

  it('rejects a non-round CSS corner shape', () => {
    const { style, inspect } = fixture()
    vi.spyOn(style, 'getPropertyValue').mockImplementation((name) =>
      name === 'corner-top-left-shape' ? 'squircle' : ''
    )
    expect(inspect()).toBeNull()
  })

  it('draws the circle with an exact ellipse and retains CORS failures', () => {
    const { image, inspect } = fixture()
    const plan = inspect()
    if (!plan) throw new Error('Expected a circle plan')
    const context = {
      scale: vi.fn(),
      translate: vi.fn(),
      beginPath: vi.fn(),
      rect: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      ellipse: vi.fn(),
      closePath: vi.fn(),
      clip: vi.fn(),
      drawImage: vi.fn(),
      setTransform: vi.fn(),
      getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(4) })),
    }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D
    )
    const issues = new Set<string>()
    expect(() =>
      paintImage(image, 56, 56, 1, plan.imageStyle, issues, { exactClip: true })
    ).not.toThrow()
    context.ellipse.mockClear()
    expect(paintAffineImageWrapper({ plan, image, ratio: 1, issues })).not.toBeNull()
    expect(context.ellipse).toHaveBeenCalledTimes(4)
    expect(issues.size).toBe(0)
    context.getImageData.mockImplementationOnce(() => {
      throw new Error('tainted')
    })
    const corsIssues = new Set<string>()
    expect(paintAffineImageWrapper({ plan, image, ratio: 1, issues: corsIssues })).toBeNull()
    expect(corsIssues).toContain('Cross-origin image requires CORS permission')
  })
})
