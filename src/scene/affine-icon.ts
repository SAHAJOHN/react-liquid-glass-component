import { paintBox } from './paint-box'
import { paintLucide } from './paint-lucide'
import { isSupportedIndividualTranslate } from './translate'

type StyleReader = (element: Element, pseudo?: string | null) => CSSStyleDeclaration
interface Matrix {
  a: number
  b: number
  c: number
  d: number
}

export interface AffineIconPlan {
  element: HTMLSpanElement
  icon: SVGSVGElement
  style: CSSStyleDeclaration
  width: number
  height: number
  iconX: number
  iconY: number
  iconWidth: number
  iconHeight: number
  matrix: Matrix
  minX: number
  minY: number
  outputWidth: number
  outputHeight: number
}

const EPSILON = 0.000001
const TOLERANCE = 0.15
const iconBitmaps = new WeakMap<HTMLSpanElement, { key: string; bitmap: HTMLCanvasElement }>()
const svgBitmapIds = new WeakMap<HTMLCanvasElement, number>()
let nextSvgBitmapId = 1

function svgBitmapId(bitmap: HTMLCanvasElement): number {
  const previous = svgBitmapIds.get(bitmap)
  if (previous !== undefined) return previous
  const value = nextSvgBitmapId++
  svgBitmapIds.set(bitmap, value)
  return value
}
const none = (value: string | undefined) => !value || value === 'none'
const zero = (value: string | undefined) => !value || /^0(?:\.0+)?(?:px)?$/.test(value.trim())
const px = (value: string | undefined) => {
  const match = /^(?:\d+(?:\.\d*)?|\.\d+)px$/.exec(value?.trim() ?? '')
  if (!match) return null
  const result = Number.parseFloat(match[0])
  return Number.isFinite(result) ? result : null
}

function linearTransform(style: CSSStyleDeclaration): Matrix | null {
  if (
    !none(style.perspective) ||
    style.transformStyle === 'preserve-3d' ||
    !isSupportedIndividualTranslate(style.translate)
  )
    return null
  let rotation = 0
  if (!none(style.rotate)) {
    const match = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))(deg|rad|grad|turn)$/.exec(style.rotate.trim())
    if (!match?.[1] || !match[2]) return null
    const value = Number(match[1])
    rotation =
      value *
      (match[2] === 'deg'
        ? Math.PI / 180
        : match[2] === 'grad'
          ? Math.PI / 200
          : match[2] === 'turn'
            ? 2 * Math.PI
            : 1)
  }
  const values = none(style.scale) ? ['1'] : style.scale.trim().split(/\s+/)
  if (values.length > 2 || values.some((value) => !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)))
    return null
  const sx = Number(values[0])
  const sy = Number(values[1] ?? values[0])
  let matrix: DOMMatrixReadOnly
  try {
    matrix = new DOMMatrixReadOnly(none(style.transform) ? undefined : style.transform)
  } catch {
    return null
  }
  if (
    !matrix.is2D ||
    ![matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f, sx, sy, rotation].every(
      Number.isFinite
    )
  )
    return null
  const cos = Math.cos(rotation),
    sin = Math.sin(rotation)
  const a = cos * sx * matrix.a - sin * sy * matrix.b
  const b = sin * sx * matrix.a + cos * sy * matrix.b
  const c = cos * sx * matrix.c - sin * sy * matrix.d
  const d = sin * sx * matrix.c + cos * sy * matrix.d
  return [a, b, c, d].every(Number.isFinite) && Math.abs(a * d - b * c) > EPSILON
    ? { a, b, c, d }
    : null
}

function corners(matrix: Matrix, width: number, height: number) {
  const xs = [0, matrix.a * width, matrix.c * height, matrix.a * width + matrix.c * height]
  const ys = [0, matrix.b * width, matrix.d * height, matrix.b * width + matrix.d * height]
  const minX = Math.min(...xs),
    minY = Math.min(...ys)
  return { minX, minY, width: Math.max(...xs) - minX, height: Math.max(...ys) - minY }
}

/** Inspect an isolated stroked SVG icon on a solid uniformly rounded box. */
export function inspectAffineIcon({
  element,
  root,
  readStyle,
  readRect,
}: {
  element: Element
  root: HTMLElement
  readStyle: StyleReader
  readRect: (element: Element) => DOMRect
}): AffineIconPlan | null {
  try {
    if (
      !(element instanceof HTMLSpanElement) ||
      !root.isConnected ||
      !element.isConnected ||
      !root.contains(element) ||
      element.shadowRoot ||
      element.hasAttribute('is') ||
      Boolean(
        element.closest(
          '[data-liquid-glass-ignore], [data-liquid-glass-foreground], [contenteditable]'
        )
      ) ||
      element.childNodes.length !== 1 ||
      !(element.firstChild instanceof SVGSVGElement) ||
      element.hasAttribute('tabindex') ||
      element.hasAttribute('role') ||
      element.hasAttribute('popover') ||
      element.hasAttribute('data-liquid-glass-ignore') ||
      element.hasAttribute('data-liquid-glass-foreground') ||
      element.hasAttribute('data-liquid-glass-scene')
    )
      return null
    const icon = element.firstChild
    if (
      !icon.classList.contains('lucide') ||
      icon.getAttribute('aria-hidden') !== 'true' ||
      icon.matches(
        '[data-liquid-glass-ignore], [data-liquid-glass-foreground], [contenteditable]'
      ) ||
      icon.querySelector(
        '[data-liquid-glass-ignore], [data-liquid-glass-foreground], [contenteditable]'
      ) ||
      [icon, ...Array.from(icon.querySelectorAll('*'))].some(
        (node) => node.shadowRoot || node.hasAttribute('is') || node.localName.includes('-')
      )
    )
      return null
    const style = readStyle(element),
      iconStyle = readStyle(icon)
    const borderWidths = [
      style.borderTopWidth,
      style.borderRightWidth,
      style.borderBottomWidth,
      style.borderLeftWidth,
    ].map(px)
    const borderStyles = [
      style.borderTopStyle,
      style.borderRightStyle,
      style.borderBottomStyle,
      style.borderLeftStyle,
    ]
    const borderColors = [
      style.borderTopColor,
      style.borderRightColor,
      style.borderBottomColor,
      style.borderLeftColor,
    ]
    const radii = [
      style.borderTopLeftRadius,
      style.borderTopRightRadius,
      style.borderBottomRightRadius,
      style.borderBottomLeftRadius,
    ]
    const property = (name: string) => style.getPropertyValue(name).trim()
    if (
      !['inline-flex', 'flex'].includes(style.display) ||
      style.visibility !== 'visible' ||
      style.overflowX !== 'visible' ||
      style.overflowY !== 'visible' ||
      (property('zoom') && !['normal', '1', '100%'].includes(property('zoom'))) ||
      style.boxSizing !== 'border-box' ||
      !style.backgroundColor ||
      !none(style.backgroundImage) ||
      (style.backgroundBlendMode && style.backgroundBlendMode !== 'normal') ||
      style.backgroundClip !== 'border-box' ||
      !none(style.boxShadow) ||
      !none(style.filter) ||
      !none(style.backdropFilter) ||
      !none(property('-webkit-backdrop-filter')) ||
      !none(style.maskImage) ||
      !none(property('-webkit-mask-image')) ||
      !none(style.clipPath) ||
      !none(property('-webkit-clip-path')) ||
      (style.clip && style.clip !== 'auto') ||
      !none(property('mask-border-source')) ||
      !none(property('-webkit-mask-box-image-source')) ||
      (style.mixBlendMode && style.mixBlendMode !== 'normal') ||
      (style.outlineStyle && style.outlineStyle !== 'none') ||
      !none(style.borderImageSource) ||
      (style.contentVisibility && style.contentVisibility !== 'visible') ||
      ![style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft].every(zero) ||
      borderWidths.some((value) => value === null || value !== borderWidths[0]) ||
      (borderWidths[0] !== 0 &&
        (borderStyles.some((value) => value !== 'solid') ||
          borderColors.some((value) => value !== borderColors[0]))) ||
      radii.some((value) => px(value) === null || value !== radii[0]) ||
      (property('corner-shape') &&
        !['round', 'superellipse(1)'].includes(property('corner-shape'))) ||
      !['', 'transparent', 'rgba(0, 0, 0, 0)'].includes(iconStyle.backgroundColor) ||
      !none(iconStyle.backgroundImage) ||
      !none(iconStyle.transform) ||
      !none(iconStyle.translate) ||
      !none(iconStyle.rotate) ||
      !none(iconStyle.scale) ||
      (iconStyle.position && iconStyle.position !== 'static') ||
      Number(iconStyle.opacity || '1') !== 1
    )
      return null
    for (const node of [element, icon]) {
      for (const pseudo of ['::before', '::after'] as const) {
        const content = readStyle(node, pseudo).content
        if (content && content !== 'none' && content !== 'normal') return null
      }
    }
    let ancestorScale = 1
    for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
      const parent = readStyle(ancestor),
        matrix = linearTransform(parent)
      const zoom = parent.getPropertyValue('zoom').trim()
      if (
        !matrix ||
        matrix.a <= 0 ||
        Math.abs(matrix.b) >= EPSILON ||
        Math.abs(matrix.c) >= EPSILON ||
        Math.abs(matrix.a - matrix.d) >= EPSILON ||
        !none(parent.filter) ||
        !none(parent.backdropFilter) ||
        !none(parent.getPropertyValue('-webkit-backdrop-filter')) ||
        (parent.contentVisibility && parent.contentVisibility !== 'visible') ||
        (zoom && !['normal', '1', '100%'].includes(zoom))
      )
        return null
      ancestorScale *= matrix.a
      if (!Number.isFinite(ancestorScale) || ancestorScale <= 0) return null
      if (ancestor === root) break
      if (!ancestor.parentElement) return null
    }
    const local = linearTransform(style),
      width = px(style.width),
      height = px(style.height)
    const iconWidth = px(iconStyle.width),
      iconHeight = px(iconStyle.height)
    if (!local || !width || !height || !iconWidth || !iconHeight || width > 4096 || height > 4096)
      return null
    const matrix = {
      a: local.a * ancestorScale,
      b: local.b * ancestorScale,
      c: local.c * ancestorScale,
      d: local.d * ancestorScale,
    }
    const outer = corners(matrix, width, height),
      child = corners(matrix, iconWidth, iconHeight)
    const bounds = readRect(element),
      childBounds = readRect(icon)
    if (
      ![
        bounds.left,
        bounds.top,
        bounds.width,
        bounds.height,
        childBounds.left,
        childBounds.top,
        childBounds.width,
        childBounds.height,
      ].every(Number.isFinite) ||
      Math.abs(bounds.width - outer.width) > TOLERANCE ||
      Math.abs(bounds.height - outer.height) > TOLERANCE ||
      Math.abs(childBounds.width - child.width) > TOLERANCE ||
      Math.abs(childBounds.height - child.height) > TOLERANCE
    )
      return null
    const relativeX = childBounds.left - bounds.left - child.minX + outer.minX
    const relativeY = childBounds.top - bounds.top - child.minY + outer.minY
    const determinant = matrix.a * matrix.d - matrix.b * matrix.c
    const iconX = (matrix.d * relativeX - matrix.c * relativeY) / determinant
    const iconY = (-matrix.b * relativeX + matrix.a * relativeY) / determinant
    if (
      ![iconX, iconY, outer.minX, outer.minY, outer.width, outer.height].every(Number.isFinite) ||
      outer.width <= 0 ||
      outer.height <= 0 ||
      iconX < -EPSILON ||
      iconY < -EPSILON ||
      iconX + iconWidth > width + EPSILON ||
      iconY + iconHeight > height + EPSILON
    )
      return null
    return {
      element,
      icon,
      style,
      width,
      height,
      iconX,
      iconY,
      iconWidth,
      iconHeight,
      matrix,
      minX: outer.minX,
      minY: outer.minY,
      outputWidth: outer.width,
      outputHeight: outer.height,
    }
  } catch {
    return null
  }
}

/** Paint the box and icon once, then transform them together. */
export function paintAffineIcon({
  plan,
  ratio,
}: {
  plan: AffineIconPlan
  ratio: number
}): HTMLCanvasElement | null {
  if (!Number.isFinite(ratio) || ratio <= 0) return null
  const outputWidth = Math.ceil(plan.outputWidth * ratio),
    outputHeight = Math.ceil(plan.outputHeight * ratio)
  const boxWidth = Math.ceil(plan.width * ratio),
    boxHeight = Math.ceil(plan.height * ratio)
  if (
    ![outputWidth, outputHeight, boxWidth, boxHeight].every(Number.isSafeInteger) ||
    [outputWidth, outputHeight, boxWidth, boxHeight].some((n) => n <= 0 || n > 4096) ||
    outputWidth * outputHeight + boxWidth * boxHeight > 2_000_000
  )
    return null
  try {
    const protectedSelector =
      '[data-liquid-glass-ignore], [data-liquid-glass-foreground], [contenteditable]'
    if (
      !plan.element.isConnected ||
      !plan.element.contains(plan.icon) ||
      plan.element.closest(protectedSelector) ||
      plan.icon.matches(protectedSelector) ||
      plan.icon.querySelector(protectedSelector)
    )
      return null
    const icon = paintLucide(plan.icon, plan.iconWidth, plan.iconHeight, ratio)
    if (icon.status !== 'ready') return null
    const style = plan.style
    // DOM translations can introduce floating-point noise when recovering the
    // child offset; sub-micropixel differences cannot change the raster.
    const stable = (value: number) => Math.round(value * 1_000_000) / 1_000_000
    const key = JSON.stringify([
      plan.width,
      plan.height,
      stable(plan.iconX),
      stable(plan.iconY),
      plan.iconWidth,
      plan.iconHeight,
      plan.matrix,
      plan.minX,
      plan.minY,
      plan.outputWidth,
      plan.outputHeight,
      ratio,
      style.backgroundColor,
      style.backgroundImage,
      style.backgroundClip,
      style.borderTopWidth,
      style.borderRightWidth,
      style.borderBottomWidth,
      style.borderLeftWidth,
      style.borderTopStyle,
      style.borderRightStyle,
      style.borderBottomStyle,
      style.borderLeftStyle,
      style.borderTopColor,
      style.borderRightColor,
      style.borderBottomColor,
      style.borderLeftColor,
      style.borderTopLeftRadius,
      style.borderTopRightRadius,
      style.borderBottomRightRadius,
      style.borderBottomLeftRadius,
      style.paddingTop,
      style.paddingRight,
      style.paddingBottom,
      style.paddingLeft,
      style.getPropertyValue('corner-shape'),
      svgBitmapId(icon.bitmap),
      icon.bitmap.width,
      icon.bitmap.height,
    ])
    const cached = iconBitmaps.get(plan.element)
    if (cached?.key === key) return cached.bitmap
    const issues = new Set<string>()
    const box = paintBox(style, plan.width, plan.height, ratio, issues)
    if (issues.size) return null
    const output = document.createElement('canvas')
    output.width = outputWidth
    output.height = outputHeight
    const context = output.getContext('2d')
    if (!context) return null
    const { a, b, c, d } = plan.matrix
    context.setTransform(
      a * ratio,
      b * ratio,
      c * ratio,
      d * ratio,
      -plan.minX * ratio,
      -plan.minY * ratio
    )
    context.drawImage(box, 0, 0, plan.width, plan.height)
    context.drawImage(icon.bitmap, plan.iconX, plan.iconY, plan.iconWidth, plan.iconHeight)
    iconBitmaps.set(plan.element, { key, bitmap: output })
    return output
  } catch {
    return null
  }
}
