import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { paintSimpleSvg } from '../scene/paint-simple-svg'

function fixture() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '1016 6872 644 421')
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', 'M1171 7234L1502 6918')
  path.setAttribute('pathLength', '1')
  svg.append(path)
  document.body.append(svg)
  const getTotalLength = vi.fn(() => 500)
  Object.defineProperty(path, 'getTotalLength', { value: getTotalLength, configurable: true })
  const defaults: Record<string, string> = {
    display: 'block',
    visibility: 'visible',
    opacity: '1',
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
    overflowX: 'hidden',
    overflowY: 'hidden',
    backgroundColor: 'rgba(0, 0, 0, 0)',
    backgroundImage: 'none',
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
  }
  const style = (extra: Record<string, string> = {}) => {
    const data = { ...defaults, ...extra }
    const value = document.createElement('span').style
    for (const [key, text] of Object.entries(data))
      Object.defineProperty(value, key, { value: text, writable: true, configurable: true })
    vi.spyOn(value, 'getPropertyValue').mockImplementation((name) => {
      const key = name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())
      return Object.getOwnPropertyDescriptor(value, key)?.value ?? ''
    })
    return value
  }
  const rootStyle = style()
  const pathStyle = style({
    stroke: 'rgb(34, 226, 255)',
    strokeWidth: '4px',
    strokeLinecap: 'round',
    strokeDasharray: '1px, 1px',
    strokeDashoffset: '0.4px',
  })
  const pseudoStyle = style({ content: 'none' })
  const getStyle = vi
    .spyOn(globalThis, 'getComputedStyle')
    .mockImplementation((element, pseudo) =>
      pseudo ? pseudoStyle : element === svg ? rootStyle : pathStyle
    )
  const context = {
    scale: vi.fn(),
    translate: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    setLineDash: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    arc: vi.fn(),
    lineDashOffset: 0,
    globalAlpha: 1,
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D
  )
  return { svg, path, rootStyle, pathStyle, getStyle, context, getTotalLength }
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

describe('synchronous simple SVG painter', () => {
  it('normalizes pathLength dash geometry and invalidates when its animated offset changes', () => {
    const { svg, path, pathStyle, context, getTotalLength } = fixture()
    const first = paintSimpleSvg(svg, 322, 210.5, 1)
    expect(first.status).toBe('ready')
    expect(context.setLineDash).toHaveBeenCalledWith([500, 500])
    expect(context.lineDashOffset).toBe(200)
    const same = paintSimpleSvg(svg, 322, 210.5, 1)
    expect(same.status).toBe('ready')
    if (first.status !== 'ready' || same.status !== 'ready') throw new Error('Expected bitmap')
    expect(same.bitmap).toBe(first.bitmap)
    expect(same.revision).toBe(first.revision)
    expect(context.clearRect).toHaveBeenCalledTimes(1)
    pathStyle.strokeDashoffset = '0.2px'
    const moved = paintSimpleSvg(svg, 322, 210.5, 1)
    expect(moved.status).toBe('ready')
    if (moved.status !== 'ready') throw new Error('Expected bitmap')
    expect(moved.bitmap).toBe(first.bitmap)
    expect(moved.revision).toBe(first.revision + 1)
    expect(context.clearRect).toHaveBeenCalledTimes(2)
    expect(context.lineDashOffset).toBe(100)
    expect(getTotalLength).toHaveBeenCalledOnce()
    path.setAttribute('d', 'M0 0L50 50')
    expect(paintSimpleSvg(svg, 322, 210.5, 1).status).toBe('ready')
    expect(getTotalLength).toHaveBeenCalledTimes(2)
  })

  it('rejects protected SVG descendants before reading geometry', () => {
    const { svg, path, getStyle } = fixture()
    path.setAttribute('data-liquid-glass-ignore', '')
    vi.spyOn(path, 'getAttribute').mockImplementation(() => {
      throw new Error('protected geometry read')
    })
    expect(paintSimpleSvg(svg, 322, 210.5, 1)).toEqual({ status: 'unsupported' })
    expect(getStyle).not.toHaveBeenCalled()
  })

  it('does not inspect text children or protected SVG root contents', () => {
    const { svg, getStyle } = fixture()
    const text = document.createTextNode('private')
    Object.defineProperty(text, 'data', {
      get: () => {
        throw new Error('text read')
      },
    })
    Object.defineProperty(text, 'textContent', {
      get: () => {
        throw new Error('text read')
      },
    })
    svg.append(text)
    expect(paintSimpleSvg(svg, 322, 210.5, 1)).toEqual({ status: 'unsupported' })
    expect(getStyle).not.toHaveBeenCalled()
  })

  it.each([
    ['maskImage', 'url(#mask)'],
    ['clipPath', 'circle(30%)'],
    ['transform', 'matrix(0, 1, -1, 0, 0, 0)'],
    ['vectorEffect', 'non-scaling-stroke'],
    ['strokeDasharray', '50%, 50%'],
    ['stroke', 'url(#gradient)'],
    ['paintOrder', 'stroke'],
  ])('keeps unsupported shape %s on the existing fallback path', (property, value) => {
    const { svg, pathStyle } = fixture()
    Object.defineProperty(pathStyle, property, { value, writable: true, configurable: true })
    expect(paintSimpleSvg(svg, 322, 210.5, 1)).toEqual({ status: 'unsupported' })
  })

  it('rejects interactive or unproven SVG roots without rasterizing', () => {
    const { svg, getStyle } = fixture()
    svg.removeAttribute('aria-hidden')
    expect(paintSimpleSvg(svg, 322, 210.5, 1)).toEqual({ status: 'unsupported' })
    expect(getStyle).not.toHaveBeenCalled()
    svg.setAttribute('aria-hidden', 'true')
    svg.setAttribute('tabindex', '0')
    expect(paintSimpleSvg(svg, 322, 210.5, 1)).toEqual({ status: 'unsupported' })
    expect(getStyle).not.toHaveBeenCalled()
  })

  it('accepts inherited aria-hidden and does not let a false descendant escape it', () => {
    const { svg } = fixture()
    const wrapper = document.createElement('div')
    svg.before(wrapper)
    wrapper.append(svg)
    svg.removeAttribute('aria-hidden')
    wrapper.setAttribute('aria-hidden', 'true')
    expect(paintSimpleSvg(svg, 322, 210.5, 1).status).toBe('ready')
    svg.setAttribute('aria-hidden', 'false')
    expect(paintSimpleSvg(svg, 322, 210.5, 1).status).toBe('ready')
  })

  it('rejects a visible SVG under an aria-hidden false ancestor', () => {
    const { svg, getStyle } = fixture()
    const wrapper = document.createElement('div')
    svg.before(wrapper)
    wrapper.append(svg)
    svg.removeAttribute('aria-hidden')
    wrapper.setAttribute('aria-hidden', 'false')
    expect(paintSimpleSvg(svg, 322, 210.5, 1)).toEqual({ status: 'unsupported' })
    expect(getStyle).not.toHaveBeenCalled()
  })

  it('keeps inherited aria-hidden SVGs inside protected ancestors unsupported', () => {
    const { svg, getStyle } = fixture()
    const wrapper = document.createElement('div')
    svg.before(wrapper)
    wrapper.append(svg)
    svg.removeAttribute('aria-hidden')
    wrapper.setAttribute('aria-hidden', 'true')
    wrapper.setAttribute('data-liquid-glass-foreground', '')
    expect(paintSimpleSvg(svg, 322, 210.5, 1)).toEqual({ status: 'unsupported' })
    expect(getStyle).not.toHaveBeenCalled()
  })

  it('invalidates the bitmap if viewBox, stroke color, or pixel ratio changes', () => {
    const { svg, pathStyle } = fixture()
    const original = paintSimpleSvg(svg, 322, 210.5, 1)
    if (original.status !== 'ready') throw new Error('Expected bitmap')
    pathStyle.stroke = 'rgb(10, 20, 30)'
    const color = paintSimpleSvg(svg, 322, 210.5, 1)
    if (color.status !== 'ready') throw new Error('Expected bitmap')
    expect(color.bitmap).toBe(original.bitmap)
    expect(color.revision).toBe(original.revision + 1)
    const resolution = paintSimpleSvg(svg, 322, 210.5, 2)
    if (resolution.status !== 'ready') throw new Error('Expected bitmap')
    expect(resolution.bitmap).toBe(color.bitmap)
    expect(resolution.revision).toBe(color.revision + 1)
    expect(resolution.bitmap.width).toBe(644)
    expect(resolution.bitmap.height).toBe(421)
    svg.setAttribute('viewBox', '0 0 644 421')
    const viewBox = paintSimpleSvg(svg, 322, 210.5, 2)
    if (viewBox.status !== 'ready') throw new Error('Expected bitmap')
    expect(viewBox.bitmap).toBe(resolution.bitmap)
    expect(viewBox.revision).toBe(resolution.revision + 1)
  })

  it('does not mutate the last valid bitmap when validation fails and repaints after recovery', () => {
    const { svg, pathStyle, context } = fixture()
    const initial = paintSimpleSvg(svg, 322, 210.5, 1)
    if (initial.status !== 'ready') throw new Error('Expected bitmap')
    pathStyle.strokeDasharray = '50%, 50%'
    expect(paintSimpleSvg(svg, 322, 210.5, 1)).toEqual({ status: 'unsupported' })
    expect(context.clearRect).toHaveBeenCalledTimes(1)
    pathStyle.strokeDasharray = '1px, 1px'
    const recovered = paintSimpleSvg(svg, 322, 210.5, 1)
    if (recovered.status !== 'ready') throw new Error('Expected bitmap')
    expect(recovered.bitmap).not.toBe(initial.bitmap)
    expect(recovered.revision).toBe(0)
  })

  it('supports exponent notation for a tiny animated dash offset', () => {
    const { svg, pathStyle, context } = fixture()
    pathStyle.strokeDashoffset = '1e-7px'
    const result = paintSimpleSvg(svg, 322, 210.5, 1)
    expect(result.status).toBe('ready')
    expect(context.lineDashOffset).toBeCloseTo(0.00005, 10)
  })

  it('does not mutate the last valid bitmap when path construction fails', () => {
    const { svg, pathStyle, context } = fixture()
    const initial = paintSimpleSvg(svg, 322, 210.5, 1)
    if (initial.status !== 'ready') throw new Error('Expected bitmap')
    pathStyle.strokeDashoffset = '0.2px'
    vi.stubGlobal(
      'Path2D',
      class {
        constructor() {
          throw new Error('invalid path')
        }
      }
    )
    expect(paintSimpleSvg(svg, 322, 210.5, 1)).toEqual({ status: 'unsupported' })
    expect(context.clearRect).toHaveBeenCalledTimes(1)
    pathStyle.strokeDashoffset = '0.4px'
    vi.stubGlobal(
      'Path2D',
      class {
        arc() {}
      }
    )
    const recovered = paintSimpleSvg(svg, 322, 210.5, 1)
    if (recovered.status !== 'ready') throw new Error('Expected bitmap')
    expect(recovered.bitmap).not.toBe(initial.bitmap)
    expect(recovered.revision).toBe(0)
  })

  it('discards a mutated bitmap after a drawing error and repaints with a new identity', () => {
    const { svg, pathStyle, context } = fixture()
    const initial = paintSimpleSvg(svg, 322, 210.5, 1)
    if (initial.status !== 'ready') throw new Error('Expected bitmap')
    pathStyle.strokeDashoffset = '0.2px'
    context.stroke.mockImplementationOnce(() => {
      throw new Error('drawing failed')
    })
    expect(paintSimpleSvg(svg, 322, 210.5, 1)).toEqual({ status: 'unsupported' })
    expect(context.restore).toHaveBeenCalledTimes(2)
    pathStyle.strokeDashoffset = '0.4px'
    const recovered = paintSimpleSvg(svg, 322, 210.5, 1)
    if (recovered.status !== 'ready') throw new Error('Expected bitmap')
    expect(recovered.bitmap).not.toBe(initial.bitmap)
    expect(recovered.revision).toBe(0)
  })

  it('rejects unsupported effects and unresolvable normalized lengths', () => {
    const { svg, path, pathStyle } = fixture()
    pathStyle.filter = 'blur(1px)'
    expect(paintSimpleSvg(svg, 322, 210.5, 1)).toEqual({ status: 'unsupported' })
    pathStyle.filter = 'none'
    Object.defineProperty(path, 'getTotalLength', { value: () => 0, configurable: true })
    expect(paintSimpleSvg(svg, 322, 210.5, 1)).toEqual({ status: 'unsupported' })
  })
})
