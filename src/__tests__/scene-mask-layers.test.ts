import { afterEach, describe, expect, it, vi } from 'vitest'
import { paintMaskLayers, paintMaskLayersFromStyle, parseMaskLayers } from '../scene/mask-layers'
import * as box from '../scene/paint-box'

vi.mock('../scene/paint-box', async (importOriginal) => ({
  ...(await importOriginal<typeof box>()),
  paintGradient: vi.fn(() => true),
}))

const gradientA = 'linear-gradient(to right, black, transparent)'
const gradientB = 'radial-gradient(circle, black, transparent)'
const conic = 'repeating-conic-gradient(black 0deg, white 90deg)'

function fixture(overrides: Record<string, string> = {}) {
  const values: Record<string, string> = { 'mask-image': gradientA, ...overrides }
  const style = document.createElement('div').style
  vi.spyOn(style, 'getPropertyValue').mockImplementation((name) => values[name] ?? '')
  const operations: string[] = []
  let currentOperation = 'source-over'
  const sourcePixels = new Uint8ClampedArray([
    255, 0, 0, 255, 255, 255, 255, 128, 0, 0, 0, 255, 0, 0, 0, 0,
  ])
  const context = {
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    setTransform: vi.fn(),
    drawImage: vi.fn(() => {
      operations.push(`draw:${currentOperation}`)
    }),
    getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(sourcePixels) })),
    putImageData: vi.fn(),
  }
  Object.defineProperty(context, 'globalCompositeOperation', {
    enumerable: true,
    get: () => currentOperation,
    set: (value: string) => {
      currentOperation = value
      operations.push(`op:${value}`)
    },
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D
  )
  const paintGradient = vi.mocked(box.paintGradient)
  paintGradient.mockClear()
  paintGradient.mockImplementation(() => true)
  return { style, context, operations, paintGradient }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('mask layer planning', () => {
  it('parses a single gradient layer with CSS defaults without painting', () => {
    const { style, paintGradient } = fixture()
    const plan = parseMaskLayers(style, 100, 40, 2)
    expect(plan).toEqual({
      layers: [
        {
          image: gradientA,
          mode: 'alpha',
          position: { x: 0, y: 0 },
          size: { width: 100, height: 40 },
          repeat: { x: true, y: true },
          composite: 'add',
        },
      ],
      width: 100,
      height: 40,
      ratio: 2,
      status: 'ready',
    })
    expect(paintGradient).not.toHaveBeenCalled()
  })

  it('aligns mode, size, position, repeat and composite lists per layer', () => {
    const image = `${gradientA}, ${gradientB}`
    const { style } = fixture({
      'mask-image': image,
      '-webkit-mask-image': image,
      'mask-mode': 'alpha, luminance',
      'mask-size': '50% 100%, 40px 20px',
      'mask-position': '50% 50%, 10px 5px',
      'mask-repeat': 'no-repeat, repeat-x',
      'mask-composite': 'intersect',
    })
    const plan = parseMaskLayers(style, 200, 100, 1)
    expect(plan.status).toBe('ready')
    expect(plan.layers).toEqual([
      {
        image: gradientA,
        mode: 'alpha',
        position: { x: 50, y: 0 },
        size: { width: 100, height: 100 },
        repeat: { x: false, y: false },
        composite: 'add',
      },
      {
        image: gradientB,
        mode: 'luminance',
        position: { x: 10, y: 5 },
        size: { width: 40, height: 20 },
        repeat: { x: true, y: false },
        composite: 'intersect',
      },
    ])
  })

  it('broadcasts single-value lists and maps match-source to alpha', () => {
    const image = `${gradientA}, ${conic}`
    const { style } = fixture({
      'mask-image': image,
      '-webkit-mask-image': image,
      'mask-mode': 'match-source',
      'mask-repeat': 'repeat-y',
      'mask-composite': 'add, subtract',
    })
    const plan = parseMaskLayers(style, 80, 80, 1)
    expect(plan.status).toBe('ready')
    expect(plan.layers.map((layer) => layer.mode)).toEqual(['alpha', 'alpha'])
    expect(plan.layers.map((layer) => layer.repeat)).toEqual([
      { x: false, y: true },
      { x: false, y: true },
    ])
    expect(plan.layers.map((layer) => layer.composite)).toEqual(['add', 'subtract'])
  })

  it('accepts the n-1 composite form and prefixed source-in aliases', () => {
    const three = `${gradientA}, ${gradientB}, ${conic}`
    const first = fixture({
      'mask-image': three,
      '-webkit-mask-image': three,
      'mask-composite': 'intersect, exclude',
    })
    expect(parseMaskLayers(first.style, 80, 80, 1).layers.map((layer) => layer.composite)).toEqual([
      'add',
      'intersect',
      'exclude',
    ])

    const prefixed = fixture({
      'mask-image': `${gradientA}, ${gradientB}`,
      '-webkit-mask-image': `${gradientA}, ${gradientB}`,
      '-webkit-mask-composite': 'source-in',
    })
    expect(parseMaskLayers(prefixed.style, 80, 80, 1).layers[1]?.composite).toBe('intersect')

    const aliased = fixture({
      'mask-image': `${gradientA}, ${gradientB}`,
      '-webkit-mask-image': `${gradientA}, ${gradientB}`,
      'mask-composite': 'intersect',
      '-webkit-mask-composite': 'source-in',
    })
    expect(parseMaskLayers(aliased.style, 80, 80, 1).status).toBe('ready')
  })

  it('rejects conflicting composites and invalid first-layer operations', () => {
    const image = `${gradientA}, ${gradientB}`
    const conflict = fixture({
      'mask-image': image,
      '-webkit-mask-image': image,
      'mask-composite': 'intersect',
      '-webkit-mask-composite': 'xor',
    })
    expect(parseMaskLayers(conflict.style, 80, 80, 1).status).toBe('unsupported')

    const firstSubtract = fixture({
      'mask-image': image,
      '-webkit-mask-image': image,
      'mask-composite': 'subtract, intersect',
    })
    expect(parseMaskLayers(firstSubtract.style, 80, 80, 1).status).toBe('unsupported')

    const singleIntersect = fixture({ 'mask-composite': 'intersect' })
    expect(parseMaskLayers(singleIntersect.style, 80, 80, 1).status).toBe('unsupported')

    const tooMany = fixture({
      'mask-image': image,
      '-webkit-mask-image': image,
      'mask-composite': 'add, intersect, exclude',
    })
    expect(parseMaskLayers(tooMany.style, 80, 80, 1).status).toBe('unsupported')
  })

  it('resolves cover, calc sizes and percentage position against the free space', () => {
    const cover = fixture({ 'mask-size': 'cover' })
    expect(parseMaskLayers(cover.style, 200, 100, 1).layers[0]?.size).toEqual({
      width: 200,
      height: 100,
    })

    const calcSize = fixture({ 'mask-size': 'calc(50% - 10px) 25%' })
    expect(parseMaskLayers(calcSize.style, 200, 100, 1).layers[0]?.size).toEqual({
      width: 90,
      height: 25,
    })

    const positioned = fixture({
      'mask-size': '50% 100%',
      'mask-position': 'right bottom',
    })
    expect(parseMaskLayers(positioned.style, 200, 100, 1).layers[0]?.position).toEqual({
      x: 100,
      y: 0,
    })

    const calcPosition = fixture({
      'mask-size': '100px 100px',
      'mask-position': 'calc(50% - 5px) 0px',
    })
    expect(parseMaskLayers(calcPosition.style, 200, 100, 1).layers[0]?.position).toEqual({
      x: 45,
      y: 0,
    })
  })

  it('rejects unsupported sizes, positions and repeats', () => {
    const cases: Array<Record<string, string>> = [
      { 'mask-size': '0px 10px' },
      { 'mask-size': '-10px 10px' },
      { 'mask-size': '10em 10px' },
      { 'mask-position': 'right 10px top 5px' },
      { 'mask-repeat': 'space' },
      { 'mask-repeat': 'round' },
      { 'mask-mode': 'luminance, alpha' },
      { 'mask-origin': 'content-box' },
      { 'mask-clip': 'text' },
      { 'mask-border-source': 'url(x.png)' },
      { '-webkit-mask-box-image-source': 'url(x.png)' },
    ]
    for (const overrides of cases) {
      const { style } = fixture(overrides)
      expect(parseMaskLayers(style, 100, 100, 1).status).toBe('unsupported')
    }
  })

  it('rejects URL, unresolved and conflicting mask images', () => {
    const cases: Array<Record<string, string>> = [
      { 'mask-image': 'url(mask.png)' },
      { 'mask-image': `${gradientA}, url(mask.png)` },
      { 'mask-image': 'linear-gradient(black, var(--c))' },
      { 'mask-image': 'linear-gradient(currentcolor, transparent)' },
      { 'mask-image': 'linear-gradient(black' },
      { 'mask-image': 'none' },
      { 'mask-image': gradientA, '-webkit-mask-image': gradientB },
    ]
    for (const overrides of cases) {
      const { style } = fixture(overrides)
      const plan = parseMaskLayers(style, 100, 100, 1)
      expect(plan.status).toBe('unsupported')
      expect(plan.layers).toEqual([])
      expect(paintMaskLayers(plan)).toBeNull()
    }
    const empty = fixture({ 'mask-image': '' })
    expect(parseMaskLayers(empty.style, 100, 100, 1).status).toBe('unsupported')
  })

  it('enforces side and combined pixel budgets at the boundary', () => {
    const { style } = fixture()
    expect(parseMaskLayers(style, 4096, 1, 1).status).toBe('ready')
    expect(parseMaskLayers(style, 4097, 1, 1).status).toBe('unsupported')
    expect(parseMaskLayers(style, 2000, 1000, 1).status).toBe('ready')
    expect(parseMaskLayers(style, 2000, 1001, 1).status).toBe('unsupported')
    expect(parseMaskLayers(style, Number.NaN, 10, 1).status).toBe('unsupported')
    expect(parseMaskLayers(style, 100, 10, 0).status).toBe('unsupported')
    expect(parseMaskLayers(style, Infinity, 10, 1).status).toBe('unsupported')
  })
})

describe('mask layer rasterization', () => {
  it('paints a single alpha gradient at device resolution', () => {
    const { style, context, operations, paintGradient } = fixture()
    const canvas = paintMaskLayersFromStyle(style, 100, 40, 2)
    expect(canvas).toMatchObject({ width: 200, height: 80 })
    expect(paintGradient).toHaveBeenCalledWith(context, gradientA, 100, 40)
    expect(operations.filter((entry) => entry.startsWith('draw:'))).toEqual(['draw:source-over'])
    expect(context.putImageData).not.toHaveBeenCalled()
  })

  it.each([
    ['add', 'source-over'],
    ['subtract', 'destination-out'],
    ['intersect', 'destination-in'],
    ['exclude', 'xor'],
  ] as const)('composites the second layer with %s', (composite, operation) => {
    const image = `${gradientA}, ${gradientB}`
    const { style, operations } = fixture({
      'mask-image': image,
      '-webkit-mask-image': image,
      'mask-composite': `add, ${composite}`,
      'mask-repeat': 'no-repeat',
    })
    expect(paintMaskLayersFromStyle(style, 90, 60, 1)).not.toBeNull()
    expect(operations.filter((entry) => entry.startsWith('draw:'))).toEqual([
      'draw:source-over',
      `draw:${operation}`,
    ])
  })

  it('converts luminance gradients through pixel luminance and alpha', () => {
    const { style, context } = fixture({
      'mask-image': gradientB,
      '-webkit-mask-image': gradientB,
      'mask-mode': 'luminance',
      'mask-repeat': 'no-repeat',
    })
    expect(paintMaskLayersFromStyle(style, 2, 2, 1)).not.toBeNull()
    expect(context.putImageData).toHaveBeenCalledTimes(1)
    const call = context.putImageData.mock.calls[0]
    expect(Array.from((call?.[0] as unknown as { data: Uint8ClampedArray }).data)).toEqual([
      0, 0, 0, 54, 0, 0, 0, 128, 0, 0, 0, 0, 0, 0, 0, 0,
    ])
  })

  it('returns null without partial paint when luminance pixels are unavailable', () => {
    const { style, context } = fixture({ 'mask-mode': 'luminance' })
    ;(context as { getImageData?: unknown }).getImageData = undefined
    expect(paintMaskLayersFromStyle(style, 2, 2, 1)).toBeNull()
  })

  it('tiles repeated layers and paints no-repeat layers once', () => {
    const repeated = fixture({ 'mask-size': '50px 50px' })
    expect(paintMaskLayersFromStyle(repeated.style, 100, 100, 1)).not.toBeNull()
    expect(repeated.paintGradient).toHaveBeenCalledTimes(4)
    expect(repeated.paintGradient).toHaveBeenCalledWith(repeated.context, gradientA, 50, 50)

    const single = fixture({
      'mask-size': '50px 50px',
      'mask-repeat': 'no-repeat',
      'mask-position': '25px 25px',
    })
    expect(paintMaskLayersFromStyle(single.style, 100, 100, 1)).not.toBeNull()
    expect(single.paintGradient).toHaveBeenCalledTimes(1)
  })

  it('discards the whole mask when any layer fails to paint', () => {
    const image = `${gradientA}, ${gradientB}`
    const { style, paintGradient } = fixture({
      'mask-image': image,
      '-webkit-mask-image': image,
      'mask-repeat': 'no-repeat',
    })
    let painted = 0
    paintGradient.mockImplementation(() => {
      painted += 1
      return painted === 1
    })
    expect(paintMaskLayersFromStyle(style, 80, 80, 1)).toBeNull()
    expect(painted).toBe(2)
  })

  it('accepts repeating and conic gradient layers through paintGradient', () => {
    const { style } = fixture({ 'mask-image': conic, '-webkit-mask-image': conic })
    const plan = parseMaskLayers(style, 60, 60, 1)
    expect(plan.status).toBe('ready')
    expect(paintMaskLayers(plan)).not.toBeNull()
  })

  it('rejects an over-budget hand-built plan without calling paintGradient', () => {
    const { style, paintGradient } = fixture()
    const plan = parseMaskLayers(style, 100, 40, 1)
    plan.width = 5000
    expect(paintMaskLayers(plan)).toBeNull()
    expect(paintGradient).not.toHaveBeenCalled()
  })
})
