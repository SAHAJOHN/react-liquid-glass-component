import { isSafeMaskGradient } from './backdrop-mask'
import {
  paintMaskLayers,
  paintMaskLayersFromStyle,
  parseMaskLayers,
  type MaskLayerPlan,
} from './mask-layers'
import { splitCss } from './paint-box'

const MAX_MASK_DIMENSION = 4096
const MAX_COMBINED_MASK_PIXELS = 2_000_000

type MaskGradient = {
  direction: 'to bottom' | 'to right'
  stops: Array<{ offset: number; alpha: number }>
}

function maskProperty(style: CSSStyleDeclaration, name: string): string {
  return style.getPropertyValue(name).trim().toLowerCase()
}

function maskImages(style: CSSStyleDeclaration): string[] | null {
  const standard = maskProperty(style, 'mask-image') || style.maskImage?.trim().toLowerCase() || ''
  const prefixed = maskProperty(style, '-webkit-mask-image')
  if (standard && prefixed && standard !== 'none' && prefixed !== 'none' && standard !== prefixed)
    return null
  const value = standard && standard !== 'none' ? standard : prefixed
  const images = splitCss(value)
  return images.length > 0 &&
    images.every((image) => /^(?:repeating-)?(?:linear|radial|conic)-gradient\(/i.test(image))
    ? images
    : null
}

function compatibleList(
  style: CSSStyleDeclaration,
  name: string,
  accepted: readonly string[],
  layers: number
): boolean {
  const value = maskProperty(style, name)
  if (!value) return true
  const list = splitCss(value)
  return (
    (list.length === 1 || list.length === layers) && list.every((entry) => accepted.includes(entry))
  )
}

function validMaskProperties(style: CSSStyleDeclaration, layers: number): boolean {
  return (
    compatibleList(style, 'mask-mode', ['match-source', 'alpha'], layers) &&
    compatibleList(style, 'mask-position', ['0% 0%', '0px 0px', '0% 0px', '0px 0%'], layers) &&
    compatibleList(
      style,
      '-webkit-mask-position',
      ['0% 0%', '0px 0px', '0% 0px', '0px 0%'],
      layers
    ) &&
    compatibleList(style, 'mask-size', ['auto', '100% 100%'], layers) &&
    compatibleList(style, '-webkit-mask-size', ['auto', '100% 100%'], layers) &&
    compatibleList(style, 'mask-repeat', ['repeat', 'no-repeat'], layers) &&
    compatibleList(style, '-webkit-mask-repeat', ['repeat', 'no-repeat'], layers) &&
    compatibleList(style, 'mask-origin', ['border-box'], layers) &&
    compatibleList(style, '-webkit-mask-origin', ['border-box'], layers) &&
    compatibleList(style, 'mask-clip', ['border-box'], layers) &&
    compatibleList(style, '-webkit-mask-clip', ['border-box'], layers) &&
    compatibleList(style, 'mask-border-source', ['none'], 1) &&
    compatibleList(style, '-webkit-mask-box-image-source', ['none'], 1)
  )
}

/** A two-layer mask must explicitly intersect the first layer with the second. */
export function hasIntersectingSubtreeMask(style: CSSStyleDeclaration): boolean {
  const images = maskImages(style)
  if (!images || images.length !== 2 || !validMaskProperties(style, 2)) return false
  const standard = maskProperty(style, 'mask-composite')
  const prefixed = maskProperty(style, '-webkit-mask-composite')
  if (!standard && !prefixed) return false
  const composite = (value: string, first: string, last: readonly string[]) => {
    if (!value) return true
    const values = splitCss(value)
    return (
      values[0] === first &&
      (values.length === 1 || (values.length === 2 && last.includes(values[1] ?? '')))
    )
  }
  // Chromium exposes the prefixed property as an alias of the standard
  // serialization. Only accept that alias when both explicitly match.
  const standardAlias = Boolean(
    standard &&
    prefixed &&
    splitCss(standard).join(',') === splitCss(prefixed).join(',') &&
    composite(prefixed, 'intersect', ['intersect', 'add'])
  )
  return (
    composite(standard, 'intersect', ['intersect', 'add']) &&
    (composite(prefixed, 'source-in', ['source-in', 'source-over']) || standardAlias)
  )
}

function parseGradient(image: string, width: number, height: number): MaskGradient | null {
  const match = /^linear-gradient\((.*)\)$/.exec(image)
  if (!match?.[1]) return null
  const parts = splitCss(match[1])
  const first = parts[0] ?? ''
  const explicitDirection = ['to bottom', 'to right', '180deg', '90deg'].includes(first)
    ? parts.shift()
    : undefined
  const direction =
    explicitDirection === '90deg'
      ? 'to right'
      : explicitDirection === '180deg'
        ? 'to bottom'
        : (explicitDirection ?? 'to bottom')
  if (direction !== 'to bottom' && direction !== 'to right') return null
  const extent = direction === 'to bottom' ? height : width
  if (parts.length < 2) return null
  const pending: Array<{ offset: number | null; alpha: number }> = []
  const token =
    /^(black|transparent|rgb\(\s*0\s*,\s*0\s*,\s*0\s*\)|rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*(?:0(?:\.\d+)?|1(?:\.0+)?)\s*\))(?:\s+(0|(?:\d+(?:\.\d+)?)(?:px|%)|calc\(100%\s*-\s*(?:\d+(?:\.\d+)?)px\)))?$/
  let previous = 0
  for (const part of parts) {
    const stop = token.exec(part)
    if (!stop?.[1]) return null
    const position = stop[2]
    const offset = position
      ? position.startsWith('calc(')
        ? 1 - Number.parseFloat(position.slice(position.indexOf('-') + 1)) / extent
        : position.endsWith('%')
          ? Number.parseFloat(position) / 100
          : Number.parseFloat(position) / extent
      : null
    if (offset !== null) {
      if (!Number.isFinite(offset) || offset < 0 || offset > 1 || offset < previous) return null
      previous = offset
    }
    const alphaMatch = /^rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*([^\s)]+)\s*\)$/.exec(stop[1])
    const alpha = stop[1] === 'transparent' ? 0 : alphaMatch?.[1] ? Number(alphaMatch[1]) : 1
    pending.push({ offset, alpha })
  }
  const firstStop = pending[0]
  const lastStop = pending[pending.length - 1]
  if (!firstStop || !lastStop) return null
  firstStop.offset ??= 0
  lastStop.offset ??= 1
  for (let start = 0; start < pending.length - 1;) {
    const left = pending[start]?.offset
    if (left === null || left === undefined) return null
    let end = start + 1
    while (end < pending.length && pending[end]?.offset === null) end += 1
    const right = pending[end]?.offset
    if (right === null || right === undefined || right < left) return null
    for (let index = start + 1; index < end; index += 1) {
      const stop = pending[index]
      if (!stop) return null
      stop.offset = left + ((right - left) * (index - start)) / (end - start)
    }
    start = end
  }
  const stops: MaskGradient['stops'] = []
  for (const stop of pending) {
    if (stop.offset === null) return null
    stops.push({ offset: stop.offset, alpha: stop.alpha })
  }
  return { direction, stops }
}

function resolveSubtreeMask(
  style: CSSStyleDeclaration,
  width: number,
  height: number,
  ratio: number
): {
  first: MaskGradient
  second?: MaskGradient
  canvasWidth: number
  canvasHeight: number
} | null {
  if (![width, height, ratio].every(Number.isFinite) || width <= 0 || height <= 0 || ratio <= 0)
    return null
  const images = maskImages(style)
  if (!images || (images.length !== 1 && images.length !== 2)) return null
  if (!validMaskProperties(style, images.length)) return null
  if (images.length === 1) {
    if (
      !compatibleList(style, 'mask-composite', ['add'], 1) ||
      !compatibleList(style, '-webkit-mask-composite', ['add', 'source-over'], 1)
    )
      return null
  } else if (!hasIntersectingSubtreeMask(style)) return null

  const gradients = images.map((image) => parseGradient(image, width, height))
  if (gradients.some((gradient) => !gradient)) return null
  const first = gradients[0]
  const second = gradients[1]
  if (!first || (images.length === 2 && (!second || first.direction === second.direction)))
    return null
  const pixelWidth = Math.ceil(width * ratio)
  const pixelHeight = Math.ceil(height * ratio)
  const canvasWidth = second || first.direction === 'to right' ? pixelWidth : 1
  const canvasHeight = second || first.direction === 'to bottom' ? pixelHeight : 1
  if (
    canvasWidth < 1 ||
    canvasHeight < 1 ||
    canvasWidth > MAX_MASK_DIMENSION ||
    canvasHeight > MAX_MASK_DIMENSION ||
    (second && canvasWidth * canvasHeight > MAX_COMBINED_MASK_PIXELS)
  )
    return null
  return { first, ...(second ? { second } : {}), canvasWidth, canvasHeight }
}

function genericSingleMaskImage(style: CSSStyleDeclaration): string | null {
  const images = maskImages(style)
  if (!images || images.length !== 1) return null
  const image = images[0] ?? ''
  if (/^linear-gradient\(/i.test(image)) return null
  if (!validMaskProperties(style, 1)) return null
  if (
    !compatibleList(style, 'mask-composite', ['add'], 1) ||
    !compatibleList(style, '-webkit-mask-composite', ['add', 'source-over'], 1)
  )
    return null
  return image
}

function genericMaskDimensions(width: number, height: number, ratio: number): boolean {
  return (
    [width, height, ratio].every(Number.isFinite) &&
    width > 0 &&
    height > 0 &&
    ratio > 0 &&
    Math.ceil(width * ratio) <= MAX_MASK_DIMENSION &&
    Math.ceil(height * ratio) <= MAX_MASK_DIMENSION &&
    Math.ceil(width * ratio) * Math.ceil(height * ratio) <= MAX_COMBINED_MASK_PIXELS
  )
}

function achromaticStopColor(color: string): boolean {
  const value = color.trim().toLowerCase()
  if (value === 'black' || value === 'white' || value === 'transparent') return true
  if (/^#(?:000|000000|fff|ffffff)$/.test(value)) return true
  return /^rgba?\(\s*(?:0\s*,\s*0\s*,\s*0|255\s*,\s*255\s*,\s*255)\s*(?:,\s*[^)]+)?\)$/.test(value)
}

function sharedLayerSafe(image: string): boolean {
  try {
    if (!isSafeMaskGradient(image)) return false
    const match = /^(?:repeating-)?(linear|radial|conic)-gradient\((.*)\)$/.exec(image)
    if (!match?.[1] || !match?.[2]) return false
    const linear = match[1].toLowerCase() === 'linear'
    const parts = splitCss(match[2])
    const first = parts[0] ?? ''
    if (linear) {
      if (/^(?:to\s|[-+]?[\d.]+(?:deg|rad|grad|turn)$)/i.test(first)) parts.shift()
    } else if (
      typeof CSS === 'undefined' ||
      typeof CSS.supports !== 'function' ||
      !CSS.supports('color', first.replace(/\s+-?[\d.]+(?:%|deg|rad|grad|turn).*$/, ''))
    ) {
      parts.shift()
    }
    if (parts.length < 2) return false
    let previous = Number.NEGATIVE_INFINITY
    for (const part of parts) {
      const stop = /^(.*?)(?:\s+(-?[\d.]+%))?(?:\s+(-?[\d.]+%))?$/.exec(part)
      if (!stop?.[1]) return false
      if (linear && !achromaticStopColor(stop[1])) return false
      for (const position of [stop[2], stop[3]]) {
        if (!position) continue
        const offset = Number.parseFloat(position)
        if (!Number.isFinite(offset) || offset < previous) return false
        previous = offset
      }
    }
    return true
  } catch {
    return false
  }
}

function sharedMaskPlan(
  style: CSSStyleDeclaration,
  width: number,
  height: number,
  ratio: number
): MaskLayerPlan | null {
  const plan = parseMaskLayers(style, width, height, ratio)
  if (plan.status !== 'ready') return null
  return plan.layers.every((layer) => sharedLayerSafe(layer.image)) ? plan : null
}

/** Test whether a mask can be painted without allocating a canvas. */
export function canPaintSubtreeMask(
  style: CSSStyleDeclaration,
  width: number,
  height: number,
  ratio: number
): boolean {
  if (resolveSubtreeMask(style, width, height, ratio) !== null) return true
  if (genericSingleMaskImage(style) !== null && genericMaskDimensions(width, height, ratio))
    return true
  return sharedMaskPlan(style, width, height, ratio) !== null
}

/** Alpha-only gradients that can be applied after group compositing. */
export function paintSubtreeMask(
  style: CSSStyleDeclaration,
  width: number,
  height: number,
  ratio: number
): HTMLCanvasElement | null {
  const generic = genericSingleMaskImage(style)
  if (generic) {
    if (!genericMaskDimensions(width, height, ratio)) return null
    return paintMaskLayersFromStyle(style, width, height, ratio)
  }
  const resolved = resolveSubtreeMask(style, width, height, ratio)
  if (!resolved) {
    const shared = sharedMaskPlan(style, width, height, ratio)
    return shared ? paintMaskLayers(shared) : null
  }
  const { first, second, canvasWidth, canvasHeight } = resolved
  const canvas = document.createElement('canvas')
  canvas.width = canvasWidth
  canvas.height = canvasHeight
  const context = canvas.getContext('2d')
  if (!context) return null
  for (const [index, spec] of [first, ...(second ? [second] : [])].entries()) {
    const gradient = context.createLinearGradient(
      0,
      0,
      spec.direction === 'to right' ? canvas.width : 0,
      spec.direction === 'to bottom' ? canvas.height : 0
    )
    for (const { offset, alpha } of spec.stops)
      gradient.addColorStop(offset, `rgba(0, 0, 0, ${alpha})`)
    context.globalCompositeOperation = index ? 'destination-in' : 'source-over'
    context.fillStyle = gradient
    context.fillRect(0, 0, canvas.width, canvas.height)
  }
  return canvas
}
