import { afterEach, describe, expect, it, vi } from 'vitest'
import { paintBox, paintGradient, parseBackgroundPosition } from '../scene/paint-box'

function fakeStyle(overrides: Record<string, string> = {}): CSSStyleDeclaration {
  const values: Record<string, string> = {
    'background-color': 'transparent',
    'background-image': 'none',
    'background-size': 'auto',
    'background-position': '0% 0%',
    'background-repeat': 'repeat',
    'background-blend-mode': 'normal',
    'background-clip': 'border-box',
    'background-origin': 'padding-box',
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
    'border-image-source': 'none',
    'corner-shape': 'round',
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
  }) as CSSStyleDeclaration
}

function recordingContext() {
  const fills: Array<{ x: number; y: number; w: number; h: number; fillStyle: unknown }> = []
  const draws: unknown[][] = []
  const gradients: Array<{ stops: Array<[number, string]> }> = []
  let tx = 0
  let ty = 0
  const stack: Array<[number, number]> = []
  const makeGradient = () => {
    const entry: { stops: Array<[number, string]> } = { stops: [] }
    gradients.push(entry)
    return {
      addColorStop: (offset: number, color: string) => entry.stops.push([offset, color]),
    }
  }
  const context = {
    fillStyle: '' as unknown,
    strokeStyle: '',
    lineWidth: 0,
    globalCompositeOperation: 'source-over',
    scale: vi.fn(),
    save: vi.fn(() => stack.push([tx, ty])),
    restore: vi.fn(() => {
      const saved = stack.pop()
      if (saved) [tx, ty] = saved
    }),
    translate: vi.fn((x: number, y: number) => {
      tx += x
      ty += y
    }),
    setTransform: vi.fn(),
    beginPath: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    ellipse: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    setLineDash: vi.fn(),
    fillRect: vi.fn((x: number, y: number, w: number, h: number) => {
      fills.push({ x: x + tx, y: y + ty, w, h, fillStyle: context.fillStyle })
    }),
    drawImage: vi.fn((...args: unknown[]) => draws.push(args)),
    createLinearGradient: vi.fn(() => makeGradient()),
    createRadialGradient: vi.fn(() => makeGradient()),
    createConicGradient: vi.fn(() => makeGradient()),
    getImageData: vi.fn(() => ({ data: new Uint8ClampedArray([0, 0, 0, 255]) })),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D
  )
  return { context, fills, draws, gradients }
}

function gradientFills(fills: ReturnType<typeof recordingContext>['fills']) {
  return fills.filter((fill) => typeof fill.fillStyle !== 'string')
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('background position parsing', () => {
  it('resolves three and four value edge offsets', () => {
    expect(parseBackgroundPosition('left 10px top', 100, 80, 20, 10)).toEqual({ x: 10, y: 0 })
    expect(parseBackgroundPosition('bottom 5px right 15px', 100, 80, 20, 10)).toEqual({
      x: 65,
      y: 65,
    })
    expect(parseBackgroundPosition('center top 5px', 100, 80, 20, 10)).toEqual({ x: 40, y: 5 })
    expect(parseBackgroundPosition('right 10% bottom 25%', 100, 80, 20, 10)).toEqual({
      x: 72,
      y: 52.5,
    })
    expect(parseBackgroundPosition('calc(100% - 10px) calc(100% - 20px)', 100, 80, 20, 10)).toEqual(
      { x: 70, y: 50 }
    )
    expect(parseBackgroundPosition('left 10px right 10px', 100, 80, 20, 10)).toBeNull()
  })

  it('paints a four-value gradient tile at the offset corner', () => {
    vi.stubGlobal('CSS', { supports: () => true })
    const { fills } = recordingContext()
    const issues = new Set<string>()
    paintBox(
      fakeStyle({
        'background-image': 'linear-gradient(rgb(0, 0, 255), rgb(0, 0, 255))',
        'background-size': '20px 10px',
        'background-position': 'right 5px bottom 7px',
        'background-repeat': 'no-repeat',
      }),
      100,
      80,
      1,
      issues
    )
    expect(issues.size).toBe(0)
    expect(gradientFills(fills)).toEqual([expect.objectContaining({ x: 75, y: 63, w: 20, h: 10 })])
  })
})

describe('background repeat space and round', () => {
  it('spaces gradient tiles evenly, including the leftover gap', () => {
    vi.stubGlobal('CSS', { supports: () => true })
    const { fills } = recordingContext()
    const issues = new Set<string>()
    paintBox(
      fakeStyle({
        'background-image': 'linear-gradient(rgb(0, 0, 255), rgb(0, 0, 255))',
        'background-size': '20px 10px',
        'background-position': '0% 0%',
        'background-repeat': 'space no-repeat',
      }),
      110,
      80,
      1,
      issues
    )
    expect(issues.size).toBe(0)
    expect(gradientFills(fills).map((fill) => fill.x)).toEqual([0, 22.5, 45, 67.5, 90])
  })

  it('rounds gradient tiles to an exact fit', () => {
    vi.stubGlobal('CSS', { supports: () => true })
    const { fills } = recordingContext()
    const issues = new Set<string>()
    paintBox(
      fakeStyle({
        'background-image': 'linear-gradient(rgb(0, 0, 255), rgb(0, 0, 255))',
        'background-size': '30px 10px',
        'background-position': '0% 0%',
        'background-repeat': 'round no-repeat',
      }),
      100,
      80,
      1,
      issues
    )
    expect(issues.size).toBe(0)
    const tiles = gradientFills(fills)
    expect(tiles.map((fill) => fill.x)).toEqual([0, 100 / 3, 200 / 3])
    expect(tiles[0]?.w).toBeCloseTo(100 / 3)
  })

  it('rounds URL image tiles to an exact fit', () => {
    const { draws } = recordingContext()
    const image = { naturalWidth: 20, naturalHeight: 10 } as HTMLImageElement
    const issues = new Set<string>()
    paintBox(
      fakeStyle({
        'background-image': 'url("/dot.png")',
        'background-size': '30px 10px',
        'background-position': '0% 0%',
        'background-repeat': 'round no-repeat',
      }),
      100,
      80,
      1,
      issues,
      new Map([['/dot.png', image]])
    )
    expect(issues.size).toBe(0)
    expect(draws).toHaveLength(3)
    expect(draws[0]).toEqual([image, 0, 0, 100 / 3, 10])
    expect(draws[2]?.[1]).toBeCloseTo(200 / 3)
  })

  it('keeps the tiling budget issue for excessive tiles', () => {
    vi.stubGlobal('CSS', { supports: () => true })
    recordingContext()
    const issues = new Set<string>()
    paintBox(
      fakeStyle({
        'background-image': 'linear-gradient(rgb(0, 0, 255), rgb(0, 0, 255))',
        'background-size': '1px 1px',
        'background-repeat': 'repeat',
      }),
      200,
      200,
      1,
      issues
    )
    expect(issues).toContain('Background tiling exceeds the scene raster budget')
  })
})

describe('calc gradient stops and interpolation methods', () => {
  it('resolves bounded calc stop lengths', () => {
    vi.stubGlobal('CSS', { supports: () => true })
    const { context, gradients } = recordingContext()
    const painted = paintGradient(
      context as unknown as CanvasRenderingContext2D,
      'linear-gradient(90deg, red calc(0px), blue calc(50% + 10px))',
      200,
      100
    )
    expect(painted).toBe(true)
    expect(gradients[0]?.stops).toEqual([
      [0, 'red'],
      [0.55, 'blue'],
    ])
  })

  it('resolves calc division and rejects unit mismatches', () => {
    vi.stubGlobal('CSS', { supports: () => true })
    const { context, gradients } = recordingContext()
    expect(
      paintGradient(
        context as unknown as CanvasRenderingContext2D,
        'linear-gradient(90deg, red calc(100% / 4), blue)',
        200,
        100
      )
    ).toBe(true)
    expect(gradients[0]?.stops[0]).toEqual([0.25, 'red'])
    expect(
      paintGradient(
        context as unknown as CanvasRenderingContext2D,
        'linear-gradient(90deg, red calc(10px * 2px), blue)',
        200,
        100
      )
    ).toBe(false)
  })

  it('explicitly rejects gradient interpolation methods', () => {
    vi.stubGlobal('CSS', { supports: () => true })
    const { context } = recordingContext()
    const canvas = context as unknown as CanvasRenderingContext2D
    expect(paintGradient(canvas, 'linear-gradient(in oklab, red, blue)', 100, 100)).toBe(false)
    expect(
      paintGradient(canvas, 'linear-gradient(90deg in hsl longer hue, red, blue)', 100, 100)
    ).toBe(false)
    expect(paintGradient(canvas, 'radial-gradient(circle in oklch, red, blue)', 100, 100)).toBe(
      false
    )
    expect(context.createLinearGradient).not.toHaveBeenCalled()
    expect(context.createRadialGradient).not.toHaveBeenCalled()
  })
})
