import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSceneCompiler } from '../scene/dom-scene'
import { paintBox } from '../scene/paint-box'
import type * as PaintBoxModule from '../scene/paint-box'
import type * as PaintShadowModule from '../scene/paint-shadow'
import type { SceneItem } from '../scene/types'

vi.mock('../scene/paint-box', async (importOriginal) => ({
  ...(await importOriginal<typeof PaintBoxModule>()),
  createColorReader: () => (value: string) =>
    value === 'transparent' ? [0, 0, 0, 0] : [1, 1, 1, 1],
  paintBox: vi.fn(),
}))

vi.mock('../scene/paint-simple-svg', () => ({
  paintSimpleSvg: () => {
    const bitmap = document.createElement('canvas')
    bitmap.width = 10
    bitmap.height = 10
    return { status: 'ready' as const, bitmap, revision: 1 }
  },
}))

vi.mock('../scene/paint-shadow', async (importOriginal) => ({
  ...(await importOriginal<typeof PaintShadowModule>()),
  paintBoxShadows: vi.fn((style: CSSStyleDeclaration) =>
    !style.boxShadow || style.boxShadow === 'none'
      ? { status: 'none' as const }
      : {
          status: 'ready' as const,
          outer: {
            bitmap: document.createElement('canvas'),
            offsetX: -20,
            offsetY: 0,
            width: 120,
            height: 40,
          },
        }
  ),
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
    if (!values || values.length !== 6 || values.some((entry) => !Number.isFinite(entry)))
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

const frame = { scrollX: 0, scrollY: 0, width: 400, height: 800, pixelRatio: 1 }
const filterError = 'CSS filters outside LiquidGlass require native HTML rendering'
const transformError =
  'Rotated, skewed, mirrored or perspective transforms require native HTML rendering'
const individualTransformError =
  'Individual CSS transform properties require native HTML rendering; use transform instead'
const generatedContentError =
  'Pseudo-elements with text or replaced content require native HTML rendering'

function computedStyle(overrides: Record<string, string> = {}): CSSStyleDeclaration {
  const values: Record<string, string> = {
    display: 'block',
    visibility: 'visible',
    opacity: '1',
    position: 'static',
    content: 'none',
    clip: 'auto',
    'clip-path': 'none',
    transform: 'none',
    translate: 'none',
    rotate: 'none',
    scale: 'none',
    'transform-origin': '50% 50%',
    'transform-style': 'flat',
    perspective: 'none',
    filter: 'none',
    'backdrop-filter': 'none',
    'box-shadow': 'none',
    'text-shadow': 'none',
    'outline-style': 'none',
    'border-image-source': 'none',
    'background-blend-mode': 'normal',
    'list-style-type': 'none',
    'mask-image': 'none',
    'mix-blend-mode': 'normal',
    'background-clip': 'border-box',
    'background-attachment': 'scroll',
    'writing-mode': 'horizontal-tb',
    'z-index': 'auto',
    isolation: 'auto',
    contain: 'none',
    'will-change': 'auto',
    'overflow-x': 'visible',
    'overflow-y': 'visible',
    'background-color': 'transparent',
    'background-image': 'none',
    'background-size': 'auto',
    'background-position': '0% 0%',
    'background-repeat': 'repeat',
    color: 'rgb(0, 0, 0)',
    'font-size': '16px',
    'font-family': 'Arial, sans-serif',
    'font-style': 'normal',
    'font-weight': '400',
    'letter-spacing': 'normal',
    'line-height': 'normal',
    'text-align': 'left',
    'text-transform': 'none',
    'text-decoration-line': 'none',
    'text-decoration-style': 'solid',
    'text-decoration-skip-ink': 'none',
    'text-decoration-thickness': '2px',
    'text-decoration-color': 'currentcolor',
    'text-underline-offset': '3px',
    'text-underline-position': 'auto',
    'text-emphasis-style': 'none',
    '-webkit-text-stroke-width': '0px',
    '-webkit-text-stroke-color': 'rgb(0, 0, 0)',
    '-webkit-text-fill-color': 'rgb(0, 0, 0)',
    'object-fit': 'fill',
    'object-position': '50% 50%',
    width: 'auto',
    height: 'auto',
    'box-sizing': 'border-box',
    'margin-top': '0px',
    'margin-right': '0px',
    'margin-bottom': '0px',
    'margin-left': '0px',
    'padding-top': '0px',
    'padding-right': '0px',
    'padding-bottom': '0px',
    'padding-left': '0px',
    'border-top-width': '0px',
    'border-right-width': '0px',
    'border-bottom-width': '0px',
    'border-left-width': '0px',
    'border-top-style': 'none',
    'border-right-style': 'none',
    'border-bottom-style': 'none',
    'border-left-style': 'none',
    'border-top-color': 'rgb(0, 0, 0)',
    'border-right-color': 'rgb(0, 0, 0)',
    'border-bottom-color': 'rgb(0, 0, 0)',
    'border-left-color': 'rgb(0, 0, 0)',
    'border-top-left-radius': '0px',
    'border-top-right-radius': '0px',
    'border-bottom-right-radius': '0px',
    'border-bottom-left-radius': '0px',
    ...overrides,
  }
  const target = document.createElement('div').style
  return new Proxy(target, {
    get(current, property) {
      if (property === 'getPropertyValue') return (name: string) => values[name] ?? ''
      if (typeof property === 'string') {
        const key = property.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`)
        if (key in values) return values[key]
      }
      const value = Reflect.get(current, property, current)
      return typeof value === 'function' ? value.bind(current) : value
    },
    set(current, property, value) {
      if (typeof property === 'string') {
        const key = property.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`)
        values[key] = String(value)
        return true
      }
      return Reflect.set(current, property, value)
    },
  }) as CSSStyleDeclaration
}

interface FixtureOptions {
  targetTag?: string
  text?: string
  childSpan?: boolean
  targetOverrides?: Record<string, string>
  pseudoBefore?: Record<string, string>
  pseudoAfter?: Record<string, string>
  targetRect?: DOMRect
  rangeRect?: DOMRect
  clientSize?: { width: number; height: number }
  canvasSize?: { width: number; height: number }
  staticCanvas?: boolean
}

function fixture(options: FixtureOptions = {}) {
  const root = document.createElement('div')
  const target =
    options.targetTag === 'svg'
      ? document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      : document.createElement(options.targetTag ?? 'div')
  root.append(target)
  const styles = new Map<Element, CSSStyleDeclaration>()
  styles.set(root, computedStyle())
  styles.set(target, computedStyle({ position: 'relative', ...options.targetOverrides }))
  let childSpan: HTMLSpanElement | undefined
  if (options.childSpan) {
    childSpan = document.createElement('span')
    childSpan.textContent = 'Hi'
    target.append(childSpan)
    styles.set(childSpan, computedStyle())
    vi.spyOn(childSpan, 'getBoundingClientRect').mockReturnValue(new DOMRect(60, 90, 20, 10))
  } else if (options.text !== undefined) {
    target.append(document.createTextNode(options.text))
  }
  if (options.canvasSize && target instanceof HTMLCanvasElement) {
    target.width = options.canvasSize.width
    target.height = options.canvasSize.height
  }
  if (options.staticCanvas) target.setAttribute('data-liquid-glass-static', '')
  if (options.clientSize) {
    Object.defineProperties(target, {
      clientWidth: { configurable: true, value: options.clientSize.width },
      clientHeight: { configurable: true, value: options.clientSize.height },
    })
  }
  document.body.append(root)
  const pseudoBefore = computedStyle({ content: 'none', ...options.pseudoBefore })
  const pseudoAfter = computedStyle({ content: 'none', ...options.pseudoAfter })
  const markerStyle = computedStyle({ content: 'normal' })
  const defaultStyle = computedStyle()
  vi.spyOn(globalThis, 'getComputedStyle').mockImplementation((element, pseudo) => {
    if (pseudo === '::marker') return markerStyle
    if (pseudo) {
      if (element === target && pseudo === '::before') return pseudoBefore
      if (element === target && pseudo === '::after') return pseudoAfter
      return defaultStyle
    }
    return styles.get(element) ?? defaultStyle
  })
  vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 400))
  vi.spyOn(target, 'getBoundingClientRect').mockReturnValue(
    options.targetRect ?? new DOMRect(10, 10, 120, 60)
  )
  const rangeRect = options.rangeRect ?? new DOMRect(15, 15, 30, 15)
  vi.spyOn(document, 'createRange').mockReturnValue({
    selectNodeContents: vi.fn(),
    setStart: vi.fn(),
    setEnd: vi.fn(),
    getBoundingClientRect: () => rangeRect,
    getClientRects: () => [rangeRect],
  } as unknown as Range)
  const gradient = { addColorStop: vi.fn() }
  const context = {
    filter: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    font: '',
    textBaseline: '',
    letterSpacing: '',
    shadowColor: '',
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    shadowBlur: 0,
    globalCompositeOperation: 'source-over',
    scale: vi.fn(),
    translate: vi.fn(),
    setTransform: vi.fn(),
    resetTransform: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    ellipse: vi.fn(),
    arc: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    fillRect: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    stroke: vi.fn(),
    drawImage: vi.fn(),
    setLineDash: vi.fn(),
    createLinearGradient: vi.fn(() => gradient),
    createRadialGradient: vi.fn(() => gradient),
    createConicGradient: vi.fn(() => gradient),
    measureText: vi.fn((value: string) => ({
      width: value === 'Mg' ? 10 : 40,
      fontBoundingBoxAscent: 12,
      fontBoundingBoxDescent: 3,
      actualBoundingBoxLeft: 0,
      actualBoundingBoxRight: 40,
      actualBoundingBoxAscent: 10,
      actualBoundingBoxDescent: 3,
    })),
    getImageData: vi.fn(() => ({
      data:
        context.filter && context.filter !== 'none'
          ? new Uint8ClampedArray([54, 54, 54, 255])
          : new Uint8ClampedArray([255, 0, 0, 255]),
    })),
    putImageData: vi.fn(),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D
  )
  vi.stubGlobal('CSS', {
    supports: (property: string, value: string) =>
      property === 'color' && !/var\(|calc\(/.test(value),
  })
  vi.stubGlobal('DOMMatrixReadOnly', TestMatrix)
  vi.mocked(paintBox).mockImplementation((style: CSSStyleDeclaration) => {
    const canvas = document.createElement('canvas')
    canvas.dataset.source = style.backgroundColor
    return canvas
  })
  const compiler = createSceneCompiler(() => {})
  return { root, target, childSpan, compiler, context, pseudoBefore, pseudoAfter }
}

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const pseudoTextOverrides = {
  content: '"NEW"',
  position: 'absolute',
  display: 'block',
  visibility: 'visible',
  width: '80px',
  height: '30px',
  left: '10px',
  top: '5px',
  right: 'auto',
  bottom: 'auto',
  opacity: '1',
  'font-size': '16px',
  color: 'rgb(255, 255, 255)',
  'background-color': 'rgb(0, 255, 0)',
}

describe('compiler pseudo content integration', () => {
  it('paints simple quoted pseudo text without the generated-content issue', () => {
    const { root, compiler, context } = fixture({
      targetOverrides: { 'background-color': 'rgb(255, 0, 0)' },
      pseudoBefore: pseudoTextOverrides,
      targetRect: new DOMRect(40, 80, 200, 100),
      clientSize: { width: 200, height: 100 },
    })
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).not.toContain(generatedContentError)
    expect(result.issues).not.toContain('PSEUDO_TRANSFORM')
    const pseudoSprite = result.scene.items.find(
      (item) => item.kind === 'sprite' && item.bitmap.dataset.source === 'rgb(0, 255, 0)'
    )
    expect(pseudoSprite?.rect).toEqual({ x: 50, y: 85, width: 80, height: 30 })
    expect(context.fillText).toHaveBeenCalledWith('NEW', 0, 12)
    compiler.dispose()
  })

  it('keeps counters on the native fallback', () => {
    const { root, compiler } = fixture({
      pseudoBefore: { ...pseudoTextOverrides, content: 'counter(item)' },
      targetRect: new DOMRect(40, 80, 200, 100),
      clientSize: { width: 200, height: 100 },
    })
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).toContain(generatedContentError)
    compiler.dispose()
  })

  it('repaints pseudo content when only the generated text changes', () => {
    const { root, compiler, context, pseudoBefore } = fixture({
      targetOverrides: { 'background-color': 'rgb(255, 0, 0)' },
      pseudoBefore: pseudoTextOverrides,
      targetRect: new DOMRect(40, 80, 200, 100),
      clientSize: { width: 200, height: 100 },
    })
    const first = compiler.compile(root, new Map(), frame, 'white')
    const firstSprite = first.scene.items.find(
      (item) => item.kind === 'sprite' && item.bitmap.dataset.source === 'rgb(0, 255, 0)'
    )
    const callsAfterFirst = vi.mocked(paintBox).mock.calls.length
    pseudoBefore.content = '"B2B"'
    const second = compiler.compile(root, new Map(), frame, 'white')
    const secondSprite = second.scene.items.find(
      (item) => item.kind === 'sprite' && item.bitmap.dataset.source === 'rgb(0, 255, 0)'
    )
    const spriteBitmap = (item: SceneItem | undefined) =>
      item?.kind === 'sprite' ? item.bitmap : undefined
    expect(spriteBitmap(secondSprite)).not.toBe(spriteBitmap(firstSprite))
    expect(vi.mocked(paintBox).mock.calls.length).toBeGreaterThan(callsAfterFirst)
    expect(context.fillText).toHaveBeenCalledWith('B2B', 0, 12)
    compiler.dispose()
  })

  it('paints a transformed pseudo box as a bounded sprite', () => {
    const { root, compiler } = fixture({
      pseudoBefore: {
        content: '""',
        position: 'absolute',
        display: 'block',
        visibility: 'visible',
        width: '80px',
        height: '40px',
        left: '10px',
        top: '5px',
        right: 'auto',
        bottom: 'auto',
        opacity: '1',
        transform: 'matrix(0, 1, -1, 0, 0, 0)',
        'transform-origin': '50% 50%',
        'background-color': 'rgb(0, 255, 0)',
      },
      targetRect: new DOMRect(40, 80, 200, 100),
      clientSize: { width: 200, height: 100 },
    })
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).not.toContain('PSEUDO_TRANSFORM')
    expect(result.issues).not.toContain('Pseudo-element effects require native HTML rendering')
    const pseudoSprite = result.scene.items.find(
      (item) => item.kind === 'sprite' && item.rect.width === 42 && item.rect.height === 82
    )
    expect(pseudoSprite?.rect).toEqual({ x: 69, y: 64, width: 42, height: 82 })
    compiler.dispose()
  })
})

describe('compiler leaf filter integration', () => {
  it('filters a proven leaf box without the filter issue', () => {
    const { root, compiler, context } = fixture({
      targetOverrides: { 'background-color': 'rgb(255, 0, 0)', filter: 'grayscale(1)' },
    })
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).not.toContain(filterError)
    expect(
      context.drawImage.mock.calls.some(
        (call) => (call[0] as HTMLCanvasElement)?.dataset?.source === 'rgb(255, 0, 0)'
      )
    ).toBe(true)
    expect(context.filter).toBe('none')
    compiler.dispose()
  })

  it('filters plain single-leaf text', () => {
    const { root, compiler, context } = fixture({
      text: 'Hi',
      targetOverrides: { filter: 'grayscale(1)', color: 'rgb(255, 255, 255)' },
    })
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).not.toContain(filterError)
    const sprite = result.scene.items.find(
      (item) => item.kind === 'sprite' && item.rect.x === -3 && item.rect.y === -3
    )
    expect(sprite?.rect).toEqual({ x: -3, y: -3, width: 66, height: 51 })
    expect(context.fillText).toHaveBeenCalledWith('Hi', 0, 12)
    compiler.dispose()
  })

  it('filters a simple inline SVG leaf', () => {
    const { root, target, compiler } = fixture({
      targetTag: 'svg',
      targetOverrides: { filter: 'grayscale(1)' },
      targetRect: new DOMRect(10, 10, 80, 80),
    })
    target.setAttribute('viewBox', '0 0 80 80')
    Object.defineProperties(target, {
      viewBox: { configurable: true, value: { baseVal: { x: 0, y: 0, width: 80, height: 80 } } },
      preserveAspectRatio: {
        configurable: true,
        value: { baseVal: { align: 'xMidYMid meet', meetOrSlice: 'meet' } },
      },
    })
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
    circle.setAttribute('cx', '40')
    circle.setAttribute('cy', '40')
    circle.setAttribute('r', '20')
    circle.setAttribute('fill', '#ff0000')
    target.append(circle)
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).not.toContain(filterError)
    expect(result.scene.items.some((item) => item.kind === 'sprite')).toBe(true)
    compiler.dispose()
  })

  it('keeps drop-shadow, group and shadowed-leaf filters on fallback', () => {
    const dropShadow = fixture({
      targetOverrides: {
        'background-color': 'rgb(255, 0, 0)',
        filter: 'drop-shadow(0px 0px 2px rgb(0, 0, 0))',
      },
    })
    expect(
      dropShadow.compiler.compile(dropShadow.root, new Map(), frame, 'white').issues
    ).toContain(filterError)
    dropShadow.compiler.dispose()

    const group = fixture({
      childSpan: true,
      targetOverrides: { 'background-color': 'rgb(255, 0, 0)', filter: 'grayscale(1) blur(2px)' },
    })
    expect(group.compiler.compile(group.root, new Map(), frame, 'white').issues).toContain(
      filterError
    )
    group.compiler.dispose()

    const shadowed = fixture({
      targetOverrides: {
        'background-color': 'rgb(255, 0, 0)',
        filter: 'grayscale(1)',
        'box-shadow': '2px 2px 2px rgb(0, 0, 0)',
      },
    })
    expect(shadowed.compiler.compile(shadowed.root, new Map(), frame, 'white').issues).toContain(
      filterError
    )
    shadowed.compiler.dispose()
  })
})

describe('compiler text decoration integration', () => {
  it('paints a plain overline through the bounded decoration path', () => {
    const { root, compiler, context } = fixture({
      text: 'Hi',
      targetOverrides: {
        'text-decoration-line': 'overline',
        'text-decoration-thickness': '2px',
        'text-decoration-color': 'rgb(255, 0, 0)',
        color: 'rgb(255, 255, 255)',
      },
    })
    const result = compiler.compile(root, new Map(), frame, 'white')
    const sprite = result.scene.items.find((item) => item.kind === 'sprite' && item.rect.y === -5)
    expect(sprite?.rect).toEqual({ x: -3, y: -5, width: 66, height: 53 })
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 40, 2)
    compiler.dispose()
  })

  it('keeps wavy decorations beside a text effect on fallback', () => {
    const { root, compiler } = fixture({
      text: 'Hi',
      targetOverrides: {
        'text-shadow': 'rgb(0, 0, 255) 1px 1px 2px',
        'text-decoration-line': 'underline',
        'text-decoration-style': 'wavy',
      },
    })
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).toContain('CSS text shadows require native HTML rendering')
    compiler.dispose()
  })
})

describe('compiler leaf transform integration', () => {
  const rotated = {
    width: '80px',
    height: '40px',
    'box-sizing': 'border-box',
    'background-color': 'rgb(0, 0, 255)',
    transform: 'matrix(0, 1, -1, 0, 0, 0)',
    'transform-origin': '50% 50%',
  }

  it('paints a rotated leaf box, including its shadow sprite, as one sprite', () => {
    const plain = fixture({ targetOverrides: rotated, targetRect: new DOMRect(20, 20, 40, 80) })
    const plainResult = plain.compiler.compile(plain.root, new Map(), frame, 'white')
    expect(plainResult.issues).toEqual([])
    const plainSprite = plainResult.scene.items.find((item) => item.kind === 'sprite')
    expect(plainSprite?.rect).toEqual({ x: 19, y: 19, width: 42, height: 82 })
    plain.compiler.dispose()

    const shadowed = fixture({
      targetOverrides: { ...rotated, 'box-shadow': '2px 2px 2px rgb(0, 0, 0)' },
      targetRect: new DOMRect(20, 20, 40, 80),
    })
    const shadowResult = shadowed.compiler.compile(shadowed.root, new Map(), frame, 'white')
    expect(shadowResult.issues).toEqual([])
    const shadowSprite = shadowResult.scene.items.find((item) => item.kind === 'sprite')
    expect(shadowSprite?.rect).toEqual({ x: 19, y: -1, width: 42, height: 122 })
    shadowed.compiler.dispose()
  })

  it('paints an individual rotate leaf', () => {
    const { root, compiler } = fixture({
      targetOverrides: {
        width: '80px',
        height: '40px',
        'box-sizing': 'border-box',
        'background-color': 'rgb(0, 0, 255)',
        rotate: '90deg',
        'transform-origin': '50% 50%',
      },
      targetRect: new DOMRect(20, 20, 40, 80),
    })
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).not.toContain(individualTransformError)
    expect(result.issues).not.toContain(transformError)
    const sprite = result.scene.items.find((item) => item.kind === 'sprite')
    expect(sprite?.rect.x).toBe(19)
    expect(sprite?.rect.y).toBe(19)
    expect(sprite?.rect.width).toBeCloseTo(42)
    expect(sprite?.rect.height).toBeCloseTo(82)
    compiler.dispose()
  })

  it('keeps unsupported group transforms on fallback while perspective is no longer a blanket issue', () => {
    const group = fixture({
      childSpan: true,
      targetOverrides: rotated,
      targetRect: new DOMRect(20, 20, 40, 80),
    })
    expect(group.compiler.compile(group.root, new Map(), frame, 'white').issues).toContain(
      transformError
    )
    group.compiler.dispose()

    const perspective = fixture({
      targetOverrides: { ...rotated, perspective: '100px' },
      targetRect: new DOMRect(20, 20, 40, 80),
    })
    const result = perspective.compiler.compile(perspective.root, new Map(), frame, 'white')
    expect(result.issues).not.toContain('CSS perspective requires native HTML rendering')
    expect(result.issues).toContain(transformError)
    perspective.compiler.dispose()
  })
})

describe('compiler media fit integration', () => {
  it('paints a static canvas with object-fit none and a pixel position', () => {
    const { root, target, compiler, context } = fixture({
      targetTag: 'canvas',
      canvasSize: { width: 20, height: 10 },
      staticCanvas: true,
      targetOverrides: { 'object-fit': 'none', 'object-position': '10px 5px' },
      targetRect: new DOMRect(100, 20, 50, 40),
    })
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).toEqual([])
    expect(context.drawImage).toHaveBeenCalledWith(target, 10, 5, 20, 10)
    compiler.dispose()
  })

  it('paints scale-down with a keyword position and live cover with left top', () => {
    const scaled = fixture({
      targetTag: 'canvas',
      canvasSize: { width: 20, height: 10 },
      staticCanvas: true,
      targetOverrides: { 'object-fit': 'scale-down', 'object-position': 'right bottom' },
      targetRect: new DOMRect(100, 20, 50, 40),
    })
    const scaledResult = scaled.compiler.compile(scaled.root, new Map(), frame, 'white')
    expect(scaledResult.issues).toEqual([])
    expect(scaled.context.drawImage).toHaveBeenCalledWith(scaled.target, 30, 30, 20, 10)
    scaled.compiler.dispose()

    const live = fixture({
      targetTag: 'canvas',
      canvasSize: { width: 20, height: 10 },
      targetOverrides: { 'object-fit': 'cover', 'object-position': 'left top' },
      targetRect: new DOMRect(100, 20, 50, 40),
    })
    const liveResult = live.compiler.compile(live.root, new Map(), frame, 'white')
    expect(liveResult.issues).toEqual([])
    const mediaItem = liveResult.scene.items.find((item) => item.kind === 'media')
    expect(mediaItem?.kind === 'media' ? mediaItem.position : undefined).toEqual([0, 0])
    live.compiler.dispose()
  })

  it('keeps live object-fit none on fallback', () => {
    const { root, compiler } = fixture({
      targetTag: 'canvas',
      canvasSize: { width: 20, height: 10 },
      targetOverrides: { 'object-fit': 'none' },
      targetRect: new DOMRect(100, 20, 50, 40),
    })
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).toContain('Unsupported media object-fit: none')
    compiler.dispose()
  })
})
