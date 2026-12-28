import type { CompiledScene, GlassOptions, SceneClip, SceneColor, SceneItem } from './types'

export interface FastPaneFrame {
  scrollX: number
  scrollY: number
  pixelRatio: number
}

type GlassItem = Extract<SceneItem, { kind: 'glass' }>

function parseHex(hex: string): SceneColor | null {
  const value = hex.slice(1)
  if (value.length === 3 || value.length === 4) {
    const channels = value.split('').map((part) => Number.parseInt(part + part, 16))
    if (channels.some((part) => Number.isNaN(part))) return null
    return [
      (channels[0] ?? 255) / 255,
      (channels[1] ?? 255) / 255,
      (channels[2] ?? 255) / 255,
      (channels[3] ?? 255) / 255,
    ]
  }
  if (value.length === 6 || value.length === 8) {
    const channels = [0, 2, 4, 6].map((offset) =>
      value.length >= offset + 2 ? Number.parseInt(value.slice(offset, offset + 2), 16) : 255
    )
    if (channels.some((part) => Number.isNaN(part))) return null
    return [
      (channels[0] ?? 255) / 255,
      (channels[1] ?? 255) / 255,
      (channels[2] ?? 255) / 255,
      (channels[3] ?? 255) / 255,
    ]
  }
  return null
}

function parseRgb(value: string): SceneColor | null {
  const match = /^rgba?\(([^)]+)\)$/i.exec(value.trim())
  if (!match?.[1]) return null
  const parts = match[1].split(/[,\s/]+/).filter(Boolean)
  if (parts.length < 3) return null
  const channel = (part: string | undefined): number => {
    if (!part) return 0
    if (part.endsWith('%')) return (Number.parseFloat(part) / 100) * 255
    return Number.parseFloat(part)
  }
  const r = channel(parts[0])
  const g = channel(parts[1])
  const b = channel(parts[2])
  const a = parts[3]?.endsWith('%') ? Number.parseFloat(parts[3]) / 100 : parts[3] ? Number.parseFloat(parts[3]) : 1
  if (![r, g, b, a].every(Number.isFinite)) return null
  return [r / 255, g / 255, b / 255, a]
}

function resolveColor(value: string, element: HTMLElement): SceneColor {
  let color = value.trim()
  if (color.startsWith('var(')) {
    const style = getComputedStyle(element)
    color = style.getPropertyValue('--glass-color').trim() || style.color || '#fff'
  } else if (color === 'currentColor') {
    color = getComputedStyle(element).color || '#fff'
  }
  if (color.startsWith('#')) {
    const parsed = parseHex(color)
    if (parsed) return parsed
  }
  const rgb = parseRgb(color)
  if (rgb) return rgb
  if (color === 'transparent') return [0, 0, 0, 0]
  if (color === 'white') return [1, 1, 1, 1]
  if (color === 'black') return [0, 0, 0, 1]
  try {
    const probe = document.createElement('canvas')
    probe.width = probe.height = 1
    const context = probe.getContext('2d', { willReadFrequently: true })
    if (context) {
      context.fillStyle = '#000'
      context.fillStyle = color
      context.fillRect(0, 0, 1, 1)
      const data = context.getImageData(0, 0, 1, 1).data
      return [
        (data[0] ?? 0) / 255,
        (data[1] ?? 0) / 255,
        (data[2] ?? 0) / 255,
        (data[3] ?? 0) / 255,
      ]
    }
  } catch {
    // Fall through to the safe light tint.
  }
  return [1, 1, 1, 1]
}

function isTranslationOnly(element: HTMLElement): boolean {
  const transform = getComputedStyle(element).transform
  if (!transform || transform === 'none') return true
  const matrix = /^matrix\(([^)]+)\)$/.exec(transform)
  if (matrix?.[1]) {
    const parts = matrix[1].split(',').map((part) => Number.parseFloat(part))
    return (
      parts.length === 6 &&
      parts.every(Number.isFinite) &&
      Math.abs((parts[0] ?? 0) - 1) < 0.00001 &&
      Math.abs((parts[3] ?? 0) - 1) < 0.00001 &&
      Math.abs(parts[1] ?? 0) < 0.00001 &&
      Math.abs(parts[2] ?? 0) < 0.00001
    )
  }
  return /^translate(?:X|Y|3d|Z)?\(/.test(transform)
}

function patchGlassItem(
  item: GlassItem,
  element: HTMLElement,
  options: GlassOptions,
  frame: FastPaneFrame
): GlassItem | null {
  if (!isTranslationOnly(element)) return null
  const bounds = element.getBoundingClientRect()
  if (bounds.width <= 0 || bounds.height <= 0) return null
  const rect = {
    x: bounds.left + (item.space === 'document' ? frame.scrollX : 0),
    y: bounds.top + (item.space === 'document' ? frame.scrollY : 0),
    width: bounds.width,
    height: bounds.height,
  }
  const color = resolveColor(options.color, element)
  let studio = options.studio ? { ...options.studio } : undefined
  if (studio && options.legacyTint) {
    studio = {
      ...studio,
      tint: {
        r: color[0] * 255,
        g: color[1] * 255,
        b: color[2] * 255,
        a: color[3] * options.opacity,
      },
    }
  }
  if (studio && options.legacyRadius) {
    studio = {
      ...studio,
      shapeRadius: Math.min(
        100,
        Math.max(
          0,
          (options.radius / Math.max(1, Math.min(bounds.width, bounds.height) * 0.5)) * 100
        )
      ),
    }
  }
  if (!studio && options.map) return null
  const radius = studio
    ? (Math.min(rect.width, rect.height) * 0.5 * studio.shapeRadius) / 100
    : options.radius
  const patched: GlassItem = {
    ...item,
    rect,
    radius,
    displacement: options.displacement,
    blur: options.blur,
    saturation: options.saturation,
    tint: [color[0], color[1], color[2], color[3] * options.opacity],
  }
  if (options.thickness !== undefined) patched.thickness = options.thickness
  else delete patched.thickness
  if (options.magnification !== undefined) patched.magnification = options.magnification
  else delete patched.magnification
  if (options.lensProfile) patched.lensProfile = options.lensProfile
  else delete patched.lensProfile
  if (options.lensMaterial) patched.lensMaterial = options.lensMaterial
  else delete patched.lensMaterial
  if (studio) patched.studio = studio
  else delete patched.studio
  return patched
}

/**
 * Update one fast-path pane's rectangle and optics inside an already compiled
 * scene. Returns null when the scene needs a full DOM compile instead.
 */
export function patchFastPaneScene(
  compiled: CompiledScene,
  element: HTMLElement,
  options: GlassOptions,
  frame: FastPaneFrame
): CompiledScene | null {
  if (compiled.issues.length) return null
  if (compiled.scene.renderRegions) return null
  if (compiled.scrollTranslationSafe) return null
  let existing: GlassItem | null = null
  for (const item of compiled.scene.items) {
    if (item.kind === 'glass' && item.owner === element) {
      existing = item
      break
    }
    if (item.kind === 'opacity-group') {
      const nested = item.items.find(
        (paint): paint is GlassItem => paint.kind === 'glass' && paint.owner === element
      )
      if (nested) {
        existing = nested
        break
      }
    }
  }
  if (!existing) return null
  if (existing.map) return null
  const patched = patchGlassItem(existing, element, options, frame)
  if (!patched) return null
  const items = compiled.scene.items.map((item) => {
    if (item === existing) return patched
    if (item.kind === 'opacity-group') {
      let changed = false
      const paints = item.items.map((paint) => {
        if (paint.kind === 'glass' && paint.owner === element) {
          const next = patchGlassItem(paint, element, options, frame)
          if (next) {
            changed = true
            return next
          }
        }
        return paint
      })
      return changed ? { ...item, items: paints } : item
    }
    return item
  })
  return { ...compiled, scene: { ...compiled.scene, items } }
}

interface ClipSpan {
  left: number
  top: number
  width: number
  height: number
}

function patchClip(
  clip: SceneClip,
  spans: ReadonlyMap<Element, ClipSpan>,
  frame: FastPaneFrame
): SceneClip | null {
  const span = clip.owner ? spans.get(clip.owner) : undefined
  if (!span) return null
  const rect = {
    x: span.left + (clip.space === 'document' ? frame.scrollX : 0),
    y: span.top + (clip.space === 'document' ? frame.scrollY : 0),
    width: span.width,
    height: span.height,
  }
  const next: SceneClip = { ...clip, rect }
  if (clip.radius > 0) next.radius = Math.min(span.width, span.height) / 2
  return next
}

function patchItemClips(
  item: SceneItem,
  spans: ReadonlyMap<Element, ClipSpan>,
  frame: FastPaneFrame
): { item: SceneItem; changed: boolean } {
  let next = item
  let changed = false
  const withClips = item as { clips?: readonly SceneClip[]; clip?: SceneClip }
  if (withClips.clips?.length) {
    let listChanged = false
    const clips = withClips.clips.map((clip) => {
      const patched = patchClip(clip, spans, frame)
      if (patched) listChanged = true
      return patched ?? clip
    })
    if (listChanged) {
      next = { ...(next as object), clips } as unknown as SceneItem
      changed = true
    }
  }
  if (withClips.clip) {
    const patched = patchClip(withClips.clip, spans, frame)
    if (patched) {
      next = { ...(next as object), clip: patched } as unknown as SceneItem
      changed = true
    }
  }
  const nested = (next as unknown as { items?: readonly unknown[] }).items
  if (Array.isArray(nested)) {
    let nestedChanged = false
    const items = nested.map((child) => {
      const patched = patchItemClips(child as SceneItem, spans, frame)
      if (patched.changed) nestedChanged = true
      return patched.item
    })
    if (nestedChanged) {
      next = { ...(next as object), items } as unknown as SceneItem
      changed = true
    }
  }
  return { item: next, changed }
}

/**
 * Update clip rectangles owned by fast-clip elements without recompiling the
 * scene. Control tint windows keep their label row fixed while the rounded clip
 * slides with the lens.
 */
export function patchFastClipScene(
  compiled: CompiledScene,
  elements: readonly HTMLElement[],
  frame: FastPaneFrame
): CompiledScene | null {
  if (compiled.issues.length) return null
  const spans = new Map<Element, ClipSpan>()
  for (const element of elements) {
    if (!element.isConnected) continue
    const bounds = element.getBoundingClientRect()
    if (bounds.width <= 0 || bounds.height <= 0) continue
    spans.set(element, {
      left: bounds.left,
      top: bounds.top,
      width: bounds.width,
      height: bounds.height,
    })
  }
  if (!spans.size) return null
  let changed = false
  const items = compiled.scene.items.map((item) => {
    const patched = patchItemClips(item, spans, frame)
    if (patched.changed) changed = true
    return patched.item
  })
  if (!changed) return null
  return { ...compiled, scene: { ...compiled.scene, items } }
}
