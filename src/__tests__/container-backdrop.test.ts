import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createContainerBackdropPainter,
  parseLinearGradient,
  splitCssList,
} from '../container-backdrop'

function fakeContext() {
  const gradient = { addColorStop: vi.fn() }
  return {
    gradient,
    context: {
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      rect: vi.fn(),
      clip: vi.fn(),
      fillRect: vi.fn(),
      drawImage: vi.fn(),
      createLinearGradient: vi.fn(() => gradient),
      fillStyle: '',
    } as unknown as CanvasRenderingContext2D & { gradient: typeof gradient },
  }
}

function style(overrides: Record<string, string>): CSSStyleDeclaration {
  return {
    backgroundColor: 'rgba(0, 0, 0, 0)',
    backgroundImage: 'none',
    backgroundSize: 'auto',
    backgroundPosition: '50% 50%',
    backgroundRepeat: 'repeat',
    ...overrides,
  } as unknown as CSSStyleDeclaration
}

describe('container backdrop parsing', () => {
  it('splits top-level CSS lists without breaking color functions', () => {
    expect(
      splitCssList('linear-gradient(red, blue), url("a,b.png"), rgb(1, 2, 3)')
    ).toEqual(['linear-gradient(red, blue)', 'url("a,b.png")', 'rgb(1, 2, 3)'])
  })

  it('parses direction keywords and angles', () => {
    const right = parseLinearGradient('linear-gradient(to right, red, blue)', 200, 100)
    expect(right?.angleDeg).toBeCloseTo(90)
    const bottom = parseLinearGradient('linear-gradient(180deg, #fff 0%, #000 100%)', 200, 100)
    expect(bottom?.angleDeg).toBe(180)
    expect(bottom?.stops.map((stop) => stop.positions)).toEqual([[0], [1]])
    const corner = parseLinearGradient('linear-gradient(to bottom right, red, blue)', 200, 100)
    expect(corner?.angleDeg).toBeCloseTo((Math.atan2(200, -100) * 180) / Math.PI)
    const turn = parseLinearGradient('linear-gradient(0.25turn, red, blue)', 100, 100)
    expect(turn?.angleDeg).toBeCloseTo(90)
  })

  it('parses stops with parentheses, double positions and missing endpoints', () => {
    const parsed = parseLinearGradient(
      'linear-gradient(90deg, rgba(255, 0, 0, 0.5) 20% 60%, rgb(0 0 255 / 50%) 80%)',
      100,
      100
    )
    expect(parsed).not.toBeNull()
    expect(parsed?.stops[0]?.positions).toEqual([0.2, 0.6])
    expect(parsed?.stops[1]?.positions).toEqual([0.8])
    const auto = parseLinearGradient('linear-gradient(red, green, blue)', 100, 100)
    expect(auto?.stops.map((stop) => stop.positions[0])).toEqual([0, 0.5, 1])
    expect(parseLinearGradient('radial-gradient(circle, red, blue)', 100, 100)).toBeNull()
    expect(parseLinearGradient('linear-gradient(to nowhere, red, blue)', 100, 100)).toBeNull()
  })
})

describe('container backdrop painter', () => {
  afterEach(() => {
    document.body.replaceChildren()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  function setup(overrides: Record<string, string>) {
    const element = document.createElement('div')
    document.body.append(element)
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 20, 200, 100))
    vi.spyOn(globalThis, 'getComputedStyle').mockReturnValue(style(overrides))
    return element
  }

  it('paints a solid background into the region', () => {
    const element = setup({ backgroundColor: 'rgb(12, 34, 56)' })
    const { context } = fakeContext()
    const painter = createContainerBackdropPainter(element, vi.fn())
    const paintContext = context as unknown as {
      fillRect: ReturnType<typeof vi.fn>
      fillStyle: string
      rect: ReturnType<typeof vi.fn>
    }
    expect(painter.paint(context, { x: 0, y: 0, width: 300, height: 200 })).toBe('ready')
    expect(paintContext.rect).toHaveBeenCalledWith(10, 20, 200, 100)
    expect(paintContext.fillRect).toHaveBeenCalledWith(10, 20, 200, 100)
    expect(paintContext.fillStyle).toBe('rgb(12, 34, 56)')
    painter.dispose()
  })

  it('paints a linear gradient along the box axis', () => {
    const element = setup({
      backgroundImage: 'linear-gradient(to right, red 0%, blue 100%)',
    })
    const { context, gradient } = fakeContext()
    const painter = createContainerBackdropPainter(element, vi.fn())
    expect(painter.paint(context, { x: 0, y: 0, width: 300, height: 200 })).toBe('ready')
    expect(context.createLinearGradient).toHaveBeenCalledWith(10, 70, 210, 70)
    expect(gradient.addColorStop).toHaveBeenCalledWith(0, 'red')
    expect(gradient.addColorStop).toHaveBeenCalledWith(1, 'blue')
    painter.dispose()
  })

  it('returns unsupported for empty and unsupported backgrounds', () => {
    const empty = setup({})
    const { context } = fakeContext()
    const emptyPainter = createContainerBackdropPainter(empty, vi.fn())
    expect(emptyPainter.paint(context, { x: 0, y: 0, width: 300, height: 200 })).toBe(
      'unsupported'
    )
    emptyPainter.dispose()
    const radial = setup({ backgroundImage: 'radial-gradient(circle, red, blue)' })
    const radialPainter = createContainerBackdropPainter(radial, vi.fn())
    expect(radialPainter.paint(context, { x: 0, y: 0, width: 300, height: 200 })).toBe(
      'unsupported'
    )
    radialPainter.dispose()
  })

  it('loads URL backgrounds, redraws on load and falls back on error', () => {
    const created: FakeImage[] = []
    class FakeImage {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      complete = false
      naturalWidth = 0
      naturalHeight = 0
      crossOrigin = ''
      private source = ''
      set src(value: string) {
        this.source = value
        created.push(this)
      }
      get src() {
        return this.source
      }
    }
    vi.stubGlobal('Image', FakeImage)
    const onUpdate = vi.fn()
    const element = setup({
      backgroundImage: 'url("data:image/svg+xml,test")',
      backgroundSize: 'cover',
      backgroundPosition: '50% 50%',
      backgroundRepeat: 'no-repeat',
    })
    const { context } = fakeContext()
    const painter = createContainerBackdropPainter(element, onUpdate)
    expect(painter.paint(context, { x: 0, y: 0, width: 300, height: 200 })).toBe('loading')
    const image = created[0]!
    image.complete = true
    image.naturalWidth = 100
    image.naturalHeight = 50
    image.onload?.()
    expect(onUpdate).toHaveBeenCalledOnce()
    expect(painter.paint(context, { x: 0, y: 0, width: 300, height: 200 })).toBe('ready')
    expect(context.drawImage).toHaveBeenCalledWith(image, 10, 20, 200, 100)
    painter.dispose()

    created.length = 0
    const broken = setup({
      backgroundImage: 'url("https://example.com/nope.png")',
      backgroundRepeat: 'no-repeat',
    })
    const brokenPainter = createContainerBackdropPainter(broken, vi.fn())
    expect(brokenPainter.paint(context, { x: 0, y: 0, width: 300, height: 200 })).toBe('loading')
    created[0]!.onerror?.()
    expect(brokenPainter.paint(context, { x: 0, y: 0, width: 300, height: 200 })).toBe(
      'unsupported'
    )
    brokenPainter.dispose()
  })
})
