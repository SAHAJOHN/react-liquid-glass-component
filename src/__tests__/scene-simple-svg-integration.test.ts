import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSceneCompiler } from '../scene/dom-scene'
import * as paintContent from '../scene/paint-content'
import * as svgPainter from '../scene/paint-simple-svg'
import * as lucide from '../scene/paint-lucide'
import { paintBoxShadows } from '../scene/paint-shadow'
import type * as PaintBox from '../scene/paint-box'

vi.mock('../scene/paint-shadow', () => ({ paintBoxShadows: vi.fn() }))
vi.mock('../scene/paint-box', async (original) => ({
  ...(await original<typeof PaintBox>()),
  createColorReader: () => (value: string) =>
    value === 'transparent' || value === 'rgba(0, 0, 0, 0)' ? [0, 0, 0, 0] : [1, 1, 1, 1],
  paintBox: () => document.createElement('canvas'),
}))

function fixture() {
  const root = document.createElement('div')
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 100 50')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', 'M0 0 L100 50')
  path.setAttribute('pathLength', '1')
  Object.defineProperty(path, 'getTotalLength', { value: () => 100 })
  svg.append(path)
  root.append(svg)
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
    clipPath: 'none',
    maskImage: 'none',
    mixBlendMode: 'normal',
    boxShadow: 'none',
    textShadow: 'none',
    outlineStyle: 'none',
    contentVisibility: 'visible',
    backgroundColor: 'transparent',
    backgroundImage: 'none',
    backgroundBlendMode: 'normal',
    backgroundClip: 'border-box',
    backgroundAttachment: 'scroll',
    borderImageSource: 'none',
    borderTopWidth: '0px',
    borderRightWidth: '0px',
    borderBottomWidth: '0px',
    borderLeftWidth: '0px',
    borderTopLeftRadius: '0px',
    borderTopRightRadius: '0px',
    borderBottomRightRadius: '0px',
    borderBottomLeftRadius: '0px',
    paddingTop: '0px',
    paddingRight: '0px',
    paddingBottom: '0px',
    paddingLeft: '0px',
    overflowX: 'visible',
    overflowY: 'visible',
    writingMode: 'horizontal-tb',
    zIndex: 'auto',
    isolation: 'auto',
    contain: 'none',
    willChange: 'auto',
    listStyleType: 'none',
    fill: 'none',
    fillOpacity: '1',
    fillRule: 'nonzero',
    stroke: 'none',
    strokeOpacity: '1',
    strokeWidth: '1px',
    strokeLinecap: 'butt',
    strokeLinejoin: 'miter',
    strokeMiterlimit: '4',
    strokeDasharray: 'none',
    strokeDashoffset: '0px',
    paintOrder: 'normal',
    vectorEffect: 'none',
    shapeRendering: 'auto',
    clip: 'auto',
  }
  const style = (overrides: Record<string, string> = {}) => {
    const result = document.createElement('div').style
    for (const [key, value] of Object.entries({ ...defaults, ...overrides }))
      Object.defineProperty(result, key, { value, writable: true, configurable: true })
    vi.spyOn(result, 'getPropertyValue').mockImplementation((name) => {
      const key = name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())
      return Object.getOwnPropertyDescriptor(result, key)?.value ?? ''
    })
    return result
  }
  const rootStyle = style()
  const svgStyle = style({ overflowX: 'hidden', overflowY: 'hidden' })
  const pathStyle = style({
    stroke: 'rgb(34, 226, 255)',
    strokeWidth: '4px',
    strokeLinecap: 'round',
    strokeDasharray: '1px, 1px',
    strokeDashoffset: '0.4px',
  })
  const pseudoStyle = style({ content: 'none' })
  vi.spyOn(globalThis, 'getComputedStyle').mockImplementation((element, pseudo) =>
    pseudo ? pseudoStyle : element === root ? rootStyle : element === svg ? svgStyle : pathStyle
  )
  vi.spyOn(root, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 800))
  vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 40, 100, 50))
  vi.spyOn(paintContent, 'canStretchSvg').mockReturnValue(false)
  vi.spyOn(lucide, 'paintLucide').mockReturnValue({ status: 'unsupported' })
  const serialize = vi
    .spyOn(paintContent, 'serializeSvg')
    .mockReturnValue('data:image/svg+xml,fixture')
  const pending = document.createElement('img')
  const imageConstructor = vi.fn(function Image() {
    return pending
  })
  vi.stubGlobal('Image', imageConstructor)
  const context = {
    scale: vi.fn(),
    translate: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    setLineDash: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    lineDashOffset: 0,
    globalAlpha: 1,
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D
  )
  const paint = vi.spyOn(svgPainter, 'paintSimpleSvg')
  vi.mocked(paintBoxShadows).mockReturnValue({ status: 'none' })
  return {
    root,
    svg,
    path,
    pathStyle,
    serialize,
    imageConstructor,
    paint,
    compiler: createSceneCompiler(() => {}),
  }
}

beforeEach(() => {
  vi.stubGlobal(
    'Path2D',
    class {
      arc() {}
    }
  )
})
afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('synchronous SVG scene integration', () => {
  it('updates an animated path without serializing or starting async image loading', () => {
    const { root, pathStyle, serialize, imageConstructor, paint, compiler } = fixture()
    const frame = { width: 400, height: 800, pixelRatio: 1, scrollX: 0, scrollY: 0 }
    const first = compiler.compile(root, new Map(), frame, 'transparent')
    const output = paint.mock.results[paint.mock.results.length - 1]?.value
    expect(output?.status).toBe('ready')
    if (!output || output.status !== 'ready') throw new Error('Expected synchronous SVG bitmap')
    expect(
      first.scene.items.some((item) => item.kind === 'sprite' && item.bitmap === output.bitmap)
    ).toBe(true)
    expect(first.issues).not.toContain('SVG is loading')
    expect(serialize).not.toHaveBeenCalled()
    expect(imageConstructor).not.toHaveBeenCalled()
    pathStyle.strokeDashoffset = '0.2px'
    compiler.compile(root, new Map(), frame, 'transparent')
    const next = paint.mock.results[paint.mock.results.length - 1]?.value
    expect(next?.status).toBe('ready')
    if (!next || next.status !== 'ready') throw new Error('Expected changed SVG bitmap')
    expect(next.bitmap).toBe(output.bitmap)
    expect(next.revision).toBe(output.revision + 1)
    expect(serialize).not.toHaveBeenCalled()
    expect(imageConstructor).not.toHaveBeenCalled()
    compiler.dispose()
  })

  it('uses inherited aria-hidden synchronously but keeps a visible SVG on the async path', () => {
    const { root, svg, serialize, imageConstructor, paint, compiler } = fixture()
    const frame = { width: 400, height: 800, pixelRatio: 1, scrollX: 0, scrollY: 0 }
    svg.removeAttribute('aria-hidden')
    root.setAttribute('aria-hidden', 'true')
    const hidden = compiler.compile(root, new Map(), frame, 'transparent')
    expect(hidden.issues).not.toContain('SVG is loading')
    expect(paint.mock.results[paint.mock.results.length - 1]?.value).toMatchObject({
      status: 'ready',
    })
    expect(serialize).not.toHaveBeenCalled()
    expect(imageConstructor).not.toHaveBeenCalled()

    root.setAttribute('aria-hidden', 'false')
    const visible = compiler.compile(root, new Map(), frame, 'transparent')
    expect(visible.issues).toContain('SVG is loading')
    expect(serialize).toHaveBeenCalledOnce()
    expect(imageConstructor).toHaveBeenCalledOnce()
    compiler.dispose()
  })

  it('never inspects a protected child or serializes the containing SVG', () => {
    const { root, path, serialize, paint, imageConstructor, compiler } = fixture()
    path.setAttribute('data-liquid-glass-ignore', '')
    vi.spyOn(path, 'getAttribute').mockImplementation(() => {
      throw new Error('protected geometry read')
    })
    const result = compiler.compile(
      root,
      new Map(),
      { width: 400, height: 800, pixelRatio: 1, scrollX: 0, scrollY: 0 },
      'transparent'
    )
    expect(result.issues).toContain('Protected SVG descendants require native HTML rendering')
    expect(paint).not.toHaveBeenCalled()
    expect(serialize).not.toHaveBeenCalled()
    expect(imageConstructor).not.toHaveBeenCalled()
    compiler.dispose()
  })

  it('retains the existing async SVG path when a shape effect is unsupported', () => {
    const { root, pathStyle, serialize, imageConstructor, compiler } = fixture()
    pathStyle.filter = 'blur(1px)'
    const result = compiler.compile(
      root,
      new Map(),
      { width: 400, height: 800, pixelRatio: 1, scrollX: 0, scrollY: 0 },
      'transparent'
    )
    expect(serialize).toHaveBeenCalledOnce()
    expect(imageConstructor).toHaveBeenCalledOnce()
    expect(result.issues).toContain('SVG is loading')
    compiler.dispose()
  })
})
