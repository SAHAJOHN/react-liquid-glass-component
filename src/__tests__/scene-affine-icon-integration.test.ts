import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSceneCompiler } from '../scene/dom-scene'
import { samplingBoundaryChanged } from '../scene/sampling-boundary'
import * as affine from '../scene/affine-icon'
import * as paintContent from '../scene/paint-content'
import type * as PaintBox from '../scene/paint-box'

vi.mock('../scene/paint-box', async (original) => ({
  ...(await original<typeof PaintBox>()),
  createColorReader: () => (value: string) =>
    value === 'transparent' || value === 'rgba(0, 0, 0, 0)' ? [0, 0, 0, 0] : [1, 1, 1, 1],
  paintBox: () => document.createElement('canvas'),
}))
vi.mock('../scene/paint-lucide', () => ({
  paintLucide: () => ({ status: 'ready' as const, bitmap: document.createElement('canvas') }),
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

const frame = { width: 400, height: 800, pixelRatio: 1, scrollX: 0, scrollY: 0 }
const region = { x: 0, y: 0, width: 200, height: 120 }
const transformError =
  'Rotated, skewed, mirrored or perspective transforms require native HTML rendering'

function fixture() {
  const root = document.createElement('main')
  const wrapper = document.createElement('span')
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  icon.classList.add('lucide')
  icon.setAttribute('aria-hidden', 'true')
  icon.setAttribute('viewBox', '0 0 24 24')
  Object.defineProperties(icon, {
    viewBox: { value: { baseVal: { x: 0, y: 0, width: 24, height: 24 } } },
    preserveAspectRatio: { value: { baseVal: { align: 6, SVG_PRESERVEASPECTRATIO_NONE: 1 } } },
  })
  wrapper.append(icon)
  root.append(wrapper)
  document.body.append(root)
  const defaults: Record<string, string> = {
    display: 'block',
    visibility: 'visible',
    opacity: '1',
    position: 'static',
    contentVisibility: 'visible',
    transform: 'none',
    transformStyle: 'flat',
    translate: 'none',
    rotate: 'none',
    scale: 'none',
    perspective: 'none',
    filter: 'none',
    backdropFilter: 'none',
    boxShadow: 'none',
    textShadow: 'none',
    outlineStyle: 'none',
    borderImageSource: 'none',
    backgroundBlendMode: 'normal',
    listStyleType: 'none',
    clipPath: 'none',
    clip: 'auto',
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
    width: '400px',
    height: '800px',
    boxSizing: 'border-box',
    objectFit: 'fill',
    objectPosition: '50% 50%',
    textOverflow: 'clip',
  }
  const style = (overrides: Record<string, string> = {}) => {
    const result = document.createElement('div').style
    for (const [key, value] of Object.entries({ ...defaults, ...overrides }))
      Object.defineProperty(result, key, { value, writable: true, configurable: true })
    vi.spyOn(result, 'getPropertyValue').mockImplementation((name) => {
      const key = name.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase())
      return Object.prototype.hasOwnProperty.call(result, key) ? Reflect.get(result, key) : ''
    })
    return result
  }
  const rootStyle = style()
  const wrapperStyle = style({
    display: 'inline-flex',
    width: '60px',
    height: '60px',
    position: 'relative',
    transform: 'matrix(-1, 0, 0, 1, 0, 0)',
    backgroundColor: 'rgb(1, 100, 1)',
    borderTopWidth: '6px',
    borderRightWidth: '6px',
    borderBottomWidth: '6px',
    borderLeftWidth: '6px',
    borderTopStyle: 'solid',
    borderRightStyle: 'solid',
    borderBottomStyle: 'solid',
    borderLeftStyle: 'solid',
    borderTopColor: 'white',
    borderRightColor: 'white',
    borderBottomColor: 'white',
    borderLeftColor: 'white',
    borderTopLeftRadius: '22px',
    borderTopRightRadius: '22px',
    borderBottomRightRadius: '22px',
    borderBottomLeftRadius: '22px',
  })
  const iconStyle = style({ width: '24px', height: '24px' })
  const pseudoStyle = style({ content: 'none' })
  const styles = new Map<Element, CSSStyleDeclaration>([
    [root, rootStyle],
    [wrapper, wrapperStyle],
    [icon, iconStyle],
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
    .mockReturnValue(new DOMRect(20, 30, 60, 60))
  const iconRect = vi
    .spyOn(icon, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(38, 48, 24, 24))
  const context = { setTransform: vi.fn(), drawImage: vi.fn() }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D
  )
  const paint = vi.spyOn(affine, 'paintAffineIcon')
  const compiler = createSceneCompiler(() => {})
  return { root, wrapper, icon, wrapperStyle, wrapperRect, iconRect, paint, compiler }
}

beforeEach(() => vi.stubGlobal('DOMMatrixReadOnly', TestMatrix))
afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('affine SVG icon compiler integration', () => {
  it('emits a transformed icon sprite without fallback', () => {
    const { root, paint, compiler } = fixture()
    const result = compiler.compile(root, new Map(), frame, 'white', region)
    expect(result.issues).not.toContain(transformError)
    expect(result.scene.items).toContainEqual(
      expect.objectContaining({ kind: 'sprite', rect: { x: 20, y: 30, width: 60, height: 60 } })
    )
    expect(paint).toHaveBeenCalledOnce()
    compiler.dispose()
  })

  it('keeps the transform fallback when icon proof is unsupported', () => {
    const { root, wrapperStyle, paint, compiler } = fixture()
    wrapperStyle.boxShadow = '0px 0px 5px black'
    const result = compiler.compile(root, new Map(), frame, 'white', region)
    expect(result.issues).toContain(transformError)
    expect(paint).not.toHaveBeenCalled()
    compiler.dispose()
  })

  it('does not capture a protected SVG child inside a transformed wrapper', () => {
    const { root, icon, paint, compiler } = fixture()
    icon.setAttribute('data-liquid-glass-ignore', '')
    const result = compiler.compile(root, new Map(), frame, 'white', region)
    expect(paint).not.toHaveBeenCalled()
    expect(result.issues).toContain(transformError)
    compiler.dispose()
  })

  it('does not serialize protected SVG descendants after affine proof rejects them', () => {
    const { root, icon, paint, compiler } = fixture()
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('data-liquid-glass-ignore', '')
    path.setAttribute('d', 'M0 0L1 1')
    icon.append(path)
    const serialize = vi.spyOn(paintContent, 'serializeSvg').mockReturnValue('data:image/svg+xml,')
    const result = compiler.compile(root, new Map(), frame, 'white', region)
    expect(paint).not.toHaveBeenCalled()
    expect(serialize).not.toHaveBeenCalled()
    expect(result.issues).toContain(transformError)
    compiler.dispose()
  })

  it('watches an off-region icon and draws it after it enters the glass area', () => {
    const { root, wrapper, wrapperRect, iconRect, paint, compiler } = fixture()
    wrapperRect.mockReturnValue(new DOMRect(250, 30, 60, 60))
    iconRect.mockReturnValue(new DOMRect(268, 48, 24, 24))
    const outside = compiler.compile(root, new Map(), frame, 'white', region)
    expect(outside.issues).not.toContain(transformError)
    expect(outside.samplingWatches).toContainEqual({ element: wrapper, relation: 'outside' })
    expect(paint).not.toHaveBeenCalled()
    wrapperRect.mockReturnValue(new DOMRect(20, 30, 60, 60))
    iconRect.mockReturnValue(new DOMRect(38, 48, 24, 24))
    expect(samplingBoundaryChanged(root, outside.samplingWatches ?? [], region)).toBe(true)
    const inside = compiler.compile(root, new Map(), frame, 'white', region)
    expect(inside.issues).not.toContain(transformError)
    expect(paint).toHaveBeenCalledOnce()
    expect(
      inside.scene.items.some((item) => item.kind === 'sprite' && item.rect.width === 60)
    ).toBe(true)
    compiler.dispose()
  })
})
