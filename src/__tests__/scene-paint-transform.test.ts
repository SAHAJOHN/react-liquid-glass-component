import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  paintLeafTransformPlan,
  paintTransformedLeafBitmap,
} from '../scene/paint-transform'
import { planLeafTransform, type SceneTransform2D } from '../scene/transform2d'

const identity: SceneTransform2D = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }
const quarterTurn: SceneTransform2D = { a: 0, b: 1, c: -1, d: 0, e: 0, f: 0 }

function sourceCanvas(width: number, height: number): HTMLCanvasElement {
  const source = document.createElement('canvas')
  source.width = width
  source.height = height
  return source
}

function mockContext() {
  const context = { setTransform: vi.fn(), drawImage: vi.fn() }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as CanvasRenderingContext2D
  )
  return context
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('paintTransformedLeafBitmap', () => {
  it('places an identity leaf at ratio scale without padding', () => {
    const source = sourceCanvas(20, 10)
    const context = mockContext()
    const result = paintTransformedLeafBitmap({
      source,
      matrix: identity,
      origin: { x: 0, y: 0 },
      width: 20,
      height: 10,
      ratio: 2,
      padding: 0,
    })
    if (result.status !== 'ready') throw new Error('Paint was not ready')
    expect(result.bitmap.width).toBe(40)
    expect(result.bitmap.height).toBe(20)
    expect(result.paintedBounds).toEqual({ x: 0, y: 0, width: 20, height: 10 })
    expect(result.spriteBounds).toEqual({ x: 0, y: 0, width: 20, height: 10 })
    expect(context.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0)
    expect(context.drawImage).toHaveBeenCalledWith(source, 0, 0, 20, 10)
  })

  it('rotates about the center origin into a padded sprite', () => {
    const source = sourceCanvas(20, 10)
    const context = mockContext()
    const result = paintTransformedLeafBitmap({
      source,
      matrix: quarterTurn,
      origin: { x: 10, y: 5 },
      width: 20,
      height: 10,
      ratio: 2,
    })
    if (result.status !== 'ready') throw new Error('Paint was not ready')
    expect(result.paintedBounds).toEqual({ x: 5, y: -5, width: 10, height: 20 })
    expect(result.spriteBounds).toEqual({ x: 4, y: -6, width: 12, height: 22 })
    expect(result.bitmap.width).toBe(24)
    expect(result.bitmap.height).toBe(44)
    expect(context.setTransform).toHaveBeenCalledWith(0, 2, -2, 0, 22, 2)
    expect(context.drawImage).toHaveBeenCalledWith(source, 0, 0, 20, 10)
  })

  it('scales about a corner origin and offsets by the local position', () => {
    const source = sourceCanvas(10, 10)
    const context = mockContext()
    const result = paintTransformedLeafBitmap({
      source,
      matrix: { a: 2, b: 0, c: 0, d: 2, e: 0, f: 0 },
      origin: { x: 0, y: 0 },
      width: 10,
      height: 10,
      localX: 100,
      localY: 200,
      ratio: 1,
      padding: 0,
    })
    if (result.status !== 'ready') throw new Error('Paint was not ready')
    expect(result.paintedBounds).toEqual({ x: 100, y: 200, width: 20, height: 20 })
    expect(result.bitmap.width).toBe(20)
    expect(result.bitmap.height).toBe(20)
    expect(context.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0)
    expect(context.drawImage).toHaveBeenCalledWith(source, 0, 0, 10, 10)
  })

  it('rejects over-budget sprites before allocating a canvas', () => {
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    const oversizedArea = paintTransformedLeafBitmap({
      source: sourceCanvas(20, 10),
      matrix: identity,
      origin: { x: 0, y: 0 },
      width: 3000,
      height: 3000,
      ratio: 1,
      padding: 0,
    })
    expect(oversizedArea).toMatchObject({ status: 'unsupported', reason: 'bounds-exceeded' })
    const oversizedSide = paintTransformedLeafBitmap({
      source: sourceCanvas(20, 10),
      matrix: identity,
      origin: { x: 0, y: 0 },
      width: 5000,
      height: 10,
      ratio: 1,
      padding: 0,
    })
    expect(oversizedSide).toMatchObject({ status: 'unsupported', reason: 'bounds-exceeded' })
    expect(getContext).not.toHaveBeenCalled()
  })

  it('rejects singular and non-finite transforms without allocating', () => {
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    const singular = paintTransformedLeafBitmap({
      source: sourceCanvas(20, 10),
      matrix: { a: 0, b: 0, c: 0, d: 1, e: 0, f: 0 },
      origin: { x: 0, y: 0 },
      width: 20,
      height: 10,
      ratio: 1,
    })
    expect(singular).toMatchObject({ status: 'unsupported', reason: 'invalid-transform' })
    const nonFinite = paintTransformedLeafBitmap({
      source: sourceCanvas(20, 10),
      matrix: { ...identity, a: Number.NaN },
      origin: { x: 0, y: 0 },
      width: 20,
      height: 10,
      ratio: 1,
    })
    expect(nonFinite).toMatchObject({ status: 'unsupported', reason: 'invalid-transform' })
    expect(getContext).not.toHaveBeenCalled()
  })

  it.each([0, -1, Number.NaN, Infinity])('rejects an invalid ratio: %s', (ratio) => {
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    const result = paintTransformedLeafBitmap({
      source: sourceCanvas(20, 10),
      matrix: identity,
      origin: { x: 0, y: 0 },
      width: 20,
      height: 10,
      ratio,
    })
    expect(result).toMatchObject({ status: 'unsupported', reason: 'invalid-ratio' })
    expect(getContext).not.toHaveBeenCalled()
  })

  it('rejects empty and oversized sources and invalid padding', () => {
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    expect(
      paintTransformedLeafBitmap({
        source: sourceCanvas(0, 10),
        matrix: identity,
        origin: { x: 0, y: 0 },
        width: 20,
        height: 10,
        ratio: 1,
      })
    ).toMatchObject({ status: 'unsupported', reason: 'invalid-source' })
    expect(
      paintTransformedLeafBitmap({
        source: sourceCanvas(4097, 10),
        matrix: identity,
        origin: { x: 0, y: 0 },
        width: 20,
        height: 10,
        ratio: 1,
      })
    ).toMatchObject({ status: 'unsupported', reason: 'invalid-source' })
    expect(
      paintTransformedLeafBitmap({
        source: sourceCanvas(20, 10),
        matrix: identity,
        origin: { x: 0, y: 0 },
        width: 20,
        height: 10,
        ratio: 1,
        padding: -1,
      })
    ).toMatchObject({ status: 'unsupported', reason: 'invalid-size' })
    expect(getContext).not.toHaveBeenCalled()
  })

  it('fails closed when the output context is unavailable', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    expect(
      paintTransformedLeafBitmap({
        source: sourceCanvas(20, 10),
        matrix: identity,
        origin: { x: 0, y: 0 },
        width: 20,
        height: 10,
        ratio: 1,
      })
    ).toMatchObject({ status: 'unsupported', reason: 'allocation-failed' })
  })

  it('fails closed when drawing throws', () => {
    const context = mockContext()
    context.drawImage.mockImplementation(() => {
      throw new Error('tainted')
    })
    expect(
      paintTransformedLeafBitmap({
        source: sourceCanvas(20, 10),
        matrix: identity,
        origin: { x: 0, y: 0 },
        width: 20,
        height: 10,
        ratio: 1,
      })
    ).toMatchObject({ status: 'unsupported', reason: 'allocation-failed' })
  })
})

describe('paintLeafTransformPlan', () => {
  it('paints a ready plan at its planned painted bounds', () => {
    const source = sourceCanvas(20, 10)
    const context = mockContext()
    const plan = planLeafTransform({
      style: { transform: 'matrix(0, 1, -1, 0, 0, 0)', transformOrigin: '50% 50%' },
      localBounds: { x: 100, y: 200, width: 20, height: 10 },
    })
    const result = paintLeafTransformPlan({ source, plan, ratio: 1, padding: 0 })
    if (result.status !== 'ready') throw new Error('Paint was not ready')
    expect(result.paintedBounds).toEqual({ x: 105, y: 195, width: 10, height: 20 })
    expect(result.bitmap.width).toBe(10)
    expect(result.bitmap.height).toBe(20)
    expect(context.setTransform).toHaveBeenCalledWith(0, 1, -1, 0, 10, 0)
    expect(context.drawImage).toHaveBeenCalledWith(source, 0, 0, 20, 10)
  })

  it('never allocates for an unsupported plan', () => {
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    const plan = planLeafTransform({
      style: { perspective: '100px' },
      localBounds: { x: 0, y: 0, width: 20, height: 10 },
    })
    const result = paintLeafTransformPlan({
      source: sourceCanvas(20, 10),
      plan,
      ratio: 1,
    })
    expect(result).toMatchObject({ status: 'unsupported', reason: 'unsupported-plan' })
    expect(result.bitmap).toBeNull()
    expect(getContext).not.toHaveBeenCalled()
  })
})
