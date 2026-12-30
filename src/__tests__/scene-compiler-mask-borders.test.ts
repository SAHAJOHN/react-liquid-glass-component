import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSceneCompiler } from '../scene/dom-scene'
import type * as PaintBoxModule from '../scene/paint-box'
import * as content from '../scene/paint-content'

vi.mock('../scene/paint-box', async (importOriginal) => ({
  ...(await importOriginal<typeof PaintBoxModule>()),
  createColorReader: () => (value: string) =>
    value === 'transparent' ? [0, 0, 0, 0] : [1, 1, 1, 1],
  paintBox: (style: CSSStyleDeclaration) => {
    const canvas = document.createElement('canvas')
    canvas.dataset.source = style.backgroundColor
    return canvas
  },
}))

const frame = { scrollX: 0, scrollY: 0, width: 400, height: 800, pixelRatio: 1 }
const maskError = 'CSS masks and clip paths require native HTML rendering'
const borderImageError = 'CSS border images require native HTML rendering'
const listMarkerError = 'Native list markers require HTML rendering'

function computedStyle(overrides: Record<string, string> = {}): CSSStyleDeclaration {
  const values: Record<string, string> = {
    display: 'block',
    visibility: 'visible',
    opacity: '1',
    position: 'static',
    clip: 'auto',
    clipPath: 'none',
    transform: 'none',
    translate: 'none',
    rotate: 'none',
    scale: 'none',
    filter: 'none',
    backdropFilter: 'none',
    boxShadow: 'none',
    textShadow: 'none',
    borderImageSource: 'none',
    borderImageSlice: '100%',
    borderImageWidth: 'auto',
    borderImageOutset: '0',
    borderImageRepeat: 'stretch',
    backgroundBlendMode: 'normal',
    perspective: 'none',
    listStyleType: 'none',
    listStyleImage: 'none',
    listStylePosition: 'outside',
    direction: 'ltr',
    writingMode: 'horizontal-tb',
    maskImage: 'none',
    mixBlendMode: 'normal',
    backgroundClip: 'border-box',
    backgroundAttachment: 'scroll',
    zIndex: 'auto',
    isolation: 'auto',
    contain: 'none',
    willChange: 'auto',
    overflowX: 'visible',
    overflowY: 'visible',
    backgroundColor: 'transparent',
    backgroundImage: 'none',
    color: 'rgb(0, 0, 0)',
    fontSize: '16px',
    fontFamily: 'Arial, sans-serif',
    objectFit: 'fill',
    objectPosition: '50% 50%',
    marginTop: '0px',
    marginRight: '0px',
    marginBottom: '0px',
    marginLeft: '0px',
    paddingTop: '0px',
    paddingRight: '0px',
    paddingBottom: '0px',
    paddingLeft: '0px',
    borderTopWidth: '0px',
    borderRightWidth: '0px',
    borderBottomWidth: '0px',
    borderLeftWidth: '0px',
    borderTopStyle: 'none',
    borderRightStyle: 'none',
    borderBottomStyle: 'none',
    borderLeftStyle: 'none',
    borderTopColor: 'rgb(0, 0, 0)',
    borderRightColor: 'rgb(0, 0, 0)',
    borderBottomColor: 'rgb(0, 0, 0)',
    borderLeftColor: 'rgb(0, 0, 0)',
    borderTopLeftRadius: '0px',
    borderTopRightRadius: '0px',
    borderBottomRightRadius: '0px',
    borderBottomLeftRadius: '0px',
    ...overrides,
  }
  const style = document.createElement('div').style
  for (const [key, value] of Object.entries(values))
    Object.defineProperty(style, key, { value, configurable: true, writable: true })
  return style
}

interface FixtureOptions {
  targetOverrides?: Record<string, string>
  listItem?: boolean
  rangeRect?: DOMRect
}

function fixture(options: FixtureOptions = {}) {
  const root = document.createElement('div')
  const target = document.createElement(options.listItem ? 'li' : 'div')
  const styles = new Map<Element, CSSStyleDeclaration>()
  styles.set(root, computedStyle())
  let ul: HTMLUListElement | undefined
  if (options.listItem) {
    ul = document.createElement('ul')
    ul.append(target)
    root.append(ul)
    styles.set(ul, computedStyle())
    vi.spyOn(ul, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 10, 200, 100))
  } else {
    root.append(target)
  }
  styles.set(
    target,
    computedStyle({
      backgroundColor: 'red',
      ...(options.listItem
        ? {
            display: 'list-item',
            listStyleType: 'disc',
            color: 'rgb(255, 255, 255)',
          }
        : {}),
      ...options.targetOverrides,
    })
  )
  if (options.listItem) target.textContent = 'Item'
  document.body.append(root)
  const pseudoStyle = computedStyle({ content: 'none' })
  const markerStyle = computedStyle({
    content: 'normal',
    width: '7px',
    backgroundColor: 'transparent',
    color: 'rgb(255, 255, 255)',
  })
  vi.spyOn(globalThis, 'getComputedStyle').mockImplementation((element, pseudo) => {
    if (pseudo === '::marker') return markerStyle
    if (pseudo) return pseudoStyle
    const style = styles.get(element)
    if (!style) throw new Error(`Unexpected element ${element.tagName}`)
    return style
  })
  vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 400))
  vi.spyOn(target, 'getBoundingClientRect').mockReturnValue(
    options.listItem ? new DOMRect(50, 10, 120, 60) : new DOMRect(10, 10, 120, 60)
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
    setTransform: vi.fn(),
    scale: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    translate: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    ellipse: vi.fn(),
    arc: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    fillRect: vi.fn(),
    stroke: vi.fn(),
    drawImage: vi.fn(),
    setLineDash: vi.fn(),
    createLinearGradient: vi.fn(() => gradient),
    createRadialGradient: vi.fn(() => gradient),
    createConicGradient: vi.fn(() => gradient),
    getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(4) })),
    putImageData: vi.fn(),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 0,
    globalCompositeOperation: 'source-over',
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D
  )
  vi.stubGlobal('CSS', {
    supports: (property: string, value: string) =>
      property === 'color' && !/var\(|calc\(/.test(value),
  })
  const textBitmap = document.createElement('canvas')
  vi.spyOn(content, 'paintText').mockReturnValue(textBitmap)
  const compiler = createSceneCompiler(() => {})
  return { root, target, ul, compiler, textBitmap }
}

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('compiler mask and clip integration', () => {
  it('paints a bounded path clip as a group mask without a mask issue', () => {
    const { root, compiler } = fixture({
      targetOverrides: { clipPath: 'path("M 0 0 L 120 0 L 120 60 Z")' },
    })
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).not.toContain(maskError)
    const group = result.scene.items.find((item) => item.kind === 'opacity-group')
    expect(group?.kind === 'opacity-group' ? group.mask?.bitmap : undefined).toBeDefined()
    compiler.dispose()
  })

  it('paints per-corner inset radii as a group mask without a mask issue', () => {
    const { root, compiler } = fixture({
      targetOverrides: { clipPath: 'inset(10px round 4px 8px)' },
    })
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).not.toContain(maskError)
    expect(result.scene.items.some((item) => item.kind === 'opacity-group')).toBe(true)
    compiler.dispose()
  })

  it('keeps uniform xywh clips on the geometry clip path', () => {
    const { root, compiler } = fixture({
      targetOverrides: { clipPath: 'xywh(10px 10px 50px 40px)' },
    })
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).not.toContain(maskError)
    const sprite = result.scene.items.find((item) => item.kind === 'sprite')
    expect(sprite?.clips?.[0]?.rect).toEqual({ x: 20, y: 20, width: 50, height: 40 })
    compiler.dispose()
  })

  it('paints a two-layer intersecting mask through the shared mask painter', () => {
    const { root, compiler } = fixture({
      targetOverrides: {
        maskImage:
          'linear-gradient(to right, black 0%, black 60%, transparent 100%), linear-gradient(black 0%, black 60%, transparent 100%)',
        maskComposite: 'intersect',
      },
    })
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).not.toContain(maskError)
    const group = result.scene.items.find((item) => item.kind === 'opacity-group')
    expect(group?.kind === 'opacity-group' ? group.mask?.bitmap : undefined).toBeDefined()
    compiler.dispose()
  })

  it('keeps the mask issue for a URL mask', () => {
    const { root, compiler } = fixture({
      targetOverrides: { maskImage: 'url(mask.png)' },
    })
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).toContain(maskError)
    compiler.dispose()
  })
})

describe('compiler border image integration', () => {
  const borderOverrides = {
    borderTopWidth: '16px',
    borderRightWidth: '16px',
    borderBottomWidth: '16px',
    borderLeftWidth: '16px',
    borderTopStyle: 'solid',
    borderRightStyle: 'solid',
    borderBottomStyle: 'solid',
    borderLeftStyle: 'solid',
    borderTopColor: 'rgb(0, 0, 255)',
    borderRightColor: 'rgb(0, 0, 255)',
    borderBottomColor: 'rgb(0, 0, 255)',
    borderLeftColor: 'rgb(0, 0, 255)',
    borderImageSource: 'linear-gradient(rgb(0, 0, 255), rgb(0, 0, 255))',
    borderImageSlice: '16',
  }

  it('paints a ready gradient border image as its own sprite without the border issue', () => {
    const { root, compiler } = fixture({ targetOverrides: borderOverrides })
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).not.toContain(borderImageError)
    expect(result.issues).not.toContain(maskError)
    const sprites = result.scene.items.filter((item) => item.kind === 'sprite')
    expect(sprites.length).toBeGreaterThanOrEqual(2)
    const border = sprites.find(
      (item) => item.kind === 'sprite' && item.bitmap.dataset.source !== 'red'
    )
    expect(border).toBeDefined()
    expect(border?.rect).toEqual({ x: 10, y: 10, width: 120, height: 60 })
    compiler.dispose()
  })

  it('paints round and space border image repeat modes', () => {
    for (const repeat of ['round stretch', 'space stretch']) {
      const { root, compiler } = fixture({
        targetOverrides: { ...borderOverrides, borderImageRepeat: repeat },
      })
      const result = compiler.compile(root, new Map(), frame, 'white')
      expect(result.issues).not.toContain(borderImageError)
      expect(result.scene.items.some((item) => item.kind === 'sprite')).toBe(true)
      compiler.dispose()
    }
  })
})

describe('compiler list marker integration', () => {
  it('paints a static disc marker outside the list item box', () => {
    const { root, compiler } = fixture({
      listItem: true,
      rangeRect: new DOMRect(55, 15, 30, 15),
    })
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).not.toContain(listMarkerError)
    const marker = result.scene.items.find(
      (item) =>
        item.kind === 'sprite' && item.rect.x === 34 && item.rect.y === 16.5 && item.rect.width === 5
    )
    expect(marker).toBeDefined()
    compiler.dispose()
  })

  it('keeps the marker issue for an unsupported list style', () => {
    const { root, compiler } = fixture({
      listItem: true,
      targetOverrides: { listStyleType: 'lower-alpha' },
      rangeRect: new DOMRect(55, 15, 30, 15),
    })
    const result = compiler.compile(root, new Map(), frame, 'white')
    expect(result.issues).toContain(listMarkerError)
    compiler.dispose()
  })
})
