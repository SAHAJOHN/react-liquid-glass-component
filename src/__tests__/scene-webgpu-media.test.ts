import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createSourceCheck,
  matchesStraightAlpha,
  supportedCanvasFrame,
  verifyCanvasSource,
} from '../scene/webgpu-media'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function source() {
  const canvas = document.createElement('canvas')
  canvas.width = 8
  canvas.height = 2
  return canvas
}

const colorSpace = { primaries: 'bt709', matrix: 'rgb', transfer: 'iec61966-2-1' }
const sample = {
  format: 'BGRA',
  codedWidth: 8,
  codedHeight: 2,
  displayWidth: 8,
  displayHeight: 2,
  colorSpace,
}
const pixel = [193, 72, 12, 128]
const reference = new Uint8ClampedArray(Array(16).fill(pixel).flat())
function layout(bgra = true) {
  const pixels = new Uint8Array(96)
  const plane = { offset: 4, stride: 44 }
  for (let i = 0; i < 16; i++)
    pixels.set(bgra ? [12, 72, 193, 128] : pixel, 4 + Math.floor(i / 8) * 44 + (i % 8) * 4)
  return { pixels, plane }
}

function captureMock() {
  const { pixels, plane } = layout()
  const close = vi.fn()
  const copyTo = vi.fn(async (target: Uint8Array) => {
    target.set(pixels)
    return [plane]
  })
  vi.stubGlobal(
    'VideoFrame',
    class {
      constructor(canvas: HTMLCanvasElement) {
        Object.assign(this, sample, {
          codedWidth: canvas.width,
          displayWidth: canvas.width,
          allocationSize: () => 96,
          copyTo,
          close,
        })
      }
    }
  )
  const drawImage = vi.fn()
  const getImageData = vi.fn(() => ({ data: reference }))
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage,
    getImageData,
  } as unknown as CanvasRenderingContext2D)
  return { close, copyTo, drawImage, getImageData }
}

describe('WebGPU external source calibration', () => {
  it.each([true, false])('honors color order and row padding (BGRA %s)', (bgra) => {
    const { pixels, plane } = layout(bgra)
    expect(matchesStraightAlpha(reference, pixels, 8, 2, plane, bgra)).toBe(true)
    expect(matchesStraightAlpha(reference, pixels, 8, 2, plane, !bgra)).toBe(false)
    pixels[4 + 44 + 7 * 4 + 3] = 160
    expect(matchesStraightAlpha(reference, pixels, 8, 2, plane, bgra)).toBe(false)
  })
  it('requires real intermediate alpha, rejects premultiplied RGB, and ignores transparent RGB', () => {
    const { pixels, plane } = layout()
    pixels.set([72, 11, 222, 0], 4)
    const rgba = reference.slice()
    rgba[3] = 0
    expect(matchesStraightAlpha(rgba, pixels, 8, 2, plane, true)).toBe(true)
    pixels.set([6, 36, 96, 128], 8)
    expect(matchesStraightAlpha(rgba, pixels, 8, 2, plane, true)).toBe(false)
    expect(
      matchesStraightAlpha(new Uint8ClampedArray(64), new Uint8Array(96), 8, 2, plane, true)
    ).toBe(false)
    expect(
      matchesStraightAlpha(
        new Uint8ClampedArray(64).fill(255),
        new Uint8Array(96).fill(255),
        8,
        2,
        plane,
        true
      )
    ).toBe(false)
  })
  it('validates dimensions, layout and color metadata even after calibration', () => {
    const canvas = source()
    const check = (overrides: object) =>
      supportedCanvasFrame(canvas, { ...sample, ...overrides } as VideoFrame)
    expect(check({})).toBe(true)
    expect(check({ format: 'RGBA' })).toBe(true)
    expect(check({ format: 'I420' })).toBe(false)
    expect(check({ displayWidth: 16 })).toBe(false)
    expect(check({ codedHeight: 8 })).toBe(false)
    expect(check({ colorSpace: { ...colorSpace, primaries: 'smpte432' } })).toBe(false)
    expect(check({ colorSpace: {} })).toBe(false)
  })
  it('calibrates once per source size without acquiring an application context', async () => {
    const canvas = source()
    const { copyTo, close } = captureMock()
    const get = vi.fn()
    Object.defineProperty(canvas, 'getContext', { value: get })
    const classify = createSourceCheck()
    expect(classify(canvas)).toBeNull()
    expect(classify(canvas)).toBeNull()
    await Promise.resolve()
    await Promise.resolve()
    expect(classify(canvas)).toBe('external')
    expect(copyTo).toHaveBeenCalledOnce()
    expect(close).toHaveBeenCalledOnce()
    canvas.width++
    expect(classify(canvas)).toBeNull()
    await Promise.resolve()
    expect(copyTo).toHaveBeenCalledTimes(2)
    expect(close).toHaveBeenCalledTimes(2)
    expect(get).not.toHaveBeenCalled()
  })
  it('closes a failed calibration and does not repeat a rejected transfer each frame', async () => {
    const canvas = source()
    const { close, copyTo } = captureMock()
    copyTo.mockRejectedValue(new Error('Unsupported layout'))
    await expect(verifyCanvasSource(canvas)).rejects.toThrow('Unsupported layout')
    expect(close).toHaveBeenCalledOnce()
    const classify = createSourceCheck()
    expect(classify(canvas)).toBeNull()
    await Promise.resolve()
    await Promise.resolve()
    expect(classify(canvas)).toBeNull()
    expect(copyTo).toHaveBeenCalledTimes(2)
  })
  it('requires the owner assertion to inspect a declared 2D context', () => {
    const classify = createSourceCheck()
    const canvas = source()
    const attrs = vi.fn(() => ({ colorSpace: 'srgb', colorType: 'unorm8' }))
    const get = vi
      .spyOn(canvas, 'getContext')
      .mockReturnValue({ getContextAttributes: attrs } as unknown as CanvasRenderingContext2D)
    canvas.dataset.liquidGlassCanvas = '2d'
    expect(classify(canvas)).toBeNull()
    expect(get).not.toHaveBeenCalled()
    canvas.dataset.liquidGlassCanvasFormat = 'srgb8'
    expect(classify(canvas)).toBe('copy')
    attrs.mockReturnValue({ colorSpace: 'display-p3', colorType: 'unorm8' })
    expect(classify(canvas)).toBeNull()
    attrs.mockReturnValue({ colorSpace: 'srgb', colorType: 'float16' })
    expect(classify(canvas)).toBeNull()
  })
})
