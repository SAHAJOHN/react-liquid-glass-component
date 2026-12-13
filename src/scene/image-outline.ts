import { roundedPath } from './paint-box'

export interface ImageOutlineInput {
  /** Leaf image whose computed outline is being reproduced. */
  element: HTMLImageElement
  root: HTMLElement
  style: CSSStyleDeclaration
  /** Untransformed border-box dimensions in CSS pixels. */
  width: number
  height: number
  /** Output bitmap pixels per untransformed CSS pixel. */
  ratio: number
}

export interface ImageOutlinePlan {
  readonly width: number
  readonly height: number
  readonly ratio: number
  readonly lineWidth: number
  readonly offset: number
  readonly radius: number
  readonly color: string
  readonly pixelWidth: number
  readonly pixelHeight: number
  /** Logical expansion from the border box, in untransformed CSS pixels. */
  readonly outsets: { left: number; top: number; right: number; bottom: number }
  /** Includes the inputs affecting the bitmap, but not its screen position. */
  readonly key: string
}

export type ImageOutlineResult =
  | { status: 'none' }
  | { status: 'ready'; plan: ImageOutlinePlan }
  | { status: 'unsupported'; reason: string }

const px = (value: string | undefined): number | null => {
  const input = value?.trim() ?? ''
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)px$/i.test(input)) return null
  const result = Number.parseFloat(input)
  return Number.isFinite(result) ? result : null
}

const none = (value: string | undefined) => !value || value === 'none' || value === 'normal'
const zero = (value: string | undefined) => !value || /^0(?:\.0+)?(?:px)?$/i.test(value.trim())

/**
 * Rasterize a proven solid, opaque, uniformly rounded image outline. This does
 * not inspect image data and must be emitted after the image, with the same
 * ancestor clip and opacity. Other outline shapes remain native fallback.
 */
export function inspectImageOutline({
  element,
  root,
  style,
  width,
  height,
  ratio,
}: ImageOutlineInput): ImageOutlineResult {
  const unsupported = (): ImageOutlineResult => ({
    status: 'unsupported',
    reason: 'Image outline requires native HTML rendering',
  })
  const outlineStyle = style.outlineStyle?.trim().toLowerCase()
  if (!outlineStyle || outlineStyle === 'none') return { status: 'none' }
  try {
    if (
      !(element instanceof HTMLImageElement) ||
      !root.isConnected ||
      !element.isConnected ||
      !root.contains(element) ||
      element.shadowRoot ||
      element.childNodes.length > 0 ||
      element.hasAttribute('is') ||
      element.hasAttribute('tabindex') ||
      element.hasAttribute('popover') ||
      element.matches(':focus') ||
      element.closest(
        '[data-liquid-glass-ignore], [data-liquid-glass-foreground], [contenteditable], a[href], button, [tabindex], [popover], dialog[open]'
      ) ||
      ![width, height, ratio].every(Number.isFinite) ||
      width <= 0 ||
      height <= 0 ||
      ratio <= 0 ||
      outlineStyle !== 'solid' ||
      style.visibility !== 'visible' ||
      !none(style.transform) ||
      !none(style.translate) ||
      !none(style.rotate) ||
      !none(style.scale) ||
      !none(style.filter) ||
      !none(style.backdropFilter) ||
      !none(style.getPropertyValue('-webkit-backdrop-filter').trim()) ||
      !none(style.clipPath) ||
      !none(style.getPropertyValue('-webkit-clip-path').trim()) ||
      !none(style.perspective) ||
      style.transformStyle === 'preserve-3d' ||
      !none(style.maskImage) ||
      !none(style.getPropertyValue('-webkit-mask-image').trim()) ||
      !none(style.boxShadow) ||
      (style.mixBlendMode && style.mixBlendMode !== 'normal') ||
      ![
        style.paddingTop,
        style.paddingRight,
        style.paddingBottom,
        style.paddingLeft,
      ].every(zero)
    )
      return unsupported()

    const lineWidth = px(style.outlineWidth)
    const offset = px(style.outlineOffset)
    const radii = [
      style.borderTopLeftRadius,
      style.borderTopRightRadius,
      style.borderBottomRightRadius,
      style.borderBottomLeftRadius,
    ].map(px)
    const radius = radii[0]
    const color = style.outlineColor?.trim() ?? ''
    const colorMatch = color.match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i)
    const corners = [
      'corner-shape',
      'corner-top-left-shape',
      'corner-top-right-shape',
      'corner-bottom-right-shape',
      'corner-bottom-left-shape',
    ]
    if (
      lineWidth === null ||
      lineWidth <= 0 ||
      lineWidth > 64 ||
      offset === null ||
      Math.abs(offset + lineWidth / 2) > 0.000001 ||
      radius === null ||
      radius === undefined ||
      radius < lineWidth / 2 ||
      radius > Math.min(width, height) / 2 ||
      radii.some((value) => value !== radius) ||
      corners.some(
        (name) => !['', 'round', 'superellipse(1)'].includes(style.getPropertyValue(name).trim())
      ) ||
      !colorMatch ||
      colorMatch.slice(1).some((value) => Number(value) > 255)
    )
      return unsupported()

    const innerWidth = width + 2 * offset
    const innerHeight = height + 2 * offset
    const outerExtent = offset + lineWidth
    const innerRadius = radius + offset
    const outerRadius = radius + outerExtent
    if (
      innerWidth <= 0 ||
      innerHeight <= 0 ||
      innerRadius < 0 ||
      outerRadius < 0 ||
      innerRadius > Math.min(innerWidth, innerHeight) / 2
    )
      return unsupported()

    const outset = outerExtent + 1 / ratio
    const pixelWidth = Math.ceil((width + outset * 2) * ratio)
    const pixelHeight = Math.ceil((height + outset * 2) * ratio)
    if (
      ![pixelWidth, pixelHeight].every(Number.isSafeInteger) ||
      pixelWidth <= 0 ||
      pixelHeight <= 0 ||
      pixelWidth > 4096 ||
      pixelHeight > 4096 ||
      pixelWidth * pixelHeight > 2_000_000
    )
      return unsupported()
    const outsets = {
      left: outset,
      top: outset,
      right: pixelWidth / ratio - width - outset,
      bottom: pixelHeight / ratio - height - outset,
    }
    return {
      status: 'ready',
      plan: {
        width,
        height,
        ratio,
        lineWidth,
        offset,
        radius,
        color,
        pixelWidth,
        pixelHeight,
        outsets,
        key: JSON.stringify([width, height, ratio, lineWidth, offset, radius, color, 'solid']),
      },
    }
  } catch {
    return unsupported()
  }
}

/** Render an inspected plan only when it is not present in the caller's cache. */
export function paintImageOutline(plan: ImageOutlinePlan): HTMLCanvasElement | null {
  try {
    const {
      width,
      height,
      ratio,
      lineWidth,
      offset,
      radius,
      color,
      pixelWidth,
      pixelHeight,
      outsets,
    } = plan
    const outerExtent = offset + lineWidth
    const innerWidth = width + 2 * offset
    const innerHeight = height + 2 * offset
    const outerRadius = radius + outerExtent
    const innerRadius = radius + offset
    const corners = (r: number): ReadonlyArray<readonly [number, number]> => [
      [r, r],
      [r, r],
      [r, r],
      [r, r],
    ]
    const bitmap = document.createElement('canvas')
    bitmap.width = pixelWidth
    bitmap.height = pixelHeight
    const context = bitmap.getContext('2d')
    if (!context || typeof context.ellipse !== 'function') return null
    context.scale(ratio, ratio)
    context.translate(outsets.left, outsets.top)
    context.fillStyle = color
    context.beginPath()
    context.save()
    context.translate(-outerExtent, -outerExtent)
    roundedPath(
      context,
      width + 2 * outerExtent,
      height + 2 * outerExtent,
      corners(outerRadius),
      true,
      true
    )
    context.restore()
    context.save()
    context.translate(-offset, -offset)
    roundedPath(context, innerWidth, innerHeight, corners(innerRadius), true, true)
    context.restore()
    context.fill('evenodd')
    return bitmap
  } catch {
    return null
  }
}
