import type { SceneRect } from './types'
import { validSamplingRegion } from './sampling-boundary'

// Align the scratch size to limit GPU reallocations while scrolling.
const canvasCropAlignment = 32
const maxCanvasCropPixels = 1_000_000

export const declaresCanvasFormat = (source: HTMLCanvasElement) =>
  source.dataset.liquidGlassCanvas === '2d' && source.dataset.liquidGlassCanvasFormat === 'srgb8'

export function canvasCrop(
  source: HTMLCanvasElement,
  rect: SceneRect,
  regions: readonly SceneRect[],
  margin: number,
  maxPixels = maxCanvasCropPixels
): { x: number; y: number; width: number; height: number } | undefined {
  if (
    !validSamplingRegion(rect) ||
    !Number.isFinite(margin) ||
    margin < 0 ||
    !regions.length ||
    !regions.every(validSamplingRegion)
  )
    return undefined
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (const region of regions) {
    const x1 = Math.max(rect.x, region.x - margin)
    const y1 = Math.max(rect.y, region.y - margin)
    const x2 = Math.min(rect.x + rect.width, region.x + region.width + margin)
    const y2 = Math.min(rect.y + rect.height, region.y + region.height + margin)
    if (x2 <= x1 || y2 <= y1) continue
    left = Math.min(left, x1)
    top = Math.min(top, y1)
    right = Math.max(right, x2)
    bottom = Math.max(bottom, y2)
  }
  if (!Number.isFinite(left)) return undefined
  const sx = source.width / rect.width
  const sy = source.height / rect.height
  if (![sx, sy].every(Number.isFinite) || sx <= 0 || sy <= 0) return undefined
  const x1 = Math.max(0, Math.floor((left - rect.x) * sx) - 2)
  const y1 = Math.max(0, Math.floor((top - rect.y) * sy) - 2)
  const x2 = Math.min(source.width, Math.ceil((right - rect.x) * sx) + 2)
  const y2 = Math.min(source.height, Math.ceil((bottom - rect.y) * sy) + 2)
  if (![x1, y1, x2, y2].every(Number.isFinite) || x2 <= x1 || y2 <= y1) return undefined
  const width = Math.min(
    source.width,
    Math.ceil((x2 - x1) / canvasCropAlignment) * canvasCropAlignment
  )
  const height = Math.min(
    source.height,
    Math.ceil((y2 - y1) / canvasCropAlignment) * canvasCropAlignment
  )
  if (
    width <= 0 ||
    height <= 0 ||
    width * height > maxPixels ||
    width * height >= source.width * source.height * 0.75
  )
    return undefined
  return {
    x: Math.max(0, Math.min(x1, source.width - width)),
    y: Math.max(0, Math.min(y1, source.height - height)),
    width,
    height,
  }
}

// The format marker asserts that the owner already created the context.
// Probing an uninitialized canvas could lock it into the wrong context.
export function isSrgb8Canvas(source: HTMLCanvasElement) {
  if (!declaresCanvasFormat(source)) return false
  const attributes = source.getContext('2d')?.getContextAttributes?.()
  const type = attributes && Reflect.get(attributes, 'colorType')
  return attributes?.colorSpace === 'srgb' && (type === undefined || type === 'unorm8')
}

export function createCanvasCrop() {
  let scratch: CanvasRenderingContext2D | undefined
  let owner: HTMLCanvasElement | undefined
  function release() {
    if (scratch) {
      scratch.canvas.width = 0
      scratch.canvas.height = 0
    }
    scratch = undefined
    owner = undefined
  }
  return {
    get source() {
      return owner
    },
    copy(source: HTMLCanvasElement, crop: SceneRect) {
      if (owner !== source) {
        release()
        const canvas = document.createElement('canvas')
        const context = canvas.getContext('2d', { alpha: true, colorSpace: 'srgb' })
        if (context?.getContextAttributes?.().colorSpace === 'srgb') {
          scratch = context
          owner = source
        }
      }
      if (!scratch) return undefined
      const { canvas } = scratch
      const { x, y, width, height } = crop
      if (canvas.width !== width) canvas.width = width
      if (canvas.height !== height) canvas.height = height
      scratch.setTransform(1, 0, 0, 1, 0, 0)
      scratch.globalCompositeOperation = 'copy'
      scratch.drawImage(source, x, y, width, height, 0, 0, width, height)
      return canvas
    },
    release,
  }
}
