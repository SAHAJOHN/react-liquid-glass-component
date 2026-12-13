import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { inspectQuarterTurnImage, paintQuarterTurnImage } from '../scene/quarter-turn-image'

class TestMatrix {
  readonly is2D = true
  readonly a: number
  readonly b: number
  readonly c: number
  readonly d: number
  readonly e: number
  readonly f: number

  constructor(value: string) {
    const match = /^matrix\(([^)]+)\)$/.exec(value)
    const values = match?.[1]?.split(',').map(Number)
    if (!values || values.length !== 6 || values.some((part) => !Number.isFinite(part)))
      throw new Error('invalid test matrix')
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

function fixture() {
  const root = document.createElement('div')
  const ancestor = document.createElement('div')
  const image = document.createElement('img')
  root.append(ancestor)
  ancestor.append(image)
  image.style.width = '130px'
  image.style.height = '80px'
  image.style.objectFit = 'fill'
  image.style.objectPosition = '50% 50%'
  image.style.transform = 'matrix(0, 1, -1, 0, 12, 34)'
  const pseudo = document.createElement('div').style
  const readStyle = (element: Element, selector?: string | null) =>
    selector ? pseudo : (element as HTMLElement).style
  const bounds = { left: 23, top: 45, width: 80, height: 130 }
  const inspect = () =>
    inspectQuarterTurnImage({ element: image, style: image.style, root, bounds, readStyle })
  return { root, ancestor, image, pseudo, bounds, inspect }
}

function context() {
  return {
    scale: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    closePath: vi.fn(),
    clip: vi.fn(),
    drawImage: vi.fn(),
    getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(4) })),
  }
}

beforeEach(() => vi.stubGlobal('DOMMatrixReadOnly', TestMatrix))
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('quarter-turn image proof', () => {
  it('accepts a clockwise leaf image and preserves measured dimensions', () => {
    const { inspect } = fixture()
    expect(inspect()).toEqual({ width: 130, height: 80, direction: 1 })
  })

  it('accepts a counterclockwise rotation with translated ancestors', () => {
    const { image, ancestor, inspect } = fixture()
    image.style.transform = 'matrix(0, -1, 1, 0, -3, 12)'
    ancestor.style.transform = 'matrix(1, 0, 0, 1, 20, -15)'
    expect(inspect()).toEqual({ width: 130, height: 80, direction: -1 })
  })

  it('does not bake inherited opacity or remove ancestor clipping', () => {
    const { ancestor, inspect } = fixture()
    ancestor.style.opacity = '0.24'
    ancestor.style.overflow = 'hidden'
    expect(inspect()).toEqual({ width: 130, height: 80, direction: 1 })
    expect(ancestor.style.opacity).toBe('0.24')
    expect(ancestor.style.overflow).toBe('hidden')
  })

  it.each([
    'matrix(1, 0, 0, 1, 0, 0)',
    'matrix(0, 1, 1, 0, 0, 0)',
    'matrix(0, 2, -2, 0, 0, 0)',
    'matrix(0.5, 0.866, -0.866, 0.5, 0, 0)',
    'invalid',
  ])('rejects an unsupported transform: %s', (value) => {
    const { image, inspect } = fixture()
    image.style.transform = value
    expect(inspect()).toBeNull()
  })

  it.each([
    ['borderTopWidth', '1px'],
    ['paddingLeft', '2px'],
    ['borderTopLeftRadius', '8px'],
    ['filter', 'blur(1px)'],
    ['clipPath', 'inset(2px)'],
    ['boxShadow', '0 1px 2px black'],
    ['objectFit', 'none'],
    ['objectFit', 'cover'],
    ['objectFit', 'contain'],
    ['objectPosition', 'calc(50% + 2px) 50%'],
  ])('rejects unsupported image paint: %s', (name, value) => {
    const { image, inspect } = fixture()
    image.style.setProperty(
      name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`),
      value
    )
    expect(inspect()).toBeNull()
  })

  it('rejects pseudo content, transformed ancestors, geometry mismatch, and a detached image', () => {
    const a = fixture()
    a.pseudo.content = '"label"'
    expect(a.inspect()).toBeNull()
    const b = fixture()
    b.ancestor.style.transform = 'matrix(2, 0, 0, 2, 0, 0)'
    expect(b.inspect()).toBeNull()
    const c = fixture()
    c.bounds.width += 1
    expect(c.inspect()).toBeNull()
    const d = fixture()
    d.image.remove()
    expect(d.inspect()).toBeNull()
  })
})

describe('quarter-turn image raster', () => {
  it.each([
    [1, Math.PI / 2, [160, 0]],
    [-1, -Math.PI / 2, [0, 260]],
  ] as const)(
    'rotates a bounded origin-clean bitmap in direction %s',
    (direction, angle, translation) => {
      const { image } = fixture()
      image.width = 143
      image.height = 89
      image.style.objectFit = 'fill'
      image.style.objectPosition = '25% 65%'
      const source = context()
      const output = context()
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
        .mockReturnValueOnce(source as unknown as CanvasRenderingContext2D)
        .mockReturnValueOnce(output as unknown as CanvasRenderingContext2D)
      const issues = new Set<string>()
      const result = paintQuarterTurnImage({
        image,
        plan: { width: 130, height: 80, direction },
        ratio: 2,
        style: image.style,
        issues,
      })
      expect(result?.width).toBe(160)
      expect(result?.height).toBe(260)
      expect(source.getImageData).toHaveBeenCalledOnce()
      expect(output.translate).toHaveBeenCalledWith(...translation)
      expect(output.rotate).toHaveBeenCalledWith(angle)
      expect(output.drawImage).toHaveBeenCalledOnce()
      expect(issues.size).toBe(0)
    }
  )

  it('fails closed and preserves the CORS diagnostic when source pixels are tainted', () => {
    const { image } = fixture()
    image.width = 143
    image.height = 89
    const source = context()
    source.getImageData.mockImplementation(() => {
      throw new DOMException('tainted', 'SecurityError')
    })
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(source as unknown as CanvasRenderingContext2D)
    const issues = new Set<string>()
    const result = paintQuarterTurnImage({
      image,
      plan: { width: 130, height: 80, direction: 1 },
      ratio: 2,
      style: image.style,
      issues,
    })
    expect(result).toBeNull()
    expect(issues.has('Cross-origin image requires CORS permission')).toBe(true)
    expect(getContext).toHaveBeenCalledOnce()
  })

  it('fails closed if rotated output cannot be allocated', () => {
    const { image } = fixture()
    image.width = 143
    image.height = 89
    const source = context()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValueOnce(source as unknown as CanvasRenderingContext2D)
      .mockReturnValueOnce(null)
    const result = paintQuarterTurnImage({
      image,
      plan: { width: 130, height: 80, direction: 1 },
      ratio: 1,
      style: image.style,
      issues: new Set(),
    })
    expect(result).toBeNull()
  })

  it('rejects invalid or oversized allocations before obtaining a context', () => {
    const { image } = fixture()
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    const issues = new Set<string>()
    for (const plan of [
      { width: 0, height: 80, direction: 1 as const },
      { width: 5000, height: 80, direction: 1 as const },
      { width: 1500, height: 1500, direction: 1 as const },
    ])
      expect(
        paintQuarterTurnImage({ image, plan, ratio: 1, style: image.style, issues })
      ).toBeNull()
    expect(getContext).not.toHaveBeenCalled()
    image.style.objectFit = 'cover'
    expect(
      paintQuarterTurnImage({
        image,
        plan: { width: 130, height: 80, direction: 1 },
        ratio: 1,
        style: image.style,
        issues,
      })
    ).toBeNull()
    expect(getContext).not.toHaveBeenCalled()
  })
})
