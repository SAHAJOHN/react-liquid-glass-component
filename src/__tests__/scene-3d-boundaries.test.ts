import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSceneCompiler } from '../scene/dom-scene'
import type * as PaintBoxModule from '../scene/paint-box'
import type { SceneItem } from '../scene/types'
import { scene3DRuntime } from '../scene/scene-3d-runtime'

vi.mock('../scene/paint-box', async (importOriginal) => ({
  ...(await importOriginal<typeof PaintBoxModule>()),
  createColorReader: () => (value: string) =>
    value === 'transparent' ? [0, 0, 0, 0] : [1, 1, 1, 1],
  paintBox: vi.fn((style: CSSStyleDeclaration) => {
    const canvas = document.createElement('canvas')
    canvas.dataset.source = style.backgroundColor
    return canvas
  }),
}))

const frame = { scrollX: 0, scrollY: 0, width: 400, height: 400, pixelRatio: 1 }
const scrolledFrame = { scrollX: 0, scrollY: 500, width: 400, height: 400, pixelRatio: 1 }
const containingBlockError = 'Unproven 3D containing block placement requires native HTML rendering'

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
    'perspective-origin': '50% 50%',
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

class TestMatrix {
  readonly is2D: boolean
  readonly a: number
  readonly b: number
  readonly c: number
  readonly d: number
  readonly e: number
  readonly f: number
  readonly m11: number
  readonly m12: number
  readonly m13: number
  readonly m14: number
  readonly m21: number
  readonly m22: number
  readonly m23: number
  readonly m24: number
  readonly m31: number
  readonly m32: number
  readonly m33: number
  readonly m34: number
  readonly m41: number
  readonly m42: number
  readonly m43: number
  readonly m44: number

  constructor(value = 'matrix(1, 0, 0, 1, 0, 0)') {
    if (value.startsWith('matrix3d(')) {
      const match = /^matrix3d\(([^)]+)\)$/.exec(value)
      const values = match?.[1]?.split(',').map(Number)
      if (!values || values.length !== 16 || values.some((entry) => !Number.isFinite(entry)))
        throw new Error('invalid matrix3d')
      const [
        m11 = 0,
        m21 = 0,
        m31 = 0,
        m41 = 0,
        m12 = 0,
        m22 = 0,
        m32 = 0,
        m42 = 0,
        m13 = 0,
        m23 = 0,
        m33 = 0,
        m43 = 0,
        m14 = 0,
        m24 = 0,
        m34 = 0,
        m44 = 0,
      ] = values
      this.is2D = false
      this.m11 = m11
      this.m12 = m12
      this.m13 = m13
      this.m14 = m14
      this.m21 = m21
      this.m22 = m22
      this.m23 = m23
      this.m24 = m24
      this.m31 = m31
      this.m32 = m32
      this.m33 = m33
      this.m34 = m34
      this.m41 = m41
      this.m42 = m42
      this.m43 = m43
      this.m44 = m44
      this.a = m11
      this.b = m12
      this.c = m21
      this.d = m22
      this.e = m41
      this.f = m42
      return
    }
    if (value.startsWith('rotate') || value.startsWith('translate') || value.startsWith('scale')) {
      this.is2D = false
      this.m11 = 1
      this.m22 = 1
      this.m33 = 1
      this.m44 = 1
      this.a = 1
      this.b = 0
      this.c = 0
      this.d = 1
      this.e = 0
      this.f = 0
      this.m12 = 0
      this.m13 = 0
      this.m14 = 0
      this.m21 = 0
      this.m23 = 0
      this.m24 = 0
      this.m31 = 0
      this.m32 = 0
      this.m34 = 0
      this.m41 = 0
      this.m42 = 0
      this.m43 = 0
      return
    }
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
    this.is2D = true
    this.m11 = this.a
    this.m12 = this.b
    this.m13 = 0
    this.m14 = 0
    this.m21 = this.c
    this.m22 = this.d
    this.m23 = 0
    this.m24 = 0
    this.m31 = 0
    this.m32 = 0
    this.m33 = 1
    this.m34 = 0
    this.m41 = this.e
    this.m42 = this.f
    this.m43 = 0
    this.m44 = 1
  }
}

interface NodeSpec {
  tag?: string
  style?: Record<string, string>
  rect: [number, number, number, number]
  bounds?: [number, number, number, number]
  offsetParent?: Element | null
  offsetLeft?: number
  offsetTop?: number
  children?: NodeSpec[]
}

function createTree(rootSpec: NodeSpec) {
  const styles = new Map<Element, CSSStyleDeclaration>()
  const rects = new Map<Element, DOMRect>()
  const offsets = new Map<Element, Element | null>()
  const build = (spec: NodeSpec, parent: Element | null): HTMLElement => {
    const element = document.createElement(spec.tag ?? 'div')
    styles.set(element, computedStyle({ width: `${spec.rect[2]}px`, height: `${spec.rect[3]}px`, ...spec.style }))
    rects.set(element, new DOMRect(...spec.rect))
    const boundsRect = new DOMRect(...(spec.bounds ?? spec.rect))
    offsets.set(element, 'offsetParent' in spec ? spec.offsetParent ?? null : parent)
    Object.defineProperties(element, {
      offsetWidth: { configurable: true, get: () => rects.get(element)?.width ?? 0 },
      offsetHeight: { configurable: true, get: () => rects.get(element)?.height ?? 0 },
      offsetLeft: {
        configurable: true,
        get: () => spec.offsetLeft ?? Math.max(0, (rects.get(element)?.x ?? 0) - (parent ? (rects.get(parent)?.x ?? 0) : 0)),
      },
      offsetTop: {
        configurable: true,
        get: () => spec.offsetTop ?? Math.max(0, (rects.get(element)?.y ?? 0) - (parent ? (rects.get(parent)?.y ?? 0) : 0)),
      },
      offsetParent: { configurable: true, get: () => offsets.get(element) ?? null },
    })
    vi.spyOn(element, 'getBoundingClientRect').mockImplementation(
      () => boundsRect ?? new DOMRect(0, 0, 0, 0)
    )
    if (parent) parent.appendChild(element)
    for (const child of spec.children ?? []) build(child, element)
    return element
  }
  const root = build(rootSpec, null)
  document.body.append(root)
  const defaultStyle = computedStyle()
  vi.spyOn(globalThis, 'getComputedStyle').mockImplementation((element) => {
    return styles.get(element) ?? defaultStyle
  })
  return { root, styles, rects }
}

function installCanvasMock() {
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
    globalAlpha: 1,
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
    clearRect: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    stroke: vi.fn(),
    drawImage: vi.fn(),
    setLineDash: vi.fn(),
    createLinearGradient: vi.fn(() => gradient),
    createRadialGradient: vi.fn(() => gradient),
    createConicGradient: vi.fn(() => gradient),
    createPattern: vi.fn(() => null),
    measureText: vi.fn((value: string) => ({
      width: value.length * 8,
      fontBoundingBoxAscent: 12,
      fontBoundingBoxDescent: 3,
      actualBoundingBoxLeft: 0,
      actualBoundingBoxRight: value.length * 8,
      actualBoundingBoxAscent: 10,
      actualBoundingBoxDescent: 3,
    })),
    getImageData: vi.fn((_x: number, _y: number, width: number, height: number) => ({
      data: new Uint8ClampedArray(Math.max(1, width * height * 4)),
    })),
    putImageData: vi.fn(),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D
  )
  return context
}

function installGlobals() {
  installCanvasMock()
  vi.stubGlobal('CSS', {
    supports: (property: string, value: string) =>
      property === 'color' && !/var\(|calc\(/.test(value),
  })
  vi.stubGlobal('DOMMatrixReadOnly', TestMatrix)
  vi.spyOn(document, 'createRange').mockReturnValue({
    selectNodeContents: vi.fn(),
    setStart: vi.fn(),
    setEnd: vi.fn(),
    getBoundingClientRect: () => new DOMRect(0, 0, 0, 0),
    getClientRects: () => [],
    commonAncestorContainer: document.body,
  } as unknown as Range)
}

function compileRoot(root: HTMLElement, sceneFrame = frame) {
  const compiler = createSceneCompiler(
    () => {},
    undefined,
    false,
    false,
    undefined,
    undefined,
    undefined,
    { current: scene3DRuntime, failureReason: null, request: vi.fn() }
  )
  const compiled = compiler.compile(root, new Map(), sceneFrame, 'white')
  return { compiler, compiled }
}

const projectedItems = (items: readonly SceneItem[]) =>
  items.filter(
    (item) =>
      (item.kind === 'sprite' && item.projected !== undefined) ||
      (item.kind === 'filtered-group' && item.transform3d !== undefined)
  )

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('3D boundary compiler handling', () => {
  it('accepts a fixed descendant anchored to an inner perspective-only block', () => {
    installGlobals()
    const { root } = createTree({
      style: { 'background-color': 'rgb(255, 0, 0)', perspective: '600px' },
      rect: [0, 0, 360, 240],
      children: [
        {
          style: {
            position: 'absolute',
            left: '30px',
            top: '30px',
            'background-color': 'rgb(0, 0, 255)',
            transform: 'matrix3d(1,0,0,0,0,-1,0,0,0,0,-1,0,0,0,0,1)',
          },
          rect: [30, 30, 100, 100],
          children: [
            {
              style: { position: 'absolute', perspective: '400px' },
              rect: [30, 30, 100, 100],
              children: [
                {
                  style: {
                    position: 'fixed',
                    left: '20px',
                    top: '20px',
                    'background-color': 'rgb(0, 255, 0)',
                  },
                  rect: [50, 50, 40, 40],
                  offsetParent: null,
                },
              ],
            },
          ],
        },
      ],
    })
    // The fixed leaf's offsetParent is its inner perspective anchor.
    const group = root.firstElementChild as HTMLElement
    const anchor = group.firstElementChild as HTMLElement
    const leaf = anchor.firstElementChild as HTMLElement
    Object.defineProperty(leaf, 'offsetParent', { configurable: true, get: () => anchor })
    const { compiler, compiled } = compileRoot(root)
    expect(compiled.issues).not.toContain(containingBlockError)
    expect(projectedItems(compiled.scene.items).length).toBeGreaterThan(0)
    compiler.dispose()
  })

  it('keeps an inner transformed containing block on the explicit fallback', () => {
    installGlobals()
    const { root } = createTree({
      style: { 'background-color': 'rgb(255, 0, 0)', perspective: '600px' },
      rect: [0, 0, 360, 240],
      children: [
        {
          style: {
            position: 'absolute',
            left: '30px',
            top: '30px',
            'background-color': 'rgb(0, 0, 255)',
            transform: 'matrix3d(1,0,0,0,0,-1,0,0,0,0,-1,0,0,0,0,1)',
          },
          rect: [30, 30, 100, 100],
          children: [
            {
              style: { position: 'absolute', transform: 'matrix(1, 0, 0, 1, 0, 0)' },
              rect: [30, 30, 100, 100],
              children: [
                {
                  style: {
                    position: 'fixed',
                    left: '20px',
                    top: '20px',
                    'background-color': 'rgb(0, 255, 0)',
                  },
                  rect: [50, 50, 40, 40],
                },
              ],
            },
          ],
        },
      ],
    })
    const group = root.firstElementChild as HTMLElement
    const anchor = group.firstElementChild as HTMLElement
    const leaf = anchor.firstElementChild as HTMLElement
    Object.defineProperty(leaf, 'offsetParent', { configurable: true, get: () => anchor })
    const { compiler, compiled } = compileRoot(root)
    expect(compiled.issues).toContain(containingBlockError)
    expect(projectedItems(compiled.scene.items)).toEqual([])
    compiler.dispose()
  })

  it('keeps a perspective anchor with an additional 3D transform on fallback', () => {
    installGlobals()
    const { root } = createTree({
      style: { 'background-color': 'rgb(255, 0, 0)', perspective: '600px' },
      rect: [0, 0, 360, 240],
      children: [
        {
          style: {
            position: 'absolute',
            left: '30px',
            top: '30px',
            'background-color': 'rgb(0, 0, 255)',
            transform: 'matrix3d(1,0,0,0,0,-1,0,0,0,0,-1,0,0,0,0,1)',
          },
          rect: [30, 30, 100, 100],
          children: [
            {
              style: {
                position: 'absolute',
                perspective: '400px',
                transform: 'matrix3d(1,0,0,0,0,-1,0,0,0,0,-1,0,0,0,0,1)',
              },
              rect: [30, 30, 100, 100],
              children: [
                {
                  style: {
                    position: 'fixed',
                    left: '20px',
                    top: '20px',
                    'background-color': 'rgb(0, 255, 0)',
                  },
                  rect: [50, 50, 40, 40],
                },
              ],
            },
          ],
        },
      ],
    })
    const group = root.firstElementChild as HTMLElement
    const anchor = group.firstElementChild as HTMLElement
    const leaf = anchor.firstElementChild as HTMLElement
    Object.defineProperty(leaf, 'offsetParent', { configurable: true, get: () => anchor })
    const { compiler, compiled } = compileRoot(root)
    expect(compiled.issues).toContain(containingBlockError)
    expect(projectedItems(compiled.scene.items)).toEqual([])
    compiler.dispose()
  })

  it('projects a painted preserve-3d container box and its child planes', () => {
    installGlobals()
    const { root } = createTree({
      style: { 'background-color': 'rgb(255, 0, 0)', perspective: '600px' },
      rect: [0, 0, 360, 240],
      children: [
        {
          style: {
            position: 'absolute',
            left: '20px',
            top: '20px',
            'background-color': 'rgb(0, 0, 255)',
            'transform-style': 'preserve-3d',
            transform: 'matrix3d(1,0,0,0,0,-1,0,0,0,0,-1,0,0,0,0,1)',
          },
          rect: [20, 20, 160, 160],
          children: [
            {
              style: {
                position: 'absolute',
                left: '40px',
                top: '40px',
                'background-color': 'rgb(255, 255, 0)',
                transform: 'matrix3d(1,0,0,0,0,-1,0,0,0,0,-1,0,0,0,0,1)',
              },
              rect: [60, 60, 80, 80],
            },
          ],
        },
      ],
    })
    const { compiler, compiled } = compileRoot(root)
    expect(compiled.issues).toEqual([])
    expect(projectedItems(compiled.scene.items).length).toBeGreaterThanOrEqual(2)
    compiler.dispose()
  })

  it('projects a gradient painted preserve-3d container with border and radius', () => {
    installGlobals()
    const { root } = createTree({
      style: { 'background-color': 'rgb(255, 0, 0)', perspective: '600px' },
      rect: [0, 0, 360, 240],
      children: [
        {
          style: {
            position: 'absolute',
            left: '20px',
            top: '20px',
            'background-color': 'rgb(0, 0, 255)',
            'background-image': 'linear-gradient(90deg, rgb(0, 0, 255), rgb(255, 0, 255))',
            'border-top-width': '6px',
            'border-right-width': '6px',
            'border-bottom-width': '6px',
            'border-left-width': '6px',
            'border-top-style': 'solid',
            'border-right-style': 'solid',
            'border-bottom-style': 'solid',
            'border-left-style': 'solid',
            'border-top-left-radius': '16px',
            'border-top-right-radius': '16px',
            'border-bottom-right-radius': '16px',
            'border-bottom-left-radius': '16px',
            'transform-style': 'preserve-3d',
            transform: 'matrix3d(1,0,0,0,0,-1,0,0,0,0,-1,0,0,0,0,1)',
          },
          rect: [20, 20, 160, 160],
          children: [
            {
              style: {
                position: 'absolute',
                left: '34px',
                top: '34px',
                'background-color': 'rgb(255, 255, 0)',
                transform: 'matrix3d(1,0,0,0,0,-1,0,0,0,0,-1,0,0,0,0,1)',
              },
              rect: [60, 60, 80, 80],
              offsetLeft: 34,
              offsetTop: 34,
            },
          ],
        },
      ],
    })
    const { compiler, compiled } = compileRoot(root)
    expect(compiled.issues).toEqual([])
    expect(projectedItems(compiled.scene.items).length).toBeGreaterThanOrEqual(2)
    compiler.dispose()
  })

  it('projects a border-image painted preserve-3d container with a child plane', () => {
    installGlobals()
    const { root } = createTree({
      style: { 'background-color': 'rgb(255, 0, 0)', perspective: '600px' },
      rect: [0, 0, 360, 240],
      children: [
        {
          style: {
            position: 'absolute',
            left: '20px',
            top: '20px',
            'background-color': 'rgb(0, 0, 255)',
            'border-top-width': '12px',
            'border-right-width': '12px',
            'border-bottom-width': '12px',
            'border-left-width': '12px',
            'border-top-style': 'solid',
            'border-right-style': 'solid',
            'border-bottom-style': 'solid',
            'border-left-style': 'solid',
            'border-image-source': 'linear-gradient(rgb(0, 255, 0), rgb(0, 255, 0))',
            'border-image-slice': '12',
            'border-image-width': '12px',
            'transform-style': 'preserve-3d',
            transform: 'matrix3d(1,0,0,0,0,-1,0,0,0,0,-1,0,0,0,0,1)',
          },
          rect: [20, 20, 160, 160],
          children: [
            {
              style: {
                position: 'absolute',
                left: '28px',
                top: '28px',
                'background-color': 'rgb(255, 255, 0)',
                transform: 'matrix3d(1,0,0,0,0,-1,0,0,0,0,-1,0,0,0,0,1)',
              },
              rect: [60, 60, 80, 80],
              offsetLeft: 28,
              offsetTop: 28,
            },
          ],
        },
      ],
    })
    const { compiler, compiled } = compileRoot(root)
    expect(compiled.issues).toEqual([])
    expect(projectedItems(compiled.scene.items).length).toBeGreaterThanOrEqual(2)
    compiler.dispose()
  })

  it('keeps a malformed border-image painted preserve-3d container on fallback', () => {
    installGlobals()
    const { root } = createTree({
      style: { 'background-color': 'rgb(255, 0, 0)', perspective: '600px' },
      rect: [0, 0, 360, 240],
      children: [
        {
          style: {
            position: 'absolute',
            left: '20px',
            top: '20px',
            'background-color': 'rgb(0, 0, 255)',
            'border-top-width': '12px',
            'border-right-width': '12px',
            'border-bottom-width': '12px',
            'border-left-width': '12px',
            'border-top-style': 'solid',
            'border-right-style': 'solid',
            'border-bottom-style': 'solid',
            'border-left-style': 'solid',
            'border-image-source': 'element(#missing)',
            'border-image-slice': '12',
            'transform-style': 'preserve-3d',
            transform: 'matrix3d(1,0,0,0,0,-1,0,0,0,0,-1,0,0,0,0,1)',
          },
          rect: [20, 20, 160, 160],
          children: [
            {
              style: {
                position: 'absolute',
                left: '34px',
                top: '34px',
                'background-color': 'rgb(255, 255, 0)',
                transform: 'matrix3d(1,0,0,0,0,-1,0,0,0,0,-1,0,0,0,0,1)',
              },
              rect: [60, 60, 80, 80],
              offsetLeft: 34,
              offsetTop: 34,
            },
          ],
        },
      ],
    })
    const { compiler, compiled } = compileRoot(root)
    expect(compiled.issues).toContain('CSS border images require native HTML rendering')
    expect(projectedItems(compiled.scene.items)).toEqual([])
    compiler.dispose()
  })

  it('slices two intersecting preserve-3d planes into projected fragments', () => {
    installGlobals()
    const projected = [51.71572875253809, 40, 56.5685424949238, 80] as [
      number,
      number,
      number,
      number,
    ]
    const { root } = createTree({
      style: { 'background-color': 'rgb(255, 0, 0)' },
      rect: [0, 0, 360, 240],
      children: [
        {
          style: { position: 'absolute', inset: '0px', 'transform-style': 'preserve-3d' },
          rect: [0, 0, 360, 240],
          children: [
            {
              style: {
                position: 'absolute',
                left: '40px',
                top: '40px',
                'background-color': 'rgb(0, 0, 255)',
                transform: 'rotateY(45deg)',
              },
              rect: [40, 40, 80, 80],
              bounds: projected,
            },
            {
              style: {
                position: 'absolute',
                left: '40px',
                top: '40px',
                'background-color': 'rgb(0, 255, 0)',
                transform: 'rotateY(-45deg)',
              },
              rect: [40, 40, 80, 80],
              bounds: projected,
            },
          ],
        },
      ],
    })
    const { compiler, compiled } = compileRoot(root)
    expect(compiled.issues).not.toContain(
      'Intersecting 3D planes require native HTML rendering'
    )
    expect(compiled.issues).toEqual([])
    expect(projectedItems(compiled.scene.items).length).toBeGreaterThan(2)
    compiler.dispose()
  })

  it('keeps complex paint on a painted preserve-3d container on fallback', () => {
    installGlobals()
    const { root } = createTree({
      style: { 'background-color': 'rgb(255, 0, 0)', perspective: '600px' },
      rect: [0, 0, 360, 240],
      children: [
        {
          style: {
            position: 'absolute',
            left: '20px',
            top: '20px',
            'background-color': 'rgb(0, 0, 255)',
            'mask-image': 'linear-gradient(90deg, black 0 55%, transparent 55%)',
            'transform-style': 'preserve-3d',
            transform: 'matrix3d(1,0,0,0,0,-1,0,0,0,0,-1,0,0,0,0,1)',
          },
          rect: [20, 20, 160, 160],
        },
      ],
    })
    const { compiler, compiled } = compileRoot(root)
    expect(compiled.issues.length).toBeGreaterThan(0)
    expect(projectedItems(compiled.scene.items)).toEqual([])
    compiler.dispose()
  })

  it('keeps direct text on a painted preserve-3d container on fallback', () => {
    installGlobals()
    const { root } = createTree({
      style: { 'background-color': 'rgb(255, 0, 0)', perspective: '600px' },
      rect: [0, 0, 360, 240],
      children: [
        {
          style: {
            position: 'absolute',
            left: '20px',
            top: '20px',
            'background-color': 'rgb(0, 0, 255)',
            'transform-style': 'preserve-3d',
            transform: 'matrix3d(1,0,0,0,0,-1,0,0,0,0,-1,0,0,0,0,1)',
          },
          rect: [20, 20, 160, 160],
        },
      ],
    })
    const container = root.firstElementChild as HTMLElement
    container.append(document.createTextNode('label'))
    const { compiler, compiled } = compileRoot(root)
    expect(compiled.issues.length).toBeGreaterThan(0)
    expect(projectedItems(compiled.scene.items)).toEqual([])
    compiler.dispose()
  })

  it('projects a fixed 3D root inside a proven viewport fixed host across scroll', () => {
    installGlobals()
    const viewportWidth = window.innerWidth
    const viewportHeight = window.innerHeight
    const { root } = createTree({
      style: { position: 'fixed', 'background-color': 'rgb(255, 0, 0)' },
      rect: [0, 0, viewportWidth, viewportHeight],
      offsetLeft: 0,
      offsetTop: 0,
      children: [
        {
          style: {
            position: 'fixed',
            left: '40px',
            top: '40px',
            'background-color': 'rgb(0, 0, 255)',
            transform: 'matrix3d(1,0,0,0,0,-1,0,0,0,0,-1,0,0,0,0,1)',
          },
          rect: [40, 40, 80, 80],
          offsetParent: null,
          offsetLeft: 40,
          offsetTop: 40,
        },
      ],
    })
    const first = compileRoot(root)
    expect(first.compiled.issues).toEqual([])
    const items = projectedItems(first.compiled.scene.items)
    expect(items.length).toBeGreaterThan(0)
    const firstRect = items[0]?.rect
    expect(items.every((item) => item.space === 'viewport')).toBe(true)
    first.compiler.dispose()
    const second = compileRoot(root, scrolledFrame)
    expect(second.compiled.issues).toEqual([])
    const scrolledItems = projectedItems(second.compiled.scene.items)
    expect(scrolledItems[0]?.rect).toEqual(firstRect)
    expect(scrolledItems.every((item) => item.space === 'viewport')).toBe(true)
    second.compiler.dispose()
  })

  it('keeps a fixed 3D root without a viewport host on explicit fallback', () => {
    installGlobals()
    const { root } = createTree({
      style: { position: 'relative', 'background-color': 'rgb(255, 0, 0)' },
      rect: [20, 20, 360, 240],
      offsetLeft: 20,
      offsetTop: 20,
      children: [
        {
          style: {
            position: 'fixed',
            left: '40px',
            top: '40px',
            'background-color': 'rgb(0, 0, 255)',
            transform: 'matrix3d(1,0,0,0,0,-1,0,0,0,0,-1,0,0,0,0,1)',
          },
          rect: [40, 40, 80, 80],
          offsetParent: null,
          offsetLeft: 40,
          offsetTop: 40,
        },
      ],
    })
    const { compiler, compiled } = compileRoot(root)
    expect(compiled.issues).toContain(containingBlockError)
    expect(projectedItems(compiled.scene.items)).toEqual([])
    compiler.dispose()
  })

  it('keeps an unmeasurable inner anchor on explicit fallback', () => {
    installGlobals()
    const { root } = createTree({
      style: { 'background-color': 'rgb(255, 0, 0)', perspective: '600px' },
      rect: [0, 0, 360, 240],
      children: [
        {
          style: {
            position: 'absolute',
            left: '30px',
            top: '30px',
            'background-color': 'rgb(0, 0, 255)',
            transform: 'matrix3d(1,0,0,0,0,-1,0,0,0,0,-1,0,0,0,0,1)',
          },
          rect: [30, 30, 100, 100],
          children: [
            {
              style: { position: 'absolute', perspective: '400px' },
              rect: [30, 30, 100, 100],
              children: [
                {
                  style: {
                    position: 'fixed',
                    left: '20px',
                    top: '20px',
                    'background-color': 'rgb(0, 255, 0)',
                  },
                  rect: [50, 50, 40, 40],
                  offsetParent: null,
                },
              ],
            },
          ],
        },
      ],
    })
    const group = root.firstElementChild as HTMLElement
    const anchor = group.firstElementChild as HTMLElement
    const leaf = anchor.firstElementChild as HTMLElement
    Object.defineProperty(leaf, 'offsetParent', { configurable: true, get: () => null })
    const { compiler, compiled } = compileRoot(root)
    expect(compiled.issues).toContain(containingBlockError)
    expect(projectedItems(compiled.scene.items)).toEqual([])
    compiler.dispose()
  })
})
