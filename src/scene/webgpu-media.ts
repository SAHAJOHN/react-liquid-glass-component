import { isSrgb8Canvas } from './canvas-crop'

// WebKit can multiply RGB twice when a premultiplied WebGL canvas is
// imported as an external texture. Check a live, translucent patch against
// the browser's own canvas composite before opting a source into this path.
export function matchesStraightAlpha(
  rgba: Uint8ClampedArray,
  pixels: Uint8Array,
  width: number,
  height: number,
  layout: PlaneLayout,
  bgra: boolean
) {
  let evidence = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      const j = layout.offset + y * layout.stride + x * 4
      const a = rgba[i + 3]!
      if (a !== pixels[j + 3]) return false
      if (!a) continue
      let translucent = false
      for (let c = 0; c < 3; c++) {
        const expected = (rgba[i + c]! * a) / 255
        const actual = (pixels[j + (bgra ? 2 - c : c)]! * a) / 255
        if (Math.abs(expected - actual) > 1.01) return false
        if (expected * (1 - a / 255) > 4) translucent = true
      }
      if (translucent) evidence++
    }
  }
  return evidence >= 8
}

export function supportedCanvasFrame(canvas: HTMLCanvasElement, frame: VideoFrame) {
  if (
    frame.codedWidth !== canvas.width ||
    frame.codedHeight !== canvas.height ||
    frame.displayWidth !== canvas.width ||
    frame.displayHeight !== canvas.height ||
    (frame.format !== 'BGRA' && frame.format !== 'RGBA')
  )
    return false
  const { primaries, matrix, transfer } = frame.colorSpace
  return primaries === 'bt709' && matrix === 'rgb' && transfer === 'iec61966-2-1'
}

export async function verifyCanvasSource(source: HTMLCanvasElement): Promise<boolean> {
  const frame = new VideoFrame(source, { timestamp: 0 })
  try {
    if (!supportedCanvasFrame(source, frame)) return false
    const width = Math.min(source.width, 384)
    const height = Math.min(source.height, 192)
    const x = Math.floor((source.width - width) / 2)
    const y = Math.floor((source.height - height) / 2)
    const rect = { x, y, width, height }
    const check = document.createElement('canvas')
    check.width = width
    check.height = height
    const ctx = check.getContext('2d', { willReadFrequently: true })
    if (!ctx) return false
    ctx.drawImage(source, x, y, width, height, 0, 0, width, height)
    const expected = ctx.getImageData(0, 0, width, height).data
    const data = new Uint8Array(frame.allocationSize({ rect }))
    const [layout] = await frame.copyTo(data, { rect })
    return (
      !!layout &&
      matchesStraightAlpha(expected, data, width, height, layout, frame.format === 'BGRA')
    )
  } finally {
    frame.close()
  }
}

// Classify every source before importing any frame. A later unsupported
// canvas should never force a double transfer of earlier live sources.
export function createSourceCheck() {
  const verified = new WeakMap<
    HTMLCanvasElement,
    { width: number; height: number; approved: boolean }
  >()
  return (source: HTMLCanvasElement): 'copy' | 'external' | null => {
    if (source.dataset.liquidGlassCanvas === '2d') return isSrgb8Canvas(source) ? 'copy' : null
    const entry = verified.get(source)
    if (entry && entry.width === source.width && entry.height === source.height) {
      return entry.approved ? 'external' : null
    }
    const pending = { width: source.width, height: source.height, approved: false }
    verified.set(source, pending)
    void verifyCanvasSource(source).then(
      (ok) => {
        pending.approved = ok
      },
      () => {
        pending.approved = false
      }
    )
    return null
  }
}
