import { proveBackdropSampling } from './backdrop-sampling'
import { sceneClips, viewportClip } from './clip-stack'
import { samplingRelation, validSamplingRegion } from './sampling-boundary'
import type { GlassScene, SceneFrame, SceneItem, SceneOpacityPaint, SceneRect } from './types'
import { blurRadius, studioShift } from './studio-kernel'
import { MAX_GPU_PAINTS } from './webgpu-paint'
import type { WebGpuStudioGlass } from './webgpu-studio'

export type WebGpuPaint =
  | Exclude<SceneOpacityPaint, { kind: 'media' }>
  | (Extract<SceneOpacityPaint, { kind: 'media' }> & { source: HTMLCanvasElement })
type Group = Omit<Extract<SceneItem, { kind: 'opacity-group' }>, 'items'> & {
  items: readonly WebGpuPaint[]
}

// The Studio normal and the body lens both point inward on each axis.
// From a positive x the furthest negative sample is -shift.
// A circular-corner distance field is 1-Lipschitz, including
// the central differences in normalAt. The same bound holds vertically.
// Allow a blur radius, linear sampling, AA and backing-pixel rounding.
export function studioSourceBounds(
  lens: WebGpuStudioGlass,
  frame: SceneFrame,
  ratio: number
): SceneRect | null {
  const { studio: s } = lens
  if (s.shapeRoundness !== 2 || s.refDispersion > 50 || s.refFactor > 4) return null
  const shift = studioShift(s)
  const radius = blurRadius(s.blurRadius)
  const pad = (radius + 1) / ratio + frame.height * 0.001 + 2
  const r = viewportClip(lens, frame)
  const x = Math.max(r.width / 2, shift) + pad
  const y = Math.max(r.height / 2, shift) + pad
  const left = Math.max(0, r.x + r.width / 2 - x)
  const top = Math.max(0, r.y + r.height / 2 - y)
  const rect = {
    x: left,
    y: top,
    width: Math.min(frame.width, r.x + r.width / 2 + x) - left,
    height: Math.min(frame.height, r.y + r.height / 2 + y) - top,
  }
  return validSamplingRegion(rect) ? rect : null
}

// The final pane is presented directly. An intermediate backdrop, second lens
// or post-lens paint needs the full WebGL compositor.
export function planWebGpuScene(
  scene: GlassScene,
  frame: SceneFrame,
  width: number,
  height: number
) {
  const proof = proveBackdropSampling({
    items: scene.items,
    frame,
    samplingRegion: scene.samplingRegion,
    samplingRegions: scene.samplingRegions,
    targetWidth: width,
    targetHeight: height,
  })
  const region = proof?.sourceRegions[0]
  if (!region || proof.sourceRegions.length !== 1 || proof.needed.size || scene.background[3] !== 1)
    return null
  const pane = scene.items.find((item) => item.kind === 'glass')
  if (!pane?.studio || pane.nativeLayer || pane.map || pane.opacity <= 0 || sceneClips(pane).length)
    return null
  const lens = { ...pane, studio: pane.studio }
  const bounds = studioSourceBounds(
    lens,
    frame,
    Math.min(width / frame.width, height / frame.height)
  )
  if (!bounds) return null
  const outside = (item: SceneItem) =>
    samplingRelation(viewportClip(item, frame), bounds) === 'outside'
  const paints: (WebGpuPaint | Group)[] = []
  const sources = new Map<HTMLCanvasElement, SceneRect | null>()
  const bitmaps = new Map<HTMLCanvasElement, number | undefined>()
  function addBitmap(bitmap: HTMLCanvasElement, revision?: number) {
    if (revision !== undefined && (!Number.isSafeInteger(revision) || revision < 0)) return false
    if (bitmaps.has(bitmap)) return bitmaps.get(bitmap) === revision
    bitmaps.set(bitmap, revision)
    return true
  }
  let afterLens = false
  let count = 0
  function flat(item: SceneItem): item is WebGpuPaint {
    if (++count > MAX_GPU_PAINTS) return false
    switch (item.kind) {
      case 'solid':
        return true
      case 'sprite':
        // The Studio blur is for the pane. A sprite's own blur needs a separate pass.
        return !item.blur && addBitmap(item.bitmap, item.revision)
      case 'media':
        if (item.fit !== 'fill' || !(item.source instanceof HTMLCanvasElement)) return false
        // A repeated canvas can sample different pixels for each placement.
        sources.set(item.source, sources.has(item.source) ? null : viewportClip(item, frame))
        return true
      default:
        return false
    }
  }
  for (const item of scene.items) {
    if (item.kind === 'glass') {
      if (item !== pane || afterLens) return null
      afterLens = true
      continue
    }
    if (item.opacity <= 0) continue
    if (item.kind === 'backdrop') continue // The proof excludes every contributing backdrop.
    if (item.kind === 'opacity-group') {
      if (item.items.some((child) => child.kind === 'glass' || child.kind === 'backdrop'))
        return null
      const children = item.items.filter((child) => child.opacity > 0 && !outside(child))
      if (!children.length) continue
      if (afterLens || !children.every(flat) || ++count > MAX_GPU_PAINTS) return null
      if (item.mask) {
        if (!validSamplingRegion(item.mask.rect) || !addBitmap(item.mask.bitmap)) return null
      }
      paints.push({ ...item, items: children })
    } else if (!outside(item)) {
      if (afterLens || !flat(item)) return null
      paints.push(item)
    }
  }
  return { lens, paints, sources, bitmaps, region, bounds }
}
