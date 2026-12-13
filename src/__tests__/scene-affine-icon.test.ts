import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { inspectAffineIcon, paintAffineIcon } from '../scene/affine-icon'
import * as boxes from '../scene/paint-box'
import * as icons from '../scene/paint-lucide'

vi.mock('../scene/paint-box', async (original) => ({
  ...(await original<typeof boxes>()),
  paintBox: vi.fn(() => document.createElement('canvas')),
}))
vi.mock('../scene/paint-lucide', () => ({
  paintLucide: vi.fn(() => ({
    status: 'ready' as const,
    bitmap: document.createElement('canvas'),
  })),
}))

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
    const numbers = match?.[1]?.split(',').map(Number)
    if (!numbers || numbers.length !== 6 || numbers.some((number) => !Number.isFinite(number)))
      throw new Error('Invalid matrix')
    ;[this.a, this.b, this.c, this.d, this.e, this.f] = numbers as [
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
  const element = document.createElement('span')
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  icon.classList.add('lucide')
  icon.setAttribute('aria-hidden', 'true')
  root.append(element)
  element.append(icon)
  document.body.append(root)
  const base: Record<string, string> = {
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
    maskImage: 'none',
    clipPath: 'none',
    clip: 'auto',
    mixBlendMode: 'normal',
    outlineStyle: 'none',
    boxShadow: 'none',
    borderImageSource: 'none',
    contentVisibility: 'visible',
    overflowX: 'visible',
    overflowY: 'visible',
    backgroundColor: 'rgb(0, 100, 0)',
    backgroundImage: 'none',
    backgroundClip: 'border-box',
    borderTopWidth: '6px',
    borderRightWidth: '6px',
    borderBottomWidth: '6px',
    borderLeftWidth: '6px',
    borderTopStyle: 'solid',
    borderRightStyle: 'solid',
    borderBottomStyle: 'solid',
    borderLeftStyle: 'solid',
    borderTopColor: 'rgb(255, 255, 255)',
    borderRightColor: 'rgb(255, 255, 255)',
    borderBottomColor: 'rgb(255, 255, 255)',
    borderLeftColor: 'rgb(255, 255, 255)',
    borderTopLeftRadius: '22px',
    borderTopRightRadius: '22px',
    borderBottomRightRadius: '22px',
    borderBottomLeftRadius: '22px',
    paddingTop: '0px',
    paddingRight: '0px',
    paddingBottom: '0px',
    paddingLeft: '0px',
    boxSizing: 'border-box',
    width: '60px',
    height: '60px',
  }
  const makeStyle = (overrides: Record<string, string> = {}) => {
    const value = document.createElement('div').style
    for (const [name, entry] of Object.entries({ ...base, ...overrides }))
      Object.defineProperty(value, name, { value: entry, writable: true, configurable: true })
    vi.spyOn(value, 'getPropertyValue').mockImplementation((name) => {
      const key = name.replace(/-([a-z])/g, (_match, letter: string) => letter.toUpperCase())
      return Object.prototype.hasOwnProperty.call(value, key) ? Reflect.get(value, key) : ''
    })
    return value
  }
  const rootStyle = makeStyle()
  const ownStyle = makeStyle({ display: 'inline-flex', transform: 'matrix(1, 0, 0, 1, 0, 0)' })
  const iconStyle = makeStyle({
    width: '24px',
    height: '24px',
    backgroundColor: 'rgba(0, 0, 0, 0)',
  })
  const pseudo = makeStyle({ content: 'none' })
  const styles = new Map<Element, CSSStyleDeclaration>([
    [root, rootStyle],
    [element, ownStyle],
    [icon, iconStyle],
  ])
  const readStyle = (node: Element, name?: string | null) => {
    if (name) return pseudo
    const style = styles.get(node)
    if (!style) throw new Error('Missing fixture style')
    return style
  }
  const outer = new DOMRect(30, 40, 60, 60)
  const inner = new DOMRect(48, 58, 24, 24)
  const readRect = (node: Element) => (node === element ? outer : inner)
  const inspect = () => inspectAffineIcon({ element, root, readStyle, readRect })
  return { root, element, icon, rootStyle, ownStyle, iconStyle, outer, inner, inspect }
}

beforeEach(() => vi.stubGlobal('DOMMatrixReadOnly', TestMatrix))
afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('affine icon capture', () => {
  it('recovers a contained icon and proves a uniform ancestor scale', () => {
    const { rootStyle, outer, inner, inspect } = fixture()
    expect(inspect()).toMatchObject({ width: 60, height: 60, iconX: 18, iconY: 18 })
    rootStyle.transform = 'matrix(0.5, 0, 0, 0.5, 0, 0)'
    outer.width = outer.height = 30
    inner.x = 39
    inner.y = 49
    inner.width = inner.height = 12
    const scaled = inspect()
    expect(scaled?.matrix.a).toBeCloseTo(0.5)
    expect(scaled?.iconX).toBeCloseTo(18)
    expect(scaled?.outputWidth).toBeCloseTo(30)
  })

  it('rejects unsafe ancestors, unsupported box effects, overflow, and protected markup', () => {
    const { rootStyle, ownStyle, icon, element, inner, inspect } = fixture()
    rootStyle.transform = 'matrix(1, 0.1, 0, 1, 0, 0)'
    expect(inspect()).toBeNull()
    rootStyle.transform = 'none'
    ownStyle.boxShadow = '0px 0px 2px black'
    expect(inspect()).toBeNull()
    ownStyle.boxShadow = 'none'
    inner.x = 0
    expect(inspect()).toBeNull()
    inner.x = 48
    icon.removeAttribute('aria-hidden')
    expect(inspect()).toBeNull()
    icon.setAttribute('aria-hidden', 'true')
    element.setAttribute('data-liquid-glass-ignore', '')
    expect(inspect()).toBeNull()
  })

  it('rejects clipped wrappers, nontransparent SVG boxes, and unequal borders', () => {
    const { ownStyle, iconStyle, inspect } = fixture()
    ownStyle.overflowX = 'hidden'
    expect(inspect()).toBeNull()
    ownStyle.overflowX = 'visible'
    iconStyle.backgroundColor = 'rgb(255, 0, 0)'
    expect(inspect()).toBeNull()
    iconStyle.backgroundColor = 'rgba(0, 0, 0, 0)'
    ownStyle.borderTopWidth = '3px'
    expect(inspect()).toBeNull()
  })

  it('reuses immutable pixels through translation and invalidates changed paint', () => {
    const { outer, inner, ownStyle, inspect } = fixture()
    const source = document.createElement('canvas')
    const iconPaint = vi.mocked(icons.paintLucide)
    iconPaint.mockReturnValue({ status: 'ready', bitmap: source })
    vi.mocked(boxes.paintBox).mockClear()
    const context = { setTransform: vi.fn(), drawImage: vi.fn() }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D
    )
    const capture = (ratio = 1) => {
      const plan = inspect()
      if (!plan) throw new Error('Fixture rejected')
      const result = paintAffineIcon({ plan, ratio })
      if (!result) throw new Error('Painting rejected')
      return result
    }
    const original = capture()
    outer.x += 100.125
    outer.y += 80.25
    inner.x += 100.125
    inner.y += 80.25
    expect(capture()).toBe(original)
    expect(boxes.paintBox).toHaveBeenCalledTimes(1)
    ownStyle.backgroundColor = 'rgb(0, 120, 0)'
    const recolored = capture()
    expect(recolored).not.toBe(original)
    const changedSvg = document.createElement('canvas')
    iconPaint.mockReturnValue({ status: 'ready', bitmap: changedSvg })
    const changed = capture()
    expect(changed).not.toBe(recolored)
    const sharper = capture(2)
    expect(sharper).not.toBe(changed)
    ownStyle.transform = 'matrix(0, 1, -1, 0, 0, 0)'
    expect(capture(2)).not.toBe(sharper)
  })

  it('rechecks protected SVG markers before reading or reusing a cached image', () => {
    const { icon, inspect } = fixture()
    const source = document.createElement('canvas')
    const iconPaint = vi.mocked(icons.paintLucide)
    iconPaint.mockReturnValue({ status: 'ready', bitmap: source })
    const context = { setTransform: vi.fn(), drawImage: vi.fn() }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D
    )
    const plan = inspect()
    if (!plan) throw new Error('Fixture rejected')
    expect(paintAffineIcon({ plan, ratio: 1 })).not.toBeNull()
    iconPaint.mockClear()
    icon.setAttribute('data-liquid-glass-ignore', '')
    expect(paintAffineIcon({ plan, ratio: 1 })).toBeNull()
    expect(iconPaint).not.toHaveBeenCalled()
  })

  it('transforms the box and already-validated icon together', () => {
    const { inspect } = fixture()
    const plan = inspect()
    if (!plan) throw new Error('Fixture rejected')
    const context = { setTransform: vi.fn(), drawImage: vi.fn() }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D
    )
    const bitmap = paintAffineIcon({ plan, ratio: 2 })
    expect(bitmap?.width).toBe(120)
    expect(context.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, -0, -0)
    expect(context.drawImage).toHaveBeenCalledTimes(2)
    expect(boxes.paintBox).toHaveBeenCalledOnce()
    expect(icons.paintLucide).toHaveBeenCalledOnce()
  })
})
